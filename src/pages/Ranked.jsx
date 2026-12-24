import { useState } from 'react'
import { go } from '../App.jsx'
import { isMine, queueTournament, sync, useAccount } from '../lib/cloud.js'
import { newTournament } from '../lib/padel.js'
import { cachedRatings } from '../lib/rating.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { resultText } from './Tournament.jsx'
import { useVenues } from '../lib/venues.js'
import { cityKey } from '../lib/booking.js'
import { ask } from '../lib/dialog.js'
import PlayerPicker from '../components/PlayerPicker.jsx'
import { ProfileNeeded, gapText } from '../components/Social.jsx'
import { accountNamed, profileGaps } from '../lib/social.js'
import { _t, locale } from '../lib/i18n.js'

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
  const account = (name) => accountNamed(pool, name)
  const ratings = cachedRatings(accounts, history)
  const missing = [...new Set(f.names.map((x) => x.trim()).filter((x) => x && !account(x)))]
  const setName = (i, v) => { const names = [...f.names]; names[i] = v; setF({ ...f, names }) }
  // every player needs a complete profile (photo, city, about); own: the account page knows more than the synced list
  const incomplete = (all) => f.names.map((x) => accountNamed(all, x)).filter(Boolean)
    .map((p) => ({ p, gaps: p.id === me.user?.uid ? profileGaps(me.profile, true) : profileGaps(p) })).filter((x) => x.gaps.length)
  const gapList = (all) => all.map(({ p, gaps }) => `${p.name} (${gapText(gaps)})`).join('; ')
  const waiting = incomplete(pool)
  const others = waiting.filter((x) => x.p.id !== me.user?.uid)
  const [busy, setBusy] = useState(false)
  const create = async () => {
    setErr(''); setBusy(true)
    try {
      if (!me.user) throw new Error(_t('Log in to create a ranked match'))
      if (f.names.some((x) => !x.trim())) throw new Error(_t('A ranked match needs 4 players'))
      if (missing.length) throw new Error(_t('No account with this name: {0}', [missing.join(', ')]))
      const entry = f.names.map((x) => account(x).name)
      if (new Set(entry).size !== 4) throw new Error(_t('Choose 4 different players'))
      // somebody may have completed the profile a moment ago: look again before refusing
      if (waiting.length) {
        await sync()
        const online = readLocal('players', []).filter((a) => !a.deleted && a.online)
        const still = incomplete(online)
        if (still.length) throw new Error(_t('These players must complete their profile first: {0}', [gapList(still)]))
      }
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
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const remove = async (id) => {
    if (!(await ask(_t('Delete this match?'), { danger: true, ok: _t('Delete') }))) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const mine = list.filter((x) => x.kind === 'ranked')
  return (
    <div className="ranked">
      <section className="mode-hero ranked-hero">
        <h1>{_t('Ranked play')}</h1>
        <p>{_t('A competitive match of four registered players with the official FIP rules:')} <b>{_t('best of 3 sets, tiebreak at 6-6, Star Point')}</b>{_t('. The result changes the level (0.5–7.0) of all four players once all four have confirmed it.')}</p>
      </section>
      <div className="panel">
        <h2>{_t('New ranked match')}</h2>
        <ProfileNeeded />
        <div className="versus">
          {[0, 1].map((side) => (
            <div key={side} className="versus-team">
              <b>{_t('Team')} {side + 1}</b>
              {[0, 1].map((k) => {
                const i = side * 2 + k
                return (
                  <div key={i} className="field">{_t('Player')} {i + 1}
                    <PlayerPicker value={f.names[i]} label={_t('Player {0}', [i + 1])} pool={pool} ratings={ratings} disabled={!me.user}
                      taken={f.names.filter((_, j) => j !== i)} onChange={(v) => setName(i, v)} />
                  </div>
                )
              })}
            </div>
          ))}
          <div className="versus-vs">{_t('VS')}</div>
        </div>
        <div className="row">
          <label>{_t('Venue')}<select value={f.venueId} onChange={(e) => setF({ ...f, venueId: e.target.value })}>
            <option value="">{_t('Choose a venue')}</option>
            {venues.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? ` · ${v.city}` : ''}</option>)}
            <option value="other">{_t('Other venue…')}</option>
          </select></label>
          {f.venueId === 'other' && <label>{_t('Name of the venue')}<input value={f.venue} maxLength={50} placeholder={_t('e.g. Padel Club Surabaya')} onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>}
          <label className="narrow">{_t('Court')}<input value={f.court} maxLength={5} placeholder="3" onChange={(e) => setF({ ...f, court: e.target.value })} /></label>
          <label className="narrow">{_t('Date')}<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="narrow">{_t('Time')}<input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
        </div>
        {!me.user && <div className="hint"><a href="#/account"><b>{_t('Log in')}</b></a> {_t('to play ranked. Every player needs their own Viborix account: a level belongs to one account and only changes with the matches that player confirmed.')}</div>}
        {others.length > 0 && !err && <div className="hint">{_t('Profile not complete yet:')} {gapList(others)}. {_t('Ask them to fill it in on their Account page.')}</div>}
        {err && <div className="error">{err}</div>}
        <button className="primary" disabled={!me.user || busy} onClick={create}>{_t('Create ranked match')}</button>
      </div>
      <div className="panel">
        <h2>{_t('Ranked matches')}</h2>
        {!mine.length && <p className="muted">{_t('None yet.')}</p>}
        {mine.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          const m = t?.rounds[0]?.matches[0]
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{m?.score ? resultText(m) : _t('not played yet')} · {t?.date || new Date(x.createdAt).toLocaleDateString(locale())}{t?.venue ? ` · ${t.venue}` : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>{_t('delete')}</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}