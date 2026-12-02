import { useState } from 'react'
import { activePlayers, editTournament, maxCourts, roundStarted } from '../lib/padel.js'
import { useBackButton } from '../lib/native.js'
import { newPlayer } from '../lib/rating.js'
import { PRESETS } from '../lib/scoring.js'
import { useShared } from '../lib/store.js'
import RegisterMissing from './RegisterMissing.jsx'
import RulesForm from './RulesForm.jsx'

/** Edit a tournament, before or while it is played. */
export default function TournamentSettings({ t, onSave, onClose }) {
  useBackButton(onClose)
  const started = t.rounds.some(roundStarted)
  const played = new Set(t.rounds.filter(roundStarted).flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]))
  const [f, setF] = useState(() => ({
    name: t.name, format: t.format, courts: t.courts, rounds: t.plannedRounds, scoring: t.scoring,
    rules: t.rules || { ...PRESETS.race6 }, pointsPerMatch: t.pointsPerMatch || 24, compensation: t.compensation || 'none',
    players: t.players.map((p, i) => ({ id: i, old: p, name: p, active: activePlayers(t).includes(p) })),
  }))
  const [err, setErr] = useState('')
  const [accounts, setAccounts] = useShared('players', [])
  const pool = accounts.filter((a) => !a.deleted && (t.owner ? a.online : !a.online))
  const account = (name) => pool.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
  // renamed players keep their profile; only newly added names must be registered
  const missing = t.rated ? f.players.filter((p) => !p.old && p.name.trim() && !account(p.name)).map((p) => p.name.trim()) : []
  const register = (rows) => {
    try { setAccounts((all) => rows.reduce((acc, [name, start]) => [...acc, newPlayer(name, start, acc)], all)); setErr('') } catch (e) { setErr(e.message) }
  }
  const n = f.players.filter((p) => p.active).length
  const top = Math.max(1, maxCourts(n))
  const courts = Math.min(Number(f.courts) || 1, top)
  const setPlayer = (id, patch) => setF({ ...f, players: f.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  const remove = (p) => {
    if (p.old && played.has(p.old)) setPlayer(p.id, { active: false })   // keeps the results
    else setF({ ...f, players: f.players.filter((x) => x.id !== p.id) })
  }
  const save = () => {
    const profiles = Object.fromEntries(f.players.filter((p) => !p.old && account(p.name)).map((p) => [p.name.trim(), account(p.name).id]))
    try { onSave(editTournament(t, { ...f, courts, profiles })); onClose() } catch (e) { setErr(e.message) }
  }
  return (
    <div className="ovl">
      <div className="modal wide">
        <div className="modal-head"><b>Tournament settings</b><button className="link" onClick={onClose}>Close</button></div>
        {started && <div className="hint">Rounds that already have a score stay as they are. New rules apply to matches that have not
          started; rounds without scores are planned again if you change players, courts or format.</div>}
        <div className="row">
          <label>Name<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Format
            <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
              <option value="americano">Americano — rotating partners</option>
              <option value="mexicano">Mexicano — pairs by ranking each round</option>
            </select>
          </label>
          <label className="narrow">Courts
            <select value={courts} onChange={(e) => setF({ ...f, courts: Number(e.target.value) })}>
              {Array.from({ length: top }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <label className="narrow">Rounds<input type="number" min={1} max={60} value={f.rounds} onChange={(e) => setF({ ...f, rounds: e.target.value })} /></label>
          <label>Fewer matches
            <select value={f.compensation} onChange={(e) => setF({ ...f, compensation: e.target.value })}>
              <option value="average">Compensate: own average per missing match</option>
              <option value="none">No compensation</option>
            </select>
          </label>
        </div>
        <div className="names-head"><span>Players ({n} active)</span>
          <button className="link" onClick={() => setF({ ...f, players: [...f.players, { id: Math.random(), old: null, name: '', active: true }] })}>+ Add player</button>
        </div>
        <div className="names">
          {f.players.map((p) => (
            <span key={p.id} className={`name-edit ${p.active ? '' : 'left'}`}>
              <input value={p.name} placeholder="Name" aria-label="Player name" list={t.rated && !p.old ? 'accounts-edit' : undefined} onChange={(e) => setPlayer(p.id, { name: e.target.value })} />
              {p.active ? <button className="link danger" title="Remove" aria-label={`Remove ${p.name}`} onClick={() => remove(p)}>✕</button>
                : <button className="link" onClick={() => setPlayer(p.id, { active: true })}>Return</button>}
            </span>
          ))}
        </div>
        {t.rated && <datalist id="accounts-edit">{pool.filter((a) => !Object.values(t.profiles).includes(a.id)).map((a) => <option key={a.id} value={a.name} />)}</datalist>}
        {missing.length > 0 && (t.owner ? <div className="hint">No account with this name: {missing.join(', ')}</div> : <RegisterMissing names={missing} onRegister={register} />)}
        <div className="row">
          <label>Match scoring{started ? ' (fixed after the first score)' : ''}
            <select value={f.scoring} disabled={started} onChange={(e) => setF({ ...f, scoring: e.target.value })}>
              <option value="games">Games & sets (scoreboard rules)</option>
              <option value="points">Total points per match (classic Americano)</option>
            </select>
          </label>
          {f.scoring === 'points' && <label>Points per match<input type="number" value={f.pointsPerMatch} onChange={(e) => setF({ ...f, pointsPerMatch: e.target.value })} /></label>}
        </div>
        {f.scoring === 'games' && <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />}
        {err && <div className="error">{err}</div>}
        <div className="row"><button className="primary" onClick={save}>Save settings</button><button onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  )
}
