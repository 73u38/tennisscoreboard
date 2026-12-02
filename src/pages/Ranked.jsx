import { useState } from 'react'
import { go } from '../App.jsx'
import RegisterMissing from '../components/RegisterMissing.jsx'
import { isMine, queueTournament, useAccount } from '../lib/cloud.js'
import { newTournament } from '../lib/padel.js'
import { computeRatings, newPlayer } from '../lib/rating.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { resultText } from './Tournament.jsx'

const today = () => new Date().toISOString().slice(0, 10)

/** Ranked play: one match of 4 registered players with the official FIP rules; the result changes their ratings. */
export default function Ranked() {
  const [list, setList] = useShared('tournaments', [])
  const [accounts, setAccounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const me = useAccount()
  const [f, setF] = useState({ names: ['', '', '', ''], venue: '', date: today(), time: '' })
  const [err, setErr] = useState('')
  const pool = accounts.filter((a) => !a.deleted && (me.user ? a.online : !a.online))
  const account = (name) => pool.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
  const ratings = computeRatings(accounts, history)
  const missing = [...new Set(f.names.map((x) => x.trim()).filter((x) => x && !account(x)))]
  const setName = (i, v) => { const names = [...f.names]; names[i] = v; setF({ ...f, names }) }
  const register = (rows) => {
    try { setAccounts((all) => rows.reduce((acc, [name, start]) => [...acc, newPlayer(name, start, acc)], all)); setErr('') } catch (e) { setErr(e.message) }
  }
  const create = () => {
    try {
      if (f.names.some((x) => !x.trim())) throw new Error('A ranked match needs 4 players')
      if (missing.length) throw new Error(`Register first: ${missing.join(', ')}`)
      const entry = f.names.map((x) => account(x).name)
      if (new Set(entry).size !== 4) throw new Error('Choose 4 different players')
      const name = `${entry[0]} & ${entry[1]} vs ${entry[2]} & ${entry[3]}`
      const t = newTournament({ name, players: entry, courts: 1, rounds: 1, scoring: 'games', rules: PRESETS.padel, rated: true,
        compensation: 'none', profiles: Object.fromEntries(entry.map((x) => [x, account(x).id])) })
      Object.assign(t, { kind: 'ranked', venue: f.venue.trim(), date: f.date, time: f.time })
      t.rounds = [{ matches: [{ court: 1, a: [entry[0], entry[1]], b: [entry[2], entry[3]], score: null }], byes: [] }]
      if (me.user) t.owner = me.user.uid
      writeLocal(`tournament:${t.id}`, t)
      setList([{ id: t.id, name: t.name, format: t.format, kind: 'ranked', players: 4, createdAt: t.createdAt, owner: t.owner }, ...list])
      queueTournament(t)
      go(`/padel/${t.id}`)
    } catch (e) { setErr(e.message) }
  }
  const remove = (id) => {
    if (!window.confirm('Delete this match?')) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const mine = list.filter((x) => x.kind === 'ranked')
  const level = (name) => { const a = account(name); return a && ratings[a.id] ? ratings[a.id].rating.toFixed(2) : '' }
  return (
    <div className="ranked">
      <section className="mode-hero ranked-hero">
        <h1>Ranked play</h1>
        <p>A competitive match of four registered players with the official FIP rules: <b>best of 3 sets, tiebreak at 6-6,
          Star Point</b>. The result changes the level (0.5–7.0) of all four players once all four have confirmed it.</p>
      </section>
      <div className="panel">
        <h2>New ranked match</h2>
        <div className="versus">
          {[0, 1].map((side) => (
            <div key={side} className="versus-team">
              <b>Team {side + 1}</b>
              {[0, 1].map((k) => {
                const i = side * 2 + k
                return (
                  <label key={i}>Player {i + 1}{level(f.names[i]) && <span className="muted"> · level {level(f.names[i])}</span>}
                    <input list="ranked-accounts" value={f.names[i]} placeholder="Registered player" onChange={(e) => setName(i, e.target.value)} />
                  </label>
                )
              })}
            </div>
          ))}
          <div className="versus-vs">VS</div>
        </div>
        <datalist id="ranked-accounts">
          {pool.filter((a) => !f.names.includes(a.name)).map((a) => <option key={a.id} value={a.name}>{`level ${ratings[a.id]?.rating.toFixed(2)}`}</option>)}
        </datalist>
        {missing.length > 0 && (me.user ? <div className="hint">No account with this name: {missing.join(', ')}. Every player of a ranked match needs a Viborix account (Log in → Create account).</div>
          : <RegisterMissing names={missing} onRegister={register} />)}
        <div className="row">
          <label>Club / court<input value={f.venue} placeholder="e.g. Padel Club Surabaya, court 3" onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
          <label className="narrow">Date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="narrow">Time<input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        {!me.user && <p className="muted">Without an account the match is kept on this device only. Log in to let all four players confirm the result online.</p>}
        {err && <div className="error">{err}</div>}
        <button className="primary" onClick={create}>Create ranked match</button>
      </div>
      <div className="panel">
        <h2>Ranked matches</h2>
        {!mine.length && <p className="muted">None yet.</p>}
        {mine.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          const m = t?.rounds[0]?.matches[0]
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{m?.score ? resultText(m) : 'not played yet'} · {t?.date || new Date(x.createdAt).toLocaleDateString()}{t?.venue ? ` · ${t.venue}` : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>delete</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}