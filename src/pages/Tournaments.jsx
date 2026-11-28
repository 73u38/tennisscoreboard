import { useState } from 'react'
import { go } from '../App.jsx'
import RulesForm from '../components/RulesForm.jsx'
import { defaultRounds, idealCourts, maxCourts, newTournament } from '../lib/padel.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'

const SAMPLE = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hadi', 'Indra', 'Joko', 'Karin', 'Lina', 'Maya',
  'Nina', 'Oscar', 'Putri', 'Rina', 'Sari', 'Tono', 'Umar', 'Vina', 'Wati', 'Yogi', 'Zaki']

export default function Tournaments() {
  const [list, setList] = useShared('tournaments', [])
  const [f, setF] = useState({ name: 'Weekly Americano', format: 'americano', count: 8, names: Array(8).fill(''),
    courts: idealCourts(8), courtsAuto: true, rounds: '', scoring: 'games', rules: { ...PRESETS.race6, superTo: 10 },
    pointsPerMatch: 24 })
  const [paste, setPaste] = useState(null)
  const [err, setErr] = useState('')
  const n = f.count
  const players = f.names.slice(0, n).map((x, i) => x.trim() || `Player ${i + 1}`)
  const ideal = idealCourts(n)
  const courts = Math.max(1, Math.min(Number(f.courts) || 1, maxCourts(n) || 1))
  const setCount = (v) => {
    const c = Math.max(0, Math.min(64, Math.round(Number(v) || 0)))
    const names = [...f.names]
    while (names.length < c) names.push('')
    setF({ ...f, count: c, names, courts: f.courtsAuto ? Math.max(1, idealCourts(c)) : f.courts })
  }
  const applyPaste = () => {
    const list2 = paste.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
    if (list2.length) setF({ ...f, count: list2.length, names: list2, courts: f.courtsAuto ? Math.max(1, idealCourts(list2.length)) : f.courts })
    setPaste(null)
  }
  const create = () => {
    try {
      const t = newTournament({ ...f, players, courts, rounds: f.rounds || null })
      writeLocal(`tournament:${t.id}`, t)
      setList([{ id: t.id, name: t.name, format: t.format, players: t.players.length, createdAt: t.createdAt }, ...list])
      go(`/padel/${t.id}`)
    } catch (e) { setErr(e.message) }
  }
  const remove = (id) => {
    if (!window.confirm('Delete this tournament?')) return
    localStorage.removeItem(`tsb:tournament:${id}`)
    setList(list.filter((x) => x.id !== id))
  }
  return (
    <div className="tournaments">
      <div className="panel">
        <h2>New padel tournament</h2>
        <div className="row">
          <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Format
            <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
              <option value="americano">Americano — rotating partners</option>
              <option value="mexicano">Mexicano — pairs by ranking each round</option>
            </select>
          </label>
          <label>Number of players<input type="number" min={4} max={64} value={n || ''} onChange={(e) => setCount(e.target.value)} /></label>
        </div>
        {n >= 4 ? (
          <div className="court-advice">
            <b>Book {ideal} court{ideal > 1 ? 's' : ''}</b> for {n} players — {ideal * 4} play each round
            {n - ideal * 4 > 0 ? `, ${n - ideal * 4} rest and rotate in` : ', nobody rests'}.
            {maxCourts(n) > ideal && <span className="muted"> With {maxCourts(n)} courts everyone plays every round
              {n - maxCourts(n) * 4 > 0 ? ` (${n - maxCourts(n) * 4} rest)` : ''}.</span>}
          </div>
        ) : <div className="error">At least 4 players are needed (one court).</div>}
        <div className="row">
          <label>Courts
            <select value={courts} onChange={(e) => setF({ ...f, courts: Number(e.target.value), courtsAuto: false })}>
              {Array.from({ length: Math.max(1, maxCourts(n)) }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>{c} court{c > 1 ? 's' : ''}{c === ideal ? ' (ideal)' : ''} — {Math.max(0, n - c * 4)} rest per round</option>
              ))}
            </select>
          </label>
          <label>Rounds<input type="number" min={1} placeholder={n >= 4 ? `auto: ${defaultRounds(n, courts, f.format, f.scoring)}` : 'auto'}
                              value={f.rounds} onChange={(e) => setF({ ...f, rounds: e.target.value })} /></label>
        </div>
        <div className="names-head">
          <span>Player names <span className="muted">(empty = “Player 1”, “Player 2”, …)</span></span>
          <span>
            <button className="link" onClick={() => setF({ ...f, names: f.names.map((x, i) => x || SAMPLE[i] || '') })}>Sample names</button>
            <button className="link" onClick={() => setPaste(f.names.slice(0, n).filter(Boolean).join('\n'))}>Paste a list</button>
          </span>
        </div>
        {paste !== null && (
          <div className="paste">
            <textarea rows={6} value={paste} autoFocus placeholder="One name per line (or separated by commas)" onChange={(e) => setPaste(e.target.value)} />
            <div className="row"><button className="primary small" onClick={applyPaste}>Use these names</button><button className="small" onClick={() => setPaste(null)}>Cancel</button></div>
          </div>
        )}
        <div className="names">
          {Array.from({ length: n }, (_, i) => (
            <input key={i} value={f.names[i] || ''} placeholder={`Player ${i + 1}`}
                   onChange={(e) => { const names = [...f.names]; names[i] = e.target.value; setF({ ...f, names }) }} />
          ))}
        </div>
        <div className="row">
          <label>Match scoring
            <select value={f.scoring} onChange={(e) => setF({ ...f, scoring: e.target.value })}>
              <option value="games">Games & sets (scoreboard rules)</option>
              <option value="points">Total points per match (classic Americano)</option>
            </select>
          </label>
          {f.scoring === 'points' && <label>Points per match<input type="number" value={f.pointsPerMatch} onChange={(e) => setF({ ...f, pointsPerMatch: e.target.value })} /></label>}
        </div>
        {f.scoring === 'games' && <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />}
        {err && <div className="error">{err}</div>}
        <button className="primary" onClick={create}>Create tournament</button>
      </div>
      <div className="panel">
        <h2>Tournaments on this device</h2>
        {!list.length && <p className="muted">None yet.</p>}
        {list.map((t) => {
          const full = readLocal(`tournament:${t.id}`)
          return (
            <div key={t.id} className="t-item">
              <a href={`#/padel/${t.id}`}><b>{t.name}</b></a>
              <span className="muted">{t.format} · {t.players} players · {full ? `${full.rounds.length} rounds` : ''} · {new Date(t.createdAt).toLocaleDateString()}</span>
              <button className="link danger" onClick={() => remove(t.id)}>delete</button>
            </div>
          )
        })}
      </div>
    </div>
  )
}
