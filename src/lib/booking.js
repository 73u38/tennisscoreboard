// Partner courts (Startomic): ranked team matches are only played at partner venues. The home captain books from the app,
// pays the venue admin outside the app, and the venue admin confirms the booking. The app works out how many courts and
// hours a format needs, keeps bookings from overlapping (one lock document per court and hour) and counts every match
// for the monthly recap.

import { formatName } from './brand.js'
import { _t } from './i18n.js'

/** Courts and hours per format (two rounds; a brand may play one round in about half the time). Keep in step with formats()
 *  in firestore.rules. Duo … Sextet are the standard formats; 5 and 7 to 10 a side are for city brands with their own formats. */
export const FORMATS = {
  duo: { label: formatName(2), size: 2, courts: 1, hours: 2 },
  trio: { label: formatName(3), size: 3, courts: 1, hours: 3 },
  quatro: { label: formatName(4), size: 4, courts: 2, hours: 2 },
  sextet: { label: formatName(6), size: 6, courts: 3, hours: 2 },
  n5: { label: formatName(5), size: 5, courts: 2, hours: 3 },
  n7: { label: formatName(7), size: 7, courts: 3, hours: 3 },
  n8: { label: formatName(8), size: 8, courts: 4, hours: 2 },
  n9: { label: formatName(9), size: 9, courts: 4, hours: 3 },
  n10: { label: formatName(10), size: 10, courts: 5, hours: 2 },
}
export const FORMAT_IDS = Object.keys(FORMATS)
/** Every format, smallest team first (2vs2 … 10vs10): what Ranked Team offers without a city brand. */
export const ALL_FORMATS = [...FORMAT_IDS].sort((a, b) => FORMATS[a].size - FORMATS[b].size)
/** Formats without a city brand (and the default of a new brand). */
export const STANDARD_FORMATS = ['duo', 'trio', 'quatro', 'sextet']
/** Formats to list in a recap: the standard ones plus any other format these bookings used. */
export const usedFormats = (bookings) => FORMAT_IDS.filter((k) => STANDARD_FORMATS.includes(k) || bookings.some((b) => b.format === k))
/** Booked hours of a format played in 1 or 2 rounds. */
export const formatHours = (format, legs = 2) => (FORMATS[format] ? (legs === 1 ? Math.ceil(FORMATS[format].hours / 2) : FORMATS[format].hours) : 0)
/** Rounds of a booking: one when it was booked for the shorter time. */
export const bookingLegs = (b) => (FORMATS[b.format] && b.hours < FORMATS[b.format].hours ? 1 : 2)
export const formatFor = (size) => FORMAT_IDS.find((k) => FORMATS[k].size === size) || null

/** The venue admin has this long to confirm (and at the latest this many hours before the start). */
export const CONFIRM_HOURS = 12
export const CONFIRM_BEFORE_START = 3
export const MIN_NOTICE_MIN = 30

export const STATUS = {
  pending: _t('Waiting for the court'),
  confirmed: _t('Confirmed'),
  rejected: _t('Rejected'),
  cancelled: _t('Cancelled'),
  done: _t('Played'),
  noshow: _t('No-show'),
}
/** Statuses that keep the court taken. */
export const HOLDS = ['pending', 'confirmed', 'done', 'noshow']

const H = 3600000
const pad = (n) => String(n).padStart(2, '0')

/** Start of a booking as a time (ms): date 'YYYY-MM-DD' and hour at the venue, whose clock is UTC + tz hours. */
export const startAt = (date, hour, tz = 7) => Date.parse(`${date}T00:00:00Z`) + (hour - tz) * H

/** Today's date at the venue. */
export const venueToday = (tz = 7, now = Date.now()) => new Date(now + tz * H).toISOString().slice(0, 10)

/** When an unconfirmed booking lapses: 12 h after booking, but no later than 3 h before the start (and at least 30 min). */
export function expiresAt(start, now = Date.now()) {
  return Math.max(now + MIN_NOTICE_MIN * 60000, Math.min(now + CONFIRM_HOURS * H, start - CONFIRM_BEFORE_START * H))
}

/** The status as everybody sees it: an unconfirmed booking past its deadline has expired. */
export function liveStatus(b, now = Date.now()) {
  return b.status === 'pending' && b.expiresAt <= now ? 'expired' : b.status
}
export const holds = (b, now = Date.now()) => HOLDS.includes(liveStatus(b, now))

export const slotId = (venue, date, hour, court) => `${venue}_${date}_${pad(hour)}_${court}`
export const bookingCode = (id) => _t('VBX-{0}', [id.slice(0, 5).toUpperCase()])
export const hourLabel = (h) => `${pad(h)}:00`

/** The venue's own names of its courts (index 0 = court 1; '' = no name), at most COURT_NAME characters. */
export const COURT_NAME = 20
export const cleanCourtNames = (list, courts = 20) => Array.from({ length: courts }, (_, i) => (
  typeof list?.[i] === 'string' ? list[i].trim().replace(/\s+/g, ' ').slice(0, COURT_NAME) : ''))
/** Checks the names typed in the Venue panel; two courts with one name would be impossible to tell apart. */
export function checkCourtNames(list, courts) {
  const names = cleanCourtNames(list, courts)
  const seen = names.map((n, i) => (n || _t('Court {0}', [i + 1])).toLowerCase())
  if (new Set(seen).size !== seen.length) throw new Error(_t('Two courts have the same name'))
  return names
}
/** A court as people know it: its name, else 'Court 2'. */
export const courtName = (venue, n) => venue?.courtNames?.[n - 1] || _t('Court {0}', [n])
/** Several courts in one line: 'Court 1, 2' without names, else 'Center, Court 2'. */
export const courtList = (venue, courts) => (courts.some((n) => venue?.courtNames?.[n - 1])
  ? courts.map((n) => courtName(venue, n)).join(', ') : _t('Court {0}', [courts.join(', ')]))

/** The hours of a booking that are not over yet: only these need a free court when it moves during the match. */
export const hoursLeft = (b, now = Date.now()) => Array.from({ length: b.hours }, (_, i) => b.hour + i)
  .filter((h) => now < b.start + (h - b.hour + 1) * H)
/** The venue admin can move a booking to another court until it is over, also while the match is being played. */
export const canMove = (b, now = Date.now()) => ['pending', 'confirmed'].includes(liveStatus(b, now)) && hoursLeft(b, now).length > 0
/** Courts a booking can move to: free for all its hours that are left. taken: Set of 'hour_court' (see freeStarts). */
export function moveTargets(venue, b, taken, now = Date.now()) {
  const hours = hoursLeft(b, now)
  return Array.from({ length: venue.courts }, (_, i) => i + 1).filter((c) => !b.courts.includes(c) && hours.every((h) => !taken.has(`${h}_${c}`)))
}

/** Every court-hour lock a booking needs. */
export function slotsOf(b) {
  const out = []
  for (const court of b.courts) for (let h = b.hour; h < b.hour + b.hours; h++) out.push(slotId(b.venue, b.date, h, court))
  return out
}

/**
 * Start hours on a date that still have enough free courts for the whole format.
 * taken: Set of 'hour_court' that are locked (by a booking that holds or by the venue admin).
 * Returns [{ hour, courts: [court numbers to use] }]. Courts are numbered 1 … venue.courts.
 */
export function freeStarts(venue, format, date, taken, now = Date.now(), legs = 2) {
  const f0 = FORMATS[format]
  if (!f0 || !venue.formats?.includes(format)) return []
  const f = { ...f0, hours: formatHours(format, legs) }
  const out = []
  for (let hour = venue.open; hour + f.hours <= venue.close; hour++) {
    if (startAt(date, hour, venue.tz) - now < MIN_NOTICE_MIN * 60000) continue
    const courts = []
    for (let c = 1; c <= venue.courts && courts.length < f.courts; c++) {
      let free = true
      for (let h = hour; h < hour + f.hours && free; h++) free = !taken.has(`${h}_${c}`)
      if (free) courts.push(c)
    }
    if (courts.length === f.courts) out.push({ hour, courts })
  }
  return out
}

/** A new booking (without its id). */
export function newBooking({ venue, format, date, hour, courts, team, captain, opponent = '', now = Date.now(), legs = 2, label = '' }) {
  const f0 = FORMATS[format]
  if (!f0) throw new Error(_t('Choose a format'))
  const f = { ...f0, label: label || f0.label, hours: formatHours(format, legs) }
  if (!venue.active) throw new Error(_t('This court is no longer a partner'))
  if (!venue.formats.includes(format)) throw new Error(_t('{0} does not offer {1}', [venue.name, f.label]))
  if (courts.length !== f.courts) throw new Error(_t('{0} needs {1} court(s)', [f.label, f.courts]))
  if (hour < venue.open || hour + f.hours > venue.close) throw new Error(_t('Outside the opening hours'))
  const start = startAt(date, hour, venue.tz)
  if (start - now < MIN_NOTICE_MIN * 60000) throw new Error(_t('Book at least 30 minutes before the start'))
  if (opponent && opponent === team) throw new Error(_t('Choose another team as opponent'))
  return { venue: venue.id, format, date, month: date.slice(0, 7), hour, hours: f.hours, courts: [...courts], start,
    team, captain, opponent, status: 'pending', expiresAt: expiresAt(start, now), reason: '' }
}

/** City as stored: trimmed, single spaces. cityKey: the same in lower case (id of the cities/{key} document). */
export const cleanCity = (c) => String(c || '').trim().replace(/\s+/g, ' ')
export const cityKey = (c) => cleanCity(c).toLowerCase()

/**
 * "Register your venue": checks the form of a venue owner or staff member and returns the request to save (without
 * updatedAt). The request is inactive, not exclusive and pending, with the requester as its only venue admin; a Viborix
 * administrator approves it. Throws an Error with a message for the form.
 */
/** A venue's map link: empty or a web link starting with https:// (the security rules allow nothing else, 2.43.2).
 *  http:// becomes https://. Throws an Error with a message for the form. */
export function cleanMaps(v) {
  const maps = String(v || '').trim().replace(/^http:\/\//i, 'https://')
  if (maps && (!/^https:\/\/\S+$/.test(maps) || maps.length > 300)) throw new Error(_t('Google Maps link: starts with https://'))
  return maps
}

/** A link from data that people typed (a venue's map link): only web links are shown as links, anything else gives ''. */
export const safeLink = (v) => (/^https?:\/\/\S+$/i.test(String(v || '').trim()) ? String(v).trim() : '')

export function cleanVenueRequest(f, uid) {
  const name = String(f.name || '').trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 60) throw new Error(_t('Name of the venue: 2 to 60 characters'))
  const city = cleanCity(f.city)
  if (city.length < 2 || city.length > 40) throw new Error(_t('City of the venue'))
  const whatsapp = String(f.whatsapp || '').replace(/[^\d+]/g, '')
  if (whatsapp.length < 8 || whatsapp.length > 20) throw new Error(_t('WhatsApp number of the venue, e.g. 0812…'))
  const int = (x) => Math.round(Number(x))
  const courts = int(f.courts)
  if (!(courts >= 1 && courts <= 20)) throw new Error(_t('Courts: 1 to 20'))
  const open = int(f.open), close = int(f.close)
  if (!(open >= 0 && close <= 24 && open < close)) throw new Error(_t('Opening hours: open before close (0 to 24)'))
  const tz = [7, 8, 9].includes(int(f.tz)) ? int(f.tz) : 7
  const formats = FORMAT_IDS.filter((k) => (f.formats || []).includes(k))
  if (!formats.length) throw new Error(_t('Choose at least one format'))
  const maps = cleanMaps(f.maps)
  return { name, city, address: String(f.address || '').trim().slice(0, 200), maps, whatsapp, courts, open, close, tz, formats,
    priceNote: String(f.priceNote || '').trim().slice(0, 300), admins: [uid], active: false, exclusive: false, pending: true, requestedBy: uid }
}

/**
 * Venues that take Startomic bookings: active partners; in a city with an active exclusive venue (e.g. Surabaya) only
 * the exclusive one(s). Same rule as cities/{key} in firestore.rules. The app itself books Ranked Team only at
 * teamVenues() (2.43.1); the server rule still lets other cities book every partner.
 */
export function bookableVenues(venues) {
  const locked = exclusiveCities(venues)
  return venues.filter((v) => v.active && (!locked.has(cityKey(v.city)) || v.exclusive))
}

/**
 * Venues where Ranked Team / Startomic is played (2.43.1): only active exclusive partner venues, in every city and for
 * administrators too. Ranked Team is the module of the exclusive venues.
 */
export function teamVenues(venues) {
  return venues.filter((v) => v.active && v.exclusive && cleanCity(v.city))
}

/** City keys with an active exclusive partner venue (Surabaya for Startomic): the cities where team matches are played. */
export function exclusiveCities(venues) {
  return new Set(venues.filter((v) => v.active && v.exclusive && cleanCity(v.city)).map((v) => cityKey(v.city)))
}

/**
 * Is Ranked Team / Startomic shown to this player? Only when their home city has an exclusive partner venue (owner's
 * decision 2026-12-13); Viborix administrators always see it. Elsewhere the menu, Home tile and team notifications hide it.
 */
export function teamModeOpen({ city, venues = [], admin = false }) {
  if (admin) return true
  const k = cityKey(city)
  return !!k && exclusiveCities(venues).has(k)
}

/** Monthly recap of a venue: played matches, players and court-hours per format (the basis of the per-player fee). */
export function monthRecap(bookings) {
  const rows = Object.fromEntries(usedFormats(bookings).map((k) => [k, { matches: 0, players: 0, courtHours: 0 }]))
  for (const b of bookings) {
    if (b.status !== 'done') continue
    const f = FORMATS[b.format]
    if (!f) continue
    const r = rows[b.format]
    r.matches++
    r.players += 2 * f.size
    r.courtHours += f.courts * (b.hours ?? f.hours)
  }
  const total = Object.values(rows).reduce((s, r) => ({ matches: s.matches + r.matches, players: s.players + r.players, courtHours: s.courtHours + r.courtHours }),
    { matches: 0, players: 0, courtHours: 0 })
  return { rows, total }
}

/** WhatsApp link to the venue admin with the booking details filled in. */
export function whatsappLink(venue, b, teamName) {
  const f = FORMATS[b.format]
  const num = String(venue.whatsapp || '').replace(/\D/g, '').replace(/^0/, '62')
  const text = _t('Halo {0}, saya mau bayar booking {1}: {2}, {3} lapangan, ', [venue.name, bookingCode(b.id), f.label, f.courts])
    + _t('{0} jam {1}-{2}, tim {3}.', [b.date, hourLabel(b.hour), hourLabel(b.hour + b.hours), teamName])
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`
}
