import { expect, it, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { bookingEvents, challengeEvents, entryEvents, matchEvents, reportEvents, teamEvents, tournamentEvents, userEvents, venueEvents } from '../push/events.js'
import { TEXTS, render } from '../push/texts.js'
import { validDoc } from '../push/notify.js'
import { CHANNELS, pushTarget } from '../src/lib/push.js'

vi.stubGlobal('window', { location: { origin: 'http://x', pathname: '/', hash: '' }, addEventListener() {}, dispatchEvent() {} })
const { PushView } = await import('../src/components/Push.jsx')

const teams = { x: { name: 'Xen', owner: 'cx', members: ['cx', 'x1'] }, y: { name: 'Yaw', owner: 'cy', members: ['cy', 'y1'] } }
const venue = { name: 'Club', city: 'Surabaya', tz: 7, admins: ['va'], active: true }
const look = { team: async (id) => teams[id] || null, venue: async () => venue, admins: async () => ['boss', 'va'], name: async (u) => `N-${u}` }
const brief = (list) => list.filter((e) => e.to.length).map((e) => [e.key, e.to, e.cat])

it('teams: new invitations only, and the captain hears who joined', async () => {
  const t = { name: 'Xen', owner: 'cx', members: ['cx'], invites: ['p1'] }
  expect(brief(await teamEvents('x', null, t, look))).toEqual([['team.invite', ['p1'], 'team']])
  expect(brief(await teamEvents('x', t, { ...t, invites: ['p1', 'p2'] }, look))).toEqual([['team.invite', ['p2'], 'team']])
  const joined = await teamEvents('x', t, { ...t, members: ['cx', 'p1'], invites: [] }, look)
  expect(brief(joined)).toEqual([['team.joined', ['cx'], 'team']])
  expect(render(joined[0].key, joined[0].values, 'id').body).toBe('N-p1 menerima undangan kamu.')
  expect(await teamEvents('x', t, { ...t, invites: [] }, look)).toEqual([])
  expect(await teamEvents('x', t, { ...t, invites: ['p1', 'p2'], deleted: true }, look)).toEqual([])
})

it('a starting level above 3.5: the administrators hear it once', async () => {
  const got = await userEvents('u1', null, { startWish: 5 }, look)
  expect(brief(got)).toEqual([['level.wish', ['boss', 'va'], 'admin']])
  expect(render(got[0].key, got[0].values, 'id')).toEqual({ title: 'Permintaan level 5.0', body: 'N-u1 minta mulai dari level 5.0. Setujui atau tolak.' })
  expect(await userEvents('u1', null, {}, look)).toEqual([])
  expect(await userEvents('u1', { startWish: 5 }, { startWish: 5 }, look)).toEqual([])
  expect(await userEvents('u1', { startWish: 5 }, {}, look)).toEqual([])
})

const ch = { a: 'x', b: 'y', names: ['Xen', 'Yaw'], venue: 'Club', date: '2026-12-26', time: '19:00', status: 'sent', locks: [false, false], host: '' }
it('challenges: every step goes to the people it concerns', async () => {
  const step = async (b, a) => brief(await challengeEvents('c', b && { ...ch, ...b }, { ...ch, ...a }, look))
  expect(await step(null, {})).toEqual([['challenge.sent', ['cy'], 'match']])
  expect(await step(null, { status: 'open', b: '', names: ['Xen', ''] })).toEqual([])
  expect(await step({}, { status: 'accepted' })).toEqual([['challenge.accepted', ['cx', 'x1', 'y1'], 'match']])
  expect(await step({ status: 'open', b: '' }, { status: 'accepted' })).toEqual([['challenge.accepted', ['cx', 'x1', 'y1'], 'match']])
  expect(await step({}, { status: 'declined' })).toEqual([['challenge.declined', ['cx'], 'match']])
  expect(await step({ status: 'accepted' }, { status: 'cancelled' })).toEqual([['challenge.cancelled', ['cx', 'x1', 'cy', 'y1'], 'match']])
  expect(await step({ status: 'accepted' }, { status: 'accepted', locks: [true, false] })).toEqual([['challenge.lock', ['cy'], 'match']])
  expect(await step({ status: 'accepted', locks: [true, false] }, { status: 'accepted', locks: [true, true] })).toEqual([['challenge.ready', ['cx', 'cy'], 'match']])
  expect(await step({ status: 'accepted', locks: [true, true] }, { status: 'revealed', locks: [true, true], host: 'cx' })).toEqual([['challenge.revealed', ['x1', 'cy', 'y1'], 'match']])
  expect(await step({ status: 'revealed' }, { status: 'revealed' })).toEqual([])
})

it('vice-captains hear what the captain hears; somebody who left the team does not', async () => {
  const vices = { ...look, team: async (id) => ({ ...teams[id], vices: id === 'x' ? ['x1', 'gone'] : ['y1'] }) }
  const step = async (b, a) => brief(await challengeEvents('c', b && { ...ch, ...b }, { ...ch, ...a }, vices))
  expect(await step(null, {})).toEqual([['challenge.sent', ['cy', 'y1'], 'match']])
  // a vice-captain may have accepted, so the captain is told too
  expect(await step({}, { status: 'accepted' })).toEqual([['challenge.accepted', ['cx', 'x1', 'cy', 'y1'], 'match']])
  expect(await step({}, { status: 'declined' })).toEqual([['challenge.declined', ['cx', 'x1'], 'match']])
  expect(await step({ status: 'accepted' }, { status: 'accepted', locks: [true, false] })).toEqual([['challenge.lock', ['cy', 'y1'], 'match']])
  // booked by the vice-captain: the captain hears the answer of the venue as well
  expect(brief(await bookingEvents('b', { ...bk, captain: 'x1' }, { ...bk, captain: 'x1', status: 'confirmed', decidedBy: 'va' }, vices))).toEqual([['booking.confirmed', ['x1', 'cx'], 'match']])
})

const bk = { venue: 'v', team: 'x', captain: 'cx', opponent: '', date: '2026-12-26', hour: 9, courts: [1, 2], status: 'pending', reason: '', decidedBy: '', expiresAt: Date.UTC(2026, 11, 25, 16, 30) }
it('bookings: venue admins and administrators hear of a new one (once), the captain of the answer', async () => {
  const made = await bookingEvents('b', null, bk, look)
  expect(brief(made)).toEqual([['booking.new', ['va'], 'venue'], ['booking.new', ['boss'], 'admin']])
  expect(made.map((e) => e.href)).toEqual(['#/partner', '#/admin?tab=bookings&venue=v'])
  // the deadline is on the clock of the venue (UTC+7)
  expect(render(made[0].key, made[0].values, 'id')).toEqual({ title: 'Booking baru: Club', body: 'Xen, Sab, 26 Des 09:00, lapangan 1, 2. Konfirmasi sebelum Jum, 25 Des 23:30.' })
  const step = async (b, a) => brief(await bookingEvents('b', { ...bk, ...b }, { ...bk, ...a }, look))
  expect(await step({}, { status: 'confirmed', decidedBy: 'va', opponent: 'y' })).toEqual([['booking.confirmed', ['cx', 'cy'], 'match']])
  expect(await step({}, { status: 'rejected', decidedBy: 'va', reason: 'Full' })).toEqual([['booking.rejected', ['cx'], 'match']])
  expect(await step({ status: 'confirmed' }, { status: 'cancelled', decidedBy: 'va' })).toEqual([['booking.cancelled', ['cx'], 'match']])
  // another court, also during the match: all players of both teams
  expect(await step({ status: 'confirmed', opponent: 'y' }, { status: 'confirmed', opponent: 'y', courts: [3, 2] })).toEqual([['booking.moved', ['cx', 'x1', 'cy', 'y1'], 'match']])
  expect(await step({ status: 'confirmed' }, { status: 'confirmed', opponent: 'y' })).toEqual([])
  const named = { ...look, venue: async () => ({ ...venue, courtNames: ['', '', 'Center'] }) }
  const [e] = await bookingEvents('b', { ...bk, status: 'confirmed' }, { ...bk, status: 'confirmed', courts: [3, 2] }, named)
  expect(render(e.key, e.values, 'id').body).toBe('Xen, Sab, 26 Des 09:00: sekarang di Center, lapangan 2 (sebelumnya lapangan 1, 2).')
  expect(render(e.key, e.values, 'en').body).toBe('Xen, Sat, 26 Dec 09:00: now on Center, court 2 (was court 1, 2).')
  expect(await step({}, { status: 'cancelled' })).toEqual([['booking.withdrawn', ['va'], 'venue'], ['booking.withdrawn', ['boss'], 'admin']])
  expect(await step({ status: 'confirmed' }, { status: 'done', decidedBy: 'va' })).toEqual([])
  expect(await step({}, { opponent: 'y' })).toEqual([])
})

it('administrators: venue registrations and reports; the owner of the venue hears of the approval', async () => {
  const req = { ...venue, pending: true, active: false, requestedBy: 'own' }
  expect(brief(await venueEvents('v', null, req, look))).toEqual([['venue.request', ['boss', 'va'], 'admin']])
  expect(brief(await venueEvents('v', req, { ...req, pending: undefined, active: true }, look))).toEqual([['venue.approved', ['own'], 'venue']])
  expect(await venueEvents('v', null, venue, look)).toEqual([])
  const r = await reportEvents('r', null, { by: 'p', name: 'Secret', note: 'Secret' }, look)
  expect(brief(r)).toEqual([['report.new', ['boss', 'va'], 'admin']])
  expect(JSON.stringify(render(r[0].key, r[0].values))).not.toContain('Secret')
  expect(await reportEvents('r', { status: 'open' }, { status: 'done' }, look)).toEqual([])
})

it('results: players who still have to confirm, again after a corrected score, not for votes', async () => {
  const [a, b] = [['a', 'b'], ['c', 'd']]
  const ok = (score) => `ok:${JSON.stringify([a, b, score, 0])}`
  const m = (score, extra = {}) => ({ owner: 'a', players: [...a, ...b], deleted: false, votes: { a: ok(score) }, json: JSON.stringify({ event: 'Friday', a, b, score, sets: null, result: 0 }), ...extra })
  const first = await matchEvents('m', null, m([6, 4]))
  expect(brief(first)).toEqual([['match.confirm', ['b', 'c', 'd'], 'result']])
  expect(render(first[0].key, first[0].values, 'en').body).toContain('Friday: 6-4.')
  expect(await matchEvents('m', m([6, 4]), m([6, 4], { votes: { a: ok([6, 4]), b: ok([6, 4]) } }))).toEqual([])
  expect(brief(await matchEvents('m', m([6, 4]), m([6, 3])))).toEqual([['match.confirm', ['b', 'c', 'd'], 'result']])
  expect(await matchEvents('m', m([6, 4]), m([6, 4], { deleted: true }))).toEqual([])
  // entered by the venue admin: the organiser who plays has to confirm too
  expect(brief(await matchEvents('m', null, m([6, 4], { votes: {} })))).toEqual([['match.confirm', ['a', 'b', 'c', 'd'], 'result']])
})

it('tournaments: only players who were added; team matches have their own messages', async () => {
  const t = { owner: 'a', name: 'Cup', members: ['a', 'b'], deleted: false }
  expect(brief(await tournamentEvents('t1', null, t))).toEqual([['tournament.added', ['b'], 'match']])
  expect(brief(await tournamentEvents('t1', t, { ...t, members: ['a', 'b', 'c'] }))).toEqual([['tournament.added', ['c'], 'match']])
  expect(await tournamentEvents('t1', t, { ...t, json: 'x' })).toEqual([])
  expect(await tournamentEvents('tcabc', null, t)).toEqual([])
})

it('both languages have the same texts and placeholders; an empty reason leaves no gap', () => {
  const holes = (x) => x.join(' ').match(/\{\w+\}/g)?.sort() || []
  expect(Object.keys(TEXTS.id)).toEqual(Object.keys(TEXTS.en))
  for (const k of Object.keys(TEXTS.en)) expect(holes(TEXTS.id[k]), k).toEqual(holes(TEXTS.en[k]))
  expect(render('booking.rejected', { venue: 'Club', when: { date: '2026-12-26', time: '09:00' }, reason: '' }, 'en').body).toBe('Club, Sat, 26 Dec 09:00.')
})

it('a tap opens only screens of the app; every message kind has an Android channel', () => {
  expect(pushTarget({ data: { href: '#/admin?tab=bookings&venue=v1' } })).toBe('#/admin?tab=bookings&venue=v1')
  for (const href of ['https://evil.test', 'javascript:alert(1)', '#/x"><b>', undefined]) expect(pushTarget({ data: { href } })).toBe(null)
  expect(CHANNELS.map(([k]) => k).sort()).toEqual(['admin', 'match', 'result', 'team', 'venue'])
})

it('the switch: question, on, off, blocked by Android, and nothing where push does not exist', () => {
  const html = (state, extra) => renderToStaticMarkup(h(PushView, { state, ...extra }))
  expect(html('none')).toBe('')
  expect(html('ask', { onLater: () => {} })).toMatch(/Turn on.*Not now/)
  expect(html('on')).toContain('Turn off')
  expect(html('off')).toContain('Turn on')
  expect(html('denied')).not.toContain('<button')
})

it('the worker accepts only documents it knows', () => {
  expect(validDoc('teams', 'Ab-9_z')).toBe(true)
  for (const [c, i] of [['photos', 'x'], ['__proto__', 'x'], ['teams', '../bans/x'], ['teams', ''], ['teams', null]]) expect(validDoc(c, i)).toBe(false)
})

it('tournament registration: partner, organiser and the waiting list hear what concerns them', async () => {
  const s = { approve: false, cats: [{ max: 1 }] }
  const of = (x) => ({ ...look, signup: async () => ({ ...s, ...x }), entries: async () => [{ cat: 0, status: 'in', approved: false, players: ['p3', 'p4'], at: 20 }] })
  const e = { signup: 'r1', owner: 'o', title: 'Cup', cat: 0, players: ['p1', 'p2'], status: 'invited', approved: false, by: 'p1', at: null }
  const inn = { ...e, status: 'in', by: 'p2', at: 10 }
  expect(brief(await entryEvents('x', null, e, of()))).toEqual([['entry.invite', ['p2'], 'match']])
  expect(brief(await entryEvents('x', e, { ...e, status: 'declined', by: 'p2' }, of()))).toEqual([['entry.declined', ['p1'], 'match']])
  expect(brief(await entryEvents('x', e, inn, of()))).toEqual([['entry.accepted', ['p1'], 'match']])
  expect(brief(await entryEvents('x', e, inn, of({ approve: true })))).toEqual([['entry.accepted', ['p1'], 'match'], ['entry.ask', ['o'], 'match']])
  expect(brief(await entryEvents('x', null, { ...inn, by: 'o', approved: true }, of()))).toEqual([['entry.added', ['p1', 'p2'], 'match']])
  expect(brief(await entryEvents('x', inn, { ...inn, status: 'cancelled', by: 'p1' }, of()))).toEqual([['entry.cancelled', ['p2'], 'match'], ['entry.up', ['p3', 'p4'], 'match']])
  // a pair that was behind them on the list cancels: nobody moves up
  expect(brief(await entryEvents('x', { ...inn, at: 30 }, { ...inn, at: 30, status: 'removed', by: 'o' }, of()))).toEqual([['entry.removed', ['p1', 'p2'], 'match']])
  expect(await entryEvents('x', inn, { ...inn, by: 'o' }, of())).toEqual([])
  expect(validDoc('entries', 'r1_0_abc')).toBe(true)
})
