import { useEffect, useState } from 'react'
import { loadVenueBookings, useAccount } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, bookingCode, venueToday } from '../lib/booking.js'
import { FEE_PER_PLAYER, matchesCsv, monthlyCsv, monthsBetween, pilotMetrics } from '../lib/metrics.js'
import { shareImage } from '../lib/native.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import { DataTable } from '../components/ui.jsx'

/** The pilot at the first partner venue; the contract exit clause looks at months under this many played matches. */
export const PILOT = { from: '2027-02', to: '2027-03' }
export const MONTH_TARGET = 20

const rp = (n) => `Rp${n.toLocaleString('id-ID')}`
const shiftMonth = (month, by) => {
  const [y, m] = month.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + by, 1))
  return d.toISOString().slice(0, 7)
}

/** Pilot metrics for the Viborix administrator (every venue) and venue admins (their own venue), with CSV export. */
export default function Metrics() {
  const me = useAccount()
  const uid = me.user?.uid
  const venues = useVenues().filter((v) => uid && (me.admin || v.admins.includes(uid)))
  const [pick, setPick] = useState('')
  const venue = venues.find((v) => v.id === pick) || venues[0]
  if (!uid) return <div className="panel"><a href="#/account"><b>Log in</b></a> with a Viborix administrator or venue admin account.</div>
  if (!venue) return <div className="panel"><h2>Pilot metrics</h2><p className="muted">Only for Viborix administrators and admins of a partner venue.</p></div>
  return (
    <div className="ranked">
      <section className="mode-hero team-hero">
        <h1>Pilot metrics</h1>
        <p>Ranked Team at <b>{venue.name}</b>: matches per week, unique players, players who come back, formats and the monthly fee
          ({rp(FEE_PER_PLAYER)} per player, both teams count).</p>
      </section>
      {venues.length > 1 && (
        <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={() => setPick(v.id)}>{v.name}</button>)}</div>
      )}
      <Dashboard key={venue.id} venue={venue} />
    </div>
  )
}

export function Dashboard({ venue }) {
  const now = venueToday(venue.tz).slice(0, 7)
  const [range, setRange] = useState(() => (now >= PILOT.from && now <= shiftMonth(PILOT.to, 1) ? PILOT : { from: shiftMonth(now, -2), to: now }))
  const [bookings, setBookings] = useState(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [history] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  const months = monthsBetween(range.from, range.to)
  const load = () => {
    setErr(''); setBookings(null)
    loadVenueBookings(venue.id, months).then(setBookings, (e) => { setErr(e.message); setBookings([]) })
  }
  useEffect(load, [venue.id, range.from, range.to])   // eslint-disable-line react-hooks/exhaustive-deps
  const m = pilotMetrics({ bookings: bookings || [], matches: history, venueName: venue.name, months })
  const team = (id) => teams.find((t) => t.id === id)?.name || 'team'
  const top = Math.max(1, ...m.weeks.map((w) => w.matches))
  const slug = `${venue.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${range.from}_${range.to}`
  const save = (text, name) => async () => {
    const r = await shareImage(new Blob([text], { type: 'text/csv;charset=utf-8' }), name, 'Viborix pilot metrics', 'save')
    setMsg(r === 'cancelled' ? '' : `${name} ${r === 'saved' ? 'downloaded' : 'shared'}.`)
  }
  const setFrom = (v) => v && setRange({ from: v, to: v > range.to ? v : range.to })
  const setTo = (v) => v && setRange({ from: v < range.from ? v : range.from, to: v })
  return (
    <>
      <div className="panel">
        <div className="row">
          <label className="narrow">From<input type="month" value={range.from} onChange={(e) => setFrom(e.target.value)} /></label>
          <label className="narrow">To<input type="month" value={range.to} max={shiftMonth(range.from, 23)} onChange={(e) => setTo(e.target.value)} /></label>
          <button className="small" onClick={() => setRange(PILOT)}>Pilot {PILOT.from} – {PILOT.to}</button>
          <button className="small" onClick={load}>Refresh</button>
        </div>
        {bookings === null && <p className="muted">Loading…</p>}
        {err && <div className="error">{err}</div>}
        <div className="row team-stats">
          <div><b>{m.total.matches}</b><span>Matches played</span></div>
          <div><b>{m.total.uniquePlayers}</b><span>Unique players</span></div>
          <div><b>{rp(m.total.fee)}</b><span>Fee for the period</span></div>
        </div>
      </div>

      <div className="panel">
        <h2>Matches per week</h2>
        <div className="week-bars" role="img" aria-label="Played matches per week">
          {m.weeks.map((w) => (
            <div key={w.week} className="week-bar" title={`Week of ${w.week}: ${w.matches} match${w.matches === 1 ? '' : 'es'}`}>
              <span className="week-val">{w.matches || ''}</span>
              <span className="week-fill" style={{ height: `${Math.round((w.matches / top) * 120)}px` }} />
              <span className="week-day">{w.week.slice(8)}/{w.week.slice(5, 7)}</span>
            </div>
          ))}
        </div>
        <p className="muted">Weeks start on Monday. Only bookings marked <b>Played</b> in the Venue panel count.</p>
      </div>

      <div className="panel">
        <h2>Per month</h2>
        <DataTable label="Per month">
          <table className="standings">
            <thead><tr><th>Month</th><th>Matches</th>{m.formats.map((k) => <th key={k}>{FORMATS[k].label.replace(/^\S+ /, '')}</th>)}
              <th>Players billed</th><th>Fee</th><th>Unique players</th><th>2+ matches</th></tr></thead>
            <tbody>
              {m.rows.map((r) => (
                <tr key={r.month}>
                  <td>{r.month}</td>
                  <td className={r.month < now && r.matches < MONTH_TARGET ? 'warn' : ''}>{r.matches}</td>
                  {m.formats.map((k) => <td key={k}>{r.byFormat[k]}</td>)}
                  <td>{r.players}</td><td>{rp(r.fee)}</td><td>{r.uniquePlayers}</td><td>{r.returning}</td>
                </tr>
              ))}
              <tr><td><b>Total</b></td><td><b>{m.total.matches}</b></td>{m.formats.map((k) => <td key={k}><b>{m.total.byFormat[k]}</b></td>)}
                <td><b>{m.total.players}</b></td><td><b>{rp(m.total.fee)}</b></td><td><b>{m.total.uniquePlayers}</b></td><td></td></tr>
            </tbody>
          </table>
        </DataTable>
        <p className="muted">Fee = players of both teams × {rp(FEE_PER_PLAYER)} for every played booking; invoice the venue once a month.
          Target: at least {MONTH_TARGET} matches a month (a finished month below it is marked). Unique players and players with 2+
          matches come from team matches recorded at “{venue.name}” ({m.total.teamMatches} in this period).</p>
        <div className="row">
          <button className="primary" disabled={!bookings} onClick={save(monthlyCsv(m, venue.name), `viborix-fee-${slug}.csv`)}>Export monthly CSV</button>
          <button disabled={!bookings} onClick={save(matchesCsv(m, venue.name, team, bookingCode), `viborix-matches-${slug}.csv`)}>Export match list CSV</button>
        </div>
        {msg && <div className="hint">{msg}</div>}
      </div>
    </>
  )
}
