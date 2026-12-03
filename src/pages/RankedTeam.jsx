import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { createBooking, isMine, leaveTeam, queueTournament, saveTeam, setBookingStatus, takenSlots, useAccount, watchTeamBookings } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, STATUS, bookingCode, freeStarts, hourLabel, liveStatus, newBooking, venueToday, whatsappLink } from '../lib/booking.js'
import { useVenues } from '../lib/venues.js'
import { TEAM_MAX, TEAM_MIN, computeRatings, computeTeamRatings } from '../lib/rating.js'
import { newTeamMatch, teamStatus } from '../lib/team.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'

const lvl = (r) => (r ? r.rating.toFixed(2) : '–')

/** Ranked Team: teams of up to 10 accounts play N vs N (3 … 10) with the official FIP rules; team rating and player ratings. */
export default function RankedTeam() {
  const [list, setList] = useShared('tournaments', [])
  const [accounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  const me = useAccount()
  const uid = me.user?.uid
  const pool = accounts.filter((a) => !a.deleted && a.online)
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
  const ratings = computeRatings(accounts, history)
  const teamRatings = computeTeamRatings(teams, history)
  const live = teams.filter((t) => !t.deleted)
  const mine = live.find((t) => t.members.includes(uid))
  const table = live.map((t) => teamRatings[t.id]).filter(Boolean).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
  const matches = list.filter((x) => x.kind === 'team')
  const venues = useVenues(!!uid)
  const [bookings, setBookings] = useState([])
  useEffect(() => {
    if (!mine?.id) { setBookings([]); return undefined }
    let off = () => {}
    let alive = true
    watchTeamBookings(mine.id, setBookings).then((u) => { if (alive) off = u; else u() }, () => {})
    return () => { alive = false; off() }
  }, [mine?.id])
  const remove = (id) => {
    if (!window.confirm('Delete this team match?')) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  return (
    <div className="ranked">
      <section className="mode-hero team-hero">
        <h1>Ranked Team · Startomic</h1>
        <p>Teams of up to {TEAM_MAX} players play <b>{TEAM_MIN} to {TEAM_MAX} vs the same number</b>. The pairs (1-2, 2-3 … last-1) play one
          official FIP set against the pair with the same numbers: <b>race to 6, 7-5, tiebreak at 6-6, Star Point</b>, and a second round
          repeats it. Every player plays 4 sets. <b>The team with the most games wins</b> (then the most sets, then a super tie-break to 10).
          Every set changes the players’ levels by half a ranked match; the result changes the team rating.</p>
        <p><b>Played only at partner courts:</b> the home captain books a court here, pays the venue directly, and the match can start
          once the venue has confirmed the booking.</p>
      </section>
      {!me.user && <div className="hint"><a href="#/account"><b>Log in</b></a> to create a team and play team matches. Every player needs their own Viborix account.</div>}
      {me.user && (mine ? <MyTeam team={mine} uid={uid} pool={pool} teams={live} byId={byId} ratings={ratings} tr={teamRatings[mine.id]} />
        : <NewTeam uid={uid} pool={pool} teams={live} ratings={ratings} />)}
      {me.user && mine && mine.owner === uid && <BookCourt mine={mine} teams={live} venues={venues} />}
      {me.user && mine && <TeamBookings bookings={bookings} mine={mine} teams={teams} venues={venues} uid={uid} />}
      {me.user && mine && mine.owner === uid && (
        <NewMatch mine={mine} teams={live} byId={byId} ratings={ratings} uid={uid} venues={venues}
          bookings={bookings.filter((b) => b.status === 'confirmed' && b.team === mine.id)}
          onCreate={(t) => {
            writeLocal(`tournament:${t.id}`, t)
            setList([{ id: t.id, name: t.name, format: t.format, kind: 'team', players: t.players.length, createdAt: t.createdAt, owner: t.owner }, ...list])
            queueTournament(t)
            go(`/padel/${t.id}`)
          }} />
      )}
      <div className="panel">
        <h2>Team ranking</h2>
        {!table.length && <p className="muted">No teams yet.</p>}
        {table.length > 0 && (
          <table className="standings">
            <thead><tr><th>#</th><th>Team</th><th>Team rating</th><th>Played</th><th>W</th><th>L</th><th>Players</th></tr></thead>
            <tbody>
              {table.map((r, i) => {
                const t = live.find((x) => x.id === r.id)
                return (
                  <tr key={r.id} className={t.members.includes(uid) ? 'me' : ''}>
                    <td>{i + 1}</td><td><b>{r.name}</b></td><td>{r.rating.toFixed(2)}</td><td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                    <td>{t.members.length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="muted">The team rating starts at the average level of the roster when the team is created and then only moves with
          team results: K × (result − chance to win), K 0.40 in the first team match down to 0.15 after five.</p>
      </div>
      <div className="panel">
        <h2>Team matches</h2>
        {!matches.length && <p className="muted">None yet.</p>}
        {matches.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          const s = t?.team ? teamStatus(t) : null
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{s ? `${t.team.n} vs ${t.team.n} · games ${s.games.join('-')} · ${s.played}/${s.total} sets` : ''}
                {t?.date ? ` · ${t.date}` : ''}{t?.venue ? ` · ${t.venue}` : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>delete</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Names of accounts that are not in another team (one account plays for one team). */
function free(pool, teams, except = null) {
  const taken = new Set(teams.filter((t) => t.id !== except).flatMap((t) => t.members))
  return pool.filter((a) => !taken.has(a.id))
}

function Roster({ names, setNames, options, ratings, captain }) {
  const set = (i, v) => { const x = [...names]; x[i] = v; setNames(x) }
  return (
    <div className="roster">
      <label>Captain<input value={captain} disabled /></label>
      {names.map((n, i) => {
        const a = options.find((o) => o.name.toLowerCase() === n.trim().toLowerCase())
        return (
          <label key={i}>Player {i + 2}{a && <span className="muted"> · level {lvl(ratings[a.id])}</span>}
            <input list="team-accounts" value={n} placeholder="Viborix account" onChange={(e) => set(i, e.target.value)} />
          </label>
        )
      })}
      {names.length < TEAM_MAX - 1 && <button className="link" onClick={() => setNames([...names, ''])}>+ player</button>}
      <datalist id="team-accounts">{options.filter((o) => !names.includes(o.name)).map((o) => <option key={o.id} value={o.name} />)}</datalist>
    </div>
  )
}

function useRoster(pool, teams, uid, except, initial) {
  const options = free(pool, teams, except).filter((a) => a.id !== uid)
  const [names, setNames] = useState(initial)
  const resolve = () => {
    const filled = names.map((x) => x.trim()).filter(Boolean)
    const missing = filled.filter((x) => !options.some((o) => o.name.toLowerCase() === x.toLowerCase()))
    if (missing.length) throw new Error(`Not available: ${missing.join(', ')} (no account, or already in another team)`)
    const ids = filled.map((x) => options.find((o) => o.name.toLowerCase() === x.toLowerCase()).id)
    if (new Set(ids).size !== ids.length) throw new Error('Every player only once')
    return [uid, ...ids]
  }
  return { options, names, setNames, resolve }
}

function NewTeam({ uid, pool, teams, ratings }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const r = useRoster(pool, teams, uid, null, ['', ''])
  const me = pool.find((a) => a.id === uid)
  const create = async () => {
    setErr(''); setBusy(true)
    try {
      const members = r.resolve()
      const start = members.reduce((s, id) => s + (ratings[id]?.rating ?? 3), 0) / members.length
      await saveTeam({ name, members, start })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>Create your team</h2>
      <p className="muted">You are the captain. Add up to {TEAM_MAX - 1} more players with their own Viborix account; an account plays for one team only.</p>
      <label>Team name<input value={name} maxLength={30} placeholder="e.g. Startomic" onChange={(e) => setName(e.target.value)} /></label>
      <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={me?.name || 'You'} />
      {err && <div className="error">{err}</div>}
      <button className="primary" disabled={busy} onClick={create}>Create team</button>
    </div>
  )
}

function MyTeam({ team, uid, pool, teams, byId, ratings, tr }) {
  const captain = team.owner === uid
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(team.name)
  const r = useRoster(pool, teams, uid, team.id, team.members.filter((x) => x !== uid).map((x) => byId[x]?.name || ''))
  const save = async () => {
    setErr(''); setBusy(true)
    try { await saveTeam({ id: team.id, name, members: r.resolve() }); setEdit(false) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const leave = async () => {
    if (!window.confirm(captain ? `Delete the team ${team.name}? Its matches and ratings stay.` : `Leave ${team.name}?`)) return
    setErr(''); setBusy(true)
    try { await leaveTeam(team) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{team.name}</h2>
      <div className="row team-stats">
        <div><b>{tr ? tr.rating.toFixed(2) : team.start.toFixed(2)}</b><span>Team rating</span></div>
        <div><b>{tr?.played || 0}</b><span>Played</span></div>
        <div><b>{tr?.won || 0}</b><span>Won</span></div>
        <div><b>{team.members.length}/{TEAM_MAX}</b><span>Players</span></div>
      </div>
      {!edit && (
        <ul className="plain">
          {team.members.map((id) => (
            <li key={id}><a href={`#/players/${id}`}>{byId[id]?.name || '?'}</a> <span className="muted">level {lvl(ratings[id])}{id === team.owner ? ' · captain' : ''}</span></li>
          ))}
        </ul>
      )}
      {edit && (
        <>
          <label>Team name<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
          <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={byId[uid]?.name || 'You'} />
        </>
      )}
      {err && <div className="error">{err}</div>}
      <div className="row">
        {captain && !edit && <button onClick={() => setEdit(true)}>✎ Edit team</button>}
        {captain && edit && <button className="primary" disabled={busy} onClick={save}>Save team</button>}
        {captain && edit && <button className="link" onClick={() => setEdit(false)}>Cancel</button>}
        <button className="link danger" disabled={busy} onClick={leave}>{captain ? 'Delete team' : 'Leave team'}</button>
      </div>
    </div>
  )
}

function NewMatch({ mine, teams, byId, ratings, uid, venues, bookings, onCreate }) {
  const others = teams.filter((t) => t.id !== mine.id)
  const [f, setF] = useState({ booking: bookings[0]?.id || '', opp: bookings[0]?.opponent || others[0]?.id || '', a: [], b: [] })
  const [err, setErr] = useState('')
  const bk = bookings.find((b) => b.id === f.booking) || bookings[0]
  const venue = bk && venues.find((v) => v.id === bk.venue)
  const opp = others.find((t) => t.id === (bk?.opponent || f.opp))
  const size = bk ? FORMATS[bk.format].size : TEAM_MIN
  const max = Math.min(mine.members.length, opp?.members.length || 0)
  const n = size
  const pick = (side, i, v) => { const x = [...f[side]]; x[i] = v; setF({ ...f, [side]: x }) }
  const create = () => {
    try {
      if (!bk) throw new Error('Choose a confirmed booking at a partner court')
      if (!opp) throw new Error('Choose the opposing team')
      if (n < TEAM_MIN) throw new Error(`${FORMATS[bk.format].label} cannot be played as a team match yet`)
      if (max < n) throw new Error(`Both teams need at least ${n} players`)
      const ids = (side) => Array.from({ length: n }, (_, i) => f[side][i] || '')
      const [la, lb] = [ids('a'), ids('b')]
      if ([...la, ...lb].some((x) => !x)) throw new Error('Choose a player for every place')
      const name = (id) => byId[id]?.name || id
      const profiles = Object.fromEntries([...la, ...lb].map((id) => [name(id), id]))
      const t = newTeamMatch({ teamA: mine, teamB: opp, lineupA: la.map(name), lineupB: lb.map(name), profiles,
        venue: venue?.name || '', date: bk.date, time: hourLabel(bk.hour) })
      t.owner = uid
      t.booking = bk.id
      onCreate(t)
    } catch (e) { setErr(e.message) }
  }
  const lineup = (team, side) => (
    <div className="versus-team">
      <b>{team.name}</b>
      {Array.from({ length: n }, (_, i) => (
        <label key={i}>{side === 'a' ? 'A' : 'B'}{i + 1}
          <select value={f[side][i] || ''} onChange={(e) => pick(side, i, e.target.value)}>
            <option value="">–</option>
            {team.members.filter((id) => id === f[side][i] || !f[side].slice(0, n).includes(id))
              .map((id) => <option key={id} value={id}>{byId[id]?.name || '?'} · {lvl(ratings[id])}</option>)}
          </select>
        </label>
      ))}
    </div>
  )
  return (
    <div className="panel">
      <h2>New team match</h2>
      {!bookings.length ? <p className="muted">A Startomic match starts from a <b>confirmed booking</b> at a partner court. Book a court above;
        once the venue has confirmed it, it shows up here.</p> : !others.length ? <p className="muted">There is no other team yet. Ask another captain to create one.</p> : (
        <>
          <div className="row">
            <label>Booking<select value={f.booking} onChange={(e) => { const b = bookings.find((x) => x.id === e.target.value); setF({ ...f, booking: e.target.value, opp: b?.opponent || f.opp, a: [], b: [] }) }}>
              {bookings.map((b) => <option key={b.id} value={b.id}>{bookingCode(b.id)} · {FORMATS[b.format].label} · {b.date} {hourLabel(b.hour)} · {venues.find((v) => v.id === b.venue)?.name || ''}</option>)}</select></label>
            <label>Opponent<select value={opp?.id || ''} disabled={!!bk?.opponent} onChange={(e) => setF({ ...f, opp: e.target.value, b: [] })}>
              {others.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.members.length} players)</option>)}</select></label>
          </div>
          {n < TEAM_MIN ? <div className="hint">{FORMATS[bk.format].label} cannot be played as a team match yet.</div>
            : max < n ? <div className="hint">Both teams need at least {n} players for {FORMATS[bk.format].label}.</div> : (
              <div className="versus">{lineup(mine, 'a')}<div className="versus-vs">VS</div>{opp && lineup(opp, 'b')}</div>
            )}
          <p className="muted">{n >= TEAM_MIN && `${n} vs ${n}: ${2 * n} sets. `}Pairs: 1-2, 2-3 … {n}-1 against the pair
            with the same numbers. Each player confirms the score of his sets before the levels change.</p>
          {err && <div className="error">{err}</div>}
          <button className="primary" onClick={create}>Create team match</button>
        </>
      )}
    </div>
  )
}

/** The home captain books a partner court: the format decides courts and hours; payment goes to the venue outside the app. */
function BookCourt({ mine, teams, venues }) {
  const active = venues.filter((v) => v.active)
  const [f, setF] = useState({ format: 'trio', venue: '', date: '', opp: '' })
  const [free, setFree] = useState(null)
  const [hour, setHour] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [again, setAgain] = useState(0)
  const offered = active.filter((v) => v.formats.includes(f.format))
  const venue = offered.find((v) => v.id === f.venue) || offered[0]
  const date = f.date || (venue ? venueToday(venue.tz) : '')
  const fmt = FORMATS[f.format]
  useEffect(() => {
    setFree(null); setHour(null)
    if (!venue || !date) return undefined
    let alive = true
    takenSlots(venue.id, date).then((taken) => alive && setFree(freeStarts(venue, f.format, date, taken)), (e) => alive && setErr(e.message))
    return () => { alive = false }
  }, [venue?.id, date, f.format, again])
  const book = async () => {
    setErr(''); setBusy(true)
    try {
      const pick = free?.find((x) => x.hour === hour)
      if (!pick) throw new Error('Choose a start time')
      const b = newBooking({ venue, format: f.format, date, hour, courts: pick.courts, team: mine.id, captain: mine.owner, opponent: f.opp })
      const id = await createBooking(b)
      setDone({ ...b, id })
      setAgain((x) => x + 1)
    } catch (e) { setErr(e.message); setAgain((x) => x + 1) } finally { setBusy(false) }
  }
  if (!active.length) return <div className="panel"><h2>Book a partner court</h2><p className="muted">There are no partner courts yet.</p></div>
  return (
    <div className="panel">
      <h2>Book a partner court</h2>
      <div className="chips">
        {FORMAT_IDS.map((k) => (
          <button key={k} className={f.format === k ? 'active' : ''} onClick={() => setF({ ...f, format: k })}>
            {FORMATS[k].label} · {FORMATS[k].size} vs {FORMATS[k].size}</button>
        ))}
      </div>
      <p className="muted">{fmt.label}: <b>{fmt.courts} court{fmt.courts > 1 ? 's' : ''} for {fmt.hours} hours</b>.</p>
      {!offered.length ? <div className="hint">No partner court offers {fmt.label} yet.</div> : (
        <>
          <div className="row">
            <label>Court<select value={venue.id} onChange={(e) => setF({ ...f, venue: e.target.value })}>
              {offered.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? ` · ${v.city}` : ''}</option>)}</select></label>
            <label className="narrow">Date<input type="date" value={date} min={venueToday(venue.tz)} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            <label>Opponent<select value={f.opp} onChange={(e) => setF({ ...f, opp: e.target.value })}>
              <option value="">Decide later</option>
              {teams.filter((t) => t.id !== mine.id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
          </div>
          {(venue.address || venue.priceNote) && <p className="muted">{venue.address}{venue.maps && <> · <a href={venue.maps} target="_blank" rel="noreferrer">map</a></>}{venue.priceNote && <><br />{venue.priceNote}</>}</p>}
          {free === null ? <p className="muted">Looking for free courts…</p> : !free.length ? <div className="hint">No free time for {fmt.label} on {date}. Try another date.</div> : (
            <div className="chips">
              {free.map((x) => <button key={x.hour} className={hour === x.hour ? 'active' : ''} onClick={() => setHour(x.hour)}>{hourLabel(x.hour)}-{hourLabel(x.hour + fmt.hours)}</button>)}
            </div>
          )}
          {err && <div className="error">{err}</div>}
          <button className="primary" disabled={busy || hour === null} onClick={book}>Book {fmt.courts > 1 ? `${fmt.courts} courts` : 'the court'}</button>
          <p className="muted">You pay the venue directly. The venue confirms within 12 hours (at the latest 3 hours before the start), otherwise the booking lapses.</p>
        </>
      )}
      {done && (
        <div className="hint">
          Booked <b>{bookingCode(done.id)}</b>: {done.date} {hourLabel(done.hour)}-{hourLabel(done.hour + done.hours)}. Now send the code to the venue to pay.
          {' '}<a className="btn" href={whatsappLink(venue, done, mine.name)} target="_blank" rel="noreferrer">Pay via WhatsApp</a>
        </div>
      )}
    </div>
  )
}

/** Bookings of my team (home or as opponent). The captain can still cancel before the venue confirms. */
function TeamBookings({ bookings, mine, teams, venues, uid }) {
  const [err, setErr] = useState('')
  if (!bookings.length) return null
  const now = Date.now()
  const team = (id) => teams.find((t) => t.id === id)?.name || 'team'
  const cancel = (b) => async () => {
    if (!window.confirm(`Cancel booking ${bookingCode(b.id)}?`)) return
    setErr('')
    try { await setBookingStatus(b, 'cancelled') } catch (e) { setErr(e.message) }
  }
  return (
    <div className="panel">
      <h2>Court bookings</h2>
      {bookings.map((b) => {
        const v = venues.find((x) => x.id === b.venue)
        const s = liveStatus(b, now)
        const mineHome = b.team === mine.id
        return (
          <div key={b.id} className="t-item booking">
            <b>{bookingCode(b.id)}</b>
            <span>{FORMATS[b.format]?.label} · {b.date} {hourLabel(b.hour)}-{hourLabel(b.hour + b.hours)} · {v?.name || ''}</span>
            <span className="muted">{mineHome ? (b.opponent ? `vs ${team(b.opponent)}` : 'opponent not chosen') : `away at ${team(b.team)}`}</span>
            <span className={`tag status-${s}`}>{s === 'expired' ? 'Expired: the venue did not confirm in time' : STATUS[s]}{b.reason ? `: ${b.reason}` : ''}</span>
            {s === 'pending' && b.captain === uid && v && <a className="btn" href={whatsappLink(v, b, mine.name)} target="_blank" rel="noreferrer">Pay via WhatsApp</a>}
            {s === 'pending' && b.captain === uid && <button className="link danger" onClick={cancel(b)}>cancel</button>}
          </div>
        )
      })}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
