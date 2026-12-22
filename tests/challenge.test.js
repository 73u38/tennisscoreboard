import { describe, expect, it } from 'vitest'
import { boardSlots, challengeState, clashes, lineupProblem, parseChallenge, ratingGap, searchTeams, startsAt, upcomingMatches, matchPosters, matchText, venueMatches } from '../src/lib/challenge.js'

const H = 3600000
const base = { id: 'c1', a: 'x', b: 'y', names: ['Xen', 'Yaw'], n: 3, booking: 'bk', venue: 'Club', date: '2026-12-20', time: '19:00', locks: [false, false], host: '', match: '', invite: '' }

describe('venue panel: scores', () => {
  const now = Date.parse('2026-12-22T12:00:00Z')
  const b = (id, hours, extra = {}) => ({ id, status: 'confirmed', start: now + hours * 3600000, ...extra })
  const c = (id, booking, status, extra = {}) => ({ id, booking, status, match: status === 'revealed' ? `tc${id}` : '', ...extra })
  const states = (...a) => venueMatches(...a).map((x) => [x.booking.id, x.state])
  it('a match can be scored once the lineups are revealed, the closest to now first', () => {
    expect(states([b('b1', 30), b('b2', -2), b('b3', 5), b('b4', 6)],
      [c('1', 'b1', 'revealed'), c('2', 'b2', 'revealed'), c('3', 'b3', 'accepted')], { now }))
      .toEqual([['b2', 'ready'], ['b1', 'ready'], ['b3', 'lineups'], ['b4', 'opponent']])
  })
  it('uses the challenge that counts when a booking had several, whatever their order', () => {
    const list = [c('1', 'b1', 'declined'), c('2', 'b1', 'revealed'), c('3', 'b1', 'cancelled'), c('4', 'b1', 'open')]
    for (const l of [list, [...list].reverse()]) expect(venueMatches([b('b1', 1)], l, { now })[0].challenge.id).toBe('2')
  })
  it('leaves out unconfirmed bookings and old matches nobody revealed; played and finished ones stay', () => {
    expect(states([b('p', 1, { status: 'pending' }), b('x', 1, { status: 'cancelled' }), b('n', -1, { status: 'noshow' }), b('old', -49),
      b('d', -60, { status: 'done' }), b('f', -1)], [c('1', 'd', 'revealed'), c('2', 'f', 'revealed'), c('3', 'old', 'accepted')], { now, finished: ['tc2'] }))
      .toEqual([['d', 'ready'], ['f', 'finished']])
  })
})

describe('challenge state', () => {
  const start = startsAt(base)
  it('a challenge or proposal not answered within 48 hours expires', () => {
    const c = { ...base, status: 'sent', updatedAt: start - 100 * H }
    expect(challengeState(c, {}, start - 60 * H).phase).toBe('sent')
    expect(challengeState(c, {}, start - 60 * H).waitingFor).toBe('b')
    expect(challengeState(c, {}, start - 51 * H).phase).toBe('expired')
    expect(challengeState({ ...c, status: 'countered' }, {}, start - 60 * H).waitingFor).toBe('a')
  })
  it('lineups can be locked until the start; after it the side that locked wins by walkover', () => {
    const c = { ...base, status: 'accepted', updatedAt: start - 10 * H }
    expect(challengeState(c, { a: true }, start - 0.25 * H).phase).toBe('accepted')
    expect(challengeState(c, { a: true }, start + 0.25 * H)).toMatchObject({ phase: 'walkover', walkover: 'a' })
    expect(challengeState(c, {}, start + 0.25 * H).walkover).toBe('none')
    expect(challengeState(c, { a: true, b: true }, start + 0.25 * H).phase).toBe('accepted')
  })
  it('after a walkover the captains can still enter a played match for 48 hours', () => {
    const c = { ...base, status: 'accepted', updatedAt: start - 10 * H }
    expect(challengeState(c, {}, start + 1 * H)).toMatchObject({ phase: 'walkover', late: true, lateUntil: start + 48 * H })
    expect(challengeState(c, {}, start + 49 * H).late).toBe(false)
    expect(challengeState(c, {}, start - 1 * H).late).toBe(false)
  })
  it('an open slot disappears from the board once lineups could no longer be locked', () => {
    const c = { ...base, status: 'open', b: '', updatedAt: start - 10 * H }
    expect(challengeState(c, {}, start - 0.25 * H).phase).toBe('open')
    expect(challengeState(c, {}, start + 0.25 * H).phase).toBe('expired')
  })
})

describe('matchmaking', () => {
  it('a team rating difference above 0.5 warns but is allowed', () => {
    expect(ratingGap(3.2, 3.6)).toEqual({ gap: 0.4, warn: false })
    expect(ratingGap(3.2, 4.1)).toEqual({ gap: 0.9, warn: true })
  })
  it('search by team name, names starting with the text first, own team left out', () => {
    const teams = [{ id: '1', name: 'Smash Bros' }, { id: '2', name: 'The Smashers' }, { id: '3', name: 'Lobbers' }, { id: '4', name: 'Smash Old', deleted: true }]
    expect(searchTeams(teams, ' smash').map((t) => t.id)).toEqual(['1', '2'])
    expect(searchTeams(teams, 'SMASH', ['1']).map((t) => t.id)).toEqual(['2'])
    expect(searchTeams(teams, '').length).toBe(3)
  })
  it('the board shows open slots of other teams, the closest rating first', () => {
    const now = startsAt(base) - 20 * H
    const slots = [{ ...base, id: 's1', a: 't1', status: 'open' }, { ...base, id: 's2', a: 't2', status: 'open' },
      { ...base, id: 's3', a: 'mine', status: 'open' }, { ...base, id: 's4', a: 't3', status: 'accepted' }]
    const r = { t1: 4.5, t2: 3.1 }
    const list = boardSlots(slots, ['mine'], (id) => r[id], () => 3, now)
    expect(list.map((x) => x.c.id)).toEqual(['s2', 's1'])
    expect(list[1].warn).toBe(true)
  })
  it('a player cannot play two matches at the same time', () => {
    const other = { ...base, id: 'c2', time: '21:00' }
    expect(clashes(base, [base, other]).map((x) => x.id)).toEqual(['c2'])
    expect(clashes(base, [{ ...other, time: '22:00' }])).toEqual([])
  })
  it('a lineup is locked when full and every player said "I play" for this side', () => {
    expect(lineupProblem(['a', ''], 2, {}, 'a')).toBe('Choose 2 players')
    expect(lineupProblem(['a', 'a'], 2, {}, 'a')).toBe('Every player only once')
    expect(lineupProblem(['a', 's'], 2, { a: 'a', s: 'b' }, 'a')).toBe('waiting')
    expect(lineupProblem(['a', 's'], 2, { a: 'a', s: 'a' }, 'a')).toBe('')
  })
  it('downloaded challenges are checked', () => {
    const d = { ...base, status: 'sent' }
    expect(parseChallenge('c1', d)).toMatchObject({ id: 'c1', n: 3, status: 'sent' })
    expect(parseChallenge('c1', { ...d, n: 11 })).toBe(null)
    expect(parseChallenge('c1', { ...d, status: 'won' })).toBe(null)
    expect(parseChallenge('c1', { ...d, time: '7pm' })).toBe(null)
  })
})

describe('upcoming matches: who vs who (2.47.0)', () => {
  const ch = (id, status, date, time, b = 'b') => ({ id, a: 'a', b, names: ['PCR', 'Smash'], n: 6, venue: 'Court 1', date, time, status, locks: [false, false] })
  it('lists accepted and revealed matches that have not long started, soonest first', () => {
    const now = Date.parse('2026-12-21T12:00')
    const list = [ch('x', 'accepted', '2026-12-23', '18:00'), ch('y', 'revealed', '2026-12-21', '10:00'), ch('z', 'sent', '2026-12-22', '10:00'),
      ch('old', 'revealed', '2026-12-21', '08:00'), ch('open', 'accepted', '2026-12-22', '09:00', '')]
    expect(upcomingMatches(list, now).map((c) => c.id)).toEqual(['y', 'x'])
  })
  it('shows posters only of coming matches that have one', () => {
    const now = Date.parse('2026-12-23T12:00')
    const p = (id, status, date, time, poster) => ({ ...base, id, status, date, time, poster })
    const list = [p('late', 'accepted', '2026-12-24', '10:00', 5), p('soon', 'revealed', '2026-12-23', '18:00', 6), p('none', 'accepted', '2026-12-23', '19:00', 0),
      p('off', 'cancelled', '2026-12-24', '10:00', 7), p('over', 'revealed', '2026-12-23', '08:00', 8)]
    expect(matchPosters(list, now).map((c) => c.id)).toEqual(['soon', 'late'])
  })
  it('reads the time of the poster from the challenge, 0 without one', () => {
    const { id, ...d } = { ...base, status: 'accepted' }
    expect(parseChallenge(id, d).poster).toBe(0)
    expect(parseChallenge(id, { ...d, poster: { toMillis: () => 9 } }).poster).toBe(9)
  })
  it('writes the match as text, with the lineups once revealed', () => {
    const c = ch('x', 'accepted', '2026-12-23', '18:00')
    expect(matchText(c, { format: 'Six', day: 'Wed 23 Dec 18:00' })).toBe('Six · Wed 23 Dec 18:00 · Court 1\nPCR vs Smash')
    expect(matchText(c, { lineups: { a: ['A', 'B'], b: ['C', 'D'] } })).toBe('2026-12-23 18:00 · Court 1\nPCR vs Smash\n\nPCR: A, B\nSmash: C, D')
  })
})
