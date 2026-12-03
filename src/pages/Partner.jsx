import { useEffect, useState } from 'react'
import { closedSlots, setBookingStatus, setClosed, useAccount, watchVenueBookings } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, STATUS, bookingCode, hourLabel, liveStatus, monthRecap, venueToday } from '../lib/booking.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'

const statusText = (s) => (s === 'expired' ? 'Expired (not confirmed in time)' : STATUS[s])

/** Partner panel: the venue admin confirms bookings after payment, closes court hours and sees the monthly recap. */
export default function Partner() {
  const me = useAccount()
  const uid = me.user?.uid
  const venues = useVenues().filter((v) => uid && (v.admins.includes(uid) || me.admin))
  const [pick, setPick] = useState('')
  const venue = venues.find((v) => v.id === pick) || venues[0]
  if (!uid) return <div className="panel"><a href="#/account"><b>Log in</b></a> with the account of the venue admin.</div>
  if (!venue) return <div className="panel"><h2>Partner panel</h2><p className="muted">This account is not the admin of a partner venue. Ask Viborix to add you.</p></div>
  return (
    <div className="ranked">
      <section className="mode-hero team-hero">
        <h1>Partner panel</h1>
        <p>Captains book Startomic matches here and pay you directly (WhatsApp, transfer or at the desk). Match the <b>booking code</b> with
          the payment, then press <b>Confirm</b>. Unconfirmed bookings lapse after 12 hours, at the latest 3 hours before the start.</p>
      </section>
      {venues.length > 1 && (
        <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={() => setPick(v.id)}>{v.name}</button>)}</div>
      )}
      <Bookings key={venue.id} venue={venue} />
      <Closed key={`c${venue.id}`} venue={venue} />
    </div>
  )
}

function Bookings({ venue }) {
  const [month, setMonth] = useState(venueToday(venue.tz).slice(0, 7))
  const [list, setList] = useState(null)
  const [teams] = useShared('teams', [])
  const [accounts] = useShared('players', [])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const [reject, setReject] = useState(null)
  useEffect(() => {
    let off = () => {}
    let live = true
    watchVenueBookings(venue.id, month, setList).then((u) => { if (live) off = u; else u() })
    return () => { live = false; off() }
  }, [venue.id, month])
  const team = (id) => teams.find((t) => t.id === id)?.name || 'team'
  const person = (id) => accounts.find((a) => a.id === id)?.name || '?'
  const act = (b, status, reason = '') => async () => {
    if (status === 'cancelled' && !window.confirm('Cancel this confirmed booking? Settle any refund with the captain yourself.')) return
    setErr(''); setBusy(b.id)
    try { await setBookingStatus(b, status, reason); setReject(null) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  const now = Date.now()
  const open = (list || []).filter((b) => liveStatus(b, now) === 'pending')
  const rest = (list || []).filter((b) => liveStatus(b, now) !== 'pending')
  const recap = monthRecap(list || [])
  const row = (b) => {
    const f = FORMATS[b.format]
    const s = liveStatus(b, now)
    return (
      <div key={b.id} className="t-item booking">
        <b>{bookingCode(b.id)}</b>
        <span>{b.date} {hourLabel(b.hour)}-{hourLabel(b.hour + b.hours)} · {f?.label} · court {b.courts.join(', ')}</span>
        <span className="muted">{team(b.team)} (captain {person(b.captain)}){b.opponent ? ` vs ${team(b.opponent)}` : ''}</span>
        <span className={`tag status-${s}`}>{statusText(s)}{b.reason ? `: ${b.reason}` : ''}</span>
        <span className="row">
          {s === 'pending' && <button className="primary" disabled={!!busy} onClick={act(b, 'confirmed')}>Confirm (paid)</button>}
          {s === 'pending' && reject?.id !== b.id && <button disabled={!!busy} onClick={() => setReject({ id: b.id, text: '' })}>Reject</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'done')}>Played</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'noshow')}>No-show</button>}
          {s === 'confirmed' && <button className="link danger" disabled={!!busy} onClick={act(b, 'cancelled')}>Cancel</button>}
          {s === 'done' && <button className="link" disabled={!!busy} onClick={act(b, 'noshow')}>mark no-show</button>}
          {s === 'noshow' && <button className="link" disabled={!!busy} onClick={act(b, 'done')}>mark played</button>}
        </span>
        {reject?.id === b.id && (
          <span className="row">
            <input value={reject.text} maxLength={200} placeholder="Reason, e.g. not paid, court closed" onChange={(e) => setReject({ ...reject, text: e.target.value })} />
            <button className="danger" disabled={!!busy} onClick={act(b, 'rejected', reject.text)}>Reject booking</button>
            <button className="link" onClick={() => setReject(null)}>Back</button>
          </span>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="panel">
        <h2>Waiting for confirmation ({open.length})</h2>
        {list === null && <p className="muted">Loading…</p>}
        {list && !open.length && <p className="muted">Nothing to confirm in {month}.</p>}
        {open.map(row)}
        {err && <div className="error">{err}</div>}
      </div>
      <div className="panel">
        <div className="row"><h2>Bookings</h2><label className="narrow">Month<input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label></div>
        {list && !rest.length && <p className="muted">No other bookings in {month}.</p>}
        {rest.map(row)}
      </div>
      <div className="panel">
        <h2>Monthly recap {month}</h2>
        <table className="standings">
          <thead><tr><th>Format</th><th>Matches played</th><th>Players</th><th>Court hours</th></tr></thead>
          <tbody>
            {FORMAT_IDS.map((k) => <tr key={k}><td>{FORMATS[k].label}</td><td>{recap.rows[k].matches}</td><td>{recap.rows[k].players}</td><td>{recap.rows[k].courtHours}</td></tr>)}
            <tr><td><b>Total</b></td><td><b>{recap.total.matches}</b></td><td><b>{recap.total.players}</b></td><td><b>{recap.total.courtHours}</b></td></tr>
          </tbody>
        </table>
        <p className="muted">Only bookings marked as played count. Weeks, unique players, the fee and CSV export: <a href="#/metrics">Pilot metrics</a>.</p>
      </div>
    </>
  )
}

/** Close court hours (event, maintenance): a closed hour cannot be booked. */
function Closed({ venue }) {
  const [date, setDate] = useState(venueToday(venue.tz))
  const [closed, setClosedSet] = useState(null)
  const [err, setErr] = useState('')
  const load = () => closedSlots(venue.id, date).then(setClosedSet, (e) => setErr(e.message))
  useEffect(() => { setClosedSet(null); load() }, [venue.id, date])
  const toggle = (hour, court) => async () => {
    setErr('')
    try { await setClosed(venue.id, date, hour, court, !closed.has(`${hour}_${court}`)); await load() } catch (e) { setErr(e.message) }
  }
  const hours = Array.from({ length: venue.close - venue.open }, (_, i) => venue.open + i)
  return (
    <details className="panel"><summary><b>Close court hours</b></summary>
      <p className="muted">Tap an hour to close it (event, maintenance, own customers). Booked hours cannot be closed here.</p>
      <label className="narrow">Date<input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      {closed && (
        <table className="standings slots">
          <thead><tr><th>Hour</th>{Array.from({ length: venue.courts }, (_, c) => <th key={c}>Court {c + 1}</th>)}</tr></thead>
          <tbody>{hours.map((h) => (
            <tr key={h}><td>{hourLabel(h)}</td>{Array.from({ length: venue.courts }, (_, c) => (
              <td key={c}><button className={`link ${closed.has(`${h}_${c + 1}`) ? 'danger' : ''}`} onClick={toggle(h, c + 1)}>{closed.has(`${h}_${c + 1}`) ? 'closed' : 'open'}</button></td>
            ))}</tr>
          ))}</tbody>
        </table>
      )}
      {err && <div className="error">{err}</div>}
    </details>
  )
}
