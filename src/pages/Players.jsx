import { LEVELS, START_MAX, TIERS, cachedRatings, levelName } from '../lib/rating.js'
import { useState } from 'react'
import { useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { planOf, usePremiumVisible } from '../lib/premium.js'
import { PlanBadge } from './Premium.jsx'
import { searchPlayers } from '../lib/social.js'
import { playerCities } from '../lib/cities.js'
import { Avatar } from './Profile.jsx'
import { DataTable, TierBadge } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

const signed = (v) => (v > 0 ? `▲ +${v.toFixed(2)}` : v < 0 ? `▼ ${v.toFixed(2)}` : '0.00')
const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '')

export function LevelSelect({ value, onChange }) {
  return (
    <select value={value} aria-label={_t('Starting level')} onChange={(e) => onChange(Number(e.target.value))}>
      {LEVELS.map(([v, text]) => <option key={v} value={v}>{v.toFixed(1)} {levelName(v)} — {text}</option>)}
    </select>
  )
}

/** Under the level choice of a new account: a level above START_MAX has to be approved first. */
export const StartHint = ({ value }) => (value > START_MAX
  ? <p className="hint" role="status">{_t('{0} needs approval. You start at {1} ({2}) and climb with your ranked matches; once a Viborix administrator approves it, your level becomes {3}.', [levelName(value), START_MAX.toFixed(1), levelName(START_MAX), value.toFixed(1)])}</p> : null)

export function Status({ r }) {
  return r.calibrating ? <span className="tag" title={_t('Provisional level: it becomes official once the results confirm it.')}>{_t('calibrating')}</span> : null
}

export default function Players() {
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [blocked] = useShared('blocks', [])
  const me = useAccount()
  const viewer = me.user?.uid
  const ratings = cachedRatings(players, matches)
  const premium = usePremiumVisible()
  const byId = new Map(players.map((p) => [p.id, p]))
  // a rating belongs to one Viborix account: only account profiles are listed (no players registered on a device);
  // private profiles and blocked players are left out (your own profile always shows)
  const shown = new Set(players.filter((p) => p.online && !p.deleted && !blocked.includes(p.id) && (p.visibility !== 'private' || p.id === viewer)).map((p) => p.id))
  // calibrating players have a provisional level: they are listed after the official levels, without a place
  const ranked = Object.values(ratings).filter((r) => shown.has(r.id))
    .sort((a, b) => a.calibrating - b.calibrating || b.rating - a.rating || a.name.localeCompare(b.name))
  return (
    <div className="players">
      {!me.user && <div className="panel"><a href="#/account"><b>{_t('Log in or create an account')}</b></a> {_t('to get your own rating. Every account has exactly one rating — its own — built only from the ranked matches that player confirmed.')}</div>}
      {me.user && <FindPlayers players={players} ratings={ratings} viewer={viewer} blocked={blocked} />}
      <div className="panel">
        <h2>{_t('Ratings (0.5 – 7.0)')}</h2>
        {!ranked.length && <p className="muted">{_t('No players yet. Every player creates their own account; then play a ranked match.')}</p>}
        {ranked.length > 0 && (
          <DataTable label={_t('Ratings')}>
            <table className="standings">
              <thead><tr><th>#</th><th>{_t('Player')}</th><th>{_t('Rating')}</th><th>{_t('Last')}</th><th>P</th><th>W</th><th>D</th><th>L</th></tr></thead>
              <tbody>
                {ranked.map((r, i) => {
                  const last = r.history[r.history.length - 1]
                  return (
                    <tr key={r.id} className={r.calibrating ? 'provisional' : ''}><td>{r.calibrating ? '–' : i + 1}</td>
                      <td className="pl-name"><span className="avatar sm"><i>{r.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}</i></span><span><a href={`#/players/${r.id}`}><b>{r.name}</b></a> {premium && <PlanBadge plan={planOf(byId.get(r.id))} />}<Status r={r} /><div className="muted"><TierBadge rating={r.rating} />{byId.get(r.id)?.city && byId.get(r.id)?.visibility !== 'private' ? ` · ${byId.get(r.id).city}` : ''}</div></span></td>
                      <td>{r.calibrating ? <span className="lvl muted" title={_t('Provisional level')}>~{r.rating.toFixed(2)}</span> : <b className="lvl">{r.rating.toFixed(2)}</b>}</td><td className={last ? tone(last.change) : ''}>{last ? signed(last.change) : '–'}</td>
                      <td>{r.played}</td><td>{r.won}</td><td>{r.drawn}</td><td>{r.lost}</td></tr>
                  )
                })}
              </tbody>
            </table>
          </DataTable>
        )}
      </div>
    </div>
  )
}

const LEVEL_RANGES = [['all', _t('Any level'), 0.5, 7], ['near', _t('Near my level (±0.5)'), null, null], 
  ...TIERS.map((t, i) => { const hi = TIERS[i + 1] ? TIERS[i + 1].min - 0.01 : 7; return [t.key, `${t.name} (${t.min.toFixed(1)} – ${hi.toFixed(2)})`, t.min, hi] })]

/** Find players by name, level and city (only public profiles of other accounts). */
function FindPlayers({ players, ratings, viewer, blocked }) {
  const [q, setQ] = useState('')
  const [city, setCity] = useState('')
  const [range, setRange] = useState('all')
  const mine = ratings[viewer]?.rating ?? players.find((p) => p.id === viewer)?.start ?? 2.5
  const [, , lo, hi] = LEVEL_RANGES.find((x) => x[0] === range)
  const min = range === 'near' ? mine - 0.5 : lo
  const max = range === 'near' ? mine + 0.5 : hi
  const active = q.trim() || city.trim() || range !== 'all'
  const found = active ? searchPlayers(players, ratings, { query: q, city, min, max, viewer, blocked, near: mine }) : []
  return (
    <div className="panel find-players">
      <h2>{_t('Find players')}</h2>
      <div className="row">
        <label>{_t('Name')}<input type="search" value={q} placeholder={_t('Search by name')} autoComplete="off" onChange={(e) => setQ(e.target.value)} /></label>
        <label>{_t('City')}<select value={city} onChange={(e) => setCity(e.target.value)}>
          <option value="">{_t('Any city')}</option>
          {playerCities(players.filter((p) => p.id !== viewer)).map(([c, n]) => <option key={c} value={c}>{c} ({n})</option>)}
        </select></label>
        <label>{_t('Level')}<select value={range} onChange={(e) => setRange(e.target.value)}>{LEVEL_RANGES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select></label>
      </div>
      {active && !found.length && <p className="muted">{_t('No player found. Private profiles do not appear in the search.')}</p>}
      {found.length > 0 && (
        <div className="found">
          {found.slice(0, 30).map((x) => (
            <a key={x.id} className="found-row" href={`#/players/${x.id}`}>
              <Avatar name={x.name} size="sm" />
              <span><b>{x.name}</b><span className="muted"><TierBadge rating={x.level} />{x.city ? ` · ${x.city}` : ''} · {x.played} {_t('match')}{x.played === 1 ? '' : 'es'}</span></span>
              <b className="lvl">{x.level.toFixed(2)}</b>
            </a>
          ))}
          {found.length > 30 && <p className="muted">{found.length - 30} {_t('more: type more of the name.')}</p>}
        </div>
      )}
    </div>
  )
}
