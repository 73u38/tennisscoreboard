import { useEffect, useState } from 'react'
import { closedSlots, loadVenueBookings, scoreAsVenue, sync, setBookingStatus, setClosed, useAccount, watchVenueBookings } from '../lib/cloud.js'
import { FORMATS, STATUS, bookingCode, courtList, courtName, hourLabel, liveStatus, monthRecap, safeLink, venueToday } from '../lib/booking.js'
import { venueMatches } from '../lib/challenge.js'
import { monthsBetween } from '../lib/metrics.js'
import { readLocal, useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import { Dashboard } from './Metrics.jsx'
import CourtNames from '../components/CourtNames.jsx'
import MoveCourt from '../components/MoveCourt.jsx'
import { PosterAdmin } from '../components/MatchPosters.jsx'
import VenueRequest from '../components/VenueRequest.jsx'
import { ask } from '../lib/dialog.js'
import { DataTable, PageState, Tabs } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

const statusText = (s) => (s === 'expired' ? _t('Expired (not confirmed in time)') : STATUS[s])
const TZ = { 7: 'WIB', 8: 'WITA', 9: 'WIT' }
export const VENUE_TABS = [['bookings', _t('Bookings')], ['scores', _t('Scores')], ['posters', _t('Posters')], ['schedule', _t('Court hours')], ['metrics', _t('Metrics & invoice')], ['venue', _t('Venue')]]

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
  if (!uid) return <div className="panel"><a href="#/account"><b>{_t('Log in')}</b></a> {_t('with the account of the venue admin, or to register your venue.')}</div>
  if (query.tab === 'register' || !venue) {
    return (
      <div className="ranked">
        <section className="mode-hero team-hero"><h1>{_t('Venue panel')}</h1><p>{_t('For owners and staff of padel venues.')}</p></section>
        {!venue && query.tab !== 'register' && <div className="hint">{_t('This account is not the admin of a partner venue yet. Register your venue below, or ask its admin to add you.')}</div>}
        <VenueRequest onDone={go} />
      </div>
    )
  }
  const mine = venue.admins.includes(uid)
  if (venue.pending) {
    return (
      <div className="ranked">
        <section className="mode-hero team-hero"><h1>{_t('Venue panel')}</h1><p><b>{venue.name}</b>{venue.city && ` · ${venue.city}`}</p></section>
        <div className="hint">{_t('⏳ Waiting for approval by Viborix. We check the details and contact you on WhatsApp (')}{venue.whatsapp}{_t('). After approval captains can book your courts and you confirm their bookings here.')}{me.admin && <> {_t('Approve it in the')} <a href="#/admin?tab=venues">{_t('Admin panel')}</a>.</>}</div>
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
        <h1>{_t('Venue panel')}</h1>
        <p><b>{venue.name}</b>{venue.city && ` · ${venue.city}`}{venue.exclusive && _t(' · exclusive venue in its city')}{!venue.active && _t(' · inactive')}</p>
      </section>
      {!mine && <div className="hint">{_t('You see this venue as Viborix administrator: read only. Only its venue admins confirm bookings and close court hours.')} <a href="#/admin?tab=venues">{_t('Admin panel')}</a></div>}
      {venues.length > 1 && (
        <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={open({ venue: v.id })}>{v.name}</button>)}</div>
      )}
      <Tabs label={_t('Venue panel')} wrap value={tab} onChange={(k) => open({ tab: k })()} items={VENUE_TABS} />
      {tab === 'bookings' && <Bookings key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'scores' && <Scores key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'posters' && <PosterAdmin key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'schedule' && <Closed key={venue.id} venue={venue} canAct={mine} />}
      {tab === 'metrics' && <Dashboard key={venue.id} venue={venue} />}
      {tab === 'venue' && <>
        <VenueInfo venue={venue} />
        {(mine || me.admin) && <CourtNames key={`${venue.id} ${(venue.courtNames || []).join('|')}`} venue={venue} />}
      </>}
      <p className="muted"><a href="#/partner?tab=register">{_t('+ Register another venue')}</a></p>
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
        <tr><td>{_t('City')}</td><td>{v.city || '–'}{v.exclusive && _t(' (exclusive: the only Ranked Team venues in this city)')}</td></tr>
        <tr><td>{_t('Address')}</td><td>{v.address || '–'}{safeLink(v.maps) && <> · <a href={safeLink(v.maps)} target="_blank" rel="noreferrer">{_t('Maps')}</a></>}</td></tr>
        <tr><td>{_t('Courts')}</td><td>{v.courts}{v.courtNames?.some(Boolean) && ` · ${Array.from({ length: v.courts }, (_, i) => courtName(v, i + 1)).join(', ')}`}</td></tr>
        <tr><td>{_t('Opening hours')}</td><td>{hourLabel(v.open)}-{hourLabel(v.close)} {TZ[v.tz] || ''}</td></tr>
        <tr><td>{_t('Formats')}</td><td>{v.formats.map((k) => FORMATS[k]?.label).filter(Boolean).join(', ')}</td></tr>
        <tr><td>{_t('Price note')}</td><td>{v.priceNote || '–'}</td></tr>
        <tr><td>{_t('WhatsApp')}</td><td>{v.whatsapp || '–'}</td></tr>
        <tr><td>{_t('Venue admins')}</td><td>{v.admins.map(name).join(', ') || '–'}</td></tr>
        <tr><td>{_t('Status')}</td><td>{v.pending ? _t('Waiting for approval by Viborix') : v.active ? _t('Active: captains can book') : _t('Inactive: not bookable')}</td></tr>
      </tbody></table>
      <p className="muted">{_t('To change these details or add a venue admin, contact the Viborix team.')}</p>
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
    if (status === 'cancelled' && !(await ask(_t('Cancel this confirmed booking? Settle any refund with the captain yourself.'), { danger: true, ok: _t('Yes, cancel'), cancel: _t('No') }))) return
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
        <span>{b.date} {hourLabel(b.hour)}-{hourLabel(b.hour + b.hours)} · {f?.label} · {courtList(venue, b.courts)}</span>
        <span className="muted">{team(b.team)} {_t('(booked by')} {person(b.captain)}){b.opponent ? ` vs ${team(b.opponent)}` : ''}</span>
        <span className={`tag status-${s}`}>{statusText(s)}{b.reason ? `: ${b.reason}` : ''}</span>
        {canAct && <span className="row">
          {s === 'pending' && <button className="primary" disabled={!!busy} onClick={act(b, 'confirmed')}>{_t('Confirm (paid)')}</button>}
          {s === 'pending' && reject?.id !== b.id && <button disabled={!!busy} onClick={() => setReject({ id: b.id, text: '' })}>{_t('Reject')}</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'done')}>{_t('Played')}</button>}
          {s === 'confirmed' && <button disabled={!!busy} onClick={act(b, 'noshow')}>{_t('No-show')}</button>}
          {s === 'confirmed' && <button className="link danger" disabled={!!busy} onClick={act(b, 'cancelled')}>{_t('Cancel')}</button>}
          {s === 'done' && <button className="link" disabled={!!busy} onClick={act(b, 'noshow')}>{_t('mark no-show')}</button>}
          {s === 'noshow' && <button className="link" disabled={!!busy} onClick={act(b, 'done')}>{_t('mark played')}</button>}
        </span>}
        {canAct && <MoveCourt venue={venue} booking={b} />}
        {reject?.id === b.id && (
          <span className="row">
            <input value={reject.text} maxLength={200} placeholder={_t('Reason, e.g. not paid, court closed')} onChange={(e) => setReject({ ...reject, text: e.target.value })} />
            <button className="danger" disabled={!!busy} onClick={act(b, 'rejected', reject.text)}>{_t('Reject booking')}</button>
            <button className="link" onClick={() => setReject(null)}>{_t('Back')}</button>
          </span>
        )}
      </div>
    )
  }
  return (
    <>
      <div className="panel">
        <h2>{_t('Waiting for confirmation (')}{open.length})</h2>
        {list === null && <p className="muted">{_t('Loading…')}</p>}
        {list && !open.length && <p className="muted">{_t('Nothing to confirm in')} {month}.</p>}
        {open.map(row)}
        {err && <div className="error">{err}</div>}
      </div>
      <div className="panel">
        <div className="row"><h2>{_t('Bookings')}</h2><label className="narrow">{_t('Month')}<input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /></label></div>
        {list && !rest.length && <p className="muted">{_t('No other bookings in')} {month}.</p>}
        {rest.map(row)}
      </div>
      <div className="panel">
        <h2>{_t('Monthly recap')} {month}</h2>
        <DataTable label={_t('Monthly recap')}><table className="standings">
          <thead><tr><th>{_t('Format')}</th><th>{_t('Matches played')}</th><th>{_t('Players')}</th><th>{_t('Court hours')}</th></tr></thead>
          <tbody>
            {Object.keys(recap.rows).map((k) => <tr key={k}><td>{FORMATS[k].label}</td><td>{recap.rows[k].matches}</td><td>{recap.rows[k].players}</td><td>{recap.rows[k].courtHours}</td></tr>)}
            <tr><td><b>{_t('Total')}</b></td><td><b>{recap.total.matches}</b></td><td><b>{recap.total.players}</b></td><td><b>{recap.total.courtHours}</b></td></tr>
          </tbody>
        </table></DataTable>
        <p className="muted">{_t('Only bookings marked as played count. Weeks, unique players, the fee and CSV export:')} <a href={`#/partner?venue=${venue.id}&tab=metrics`}>{_t('Metrics & invoice')}</a>.</p>
      </div>
    </>
  )
}

/** The team matches on this venue's courts: the venue admin opens one and enters its scores, without an invitation from
 *  the captains. The players confirm the scores; undisputed ones count after 24 hours. */
export function Scores({ venue, canAct = true }) {
  const [bookings, setBookings] = useState(null)
  const [challenges] = useShared('challenges', [])
  const [teams] = useShared('teams', [])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState('')
  const load = async () => {
    setErr('')
    const day = (plus) => new Date(Date.now() + plus * 86400000).toISOString().slice(0, 7)
    try {
      const [list] = await Promise.all([loadVenueBookings(venue.id, monthsBetween(day(-30), day(30))), sync()])
      setBookings(list)
    } catch (e) { setErr(e.message); setBookings((old) => old || []) }
  }
  useEffect(() => { load() }, [venue.id])   // eslint-disable-line react-hooks/exhaustive-deps
  const team = (id) => teams.find((t) => t.id === id)?.name || _t('team')
  const saved = (c) => (c?.match ? readLocal(`tournament:${c.match}`) : null)
  const finished = challenges.filter((c) => saved(c)?.finished).map((c) => c.match)
  const rows = venueMatches(bookings || [], challenges, { finished })
  const open = (c) => async () => {
    setErr(''); setBusy(c.id)
    try { window.location.hash = `/padel/${await scoreAsVenue(c)}` } catch (e) {
      setErr(/permission/i.test(e.message) ? _t('These scores cannot be opened. Check that the booking is confirmed and that you are an admin of this venue.') : e.message)
    } finally { setBusy('') }
  }
  const row = ({ booking: b, challenge: c, state }) => {
    const away = c?.b ? c.names[1] : b.opponent ? team(b.opponent) : '…'
    return (
      <div key={b.id} className="t-item booking">
        <b>{c ? c.names[0] : team(b.team)} {_t('vs')} {away}</b>
        <span>{b.date} {hourLabel(b.hour)}-{hourLabel(b.hour + b.hours)} · {FORMATS[b.format]?.label} · {courtList(venue, b.courts)}</span>
        {state === 'lineups' && <span className="muted">{_t('Waiting for both captains to lock and reveal the lineups')}</span>}
        {state === 'opponent' && <span className="muted">{_t('No accepted challenge for this booking yet')}</span>}
        {state === 'ready' && canAct && <span className="row"><button className="primary" disabled={!!busy} onClick={open(c)}>{busy === c.id ? _t('Opening…') : _t('Enter scores')}</button></span>}
        {canAct && state !== 'finished' && <MoveCourt venue={venue} booking={b} onMoved={load} />}
        {state === 'finished' && <span className="row"><a href={`#/padel/${c.match}`}>{_t('See the result')}</a></span>}
      </div>
    )
  }
  const group = (title, list, empty) => (list.length > 0 || empty) && (
    <div className="panel"><h2>{title}</h2>{list.length ? list.map(row) : <p className="muted">{empty}</p>}</div>
  )
  if (!bookings) return <PageState />
  return (
    <>
      <p className="muted">{_t('Enter the scores of the team matches on your courts. The players confirm the scores; levels change then, or after 24 hours when nobody disputes them.')} <button className="link" onClick={load}>{_t('Refresh')}</button></p>
      {err && <div className="error" role="alert">{err}</div>}
      {group(_t('Ready to score'), rows.filter((x) => x.state === 'ready'), _t('No match to score yet. A match appears here once both captains have revealed their lineups.'))}
      {group(_t('Waiting for the captains'), rows.filter((x) => ['lineups', 'opponent'].includes(x.state)))}
      {group(_t('Finished'), rows.filter((x) => x.state === 'finished'))}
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
    <div className="panel"><h2>{_t('Court hours')}</h2>
      <p className="muted">{_t('Tap an hour to close it (event, maintenance, own customers): a closed hour cannot be booked. Booked hours cannot be closed here.')}</p>
      <label className="narrow">{_t('Date')}<input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
      {closed && (
        <DataTable label={_t('Courts and hours')}><table className="standings slots">
          <thead><tr><th>{_t('Hour')}</th>{Array.from({ length: venue.courts }, (_, c) => <th key={c}>{courtName(venue, c + 1)}</th>)}</tr></thead>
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
