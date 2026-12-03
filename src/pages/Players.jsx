import { useState } from 'react'
import { CALIBRATION, LEVELS, computeRatings, levelName, newPlayer } from '../lib/rating.js'
import { useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'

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
  return r.calibrating ? <span className="tag">calibrating {r.played}/{CALIBRATION}</span> : null
}

export default function Players() {
  const [players, setPlayers] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [f, setF] = useState({ name: '', start: 2.5 })
  const [err, setErr] = useState('')
  const me = useAccount()
  const ratings = computeRatings(players, matches)
  const hidden = new Set(players.filter((p) => p.deleted).map((p) => p.id))
  const ranked = Object.values(ratings).filter((r) => !hidden.has(r.id)).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
  const add = (e) => {
    e.preventDefault()
    try {
      const p = newPlayer(f.name, f.start, players)
      setPlayers((list) => [...list, p])
      setF({ ...f, name: '' })
      setErr('')
    } catch (ex) { setErr(ex.message) }
  }
  return (
    <div className="players">
      {!me.user && <div className="panel"><a href="#/account"><b>Create an account</b></a> to have your rating online and see it on every device.</div>}
      {!me.user && <form className="panel" onSubmit={add}>
        <h2>Register a player on this device</h2>
        <div className="row">
          <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Starting level (self-assessment)<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
        </div>
        <p className="muted">The first {CALIBRATION} rated matches are calibration: the rating moves fast until it fits the player.</p>
        {err && <div className="error">{err}</div>}
        <button className="primary">Register player</button>
      </form>}
      <div className="panel">
        <h2>Ratings (0.5 – 7.0)</h2>
        {!ranked.length && <p className="muted">No players yet. Register the players, then create a rated tournament.</p>}
        {ranked.length > 0 && (
          <div className="scroll">
            <table className="standings">
              <thead><tr><th>#</th><th>Player</th><th>Rating</th><th>Last</th><th>P</th><th>W</th><th>D</th><th>L</th></tr></thead>
              <tbody>
                {ranked.map((r, i) => {
                  const last = r.history[r.history.length - 1]
                  return (
                    <tr key={r.id}><td>{i + 1}</td>
                      <td className="pl-name"><span className="avatar sm"><i>{r.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('')}</i></span><span><a href={`#/players/${r.id}`}><b>{r.name}</b></a> <Status r={r} /><div className="muted">{levelName(r.rating)}</div></span></td>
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
