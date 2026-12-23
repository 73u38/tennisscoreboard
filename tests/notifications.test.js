import { expect, it } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { notifications } from '../src/lib/notifications.js'
import { lockSteps, startsAt, timeLeft, urgency } from '../src/lib/challenge.js'
import Icon, { ICONS } from '../src/components/Icon.jsx'

const H = 3600000
const teams = [
  { id: 'x', name: 'Xen', owner: 'cap', members: ['cap', 'p1', 'p2'], invites: [] },
  { id: 'y', name: 'Yaw', owner: 'cy', members: ['cy', 'q1'], invites: ['p1'] },
]
const ch = { id: 'c1', a: 'x', b: 'y', names: ['Xen', 'Yaw'], n: 3, booking: 'bk', venue: 'Club', date: '2026-12-20', time: '19:00', locks: [false, false], host: '', match: '', invite: '' }
const start = startsAt(ch)

it('nothing without an account; results to confirm come first', () => {
  expect(notifications({ uid: '', confirm: 3 })).toEqual([])
  expect(notifications({ uid: 'p1', confirm: 2, teams, now: start - 100 * H }).map((n) => n.id)).toEqual(['confirm', 'invite:y'])
})

it('the captain answers a challenge; nobody else is asked to', () => {
  const sent = { ...ch, status: 'sent', updatedAt: start - 50 * H }
  const now = start - 40 * H
  expect(notifications({ uid: 'cy', teams, challenges: [sent], now })).toMatchObject([{ id: 'c1:b', icon: 'swords', href: '#/team/challenges', title: 'Xen challenged Yaw' }])
  expect(notifications({ uid: 'q1', teams, challenges: [sent], now })).toEqual([])
  expect(notifications({ uid: 'cap', teams, challenges: [sent], now })).toEqual([])
})

it('a vice-captain gets what the captain gets', () => {
  const vt = teams.map((t) => (t.id === 'y' ? { ...t, vices: ['q1'] } : t))
  const sent = { ...ch, status: 'sent', updatedAt: start - 50 * H }
  expect(notifications({ uid: 'q1', teams: vt, challenges: [sent], now: start - 40 * H })).toMatchObject([{ title: 'Xen challenged Yaw' }])
  const both = { ...ch, status: 'accepted', locks: [true, true], updatedAt: start - 50 * H }
  expect(notifications({ uid: 'q1', teams: vt, challenges: [both], now: start - 2 * H })).toMatchObject([{ icon: 'eye' }])
})

it('an accepted match asks every team that has not locked; the urgency grows towards the start', () => {
  const acc = { ...ch, status: 'accepted', locks: [false, true], updatedAt: start - 50 * H }
  const far = notifications({ uid: 'cap', teams, challenges: [acc], now: start - 30 * H })
  expect(far).toMatchObject([{ id: 'c1:a', icon: 'lock', href: '#/team/challenges', title: 'Lock your lineup: Xen vs Yaw', level: 'ok' }])
  expect(notifications({ uid: 'p2', teams, challenges: [acc], now: start - 2 * H })[0]).toMatchObject({ title: 'Lineup for Xen vs Yaw', level: 'soon' })
  // Yaw already locked: nothing for them
  expect(notifications({ uid: 'cy', teams, challenges: [acc], now: start - 2 * H })).toEqual([])
  const both = { ...acc, locks: [true, true] }
  expect(notifications({ uid: 'cy', teams, challenges: [both], now: start - 2 * H })).toMatchObject([{ icon: 'eye', title: 'Both lineups locked: Xen vs Yaw' }])
  expect(notifications({ uid: 'q1', teams, challenges: [both], now: start - 2 * H })).toEqual([])
})

it('after a missed lock the captains are reminded that a played match can still be entered', () => {
  const acc = { ...ch, status: 'accepted', locks: [false, false], updatedAt: start - 50 * H }
  expect(notifications({ uid: 'cap', teams, challenges: [acc], now: start + 2 * H })).toMatchObject([{ icon: 'clock', title: 'Played Xen vs Yaw?' }])
  expect(notifications({ uid: 'cap', teams, challenges: [acc], now: start + 50 * H })).toEqual([])
})

it('lock steps: pick, "I play", lock, reveal; the captain’s own “I play” comes with the lock', () => {
  const at = (r) => r.steps.map((s) => s.state)
  expect(at(lockSteps({ n: 3, side: 'a', captain: 'cap' }))).toEqual(['now', 'todo', 'todo', 'todo'])
  const half = lockSteps({ n: 3, players: ['cap', 'p1', 'p2'], picks: { p1: 'a' }, side: 'a', captain: 'cap' })
  expect(at(half)).toEqual(['done', 'now', 'todo', 'todo'])
  expect(half.waiting).toEqual(['p2'])
  expect(at(lockSteps({ n: 3, players: ['cap', 'p1', 'p2'], picks: { p1: 'a', p2: 'a' }, side: 'a', captain: 'cap' }))).toEqual(['done', 'done', 'now', 'todo'])
  expect(at(lockSteps({ n: 3, players: ['cap', 'p1', 'p2'], locked: true, side: 'a', captain: 'cap' }))).toEqual(['done', 'done', 'done', 'now'])
  expect(at(lockSteps({ n: 3, players: ['cap', 'p1', 'p2'], locked: true, side: 'a', captain: 'cap', revealed: true }))).toEqual(['done', 'done', 'done', 'done'])
})

it('time left and urgency of a deadline', () => {
  expect(timeLeft(10 * H, 0)).toBe('10 h left')
  expect(timeLeft(72 * H, 0)).toBe('3 days left')
  expect(timeLeft(20 * 60000, 0)).toBe('20 min left')
  expect(timeLeft(0, 5)).toBe('time is up')
  expect([urgency(2 * H, 0), urgency(10 * H, 0), urgency(30 * H, 0), urgency(-1, 0)]).toEqual(['soon', 'today', 'ok', 'late'])
})

it('icons are hidden from screen readers unless they stand alone with a label', () => {
  expect(ICONS).toContain('lock')
  expect(renderToStaticMarkup(h(Icon, { name: 'lock' }))).toContain('aria-hidden="true"')
  const alone = renderToStaticMarkup(h(Icon, { name: 'check', label: 'done' }))
  expect(alone).toContain('role="img"')
  expect(alone).toContain('aria-label="done"')
  expect(renderToStaticMarkup(h(Icon, { name: 'nope' }))).toBe('')
})

it('the owner of a tournament sees who asks to run it with him', () => {
  const joins = [{ tournament: 't1', title: 'Open Cup', uid: 'p9', name: 'Bo', at: start }]
  const [n] = notifications({ uid: 'cap', joins, now: start })
  expect(n).toMatchObject({ id: 'join:t1:p9', href: '#/padel/t1', at: start })
  expect(n.title).toContain('Bo')
  expect(n.title).toContain('Open Cup')
})
