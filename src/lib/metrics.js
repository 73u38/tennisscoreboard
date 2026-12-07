// Startomic pilot metrics for a partner venue: matches per week, unique players, players who come back (2+ matches in a
// month), matches by format and the fee Viborix invoices the venue every month.
//
// Two sources, both already in the app:
//  - bookings marked "Played" by the venue admin (Venue panel): the official count, the basis of the invoice;
//  - team matches whose sets were uploaded (the Startomic monthly panel): who actually played, for unique players.

import { FORMATS, usedFormats } from './booking.js'

/** Rp per player per played match; both teams count (Duo 4 players = Rp10.000 … Sextet 12 = Rp30.000). */
export const FEE_PER_PLAYER = 2500

const DAY = 86400000
const iso = (ms) => new Date(ms).toISOString().slice(0, 10)

/** Monday of the week of a date 'YYYY-MM-DD'. */
export function weekOf(date) {
  const t = Date.parse(`${date}T00:00:00Z`)
  return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY)
}

/** Months 'YYYY-MM' from … to (inclusive, at most 24). */
export function monthsBetween(from, to) {
  const out = []
  let [y, m] = from.split('-').map(Number)
  while (out.length < 24) {
    const k = `${y}-${String(m).padStart(2, '0')}`
    if (k > to) break
    out.push(k)
    if (++m > 12) { m = 1; y++ }
  }
  return out
}

/** Players and fee of one played booking. */
export function bookingFee(b) {
  const f = FORMATS[b.format]
  const players = f ? 2 * f.size : 0
  return { players, fee: players * FEE_PER_PLAYER }
}

/**
 * Team matches (grouped sets from the match list) played at a venue, by month: who played how often.
 * matches: the synced match list; venueName: the court name the team match was created with.
 */
export function venuePlayers(matches, venueName) {
  const key = String(venueName || '').trim().toLowerCase()
  const groups = {}
  for (const m of matches) if (m.group && m.team && String(m.venue || '').trim().toLowerCase() === key) (groups[m.group] ||= []).push(m)
  const months = {}
  for (const list of Object.values(groups)) {
    const month = String(list[0].day || list.map((m) => m.date).sort()[0] || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(month)) continue
    const u = (months[month] ||= { teamMatches: 0, byPlayer: {} })
    u.teamMatches++
    for (const p of new Set(list.flatMap((m) => [...m.a, ...m.b]))) u.byPlayer[p] = (u.byPlayer[p] || 0) + 1
  }
  return months
}

/**
 * Everything the dashboard shows for one venue over a range of months.
 * bookings: bookings of the venue (any status, only "done" counts); matches: synced match list; months: ['YYYY-MM', …].
 */
export function pilotMetrics({ bookings, matches = [], venueName = '', months }) {
  const inRange = new Set(months)
  const played = bookings.filter((b) => b.status === 'done' && FORMATS[b.format] && inRange.has(b.month))
    .sort((a, b) => a.date.localeCompare(b.date) || a.hour - b.hour)
  const people = venuePlayers(matches, venueName)
  const formats = usedFormats(played)
  const zero = () => Object.fromEntries(formats.map((k) => [k, 0]))

  const rows = months.map((month) => {
    const list = played.filter((b) => b.month === month)
    const byFormat = zero()
    let players = 0
    for (const b of list) { byFormat[b.format]++; players += bookingFee(b).players }
    const p = people[month] || { teamMatches: 0, byPlayer: {} }
    const counts = Object.values(p.byPlayer)
    return { month, matches: list.length, byFormat, players, fee: players * FEE_PER_PLAYER, teamMatches: p.teamMatches,
      uniquePlayers: counts.length, returning: counts.filter((c) => c >= 2).length }
  })

  // every week that touches the range, also the empty ones
  const weeks = []
  if (months.length) {
    const first = Date.parse(`${weekOf(`${months[0]}-01`)}T00:00:00Z`)
    const [y, m] = months.at(-1).split('-').map(Number)
    const last = Date.UTC(y, m, 0)
    for (let t = first; t <= last; t += 7 * DAY) weeks.push({ week: iso(t), matches: 0 })
  }
  const byWeek = Object.fromEntries(weeks.map((w) => [w.week, w]))
  for (const b of played) { const w = byWeek[weekOf(b.date)]; if (w) w.matches++ }

  const all = new Set(months.flatMap((mo) => Object.keys(people[mo]?.byPlayer || {})))
  const byFormat = zero()
  for (const r of rows) for (const k of formats) byFormat[k] += r.byFormat[k]
  const total = { matches: played.length, byFormat, players: rows.reduce((s, r) => s + r.players, 0), fee: rows.reduce((s, r) => s + r.fee, 0),
    teamMatches: rows.reduce((s, r) => s + r.teamMatches, 0), uniquePlayers: all.size }
  return { rows, weeks, played, total, formats }
}

// ---------------------------------------------------------------- CSV
const cell = (v) => {
  const s = String(v ?? '')
  return /[",;\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s
}
/** CSV text (comma separated, UTF-8 with BOM so Excel shows names correctly). */
export const toCsv = (rows) => `\uFEFF${rows.map((r) => r.map(cell).join(',')).join('\r\n')}\r\n`

/** One row per month: the invoice summary. */
export function monthlyCsv(m, venueName) {
  const FORMAT_IDS = m.formats
  const head = ['Venue', 'Month', 'Matches played', ...FORMAT_IDS.map((k) => FORMATS[k].label), 'Players billed', 'Fee per player (Rp)',
    'Fee (Rp)', 'Team matches recorded', 'Unique players', 'Players with 2+ matches']
  const line = (r) => [venueName, r.month, r.matches, ...FORMAT_IDS.map((k) => r.byFormat[k]), r.players, FEE_PER_PLAYER, r.fee,
    r.teamMatches, r.uniquePlayers, r.returning ?? '']
  const t = m.total
  return toCsv([head, ...m.rows.map(line),
    [venueName, 'Total', t.matches, ...FORMAT_IDS.map((k) => t.byFormat[k]), t.players, FEE_PER_PLAYER, t.fee, t.teamMatches, t.uniquePlayers, '']])
}

/** One row per played booking: the detail behind the invoice. name(teamId) gives the team name. */
export function matchesCsv(m, venueName, name = (x) => x, code = (id) => id) {
  const head = ['Venue', 'Booking', 'Date', 'Week (Monday)', 'Start', 'Format', 'Courts', 'Home team', 'Opponent', 'Players', 'Fee (Rp)']
  return toCsv([head, ...m.played.map((b) => {
    const { players, fee } = bookingFee(b)
    return [venueName, code(b.id), b.date, weekOf(b.date), `${String(b.hour).padStart(2, '0')}:00`, FORMATS[b.format].label,
      b.courts.join(' '), name(b.team), b.opponent ? name(b.opponent) : '', players, fee]
  })])
}
