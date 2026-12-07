import { useState } from 'react'
import { go } from '../App.jsx'
import { isMine, queueTournament, useAccount } from '../lib/cloud.js'
import { newTournament } from '../lib/padel.js'
import { computeRatings } from '../lib/rating.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { resultText } from './Tournament.jsx'
import { useVenues } from '../lib/venues.js'
import { cityKey } from '../lib/booking.js'
import { ask } from '../lib/dialog.js'

const today = () => new Date().toISOString().slice(0, 10)

/** Ranked play: one match of 4 registered players with the official FIP rules; the result changes their ratings. */
export default function Ranked() {
  const [list, setList] = useShared('tournaments', [])
  const [accounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const me = useAccount()
  const [f, setF] = useState({ names: ['', '', '', ''], venueId: '', venue: '', court: '', date: today(), time: '' })
  // venue: a partner venue from the list (own city first) or "other" typed by hand
  const home = cityKey(me.profile?.city)
  const venues = useVenues().filter((v) => v.active)
    .sort((a, b) => (cityKey(b.city) === home) - (cityKey(a.city) === home) || a.city.localeCompare(b.city) || a.name.localeCompare(b.name))
  const picked = venues.find((v) => v.id === f.venueId)
  const venueText = [picked ? `${picked.name}${picked.city ? ` ${picked.city}` : ''}` : f.venueId === 'other' ? f.venue.trim() : '',
    f.court.trim() && `court ${f.court.trim()}`].filter(Boolean).join(', ')
  const [err, setErr] = useState('')
  // only Viborix accounts can play ranked: one rating per account, never players registered on a device
  const [blocked] = useShared('blocks', [])
  // blocked players are not offered as opponents or partners
  const pool = accounts.filter((a) => !a.deleted && a.online && !blocked.includes(a.id))
  const account = (name) => pool.find((a) => a.name.toLowerCase() === name.trim().toLowerCase())
  const ratings = computeRatings(accounts, history)
  const missing = [...new Set(f.names.map((x) => x.trim()).filter((x) => x && !account(x)))]
  const setName = (i, v) => { const names = [...f.names]; names[i] = v; setF({ ...f, names }) }
  const create = () => {
    try {
      if (!me.user) throw new Error('Log in to create a ranked match')
      if (f.names.some((x) => !x.trim())) throw new Error('A ranked match needs 4 players')
      if (missing.length) throw new Error(`No account with this name: ${missing.join(', ')}`)
      const entry = f.names.map((x) => account(x).name)
      if (new Set(entry).size !== 4) throw new Error('Choose 4 different players')
      const name = `${entry[0]} & ${entry[1]} vs ${entry[2]} & ${entry[3]}`
      const t = newTournament({ name, players: entry, courts: 1, rounds: 1, scoring: 'games', rules: PRESETS.padel, rated: true,
        compensation: 'none', profiles: Object.fromEntries(entry.map((x) => [x, account(x).id])) })
      Object.assign(t, { kind: 'ranked', venue: venueText, ...(picked ? { venueId: picked.id } : {}), date: f.date, time: f.time })
      t.rounds = [{ matches: [{ court: 1, a: [entry[0], entry[1]], b: [entry[2], entry[3]], score: null }], byes: [] }]
      t.owner = me.user.uid
      writeLocal(`tournament:${t.id}`, t)
      setList([{ id: t.id, name: t.name, format: t.format, kind: 'ranked', players: 4, createdAt: t.createdAt, owner: t.owner }, ...list])
      queueTournament(t)
      go(`/padel/${t.id}`)
    } catch (e) { setErr(e.message) }
  }
  const remove = async (id) => {
    if (!(await ask('Delete this match?', { danger: true, ok: 'Delete' }))) return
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
        {me.user && missing.length > 0 && <div className="hint">No account with this name: {missing.join(', ')}. Every player of a ranked match needs their own Viborix account (Log in → Create account).</div>}
        <div className="row">
          <label>Venue<select value={f.venueId} onChange={(e) => setF({ ...f, venueId: e.target.value })}>
            <option value="">Choose a venue</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? ` · ${v.city}` : ''}</option>)}
            <option value="other">Other venue…</option>
          </select></label>
          {f.venueId === 'other' && <label>Name of the venue<input value={f.venue} maxLength={50} placeholder="e.g. Padel Club Surabaya" onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>}
          <label className="narrow">Court<input value={f.court} maxLength={5} placeholder="3" onChange={(e) => setF({ ...f, court: e.target.value })} /></label>
          <label className="narrow">Date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="narrow">Time<input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        {!me.user && <div className="hint"><a href="#/account"><b>Log in</b></a> to play ranked. Every player needs their own Viborix account: a level belongs to one account and only changes with the matches that player confirmed.</div>}
        {err && <div className="error">{err}</div>}
        <button className="primary" disabled={!me.user} onClick={create}>Create ranked match</button>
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