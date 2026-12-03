import { CALIBRATION, LEVELS, computeRatings, levelName } from '../lib/rating.js'
import { useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { planOf, usePremiumVisible } from '../lib/premium.js'
import { PlanBadge } from './Premium.jsx'

const signed = (v) => (v > 0 ? `▲ +${v.toFixed(2)}` : v < 0 ? `▼ ${v.toFixed(2)}` : '0.00')
const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '')

export function LevelSelect({ value, onChange }) {
  return (
    <select value={value} aria-label="Starting level" onChange={(e) => onChange(Number(e.target.value))}>
      {LEVELS.map(([v, name, text]) => <option key={v} value={v}>{v.toFixed(1)} {name} — {text}</option>)}
    </select>
  )
}

export function Status({ r }) {
  return r.calibrating ? <span className="tag">calibrating {r.steps ?? r.played}/{CALIBRATION}</span> : null
}

export default function Players() {
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const me = useAccount()
  const ratings = computeRatings(players, matches)
  const premium = usePremiumVisible()
  const byId = new Map(players.map((p) => [p.id, p]))
  // a rating belongs to one Viborix account: only account profiles are listed (no players registered on a device)
  const shown = new Set(players.filter((p) => p.online && !p.deleted).map((p) => p.id))
  const ranked = Object.values(ratings).filter((r) => shown.has(r.id)).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
  return (
    <div className="players">
      {!me.user && <div className="panel"><a href="#/account"><b>Log in or create an account</b></a> to get your own rating.
        Every account has exactly one rating — its own — built only from the ranked matches that player confirmed.</div>}
      <div className="panel">
        <h2>Ratings (0.5 – 7.0)</h2>
        {!ranked.length && <p className="muted">No players yet. Every player creates their own account; then play a ranked match.</p>}
        {ranked.length > 0 && (
          <div className="scroll">
            <table className="standings">
              <thead><tr><th>#</th><th>Player</th><th>Rating</th><th>Last</th><th>P</th><th>W</th><th>D</th><th>L</th></tr></thead>
              <tbody>
                {ranked.map((r, i) => {
                  const last = r.history[r.history.length - 1]
                  return (
                    <tr key={r.id}><td>{i + 1}</td>
                      <td className="pl-name"><span className="avatar sm"><i>{r.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}</i></span><span><a href={`#/players/${r.id}`}><b>{r.name}</b></a> {premium && <PlanBadge plan={planOf(byId.get(r.id))} />}<Status r={r} /><div className="muted">{levelName(r.rating)}</div></span></td>
                      <td><b className="lvl">{r.rating.toFixed(2)}</b></td><td className={last ? tone(last.change) : ''}>{last ? signed(last.change) : '–'}</td>
                      <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td></tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
