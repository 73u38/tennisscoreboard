import { describe, expect, it } from 'vitest'
import { FORMATS, bookableVenues, canMove, checkCourtNames, courtList, courtName, hoursLeft, moveTargets, exclusiveCities, teamVenues, expiresAt, freeStarts, liveStatus, monthRecap, newBooking, slotsOf, startAt, teamModeOpen, whatsappLink } from '../src/lib/booking.js'

const venue = { id: 'v1', name: 'Padel Club', courts: 3, open: 7, close: 23, tz: 7, formats: ['duo', 'trio', 'quatro', 'sextet'], active: true, whatsapp: '0812-3456' }
const H = 3600000
const now = startAt('2026-12-10', 6, 7)   // 06:00 at the venue

describe('formats', () => {
  it('courts and hours as agreed', () => {
    expect([FORMATS.duo, FORMATS.trio, FORMATS.quatro, FORMATS.sextet].map((f) => [f.size, f.courts, f.hours]))
      .toEqual([[2, 1, 2], [3, 1, 3], [4, 2, 2], [6, 3, 2]])
  })
})

describe('free start hours', () => {
  it('an empty day offers every start that fits before closing', () => {
    const s = freeStarts(venue, 'trio', '2026-12-10', new Set(), now)
    expect(s[0]).toEqual({ hour: 7, courts: [1] })
    expect(s.at(-1).hour).toBe(20)
  })
  it('sextet needs all three courts for two hours', () => {
    const taken = new Set(['10_2'])
    const s = freeStarts(venue, 'sextet', '2026-12-10', taken, now).map((x) => x.hour)
    expect(s).not.toContain(9)
    expect(s).not.toContain(10)
    expect(s).toContain(11)
    expect(s).toContain(8)
  })
  it('quatro picks the free courts', () => {
    const s = freeStarts(venue, 'quatro', '2026-12-10', new Set(['7_1', '8_1']), now)
    expect(s[0]).toEqual({ hour: 7, courts: [2, 3] })
  })
  it('no start in the past or without 30 minutes notice, and only offered formats', () => {
    const late = startAt('2026-12-10', 7, 7) - 10 * 60000
    expect(freeStarts(venue, 'duo', '2026-12-10', new Set(), late)[0].hour).toBe(8)
    expect(freeStarts({ ...venue, formats: ['duo'] }, 'trio', '2026-12-10', new Set(), now)).toEqual([])
  })
})

describe('bookings', () => {
  it('a new booking locks every court and hour', () => {
    const b = { ...newBooking({ venue, format: 'quatro', date: '2026-12-10', hour: 18, courts: [1, 2], team: 'A', captain: 'u', now }), id: 'x' }
    expect(b).toMatchObject({ status: 'pending', hours: 2, month: '2026-12', start: startAt('2026-12-10', 18, 7) })
    expect(slotsOf(b)).toEqual(['v1_2026-12-10_18_1', 'v1_2026-12-10_19_1', 'v1_2026-12-10_18_2', 'v1_2026-12-10_19_2'])
  })
  it('wrong number of courts, closed hours, own team as opponent', () => {
    const base = { venue, format: 'sextet', date: '2026-12-10', hour: 18, courts: [1, 2, 3], team: 'A', captain: 'u', now }
    expect(() => newBooking({ ...base, courts: [1, 2] })).toThrow()
    expect(() => newBooking({ ...base, hour: 22 })).toThrow()
    expect(() => newBooking({ ...base, opponent: 'A' })).toThrow()
    expect(() => newBooking({ ...base, venue: { ...venue, active: false } })).toThrow()
  })
  it('the venue has 12 hours to confirm, at the latest 3 hours before the start', () => {
    expect(expiresAt(now + 48 * H, now)).toBe(now + 12 * H)
    expect(expiresAt(now + 10 * H, now)).toBe(now + 7 * H)
    expect(expiresAt(now + 2 * H, now)).toBe(now + 30 * 60000)
    expect(liveStatus({ status: 'pending', expiresAt: now }, now + 1)).toBe('expired')
    expect(liveStatus({ status: 'confirmed', expiresAt: now }, now + 1)).toBe('confirmed')
  })
  it('monthly recap counts only played matches', () => {
    const r = monthRecap([{ format: 'trio', status: 'done' }, { format: 'sextet', status: 'done' }, { format: 'duo', status: 'cancelled' }])
    expect(r.total).toEqual({ matches: 2, players: 18, courtHours: 9 })
    expect(r.rows.trio.players).toBe(6)
  })
  it('WhatsApp link to the venue with the code', () => {
    const url = whatsappLink(venue, { id: 'abcde123', format: 'duo', date: '2026-12-10', hour: 18, hours: 2 }, 'Startomic')
    expect(url.startsWith('https://wa.me/628123456?text=')).toBe(true)
    expect(decodeURIComponent(url)).toContain('VBX-ABCDE')
  })
})

describe('exclusive cities', () => {
  const v = (id, city, extra = {}) => ({ id, city, active: true, exclusive: false, ...extra })
  it('in a city with an exclusive venue only that venue is offered; other cities keep every partner', () => {
    const list = [v('s1', 'Surabaya', { exclusive: true }), v('s2', ' surabaya '), v('j1', 'Jakarta'), v('j2', 'Jakarta'), v('x', 'Malang', { active: false })]
    expect(bookableVenues(list).map((x) => x.id)).toEqual(['s1', 'j1', 'j2'])
  })
  it('an inactive exclusive venue does not lock its city', () => {
    expect(bookableVenues([v('s1', 'Surabaya', { exclusive: true, active: false }), v('s2', 'Surabaya')]).map((x) => x.id)).toEqual(['s2'])
  })
})

describe('team mode only in exclusive cities (2.43.0)', () => {
  const v = (city, x = {}) => ({ id: city, city, active: true, exclusive: false, ...x })
  const venues = [v('Surabaya', { exclusive: true }), v('Malang'), v('Jakarta', { exclusive: true, active: false })]
  it('lists the cities with an active exclusive venue', () => {
    expect([...exclusiveCities(venues)]).toEqual(['surabaya'])
  })
  it('is open for a home city with an active exclusive venue, whatever the spelling', () => {
    expect(teamModeOpen({ city: ' surabaya ', venues })).toBe(true)
    expect(teamModeOpen({ city: 'Malang', venues })).toBe(false)     // partner venue, but not exclusive
    expect(teamModeOpen({ city: 'Jakarta', venues })).toBe(false)    // exclusive venue not active
    expect(teamModeOpen({ city: '', venues })).toBe(false)
    expect(teamModeOpen({ city: undefined, venues: [] })).toBe(false)
  })
  it('administrators always see it', () => {
    expect(teamModeOpen({ city: 'Malang', venues, admin: true })).toBe(true)
  })
})

describe('team bookings only at exclusive venues (2.43.1)', () => {
  const v = (id, city, x = {}) => ({ id, city, active: true, exclusive: false, ...x })
  it('offers only active exclusive venues, in every city', () => {
    const list = [v('s1', 'Surabaya', { exclusive: true }), v('s2', 'Surabaya'), v('j1', 'Jakarta'), v('m1', 'Malang', { exclusive: true, active: false }), v('b1', 'Bandung', { exclusive: true })]
    expect(teamVenues(list).map((x) => x.id)).toEqual(['s1', 'b1'])
  })
  it('offers nothing where no city has an exclusive venue', () => {
    expect(teamVenues([v('j1', 'Jakarta'), v('j2', 'Jakarta')])).toEqual([])
  })
  it('skips an exclusive venue without a city', () => {
    expect(teamVenues([v('x', '', { exclusive: true })])).toEqual([])
  })
})

describe('moving a booking to another court', () => {
  const b = { venue: 'v1', date: '2026-12-10', hour: 17, hours: 2, courts: [1], start: startAt('2026-12-10', 17, 7), status: 'confirmed', expiresAt: 0 }
  const at = (h, m = 0) => startAt('2026-12-10', h, 7) + m * 60000
  it('before the match the new court must be free for the whole booking', () => {
    expect(hoursLeft(b, at(12))).toEqual([17, 18])
    expect(moveTargets(venue, b, new Set(['17_1', '18_1', '17_2']), at(12))).toEqual([3])
  })
  it('during the match only the hours that are left count', () => {
    expect(hoursLeft(b, at(18, 10))).toEqual([18])
    expect(moveTargets(venue, b, new Set(['17_1', '18_1', '17_2', '18_3']), at(18, 10))).toEqual([2])
    expect(canMove(b, at(18, 59))).toBe(true)
  })
  it('not after the match, nor a cancelled, played or expired booking', () => {
    expect(canMove(b, at(19))).toBe(false)
    for (const status of ['cancelled', 'rejected', 'done', 'noshow', 'pending']) expect(canMove({ ...b, status }, at(12))).toBe(false)
    expect(canMove({ ...b, status: 'pending', expiresAt: at(14) }, at(12))).toBe(true)
  })
})

describe('names of the courts', () => {
  const named = { ...venue, courtNames: ['Center', '', 'Garden'] }
  it('a court without a name keeps its number', () => {
    expect([1, 2, 3].map((n) => courtName(named, n))).toEqual(['Center', 'Court 2', 'Garden'])
    expect(courtList(named, [1, 2])).toBe('Center, Court 2')
    expect(courtList(named, [2])).toBe('Court 2')
    expect(courtList(venue, [1, 2])).toBe('Court 1, 2')
    expect(courtList(undefined, [3])).toBe('Court 3')
  })
  it('cleans the names and refuses the same name twice', () => {
    expect(checkCourtNames(['  Center   Court ', undefined, 'x'.repeat(30), 'extra'], 3)).toEqual(['Center Court', '', 'x'.repeat(20)])
    expect(() => checkCourtNames(['Center', 'center'], 3)).toThrow('same name')
    expect(() => checkCourtNames(['Court 2'], 3)).toThrow('same name')
  })
})
