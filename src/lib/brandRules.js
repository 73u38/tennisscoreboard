// City brands ("<name> powered by Viborix"): pure helpers, no Firebase. The Admin panel saves brands/{id}; the app picks the
// brand of the player's home city for its look (logo, colours, name of the team mode). Ratings stay one number for everybody.
import { ALL_FORMATS, FORMATS, FORMAT_IDS, STANDARD_FORMATS, cityKey, formatHours } from './booking.js'
import { teamBestOf, teamSets, teamWinBy } from './rating.js'
import { brandSizeName } from './brand.js'
import { PALETTES } from './palettes.js'
import { _t } from './i18n.js'

/** draft: only in the Admin panel · beta: Viborix administrators see it in the app (test) · live: every player in its cities. */
export const BRAND_STATUS = [['draft', _t('Draft')], ['beta', _t('Beta (admins only)')], ['live', _t('Live')]]
export const SEASONS = [['monthly', _t('Monthly')], ['quarterly', _t('Quarterly')], ['yearly', _t('Yearly')]]
export const BILLING = [['venue', _t('Venue pays (fee per player, optional exclusive fee)')], ['premium', _t('Players pay (Premium), venues free')]]
export const LOGO_MAX = 150000
/** How a team match is won: most games over all sets (then sets), or most sets won (then games). */
export const WIN_BY = [['games', _t('Most games (then sets)')], ['sets', _t('Most sets won (then games)')]]
const HEX = /^#[0-9a-f]{6}$/i
const ID = /^[a-z0-9][a-z0-9-]{1,39}$/

export const EMPTY_BRAND = {
  id: '', name: '', tagline: '', poweredBy: true, logo: '', colors: { primary: '#265f58', accent: '#d29d2b', nav: '#132d46' },
  cities: [], formats: [...STANDARD_FORMATS], formatRules: {}, status: 'draft', tournaments: false,
  league: { pointsWin: 3, pointsLoss: 0, season: 'monthly' },
  bookingRequired: true, confirmBy: 'venue', maxVsSameTeam: 0, rosterMax: 8,
  billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 0, freeRankedPerMonth: 0, captainPremium: false },
}

/** A brand id from its name: "Malang Padel League" → "malang-padel-league". */
export const brandId = (name) => String(name || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)

const int = (x, lo, hi, d) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d }
const color = (c, d) => (HEX.test(String(c || '')) ? String(c).toLowerCase() : d)

/** A brand's own rules per format: { [format]: { name, legs: 1 | 2, winBy } }; only what differs from the standard is kept. */
function cleanRules(r) {
  const out = {}
  if (!r || typeof r !== 'object') return out
  for (const k of FORMAT_IDS) {
    const x = r[k]
    if (!x || typeof x !== 'object') continue
    const name = String(x.name || '').trim().replace(/\s+/g, ' ').slice(0, 30)
    const one = { ...(name ? { name } : {}), ...(x.legs === 1 ? { legs: 1 } : {}), ...(x.winBy === 'sets' ? { winBy: 'sets' } : {}) }
    if (Object.keys(one).length) out[k] = one
  }
  return out
}

/** Firestore data → brand (null when it is not a brand). Missing fields get the defaults. */
export function parseBrand(id, d) {
  if (!d || typeof d.name !== 'string') return null
  const e = EMPTY_BRAND
  return {
    id, name: d.name, tagline: d.tagline || '', poweredBy: d.poweredBy !== false, logo: typeof d.logo === 'string' ? d.logo : '',
    // a ready-made palette (palettes.js) gives its own three colours
    colors: PALETTES[d.colors?.palette] ? { ...PALETTES[d.colors.palette].colors, palette: d.colors.palette }
      : { primary: color(d.colors?.primary, e.colors.primary), accent: color(d.colors?.accent, e.colors.accent), nav: color(d.colors?.nav, e.colors.nav) },
    cities: Array.isArray(d.cities) ? d.cities.map(cityKey).filter(Boolean) : [],
    formats: Array.isArray(d.formats) ? d.formats.filter((f) => FORMAT_IDS.includes(f)) : [...STANDARD_FORMATS],
    formatRules: cleanRules(d.formatRules),
    status: BRAND_STATUS.some(([k]) => k === d.status) ? d.status : 'draft', tournaments: !!d.tournaments,
    league: { pointsWin: int(d.league?.pointsWin, 0, 10, 3), pointsLoss: int(d.league?.pointsLoss, 0, 10, 0),
      season: SEASONS.some(([k]) => k === d.league?.season) ? d.league.season : 'monthly' },
    bookingRequired: d.bookingRequired !== false, confirmBy: d.confirmBy === 'captains' ? 'captains' : 'venue', maxVsSameTeam: int(d.maxVsSameTeam, 0, 10, 0),
    rosterMax: int(d.rosterMax, 2, 10, 8),
    billing: { type: d.billing?.type === 'premium' ? 'premium' : 'venue', ...parseFees(d.billing),
      freeRankedPerMonth: int(d.billing?.freeRankedPerMonth, 0, 100, 0), captainPremium: !!d.billing?.captainPremium },
    // brands saved before 2.29.5 keep the venue fees in the public document: the Admin panel moves them to brands/{id}/private/billing
    feesPublic: FEE_KEYS.some((k) => d.billing?.[k] !== undefined),
  }
}

/** The fees a brand's venues pay Viborix. Only Viborix administrators read them (brands/{id}/private/billing). */
export const FEE_KEYS = ['perPlayer', 'exclusiveFee']
export const parseFees = (d) => ({ perPlayer: int(d?.perPlayer, 0, 100000, 2500), exclusiveFee: int(d?.exclusiveFee, 0, 100000000, 0) })

/** A brand with its private fees (null: no private document yet, then the old public ones or the defaults stay). */
export const withFees = (b, fees) => (b && fees ? { ...b, billing: { ...b.billing, ...parseFees(fees) } } : b)

/**
 * Checks the form of the Admin panel and returns what to save (without updatedAt): doc = the public brand document,
 * fees = the private brands/{id}/private/billing document. Throws an Error with a message for the administrator.
 * others = the other brands, so that a city belongs to one brand only.
 */
export function cleanBrand(f, others = []) {
  const name = String(f.name || '').trim().replace(/\s+/g, ' ')
  if (name.length < 2 || name.length > 40) throw new Error(_t('Name: 2 to 40 characters'))
  const id = f.id || brandId(name)
  if (!ID.test(id)) throw new Error(_t('The name needs letters or digits'))
  const cities = [...new Set((f.cities || []).map(cityKey).filter(Boolean))].sort()
  if (cities.length > 50) throw new Error(_t('At most 50 cities'))
  if ((f.status === 'beta' || f.status === 'live') && !cities.length && !f.tournaments) throw new Error(_t('Add a city (or allow it on tournaments) before beta or live'))
  for (const o of others) {
    if (o.id === id) continue
    const both = o.cities.filter((c) => cities.includes(c))
    if (both.length) throw new Error(_t('{0} already belongs to {1}', [both.join(', '), o.name]))
  }
  const formats = FORMAT_IDS.filter((k) => (f.formats || []).includes(k))
  if (!formats.length) throw new Error(_t('Choose at least one format'))
  if (f.logo && (!/^data:image\/(png|jpeg|webp);base64,/.test(f.logo) || f.logo.length > LOGO_MAX)) throw new Error(_t('The logo is too big'))
  const p = parseBrand(id, { ...f, name, cities, formats })
  const doc = { name, tagline: String(f.tagline || '').trim().slice(0, 80), poweredBy: p.poweredBy, logo: f.logo || '', colors: p.colors,
    cities, formats, formatRules: Object.fromEntries(Object.entries(p.formatRules).filter(([k]) => formats.includes(k))), status: p.status, tournaments: p.tournaments, league: p.league, bookingRequired: p.bookingRequired,
    confirmBy: p.bookingRequired ? 'venue' : 'captains', maxVsSameTeam: p.maxVsSameTeam, rosterMax: p.rosterMax,
    billing: { type: p.billing.type, freeRankedPerMonth: p.billing.freeRankedPerMonth, captainPremium: p.billing.captainPremium } }
  return { id, doc, fees: { perPlayer: p.billing.perPlayer, exclusiveFee: p.billing.exclusiveFee } }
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
export const brandTitle = (b) => (b ? `${b.name}${b.poweredBy ? _t(' powered by Viborix') : ''}` : _t('Viborix'))

/** Monthly invoice of a venue brand: exclusive fee + players x fee. */
export const brandInvoice = (b, players) => (b && b.billing.type === 'venue' ? b.billing.exclusiveFee + players * b.billing.perPlayer : 0)

/** The brand whose rules apply at a venue: the brand of its city (shown brands only), or null. */
export const venueBrand = (v, brands) => (v ? brands.find((x) => x.cities.includes(cityKey(v.city))) || null : null)

/** Courts a player can book: with a city brand (Startomic in Surabaya) only the venues in the brand's cities. */
export const brandVenues = (venues, brand) => (brand ? venues.filter((v) => brand.cities.includes(cityKey(v.city))) : venues)

/** Formats a venue offers: its own, narrowed to the formats of the brand of its city; without a brand any of 2vs2 … 10vs10. */
export function venueFormats(v, brands) {
  const b = venueBrand(v, brands)
  return v.formats.filter((f) => (b ? b.formats : ALL_FORMATS).includes(f))
}

/**
 * A format as played under a brand (or without one): name, players a side, courts, booked hours, rounds and how a match
 * is won. Ratings stay per number of players a side, whatever the brand calls the format.
 */
export function formatInfo(format, brand = null) {
  const f = FORMATS[format]
  if (!f) return null
  const r = brand?.formatRules?.[format] || {}
  const legs = r.legs === 1 ? 1 : 2
  const label = r.name || (brand ? `${brand.name} ${brandSizeName(f.size)}` : f.label)
  return { id: format, label, size: f.size, courts: f.courts, hours: formatHours(format, legs), legs, winBy: teamWinBy(f.size, r.winBy),
    sets: teamSets(f.size, legs), bestOf: teamBestOf(f.size, legs) }
}
