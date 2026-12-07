import { useEffect, useState } from 'react'
import { closedSlots, setBookingStatus, setClosed, useAccount, watchVenueBookings } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, STATUS, bookingCode, hourLabel, liveStatus, monthRecap, venueToday } from '../lib/booking.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import { Dashboard } from './Metrics.jsx'
import VenueRequest from '../components/VenueRequest.jsx'
import { ask } from '../lib/dialog.js'
import { DataTable, Tabs } from '../components/ui.jsx'

const statusText = (s) => (s === 'expired' ? 'Expired (not confirmed in time)' : STATUS[s])
const TZ = { 7: 'WIB', 8: 'WITA', 9: 'WIT' }
export const VENUE_TABS = [['bookings', 'Bookings'], ['schedule', 'Court hours'], ['metrics', 'Metrics & invoice'], ['venue', 'Venue']]

/** Venue panel (court admin): only the venues this account runs. Bookings, closed court hours, metrics and invoice, venue details.
 *  A Viborix administrator can look in as well (read only), from the Admin panel. */
export default function Partner({ query = {} }) {
  const me = useAccount()
  const uid = me.user?.uid
  const venues = useVenues().filter((v) => uid && (v.admins.includes(uid) || me.admin))
  const venue = venues.find((v) => v.id === query.venue) || venues.find((v) => v.admins.includes(uid)) || venues[0]
  const tab = VENUE_TABS.some(([k]) => k === query.tab) ? query.tab : 'bookings'
  const open = (patch) => () => { window.location.hash = `/partner?${new URLSearchParams({ venue: venue.id, tab, ...patch })}` }
  const go = (id) => { window.location.hash = id ? `/partner?venue=${id}` : '/partner' }
  if (!uid) return <div className="panel"><a href="#/account"><b>Log in</b></a> with the account of the venue admin, or to register your venue.</div>
  if (query.tab === 'register' || !venue) {
    return (
      <div className="ranked">
        <section className="mode-hero team-hero"><h1>Venue panel</h1><p>For owners and staff of padel venues.</p></section>
        {!venue && query.tab !== 'register' && <div className="hint">This account is not the admin of a partner venue yet. Register your venue below, or ask its admin to add you.</div>}
        <VenueRequest onDone={go} />
      </div>
    )
  }
  const mine = venue.admins.includes(uid)
  if (venue.pending) {
    return (
      <div className="ranked">
        <section className="mode-hero team-hero"><h1>Venue panel</h1><p><b>{venue.name}</b>{venue.city && ` · ${venue.city}`}</p></section>
        <div className="hint">⏳ Waiting for approval by Viborix. We check the details and contact you on WhatsApp ({venue.whatsapp}). After approval captains
          can book your courts and you confirm their bookings here.{me.admin && <> Approve it in the <a href="#/admin?tab=venues">Admin panel</a>.</>}</div>
        {venues.length > 1 && (
          <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={() => go(v.id)}>{v.name}</button>)}</div>
        )}
        {mine ? <VenueRequest key={venue.id} venue={venue} onDone={go} /> : <VenueInfo venue={venue} />}
      </div>
    )
  }
  return (
    <div className="ranked">
      <section className="mode-hero team-hero">
        <h1>Venue panel</h1>
        <p><b>{venue.name}</b>{venue.city && ` · ${venue.city}`}{venue.exclusive && ' · exclusive venue in its city'}{!venue.active && ' · inactive'}</p>
      </section>
      {!mine && <div className="hint">You see this venue as Viborix administrator: read only. Only its venue admins confirm bookings and close court hours. <a href="#/admin?tab=venues">Admin panel</a></div>}
      {venues.length > 1 && (
        <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={open({ venue: v.id })}>{v.name}</button>)}</div>
      )}
      <Tabs label="Venue panel" wrap value={tab} onChange={(k) => open({ tab: k })()} items={VENUE_TABS} />
      {tab === 'bookings' && <Bookings key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'schedule' && <Closed key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'metrics' && <Dashboard key={venue.id} venue={venue} />}
      {tab === 'venue' && <VenueInfo venue={venue} />}
      <p className="muted"><a href="#/partner?tab=register">+ Register another venue</a></p>
    </div>
  )
}

/** What players see of the venue; only Viborix changes it. */
function VenueInfo({ venue: v }) {
  const [accounts] = useShared('players', [])
  const name = (id) => accounts.find((a) => a.id === id)?.name || '?'
  return (
    <div className="panel">
      <h2>{v.name}</h2>
      <table className="standings info-table"><tbody>
        <tr><td>City</td><td>{v.city || '–'}{v.exclusive && ' (exclusive: the only Ranked Team venues in this city)'}</td></tr>
        <tr><td>Address</td><td>{v.address || '–'}{v.maps && <> · <a href={v.maps} target="_blank" rel="noreferrer">Maps</a></>}</td></tr>
        <tr><td>Courts</td><td>{v.courts}</td></tr>
        <tr><td>Opening hours</td><td>{hourLabel(v.open)}-{hourLabel(v.close)} {TZ[v.tz] || ''}</td></tr>
        <tr><td>Formats</td><td>{v.formats.map((k) => FORMATS[k]?.label).filter(Boolean).join(', ')}</td></tr>
        <tr><td>Price note</td><td>{v.priceNote || '–'}</td></tr>
        <tr><td>WhatsApp</td><td>{v.whatsapp || '–'}</td></tr>
        <tr><td>Venue admins</td><td>{v.admins.map(name).join(', ') || '–'}</td></tr>
        <tr><td>Status</td><td>{v.pending ? 'Waiting for approval by Viborix' : v.active ? 'Active: captains can book' : 'Inactive: not bookable'}</td></tr>
      </tbody></table>
      <p className="muted">To change these details or add a venue admin, contact the Viborix team.</p>
    </div>
  )
}

export function Bookings({ venue, canAct = true }) {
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
    if (status === 'cancelled' && !(await ask('Cancel this confirmed booking? Settle any refund with the captain yourself.', { danger: true, ok: 'Yes, cancel', cancel: 'No' }))) return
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
        {canAct && <span className="row">
          {s === 'pending' && <button className="primary" disabled={!!busy} onClick={act(b, 'confirmed')}>Confirm (paid)</button>}
          {s === 'pending' && reject?.id !== b.id && <button disabled={!!busy} onClick={() => setReject({ id: b.id, text: '' })}>Reject</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'done')}>Played</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'noshow')}>No-show</button>}
          {s === 'confirmed' && <button className="link danger" disabled={!!busy} onClick={act(b, 'cancelled')}>Cancel</button>}
          {s === 'done' && <button className="link" disabled={!!busy} onClick={act(b, 'noshow')}>mark no-show</button>}
          {s === 'noshow' && <button className="link" disabled={!!busy} onClick={act(b, 'done')}>mark played</button>}
        </span>}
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
        <DataTable label="Monthly recap"><table className="standings">
          <thead><tr><th>Format</th><th>Matches played</th><th>Players</th><th>Court hours</th></tr></thead>
          <tbody>
            {Object.keys(recap.rows).map((k) => <tr key={k}><td>{FORMATS[k].label}</td><td>{recap.rows[k].matches}</td><td>{recap.rows[k].players}</td><td>{recap.rows[k].courtHours}</td></tr>)}
            <tr><td><b>Total</b></td><td><b>{recap.total.matches}</b></td><td><b>{recap.total.players}</b></td><td><b>{recap.total.courtHours}</b></td></tr>
          </tbody>
        </table></DataTable>
        <p className="muted">Only bookings marked as played count. Weeks, unique players, the fee and CSV export: <a href={`#/partner?venue=${venue.id}&tab=metrics`}>Metrics &amp; invoice</a>.</p>
      </div>
    </>
  )
}

/** Close court hours (event, maintenance): a closed hour cannot be booked. */
export function Closed({ venue, canAct = true }) {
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
    <div className="panel"><h2>Court hours</h2>
      <p className="muted">Tap an hour to close it (event, maintenance, own customers): a closed hour cannot be booked. Booked hours cannot be closed here.</p>
      <label className="narrow">Date<input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      {closed && (
        <DataTable label="Courts and hours"><table className="standings slots">
          <thead><tr><th>Hour</th>{Array.from({ length: venue.courts }, (_, c) => <th key={c}>Court {c + 1}</th>)}</tr></thead>
          <tbody>{hours.map((h) => (
            <tr key={h}><td>{hourLabel(h)}</td>{Array.from({ length: venue.courts }, (_, c) => (
              <td key={c}><button className={`link ${closed.has(`${h}_${c + 1}`) ? 'danger' : ''}`} disabled={!canAct} onClick={toggle(h, c + 1)}>{closed.has(`${h}_${c + 1}`) ? 'closed' : 'open'}</button></td>
            ))}</tr>
          ))}</tbody>
        </table></DataTable>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
