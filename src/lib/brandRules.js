// City brands ("<name> powered by Viborix"): pure helpers, no Firebase. The Admin panel saves brands/{id}; the app picks the
// brand of the player's home city for its look (logo, colours, name of the team mode). Ratings stay one number for everybody.
import { FORMAT_IDS, cityKey } from './booking.js'

/** draft: only in the Admin panel · beta: Viborix administrators see it in the app (test) · live: every player in its cities. */
export const BRAND_STATUS = [['draft', 'Draft'], ['beta', 'Beta (admins only)'], ['live', 'Live']]
export const SEASONS = [['monthly', 'Monthly'], ['quarterly', 'Quarterly'], ['yearly', 'Yearly']]
export const BILLING = [['venue', 'Venue pays (fee per player, optional exclusive fee)'], ['premium', 'Players pay (Premium), venues free']]
export const LOGO_MAX = 150000
const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/

export const EMPTY_BRAND = {
  id: '', name: '', tagline: '', poweredBy: true, logo: '', colors: { primary: '#265f58', accent: '#d29d2b', nav: '#132d46' },
  cities: [], formats: [...FORMAT_IDS], status: 'draft', tournaments: false,
  league: { pointsWin: 3, pointsLoss: 0, season: 'monthly' },
  bookingRequired: true, confirmBy: 'venue', maxVsSameTeam: 0, rosterMax: 8,
  billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 0, freeRankedPerMonth: 0, captainPremium: false },
}

/** A brand id from its name: "Malang Padel League" → "malang-padel-league". */
export const brandId = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

const int = (x, lo, hi, d) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }
const color = (c, d) => (HEX.test(String(c || '')) ? String(c).toLowerCase() : d)

/** Firestore data → brand (null when it is not a brand). Missing fields get the defaults. */
export function parseBrand(id, d) {
  if (!d || typeof d.name !== 'string') return null
  const e = EMPTY_BRAND
  return {
    id, name: d.name, tagline: d.tagline || '', poweredBy: d.poweredBy !== false, logo: typeof d.logo === 'string' ? d.logo : '',
    colors: { primary: color(d.colors?.primary, e.colors.primary), accent: color(d.colors?.accent, e.colors.accent), nav: color(d.colors?.nav, e.colors.nav) },
    cities: Array.isArray(d.cities) ? d.cities.map(cityKey).filter(Boolean) : [],
    formats: Array.isArray(d.formats) ? d.formats.filter((f) => FORMAT_IDS.includes(f)) : [...FORMAT_IDS],
    status: BRAND_STATUS.some(([k]) => k === d.status) ? d.status : 'draft', tournaments: !!d.tournaments,
    league: { pointsWin: int(d.league?.pointsWin, 0, 10, 3), pointsLoss: int(d.league?.pointsLoss, 0, 10, 0),
      season: SEASONS.some(([k]) => k === d.league?.season) ? d.league.season : 'monthly' },
    bookingRequired: d.bookingRequired !== false, confirmBy: d.confirmBy === 'captains' ? 'captains' : 'venue', maxVsSameTeam: int(d.maxVsSameTeam, 0, 10, 0),
    rosterMax: int(d.rosterMax, 2, 10, 8),
    billing: { type: d.billing?.type === 'premium' ? 'premium' : 'venue', perPlayer: int(d.billing?.perPlayer, 0, 100000, 2500),
      exclusiveFee: int(d.billing?.exclusiveFee, 0, 100000000, 0), freeRankedPerMonth: int(d.billing?.freeRankedPerMonth, 0, 100, 0),
      captainPremium: !!d.billing?.captainPremium },
  }
}

/**
 * Checks the form of the Admin panel and returns the document to save (without updatedAt). Throws an Error with a
 * message for the administrator. others = the other brands, so that a city belongs to one brand only.
 */
export function cleanBrand(f, others = []) {
  const name = String(f.name || '').trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 40) throw new Error('Name: 2 to 40 characters')
  const id = f.id || brandId(name)
  if (!ID.test(id)) throw new Error('The name needs letters or digits')
  const cities = [...new Set((f.cities || []).map(cityKey).filter(Boolean))].sort()
  if (cities.length > 50) throw new Error('At most 50 cities')
  if ((f.status === 'beta' || f.status === 'live') && !cities.length && !f.tournaments) throw new Error('Add a city (or allow it on tournaments) before beta or live')
  for (const o of others) {
    if (o.id === id) continue
    const both = o.cities.filter((c) => cities.includes(c))
    if (both.length) throw new Error(`${both.join(', ')} already belongs to ${o.name}`)
  }
  const formats = FORMAT_IDS.filter((k) => (f.formats || []).includes(k))
  if (!formats.length) throw new Error('Choose at least one format')
  if (f.logo && (!/^data:image\/(png|jpeg|webp);base64,/.test(f.logo) || f.logo.length > LOGO_MAX)) throw new Error('The logo is too big')
  const p = parseBrand(id, { ...f, name, cities, formats })
  const doc = { name, tagline: String(f.tagline || '').trim().slice(0, 80), poweredBy: p.poweredBy, logo: f.logo || '', colors: p.colors,
    cities, formats, status: p.status, tournaments: p.tournaments, league: p.league, bookingRequired: p.bookingRequired,
    confirmBy: p.bookingRequired ? 'venue' : 'captains', maxVsSameTeam: p.maxVsSameTeam, rosterMax: p.rosterMax, billing: p.billing }
  return { id, doc }
}

/** Which brands a device may show: live ones; beta ones too for administrators. */
export const visibleBrands = (brands, admin) => brands.filter((b) => b.status === 'live' || (admin && b.status === 'beta'))

/** The brand of a city (or null: plain Viborix / Startomic). preview: an administrator looks at one brand on purpose. */
export function brandFor(brands, city, { admin = false, preview = '' } = {}) {
  if (admin && preview) { const p = brands.find((b) => b.id === preview); if (p) return p }
  const k = cityKey(city)
  if (!k) return null
  return visibleBrands(brands, admin).find((b) => b.cities.includes(k)) || null
}

/** Shown name: "Malang Padel League powered by Viborix". */
export const brandTitle = (b) => (b ? `${b.name}${b.poweredBy ? ' powered by Viborix' : ''}` : 'Viborix')

/** Monthly invoice of a venue brand: exclusive fee + players x fee. */
export const brandInvoice = (b, players) => (b && b.billing.type === 'venue' ? b.billing.exclusiveFee + players * b.billing.perPlayer : 0)

/** Formats a venue offers: its own, narrowed to the formats of the brand of its city (shown brands only). */
export function venueFormats(v, brands) {
  const b = brands.find((x) => x.cities.includes(cityKey(v.city)))
  return b ? v.formats.filter((f) => b.formats.includes(f)) : v.formats
}
