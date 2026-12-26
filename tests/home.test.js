import { describe, it, expect } from 'vitest'
import { homeMatch } from '../src/lib/home.js'

const now = Date.parse('2026-12-26T12:00')
const team = (id, owner, members, extra = {}) => ({ id, owner, members, vices: [], ...extra })
const ch = (id, a, b, date, extra = {}) => ({ id, a, b, names: [a, b], date, time: '10:00', status: 'accepted', locks: [false, false], ...extra })
const teams = [team('t1', 'me', ['me', 'x']), team('t2', 'y', ['y', 'me']), team('t3', 'z', ['z'])]
const lock = (id) => ({ id, icon: 'lock' })

describe('homeMatch', () => {
  it('picks the soonest match of the own teams and gives its lock its own button', () => {
    const items = [lock('late:a'), lock('soon:b'), { id: 'confirm', icon: 'checkCircle' }]
    const r = homeMatch({ uid: 'me', teams, now, items, challenges: [ch('late', 't1', 't3', '2026-12-29'), ch('other', 't3', 't9', '2026-12-26', { time: '13:00' }), ch('soon', 't3', 't1', '2026-12-27')] })
    expect(r.next.id).toBe('soon')
    expect(r.lock).toBe(true)
    expect(r.rest.map((n) => n.id)).toEqual(['late:a', 'confirm'])
  })
  it('a player who does not run the team keeps the notification and only views the match', () => {
    const items = [lock('c:a')]
    const r = homeMatch({ uid: 'me', teams, now, items, challenges: [ch('c', 't2', 't3', '2026-12-27')] })
    expect(r).toMatchObject({ lock: false, rest: items })
    expect(r.next.id).toBe('c')
  })
  it('nothing without an account, a team or a coming match', () => {
    const challenges = [ch('c', 't1', 't3', '2026-12-20')]
    expect(homeMatch({ teams, challenges, now }).next).toBe(null)
    expect(homeMatch({ uid: 'me', teams, challenges, now })).toEqual({ next: null, lock: false, rest: [] })
  })
})
