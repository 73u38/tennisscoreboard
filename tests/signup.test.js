import { describe, expect, it } from 'vitest'
import { newCup, replacePair, replaceable, resolve } from '../src/lib/cup.js'
import { notifications } from '../src/lib/notifications.js'
import { setSets } from '../src/lib/padel.js'
import { computeRatings, matchStatus, recordTournament } from '../src/lib/rating.js'
import { blankReg, catFull, closesAt, drawDraft, entryOf, levelProblem, parseSignup, placeOf, places, readLimits, regProblem, signupState } from '../src/lib/signup.js'

const ts = (ms) => ({ toMillis: () => ms })
const raw = { owner: 'o', name: 'Cup', date: '2027-02-13', closes: ts(1000), open: true, deleted: false, tournament: '', rated: true, calibrating: true, waitlist: true, approve: false,
  cats: [{ name: 'Open', max: 2, from: null, to: 2.5 }, { name: 'Mixed', max: 4, from: null, to: null }], setup: '{"courts":3,"cats":[{"groups":"1"}]}' }
const s = parseSignup('r1', raw)
const e = (a, b, at, x = {}) => ({ id: `r1_0_${a}`, signup: 'r1', cat: 0, players: [a, b], status: 'in', approved: false, at, created: at, ...x })

describe('registration', () => {
  it('reads the form: comma as decimal, empty = no limit, and says what is wrong', () => {
    expect(readLimits({ name: ' A ', max: '8', from: '', to: '2,5' })).toEqual({ name: 'A', max: 8, from: null, to: 2.5 })
    const r = { ...blankReg(), closeDate: '2027-01-10', closeTime: '21:00' }
    const now = closesAt(r) - 1000
    const cat = (x) => [readLimits({ name: 'A', max: '8', from: '', to: '', ...x })]
    expect(regProblem(r, cat({}), now)).toBeNull()
    expect(regProblem(r, cat({}), now + 2000)).toMatch(/passed/)
    expect(regProblem(blankReg(), cat({}), now)).toMatch(/Choose when/)
    expect(regProblem(r, cat({ max: '1' }), now)).toMatch(/A: between/)
    expect(regProblem(r, cat({ from: '3', to: '2' }), now)).toMatch(/above/)
    expect(regProblem(r, cat({ to: '9' }), now)).toMatch(/0\.5 and 7/)
  })
  it('closes by itself, and is over once the tournament exists', () => {
    expect([signupState(s, 999), signupState(s, 1000), signupState({ ...s, open: false }, 1), signupState({ ...s, tournament: 'c1' }, 1)]).toEqual(['open', 'closed', 'closed', 'drawn'])
    expect(parseSignup('r1', { ...raw, deleted: true })).toBeNull()
  })
  it('the first complete pairs have a place, the others wait and move up', () => {
    const list = [e('e', 'f', 3), e('a', 'b', 1), e('c', 'd', 2), e('g', 'h', 0, { status: 'invited' })]
    expect(placeOf(s, list, list[0])).toEqual({ in: 'waiting', nr: 1 })
    expect(places(s, list, 0).invited).toHaveLength(1)
    const off = list.map((x) => (x.players[0] === 'a' ? { ...x, status: 'cancelled' } : x))
    expect(placeOf(s, off, off[0])).toEqual({ in: 'placed', nr: 2 })
    expect([catFull(s, list, 0), catFull({ ...s, waitlist: false }, list, 0), catFull({ ...s, waitlist: false }, off.slice(1), 0)]).toEqual([false, true, false])
  })
  it('a player counts with one pair per category; an unanswered invitation does not block the partner', () => {
    const list = [e('a', 'b', 1), e('c', 'b', 2), e('x', 'y', 3, { status: 'invited' })]
    expect(places(s, list, 0).twice.map((x) => x.id)).toEqual(['r1_0_c'])
    expect([!!entryOf(list, 'x', 0), !!entryOf(list, 'y', 0), !!entryOf(list, 'b', 0), !!entryOf(list, 'b', 1)]).toEqual([true, false, true, false])
  })
  it('with approval a pair has a place only after the organiser accepted it', () => {
    const list = [e('a', 'b', 1), e('c', 'd', 2, { approved: true })]
    const p = places({ ...s, approve: true }, list, 0)
    expect([p.asking.length, p.placed[0].id]).toEqual([1, 'r1_0_c'])
  })
  it('checks level and calibration; a private profile and a flag are never explained', () => {
    const ok = { rating: 2.5, calibrating: false, flagged: false, played: 9 }
    const strict = { ...s, calibrating: false }
    expect(levelProblem(strict, 0, ok)).toBeNull()
    expect(levelProblem(s, 0, { ...ok, rating: 2.51 })).toMatch(/2\.51/)
    expect(levelProblem(s, 0, { ...ok, rating: 2.51 }, { shown: false })).toBe('Does not meet the level requirement')
    expect(levelProblem(s, 0, { ...ok, calibrating: true, played: 2 })).toBeNull()
    expect(levelProblem(strict, 1, { ...ok, calibrating: true, played: 2 })).toBe('Still calibrating after 2 matches')
    expect(levelProblem(strict, 1, { ...ok, flagged: true })).toBe('Level is not settled yet')
  })
  it('a partner invitation is a notification for the partner only', () => {
    const entries = [e('a', 'b', 1, { status: 'invited', title: 'Cup' })]
    expect(notifications({ uid: 'b', entries })[0]).toMatchObject({ href: '#/signup/r1', title: 'Partner invitation: Cup' })
    expect(notifications({ uid: 'a', entries })).toEqual([])
  })
})

describe('from the registration to the rating', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']
  const accounts = Object.fromEntries(ids.map((x) => [x, { id: x, name: `P ${x.toUpperCase()} & Co`, start: 3 }]))
  const wide = { ...s, cats: [{ ...s.cats[0], max: 8 }, s.cats[1]] }
  const draft = drawDraft(wide, [e('a', 'b', 1), e('c', 'd', 2), e('e', 'f', 3), e('g', 'h', 4)], accounts, (name) => ({ name, groups: 'auto', advance: 2, third: false }))
  const cup = () => ({ ...newCup({ ...draft, categories: draft.cats.map((c) => ({ ...c, teams: c.pairs, groups: 0 })) }), owner: 'o' })
  it('categories without two pairs stay out, the stored settings come back', () => {
    expect(draft).toMatchObject({ signup: 'r1', rated: true, courts: 3, step: 3 })
    expect(draft.cats.map((c) => [c.name, c.groups, c.pairs.length])).toEqual([['Open', '1', 4]])
    expect(drawDraft(s, [], accounts, () => ({}))).toBeNull()
  })
  it('knockout results reach the match list, also of pairs known only from earlier results, and count after 24 hours', () => {
    let t = cup()
    expect([t.rated, t.signup, Object.keys(t.profiles).length]).toEqual([true, 'r1', 8])
    t = setSets(setSets(t, 0, 0, [[6, 1], [6, 1]]), 0, 1, [[6, 2], [6, 2]])
    const f = t.rounds.length - 1
    const c = t.rounds[f].matches.findIndex((m) => m.stage === 'F')
    t = setSets(t, f, c, [[6, 3], [3, 6], [6, 4]])
    const list = recordTournament([], t, '2026-12-25T10:00:00.000Z')
    expect(list).toHaveLength(3)
    const final = list.find((m) => m.round === f + 1)
    expect(final.a.concat(final.b).every((x) => ids.includes(x))).toBe(true)
    const at = Date.parse('2026-12-25T10:00:00.000Z')
    expect(matchStatus(final, at + 23 * 3600000).state).toBe('waiting')
    expect(matchStatus(final, at + 25 * 3600000)).toMatchObject({ state: 'confirmed', auto: true })
    // entered again unchanged: the 24 hours go on; corrected: they start again
    expect(recordTournament(list, t, '2026-12-25T12:00:00.000Z').find((m) => m.id === final.id).scoredAt).toBe(final.scoredAt)
    expect(recordTournament(list, setSets(t, f, c, [[6, 0], [6, 0]]), '2026-12-25T12:00:00.000Z').find((m) => m.id === final.id).scoredAt).toBe('2026-12-25T12:00:00.000Z')
    const rating = computeRatings(Object.values(accounts), list.map((m) => ({ ...m, online: false })))
    expect(rating[final.a[0]].rating).toBeGreaterThan(3)
  })
  it('a pair is replaced until its first score', () => {
    const t = cup()
    const n = replacePair(t, 0, [accounts.i, accounts.j])
    expect(n.teams[0].players).toEqual([accounts.i.name, accounts.j.name])
    expect([Object.values(n.profiles).includes('a'), Object.values(n.profiles).includes('i')]).toEqual([false, true])
    expect(resolve(n).rounds[0].matches.flatMap((m) => [...m.a, ...m.b])).toContain(accounts.i.name)
    expect(() => replacePair(t, 0, [accounts.i, accounts.c])).toThrow(/already plays/)
    const m = resolve(t).rounds[0].matches.findIndex((x) => x.ta === 0 || x.tb === 0)
    expect(replaceable(setSets(t, 0, m, [[6, 0], [6, 0]]), 0)).toBe(false)
  })
})
