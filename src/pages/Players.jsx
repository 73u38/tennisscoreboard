import { useState } from 'react'
import RatingChart from '../components/RatingChart.jsx'
import { CALIBRATION, LEVELS, computeRatings, counts, levelName, newPlayer } from '../lib/rating.js'
import { useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'

const date = (iso) => new Date(iso).toLocaleDateString()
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
                      <td><a href={`#/players/${r.id}`}><b>{r.name}</b></a> <Status r={r} /><div className="muted">{levelName(r.rating)}</div></td>
                      <td><b>{r.rating.toFixed(2)}</b></td><td className={last ? tone(last.change) : ''}>{last ? signed(last.change) : '–'}</td>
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

export function Player({ id }) {
  const [players, setPlayers] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')
  const r = computeRatings(players, matches)[id]
  if (!r) return <div className="panel">Player not found on this device. <a href="#/players">Back</a></div>
  const online = players.find((p) => p.id === id).online
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const list = (ids) => ids.map((x) => names[x] || '?').join(' & ')
  const waiting = matches.filter((m) => [...m.a, ...m.b].includes(id) && !counts(m)).length
  const best = Math.max(r.start, ...r.history.map((h) => h.after))
  const rate = r.played ? Math.round((100 * r.won) / r.played) : null
  const form = r.history.slice(-5).map((h) => h.result)
  const save = () => {
    const name = edit.name.trim()
    if (!name) return setErr('Enter a name')
    if (players.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) return setErr(`${name} is already registered`)
    setPlayers((all) => all.map((p) => (p.id === id ? { ...p, name, start: edit.start } : p)))
    setEdit(null)
    return setErr('')
  }
  const remove = () => {
    if (!window.confirm(`Delete ${r.name}?`)) return
    setPlayers((all) => all.filter((p) => p.id !== id))
    window.location.hash = '/players'
  }
  return (
    <div>
      <a href="#/players">‹ Players</a>
      <div className="t-head"><div><h1>{r.name}</h1><div className="muted">{levelName(r.rating)} <Status r={r} /></div></div>
        <div className="row">{!online && <button onClick={() => setEdit({ name: r.name, start: r.start })}>✏ Edit</button>}
          {!online && !r.played && <button className="danger" onClick={remove}>Delete</button>}</div></div>
      {edit && (
        <div className="panel">
          <div className="row"><label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            {!r.played && <label>Starting level<LevelSelect value={edit.start} onChange={(start) => setEdit({ ...edit, start })} /></label>}</div>
          {err && <div className="error">{err}</div>}
          <div className="row"><button className="primary" onClick={save}>Save</button><button onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      <div className="tiles small">
        <div className="stat"><span>Rating</span><b>{r.rating.toFixed(2)}</b></div>
        <div className="stat"><span>Best</span><b>{best.toFixed(2)}</b></div>
        <div className="stat"><span>Won – drawn – lost</span><b>{r.won} – {r.drawn} – {r.lost}</b></div>
        <div className="stat"><span>Win rate</span><b>{rate === null ? '–' : `${rate}%`}</b></div>
        <div className="stat"><span>Last 5</span><b>{form.join(' ') || '–'}</b></div>
      </div>
      {waiting > 0 && <div className="hint">{waiting} result{waiting > 1 ? 's' : ''} not counted yet: waiting for the confirmation of all players. <a href="#/confirm">Confirm results</a></div>}
      <div className="panel"><h2>Rating history</h2>
        {r.history.length ? <RatingChart player={r} date={date} /> : <p className="muted">The chart starts after the first rated match.</p>}</div>
      <div className="panel"><h2>Match history</h2>
        {!r.history.length && <p className="muted">No rated matches yet.</p>}
        {r.history.length > 0 && (
          <div className="scroll">
            <table className="standings history">
              <thead><tr><th>Match</th><th>Score</th><th>Result</th><th>Rating</th></tr></thead>
              <tbody>
                {[...r.history].reverse().map((h) => (
                  <tr key={h.matchId}>
                    <td>{h.partner.length ? `with ${list(h.partner)} ` : ''}vs {list(h.opponents)}<div className="muted">{date(h.date)} · {h.event} · round {h.round} · expected {Math.round(h.expected * 100)}%</div></td>
                    <td>{h.sets.map((s) => s.join('-')).join(', ')}</td><td>{{ W: 'Won', D: 'Draw', L: 'Lost' }[h.result]}</td>
                    <td>{h.after.toFixed(2)}<div className={tone(h.change)}>{signed(h.change)}</div></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
