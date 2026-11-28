import { useState } from 'react'
import { go } from '../App.jsx'
import RulesForm from '../components/RulesForm.jsx'
import { defaultRounds, newTournament } from '../lib/padel.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'

const SAMPLE = 'Andi\nBudi\nCitra\nDewi\nEka\nFajar\nGita\nHadi\nIndra\nJoko\nKarin\nLina'

export default function Tournaments() {
  const [list, setList] = useShared('tournaments', [])
  const [f, setF] = useState({ name: 'Sunday Americano', format: 'americano', players: '', courts: 2, rounds: '',
    scoring: 'games', rules: { ...PRESETS.race6, superTo: 10 }, pointsPerMatch: 24 })
  const [err, setErr] = useState('')
  const players = f.players.split(/[\n,]+/).map((x) => x.trim()).filter(Boolean)
  const courts = Math.max(1, Math.min(Number(f.courts) || 1, Math.floor(players.length / 4) || 1))
  const create = () => {
    try {
      const t = newTournament({ ...f, players, courts: f.courts, rounds: f.rounds || null })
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
          <label>Courts<input type="number" min={1} value={f.courts} onChange={(e) => setF({ ...f, courts: e.target.value })} /></label>
          <label>Rounds<input type="number" min={1} placeholder={players.length >= 4 ? `auto: ${defaultRounds(players.length, courts, f.format, f.scoring)}` : 'auto'}
                              value={f.rounds} onChange={(e) => setF({ ...f, rounds: e.target.value })} /></label>
        </div>
        <label>Players — one per line ({players.length}{players.length >= 4 ? `, ${courts * 4} play per round, ${Math.max(0, players.length - courts * 4)} sit out` : ', at least 4'})
          <textarea rows={7} value={f.players} placeholder={SAMPLE} onChange={(e) => setF({ ...f, players: e.target.value })} />
        </label>
        {!f.players && <button className="link" onClick={() => setF({ ...f, players: SAMPLE })}>Use 12 sample names</button>}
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
