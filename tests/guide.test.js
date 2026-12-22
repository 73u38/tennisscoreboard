import { describe, it, expect } from 'vitest'
import { cupGuide, teamGuide } from '../src/lib/guide.js'
import { newCup } from '../src/lib/cup.js'

const H = 3600000
const now = Date.parse('2026-12-22T10:00')
const day = '2026-12-24'
const team = (x = {}) => ({ id: 't1', name: 'PCR', owner: 'me', members: ['me', 'p2'], invites: [], ...x })
const booking = (x = {}) => ({ id: 'b1', team: 't1', status: 'confirmed', start: now + 48 * H, ...x })
const match = (x = {}) => ({ id: 'c1', a: 't1', b: 't2', names: ['PCR', 'Rivals'], n: 2, booking: 'b1', venue: 'Court', date: day, time: '10:00',
  status: 'accepted', locks: [false, false], updatedAt: now - H, ...x })
const run = (x) => teamGuide({ uid: 'me', now, ...x })
const at = (g) => [g.done, g.now?.key, g.now?.state]

describe('team guide', () => {
  it('leads from logging in to a locked lineup', () => {
    expect(at(teamGuide({ now }))).toEqual([0, 'account', 'now'])
    expect(at(run({}))).toEqual([1, 'team', 'now'])
    expect(at(run({ teams: [team({ members: ['me'] })] }))).toEqual([2, 'players', 'now'])
    expect(at(run({ teams: [team()] }))).toEqual([3, 'court', 'now'])
    expect(at(run({ teams: [team()], bookings: [booking()] }))).toEqual([4, 'opponent', 'now'])
    expect(at(run({ teams: [team()], bookings: [booking()], challenges: [match()] }))).toEqual([5, 'lineup', 'now'])
    const g = run({ teams: [team()], bookings: [booking()], challenges: [match({ locks: [true, false] })] })
    expect(g).toMatchObject({ done: 6, total: 6, ready: true, now: null, pending: false })
    expect(g.match.id).toBe('c1')
  })
  it('names the team that invited the player', () => {
    const g = run({ teams: [team({ owner: 'x', members: ['x'], invites: ['me'] })] })
    expect(g.now.text).toContain('PCR invited you')
  })
  it('waits for others: invited players, an answer, the venue', () => {
    expect(run({ teams: [team({ members: ['me'], invites: ['p2'] })] }).now.state).toBe('wait')
    const sent = { teams: [team()], bookings: [booking()], challenges: [match({ status: 'sent' })] }
    expect(at(run(sent))).toEqual([4, 'opponent', 'wait'])
    expect(run({ teams: [team()], bookings: [booking({ status: 'pending', expiresAt: now + H })], challenges: [match({ locks: [true, true] })] }).pending).toBe(true)
  })
  it('a challenge or board match of another team needs no own booking', () => {
    const incoming = match({ a: 't2', b: 't1', names: ['Rivals', 'PCR'], status: 'sent' })
    const g = run({ teams: [team()], challenges: [incoming] })
    expect(at(g)).toEqual([4, 'opponent', 'now'])
    expect(g.now.text).toContain('Rivals challenged you')
  })
  it('players who are not captain wait for the captain, then say "I play"', () => {
    const t = team({ owner: 'cap', members: ['cap', 'me'] })
    expect(at(run({ teams: [t] }))).toEqual([3, 'court', 'wait'])
    expect(at(run({ teams: [t], challenges: [match()] }))).toEqual([5, 'lineup', 'now'])
    expect(run({ teams: [t], challenges: [match()], picks: { c1: 'a' } }).ready).toBe(true)
  })
  it('starts again at the court once the match or booking is over', () => {
    const past = { teams: [team()], bookings: [booking({ start: now - 5 * H })], challenges: [match({ status: 'revealed', locks: [true, true], date: '2026-12-22', time: '05:00' })] }
    expect(at(run(past))).toEqual([3, 'court', 'now'])
    expect(at(run({ teams: [team()], bookings: [booking({ status: 'cancelled' })], challenges: [match({ status: 'declined' })] }))).toEqual([3, 'court', 'now'])
  })
  it('follows the team that is furthest', () => {
    const g = run({ teams: [team({ id: 't0', name: 'New', members: ['me'] }), team()], bookings: [booking()] })
    expect(g.team.id).toBe('t1')
  })
})

describe('tournament guide', () => {
  const form = { name: 'Cup', date: day, venue: '' }
  const cup = (x = {}) => newCup({ name: 'Cup', date: day, venue: 'Club', teams: [['A', 'B'], ['C', 'D']], groups: 0, ...x })
  it('leads through the form', () => {
    expect(at(cupGuide({ form }))).toEqual([0, 'details', 'now'])
    expect(at(cupGuide({ form: { ...form, venue: 'Club' } }))).toEqual([1, 'pairs', 'now'])
    expect(at(cupGuide({ form: { ...form, venue: 'Club' }, pairs: 4 }))).toEqual([2, 'create', 'now'])
  })
  it('goes on after the tournament is created', () => {
    expect(at(cupGuide({ t: cup() }))).toEqual([3, 'online', 'now'])
    expect(at(cupGuide({ t: cup({ venue: '' }) }))).toEqual([2, 'details', 'now'])
    const t = { ...cup(), owner: 'me' }
    expect(at(cupGuide({ t }))).toEqual([4, 'play', 'now'])
    t.rounds[0].matches[0].score = [6, 2]
    expect(cupGuide({ t }).ready).toBe(true)
  })
})
