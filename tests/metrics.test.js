import { describe, expect, it } from 'vitest'
import { FEE_PER_PLAYER, bookingFee, matchesCsv, monthlyCsv, monthsBetween, pilotMetrics, venuePlayers, weekOf } from '../src/lib/metrics.js'

const bk = (id, date, format, status = 'done', extra = {}) => ({ id, venue: 'v1', date, month: date.slice(0, 7), hour: 19, format, courts: [1],
  team: 'ta', opponent: 'tb', status, ...extra })
// one set of a team match at a venue
const set = (group, day, a, b, venue = 'Padel Club') => ({ id: `${group}:${a[0]}`, group, team: { a: 'ta', b: 'tb', n: 2 }, venue, day, date: `${day}T10:00:00Z`, a, b })

describe('fee', () => {
  it('Rp2.500 per player, both teams count', () => {
    expect(FEE_PER_PLAYER).toBe(2500)
    expect(['duo', 'trio', 'quatro', 'sextet'].map((f) => bookingFee({ format: f }).fee)).toEqual([10000, 15000, 20000, 30000])
  })
})

describe('dates', () => {
  it('week starts on Monday', () => {
    expect(weekOf('2027-02-01')).toBe('2027-02-01')   // Monday
    expect(weekOf('2027-02-07')).toBe('2027-02-01')   // Sunday
    expect(weekOf('2027-03-03')).toBe('2027-03-01')
  })
  it('months over a year end', () => {
    expect(monthsBetween('2026-11', '2027-02')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
    expect(monthsBetween('2027-03', '2027-02')).toEqual([])
  })
})

describe('pilot metrics', () => {
  const bookings = [
    bk('b1', '2027-02-02', 'duo'), bk('b2', '2027-02-03', 'trio'), bk('b3', '2027-02-10', 'sextet'),
    bk('b4', '2027-03-01', 'quatro'), bk('b5', '2027-03-02', 'duo', 'confirmed'), bk('b6', '2027-03-05', 'duo', 'noshow'),
    bk('b7', '2027-04-01', 'duo'),
  ]
  const matches = [
    set('g1', '2027-02-02', ['p1', 'p2'], ['p3', 'p4']), set('g1', '2027-02-02', ['p1', 'p2'], ['p3', 'p4']),
    set('g2', '2027-02-03', ['p1', 'p5'], ['p6', 'p7']),
    set('g3', '2027-03-01', ['p1', 'p2'], ['p8', 'p9']),
    set('g4', '2027-02-05', ['x1', 'x2'], ['x3', 'x4'], 'Other Club'),
  ]
  const m = pilotMetrics({ bookings, matches, venueName: 'padel club ', months: ['2027-02', '2027-03'] })

  it('only played bookings in the range count, with the fee per month', () => {
    expect(m.rows.map((r) => [r.month, r.matches, r.players, r.fee])).toEqual([['2027-02', 3, 4 + 6 + 12, 55000], ['2027-03', 1, 8, 20000]])
    expect(m.rows[0].byFormat).toEqual({ duo: 1, trio: 1, quatro: 0, sextet: 1 })
    expect(m.total).toMatchObject({ matches: 4, fee: 75000, byFormat: { duo: 1, trio: 1, quatro: 1, sextet: 1 } })
  })
  it('matches per week, empty weeks included', () => {
    expect(m.weeks[0]).toEqual({ week: '2027-02-01', matches: 2 })
    expect(m.weeks[1]).toEqual({ week: '2027-02-08', matches: 1 })
    expect(m.weeks.find((w) => w.week === '2027-02-22').matches).toBe(0)
    expect(m.weeks.at(-1).week).toBe('2027-03-29')
    expect(m.weeks.find((w) => w.week === '2027-03-01').matches).toBe(1)
  })
  it('unique and returning players come from team matches at this venue only', () => {
    expect(m.rows[0]).toMatchObject({ teamMatches: 2, uniquePlayers: 7, returning: 1 })   // p1 played twice
    expect(m.rows[1]).toMatchObject({ teamMatches: 1, uniquePlayers: 4, returning: 0 })
    expect(m.total.uniquePlayers).toBe(9)
    expect(Object.keys(venuePlayers(matches, 'Other Club'))).toEqual(['2027-02'])
  })
  it('CSV for the invoice and the match list', () => {
    const csv = monthlyCsv(m, 'Padel "Club", Surabaya')
    const lines = csv.replace('﻿', '').trim().split('\r\n')
    expect(lines[0]).toContain('Fee (Rp)')
    expect(lines[1]).toBe('"Padel ""Club"", Surabaya",2027-02,3,1,1,0,1,22,2500,55000,2,7,1')
    expect(lines.at(-1)).toContain(',Total,4,')
    const detail = matchesCsv(m, 'Padel Club', (id) => ({ ta: 'Smash', tb: 'Lob' })[id]).trim().split('\r\n')
    expect(detail).toHaveLength(5)
    expect(detail[1]).toBe('Padel Club,b1,2027-02-02,2027-02-01,19:00,Ranked Team 2vs2,1,Smash,Lob,4,10000')
  })
})
