import { describe, expect, it } from 'vitest'
import { EMPTY_BRAND, brandFor, brandId, brandInvoice, brandTitle, cleanBrand, parseBrand, venueFormats } from '../src/lib/brandRules.js'

const make = (over) => parseBrand(over.id, { ...EMPTY_BRAND, ...over })
const startomic = make({ id: 'startomic', name: 'Startomic', poweredBy: false, cities: ['surabaya'], status: 'live' })
const malang = make({ id: 'mpl', name: 'Malang Padel League', cities: ['malang'], status: 'beta', formats: ['duo', 'trio'] })
const all = [startomic, malang]

describe('city brands', () => {
  it('makes an id from the name', () => {
    expect(brandId('Malang Padel League')).toBe('malang-padel-league')
    expect(brandId('  Startomic!! ')).toBe('startomic')
  })
  it('picks the brand of the home city; beta only for administrators; preview wins for administrators', () => {
    expect(brandFor(all, 'Surabaya')?.id).toBe('startomic')
    expect(brandFor(all, ' surabaya ')?.id).toBe('startomic')
    expect(brandFor(all, 'Malang')).toBe(null)
    expect(brandFor(all, 'Malang', { admin: true })?.id).toBe('mpl')
    expect(brandFor(all, 'Bandung')).toBe(null)
    expect(brandFor(all, '', { admin: true, preview: 'mpl' })?.id).toBe('mpl')
    expect(brandFor(all, 'Surabaya', { admin: false, preview: 'mpl' })?.id).toBe('startomic')
  })
  it('a draft is never shown', () => {
    const d = make({ id: 'd', name: 'Draft', cities: ['bali'], status: 'draft' })
    expect(brandFor([d], 'Bali', { admin: true })).toBe(null)
  })
  it('checks the form: name, one brand per city, formats, logo, a city before beta', () => {
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'X' })).toThrow('Name')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Surabaya League', cities: ['Surabaya'] }, all)).toThrow('Startomic')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', cities: ['Bali'], formats: [] })).toThrow('format')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', cities: ['Bali'], logo: 'http://x.png' })).toThrow('logo')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', status: 'live' })).toThrow('city')
    const { id, doc } = cleanBrand({ ...EMPTY_BRAND, name: ' Bali  League ', cities: ['Bali', 'bali '], formats: ['trio', 'duo'], status: 'beta' }, all)
    expect(id).toBe('bali-league')
    expect(doc).toMatchObject({ name: 'Bali League', cities: ['bali'], formats: ['duo', 'trio'], status: 'beta', confirmBy: 'venue' })
    expect(doc.updatedAt).toBeUndefined()
  })
  it('editing a brand keeps its id and its own cities', () => {
    const { id } = cleanBrand({ ...malang, name: 'Malang League' }, all)
    expect(id).toBe('mpl')
  })
  it('without booking the captains confirm', () => {
    expect(cleanBrand({ ...EMPTY_BRAND, name: 'Nasional', bookingRequired: false }).doc.confirmBy).toBe('captains')
  })
  it('narrows the formats of a venue to its brand', () => {
    const v = { city: 'Malang', formats: ['duo', 'trio', 'quatro'] }
    expect(venueFormats(v, all)).toEqual(['duo', 'trio'])
    expect(venueFormats({ ...v, city: 'Bandung' }, all)).toEqual(['duo', 'trio', 'quatro'])
  })
  it('title and monthly invoice', () => {
    expect(brandTitle(malang)).toBe('Malang Padel League powered by Viborix')
    expect(brandTitle(startomic)).toBe('Startomic')
    expect(brandTitle(null)).toBe('Viborix')
    const b = make({ id: 's', name: 'S', billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 1500000 } })
    expect(brandInvoice(b, 240)).toBe(2100000)
    expect(brandInvoice(make({ id: 'p', name: 'P', billing: { type: 'premium' } }), 240)).toBe(0)
  })
  it('broken data gets safe defaults', () => {
    const b = parseBrand('x', { name: 'X', colors: { primary: 'red' }, formats: ['octet', 'duo'], status: 'weird' })
    expect(b.colors.primary).toBe('#265f58')
    expect(b.formats).toEqual(['duo'])
    expect(b.status).toBe('draft')
    expect(parseBrand('y', {})).toBe(null)
  })
})

describe('brand formats', () => {
  it('a brand names its formats, plays one round and counts sets', async () => {
    const { formatInfo, cleanBrand } = await import('../src/lib/brandRules.js')
    const { teamResult } = await import('../src/lib/rating.js')
    const { doc } = cleanBrand({ name: 'Bandung League', cities: ['Bandung'], formats: ['quatro', 'n5'],
      formatRules: { n5: { name: 'Lima', legs: 1, winBy: 'sets' }, duo: { name: 'dropped' } } })
    expect(doc.formats).toEqual(['quatro', 'n5'])
    expect(doc.formatRules).toEqual({ n5: { name: 'Lima', legs: 1, winBy: 'sets' } })
    const b = { ...doc, id: 'bandung-league' }
    expect(formatInfo('n5', b)).toMatchObject({ label: 'Lima', size: 5, courts: 2, hours: 2, legs: 1, winBy: 'sets', sets: 5 })
    expect(formatInfo('quatro', b)).toMatchObject({ label: 'Bandung League Quatro', hours: 2, legs: 2, sets: 8 })
    expect(formatInfo('quatro')).toMatchObject({ label: 'Ranked Team 4vs4' })
    // 5 sets of one round; team A wins 3 sets but fewer games
    const set = (score) => ({ score, result: score[0] > score[1] ? 0 : 1 })
    const sets = [set([6, 4]), set([6, 4]), set([6, 4]), set([0, 6]), set([0, 6])]
    expect(teamResult(sets, 5, null, { legs: 1, winBy: 'sets' })).toMatchObject({ complete: true, winner: 0, by: 'sets' })
    expect(teamResult(sets, 5, null, { legs: 1 })).toMatchObject({ winner: 1, by: 'games' })
    expect(teamResult(sets, 5)).toMatchObject({ complete: false, winner: null })
  })
})

describe('brand league', () => {
  it('counts points per season from team matches at the brand venues', async () => {
    const { leagueSeasons, seasonOf } = await import('../src/lib/league.js')
    expect(seasonOf('2026-12-04', 'quarterly')).toEqual({ key: '2026-Q4', label: 'Q4 2026' })
    expect(seasonOf('2026-12-04', 'monthly').key).toBe('2026-12')
    const set = (group, a, b, score, day, brand = 'startomic') => ({ group, team: { a, b, n: 2, brand }, score, result: score[0] > score[1] ? 0 : 1, date: `${day}T10:00:00Z`, day })
    const four = (group, a, b, w, day, brand) => Array.from({ length: 4 }, () => set(group, a, b, w ? [6, 2] : [2, 6], day, brand))
    const matches = [...four('g1', 'x', 'y', true, '2026-12-01'), ...four('g2', 'y', 'z', true, '2026-12-03'),
      ...four('g3', 'x', 'z', false, '2026-11-20'), ...four('g4', 'x', 'y', true, '2026-12-05', 'other')]
    const brand = { id: 'startomic', league: { pointsWin: 3, pointsLoss: 1, season: 'monthly' } }
    const s = leagueSeasons(matches, brand)
    expect(s.map((x) => x.key)).toEqual(['2026-12', '2026-11'])
    expect(s[0].rows.map((r) => [r.team, r.points, r.played])).toEqual([['x', 3, 1], ['y', 4, 2], ['z', 1, 1]].sort((p, q) => q[1] - p[1]))
    expect(s[1].rows[0]).toMatchObject({ team: 'z', points: 3 })
  })
})

describe('brand league limit', () => {
  it('counts only the first matches between the same two teams in a month', async () => {
    const { leagueSeasons } = await import('../src/lib/league.js')
    const set = (group, day) => ({ group, team: { a: 'x', b: 'y', n: 2, brand: 'b1' }, score: [6, 2], result: 0, date: `${day}T10:00:00Z`, day })
    const matches = ['2026-12-01', '2026-12-02', '2026-12-03'].flatMap((d, i) => Array.from({ length: 4 }, () => set(`g${i}`, d)))
    const brand = { id: 'b1', maxVsSameTeam: 2, league: { pointsWin: 3, pointsLoss: 0, season: 'monthly' } }
    expect(leagueSeasons(matches, brand)[0].rows[0]).toMatchObject({ team: 'x', played: 2, points: 6 })
  })
})

describe('private brand fees', () => {
  it('never puts the fees in the public brand document', async () => {
    const { cleanBrand: clean } = await import('../src/lib/brandRules.js')
    const { doc, fees } = clean({ ...EMPTY_BRAND, name: 'Bali League', cities: ['Bali'], billing: { ...EMPTY_BRAND.billing, perPlayer: 3000, exclusiveFee: 500000 } })
    expect(doc.billing).toEqual({ type: 'venue', freeRankedPerMonth: 0, captainPremium: false })
    expect(fees).toEqual({ perPlayer: 3000, exclusiveFee: 500000 })
    expect(JSON.stringify(doc)).not.toMatch(/perPlayer|exclusiveFee/)
  })
  it('marks brands whose fees are still public and merges the private fees', async () => {
    const { withFees } = await import('../src/lib/brandRules.js')
    const old = parseBrand('s', { name: 'Startomic', billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 1500000 } })
    expect(old.feesPublic).toBe(true)
    expect(old.billing.exclusiveFee).toBe(1500000)
    const moved = parseBrand('s', { name: 'Startomic', billing: { type: 'venue' } })
    expect(moved.feesPublic).toBe(false)
    expect(withFees(moved, { perPlayer: 2000, exclusiveFee: 1000000 }).billing).toMatchObject({ type: 'venue', perPlayer: 2000, exclusiveFee: 1000000 })
    expect(withFees(moved, null)).toBe(moved)
    expect(brandInvoice(withFees(moved, { perPlayer: 2000, exclusiveFee: 1000000 }), 10)).toBe(1020000)
  })
})

describe('brandVenues', () => {
  it('a city brand only offers the venues of its cities', async () => {
    const { brandVenues } = await import('../src/lib/brandRules.js')
    const venues = [{ id: 'sby', city: 'Surabaya' }, { id: 'jkt', city: 'Jakarta' }]
    expect(brandVenues(venues, { cities: ['surabaya'] }).map((v) => v.id)).toEqual(['sby'])
    expect(brandVenues(venues, null).map((v) => v.id)).toEqual(['sby', 'jkt'])
  })
})

describe('brand palette (2.73.0)', () => {
  it('a known palette gives its own colours and is kept; an unknown one is dropped', async () => {
    const { PALETTES, paletteOf, paletteStyle, paletteClass } = await import('../src/lib/palettes.js')
    const b = parseBrand('startomic', { name: 'Startomic', colors: { primary: '#000000', accent: '#111111', nav: '#222222', palette: 'vintage' } })
    expect(b.colors).toEqual({ ...PALETTES.vintage.colors, palette: 'vintage' })
    expect(paletteOf(b)).toBe(PALETTES.vintage)
    expect(paletteClass(b)).toBe('pal-vintage')
    expect(paletteStyle(paletteOf(b))['--nav']).toBe('#7a2a1e')
    const x = parseBrand('x', { name: 'X', colors: { primary: '#000000', palette: 'neon' } })
    expect(x.colors).toEqual({ primary: '#000000', accent: EMPTY_BRAND.colors.accent, nav: EMPTY_BRAND.colors.nav })
    expect(paletteOf(x)).toBe(null)
    expect(paletteOf(null)).toBe(null)
    expect(paletteStyle(null)).toBe(undefined)
  })
})
