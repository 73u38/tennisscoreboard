import { describe, expect, it, vi } from 'vitest'
import { newTournament, setSets, editTournament, activePlayers } from '../src/lib/padel.js'
import { START_MAX, startFields, CALIBRATION, CALIBRATION_MAX, CLIMB, FLAG_KEEP, U_DONE, U_MIN, U_START, computeRatings, comebackWeight, IDLE_FROM, IDLE_FULL, idleUncertainty, U_IDLE, expected, expectedShare, levelEligible, LEVELS, tierOf,
  cachedRatings, joinStatus, matchStatus, missingResults, newPlayer, nextUncertainty, pendingResults, recordTournament, signature } from '../src/lib/rating.js'

const P = (...s) => s.map((start, i) => ({ id: 'abcdefgh'[i], name: 'ABCDEFGH'[i], start }))
const M = (i, result, score = [6, 3], a = ['a', 'b'], b = ['c', 'd']) => ({ id: `m${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, a, b, score, result })

describe('rating', () => {
  it('equal teams: winners go up, losers go down by about the same amount (gains 3% larger)', () => {
    const r = computeRatings(P(3, 3, 3, 3), [M(0, 0)])
    expect(r.a.rating).toBeGreaterThan(3)
    expect(r.a.rating).toBe(r.b.rating)
    expect(r.a.rating - 3).toBeCloseTo((3 - r.c.rating) * 1.03, 2)
    expect(expected(3, 3)).toBe(0.5)
  })
  it('beating a stronger pair gives more than beating a weaker pair', () => {
    const up = computeRatings(P(2.5, 2.5, 4, 4), [M(0, 0)]).a
    const easy = computeRatings(P(4, 4, 2.5, 2.5), [M(0, 0)]).a
    expect(up.history[0].change).toBeGreaterThan(easy.history[0].change * 3)
    expect(easy.history[0].change).toBeGreaterThan(0)
  })
  it('a clear win counts more than a narrow one', () => {
    const big = computeRatings(P(3, 3, 3, 3), [M(0, 0, [6, 0])]).a.rating
    const close = computeRatings(P(3, 3, 3, 3), [M(0, 0, [6, 5])]).a.rating
    expect(big).toBeGreaterThan(close)
  })
  it('hybrid: half the win, half the share of games won', () => {
    // settled players (K 0.2): equal teams, 6-3 → 0.2 × (½ × 1 + ½ × 6/9 − 0.5) × 1.03 = +0.07
    const warm = Array.from({ length: CALIBRATION }, (_, i) => M(i, 'draw', [6, 6]))
    const after = (m) => computeRatings(P(3, 3, 3, 3), [...warm, { ...m, id: 'z', date: '2026-02-01' }]).a.history.at(-1).change
    expect(after(M(9, 0, [6, 3]))).toBeCloseTo(0.07, 2)
    expect(after(M(9, 0, [6, 0]))).toBeGreaterThan(after(M(9, 0, [6, 3])))
    expect(after(M(9, 0, [6, 3]))).toBeGreaterThan(after(M(9, 0, [7, 6])))
    expect(expectedShare(3, 3)).toBe(0.5)
    expect(expectedShare(4, 3)).toBeCloseTo(0.66, 2)
    expect(expected(4, 3)).toBeCloseTo(0.86, 2)
  })
  it('a win never lowers a rating; a close loss to a much stronger pair can raise it', () => {
    const fav = computeRatings(P(5, 5, 2.5, 2.5), [M(0, 0, [7, 6])])
    expect(fav.a.history[0].change).toBeGreaterThan(0)
    const brave = computeRatings(P(2.5, 2.5, 4.5, 4.5), [M(0, 1, [6, 7])])
    expect(brave.a.history[0].change).toBeGreaterThan(0)
    expect(brave.a.lost).toBe(1)
    const thrashed = computeRatings(P(2.5, 2.5, 4.5, 4.5), [M(0, 1, [0, 6])])
    expect(thrashed.a.history[0].change).toBeLessThan(0)
  })
  it('no match leaves a rating stuck: every win or loss moves it by at least 0.01', () => {
    const ms = Array.from({ length: 60 }, (_, i) => M(i, i % 3 ? 0 : 1, [[6, 4], [7, 6], [5, 7], [6, 7], [6, 0]][i % 5]))
      .map((m, i) => ({ ...m, date: '2026-01-01', order: i }))
    for (const start of [[3, 3, 3, 3], [2, 2, 5, 5], [5, 5, 2, 2]]) {
      const r = computeRatings(P(...start), ms)
      for (const p of Object.values(r)) expect(p.history.every((h) => Math.abs(h.change) >= 0.01)).toBe(true)
    }
  })
  it('calibration moves faster and ends once the results confirm the level', () => {
    const r = computeRatings(P(3, 3, 3, 3), Array.from({ length: 12 }, (_, i) => M(i, i % 2)))
    const size = r.a.history.map((h) => Math.abs(h.change))
    expect(size[0]).toBeGreaterThan(size[8])
    expect(r.a.calibrating).toBe(false)
    expect(r.a.history[0].calibrating).toBe(true)
    expect(r.a.history.at(-1).calibrating).toBeUndefined()
    expect(computeRatings(P(3, 3, 3, 3), [M(0, 0)]).a.calibrating).toBe(true)
  })
  it('never leaves 0.5 … 7', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ ...M(0, 0, [6, 0]), id: `x${i}`, order: i }))
    const r = computeRatings(P(6.8, 6.8, 0.6, 0.6), many)
    expect(r.a.rating).toBeLessThanOrEqual(7)
    expect(r.c.rating).toBeGreaterThanOrEqual(0.5)
    const s = computeRatings(P(3, 3, 3, 3), many)
    expect([s.a.rating, s.c.rating].every((v) => v >= 0.5 && v <= 7)).toBe(true)
  })
  it('history adds up to the rating, whatever the order of the list', () => {
    const ms = Array.from({ length: 15 }, (_, i) => M(i, [0, 1, 'draw', 1][i % 4], [6, i % 6]))
    const r = computeRatings(P(2, 3, 4, 5), ms)
    const back = computeRatings(P(2, 3, 4, 5), [...ms].reverse())
    expect(back).toEqual(r)
    for (const p of Object.values(r)) {
      expect(p.start + p.history.reduce((s, h) => s + h.change, 0)).toBeCloseTo(p.rating, 6)
      expect(p.won + p.drawn + p.lost).toBe(p.played)
    }
  })
  it('a tier for every whole level', () => {
    expect([0.5, 0.99, 1, 2.99, 3, 3.99, 4, 5, 6, 7].map((v) => tierOf(v).name)).toEqual(['Rookie', 'Rookie', 'Beginner', 'Bronze', 'Silver', 'Silver', 'Gold', 'Platinum', 'World Player', 'World Player'])
  })
  it('level choices and registration', () => {
    expect(LEVELS.map(([v]) => v)).toEqual(Array.from({ length: 14 }, (_, i) => 0.5 + i / 2))
    const p = newPlayer(' Rina ', 3)
    expect(p.name).toBe('Rina')
    expect(() => newPlayer('rina', 2, [p])).toThrow('already registered')
    expect(() => newPlayer('X', 9)).toThrow()
  })
})

describe('long break (hidden confidence)', () => {
  const day = (n) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString()
  const N = 12
  const settled = Array.from({ length: N }, (_, i) => ({ ...M(i, i % 2, i % 2 ? [10, 12] : [12, 10]), date: day(i) }))
  const back = (gap, k = 1) => [...settled, ...Array.from({ length: k }, (_, i) => ({ ...M(0, 0, [12, 4]), id: `z${i}`, date: day(N - 1 + gap + i) }))]
  const run = (ms) => computeRatings(P(3, 3, 3, 3), ms).a
  const firstMove = (gap) => run(back(gap)).history.at(-1).change
  it('the uncertainty only grows from the first counted day, up to a limit, and never shrinks', () => {
    expect(idleUncertainty(U_MIN, IDLE_FROM - 1)).toBe(U_MIN)
    expect(idleUncertainty(U_MIN, 60)).toBeGreaterThan(idleUncertainty(U_MIN, IDLE_FROM))
    expect(idleUncertainty(U_MIN, 5000)).toBe(U_IDLE)
    expect(idleUncertainty(0.9, 5000)).toBe(0.9)
    expect(idleUncertainty(U_MIN, NaN)).toBe(U_MIN)
    expect(comebackWeight(IDLE_FROM - 1)).toBe(0)
    expect(comebackWeight(NaN)).toBe(0)
    expect(comebackWeight(90)).toBeCloseTo(0.5, 5)
    expect(comebackWeight(IDLE_FULL * 5)).toBe(1)
  })
  it('gradual: nothing under a month, a little after a month, more the longer the break', () => {
    expect(firstMove(29)).toBe(firstMove(1))
    expect(firstMove(30)).toBeGreaterThan(firstMove(1))
    expect(firstMove(30)).toBeLessThan(firstMove(1) * 1.5)
    expect(firstMove(90)).toBeGreaterThan(firstMove(30))
    expect(firstMove(180)).toBeGreaterThan(firstMove(90))
    expect(firstMove(2000)).toBeLessThan(1)
  })
  it('the break itself never changes the rating, and only the player who was away moves faster', () => {
    expect(run(back(365)).history.at(-1).before).toBe(run(settled).rating)
    const pair = (gap) => {
      const ms = back(gap)
      // c and d keep playing during the break of a and b
      const players = [...P(3, 3, 3, 3), ...['e', 'f'].map((id) => ({ id, name: id, start: 3 }))]
      const busy = Array.from({ length: Math.floor(gap / 20) }, (_, i) => ({ ...M(0, i % 2, i % 2 ? [10, 12] : [12, 10], ['c', 'd'], ['e', 'f']), id: `y${i}`, date: day(N + i * 20) }))
      return computeRatings(players, [...ms, ...busy])
    }
    const r = pair(365)
    expect(Math.abs(r.a.history.at(-1).change)).toBeGreaterThan(Math.abs(r.c.history.at(-1).change))
    expect(r.c.comeback).toBe(0)
  })
  it('expected results settle the player again; the calibration label does not come back', () => {
    const calm = Array.from({ length: 4 }, (_, i) => ({ ...M(0, i % 2, i % 2 ? [10, 12] : [12, 10]), id: `z${i}`, date: day(N + 365 + i) }))
    expect(run([...settled, calm[0]]).comeback).toBeGreaterThan(0)
    const r = run([...settled, ...calm])
    expect(r.comeback).toBe(0)
    expect(r.calibrating).toBe(false)
    expect(r.history.at(-1).calibrating).toBeUndefined()
  })
})

describe('auto calibration', () => {
  // a: registers at 2 but wins 6-0 6-0 every match, each time with a new level-2 partner against a new level-2 pair
  const smurf = (n, start = 2) => {
    const players = [{ id: 's', name: 'S', start }, ...Array.from({ length: 3 * n }, (_, i) => ({ id: `x${i}`, name: `X${i}`, start: 2 }))]
    const ms = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, a: ['s', `x${3 * i}`],
      b: [`x${3 * i + 1}`, `x${3 * i + 2}`], score: [12, 0], sets: [[6, 0], [6, 0]], result: 0 }))
    return computeRatings(players, ms).s
  }
  it('the uncertainty starts at 1.0, shrinks with normal results and grows with surprising ones', () => {
    expect(computeRatings(P(3, 3, 3, 3), []).a.uncertainty).toBe(U_START)
    expect(nextUncertainty(1, 0.1)).toBeCloseTo(0.72, 5)
    expect(nextUncertainty(0.5, 0.5)).toBeGreaterThan(0.5)
    expect(nextUncertainty(0.16, 0)).toBe(U_MIN)
    expect(nextUncertainty(1, 0.5)).toBe(U_START)
  })
  it(`results as expected end calibration after ${CALIBRATION} matches`, () => {
    const close = Array.from({ length: CALIBRATION }, (_, i) => M(i, i % 2, i % 2 ? [10, 12] : [12, 10]))
    const r = computeRatings(P(3, 3, 3, 3), close)
    expect(r.a.uncertainty).toBeLessThanOrEqual(U_DONE)
    expect(r.a.calibrating).toBe(false)
    expect(computeRatings(P(3, 3, 3, 3), close.slice(0, CALIBRATION - 1)).a.calibrating).toBe(true)
    expect(r.a.uncertainty).toBeLessThan(computeRatings(P(3, 3, 3, 3), close.slice(0, 1)).a.uncertainty)
  })
  it('a strong player registered too low reaches a much higher level in 2 to 3 matches', () => {
    expect(smurf(1).rating).toBeGreaterThan(2.8)
    expect(smurf(3).rating).toBeGreaterThan(3.8)
    expect(smurf(3).calibrating).toBe(true)
    // the old fixed K (0.6, 0.5, 0.4) gave about 2.9 after three such matches
    expect(smurf(3).rating - smurf(1).rating).toBeGreaterThan(0.8)
  })
  it(`calibration always ends after ${CALIBRATION_MAX} matches`, () => {
    expect(smurf(CALIBRATION_MAX - 1).calibrating).toBe(true)
    expect(smurf(CALIBRATION_MAX).calibrating).toBe(false)
  })
  it('a surprising result moves a calibrating player more than an expected one', () => {
    const big = computeRatings(P(3, 3, 3, 3), [M(0, 0, [12, 0])]).a.history[0].change
    const small = computeRatings(P(3, 3, 3, 3), [M(0, 0, [12, 9])]).a.history[0].change
    expect(big).toBeGreaterThan(small * 3)
  })
  it('one match never moves a rating more than one level', () => {
    const r = computeRatings(P(0.5, 0.5, 6, 6), [M(0, 0, [12, 0])])
    expect(Math.abs(r.a.history[0].change)).toBeLessThanOrEqual(1)
    expect(Math.abs(r.c.history[0].change)).toBeLessThanOrEqual(1)
  })
  it('after calibration K is 0.2 again, however surprising the result', () => {
    const warm = Array.from({ length: CALIBRATION }, (_, i) => M(i, 'draw', [6, 6]))
    const r = computeRatings(P(3, 3, 3, 3), [...warm, { ...M(9, 0, [12, 0]), id: 'z', date: '2026-02-01' }])
    // 0.2 × (½ × 1 + ½ × 1 − 0.5) × 1.03 = +0.10
    expect(r.a.history.at(-1).change).toBeCloseTo(0.1, 2)
  })
})

describe('anti smurf', () => {
  it(`climbing ${CLIMB} level or more in a few matches flags the account for admins`, () => {
    const s = (n) => {
      const players = [{ id: 's', name: 'S', start: 2 }, ...Array.from({ length: 3 * n }, (_, i) => ({ id: `x${i}`, name: `X${i}`, start: 2 }))]
      const ms = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, a: ['s', `x${3 * i}`],
        b: [`x${3 * i + 1}`, `x${3 * i + 2}`], score: [12, 0], result: 0 }))
      return computeRatings(players, ms).s
    }
    expect(s(1).flagged).toBe(false)
    expect(s(3).flagged).toBe(true)
    expect(s(3).flags[0]).toMatchObject({ kind: 'climb', matchId: 'm1', step: 2 })
    expect(s(3).flags).toHaveLength(1)
    expect(levelEligible(s(3))).toBe(false)
  })
  it('falling a level or more in a few matches flags the account too (registered far too high)', () => {
    const s = (n, score) => {
      const others = Array.from({ length: 3 * n }, (_, i) => ({ id: `x${i}`, name: `X${i}`, start: 4 }))
      const ms = Array.from({ length: n }, (_, i) => ({ id: `m${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, a: ['s', `x${3 * i}`],
        b: [`x${3 * i + 1}`, `x${3 * i + 2}`], score, result: 1 }))
      return computeRatings([{ id: 's', name: 'S', start: 4 }, ...others], ms).s
    }
    expect(s(3, [0, 12]).flags).toMatchObject([{ kind: 'drop' }])
    expect(s(3, [0, 12]).flags[0].value).toBeGreaterThanOrEqual(CLIMB)
    expect(s(3, [0, 12]).flagged).toBe(true)
    // close losses are normal
    expect(s(3, [10, 12]).flags).toHaveLength(0)
  })
  it(`a new account starts at ${START_MAX} at most; a higher level is a wish`, () => {
    expect(startFields(2.5)).toEqual({ start: 2.5 })
    expect(startFields(START_MAX)).toEqual({ start: START_MAX })
    expect(startFields(4)).toEqual({ start: START_MAX, startWish: 4 })
    expect(startFields('6')).toEqual({ start: START_MAX, startWish: 6 })
  })
  // a and b: calibrated at level 2 (three close matches), then big wins against level 4.5 pairs
  const players = [...P(2, 2, 2, 2), ...Array.from({ length: 6 }, (_, i) => ({ id: `y${i}`, name: `Y${i}`, start: 4.5 }))]
  const warm = Array.from({ length: CALIBRATION }, (_, i) => M(i, i % 2, i % 2 ? [10, 12] : [12, 10]))
  const ups = Array.from({ length: 3 }, (_, i) => ({ ...M(10 + i, 0, [12, 4]), b: [`y${2 * i}`, `y${2 * i + 1}`] }))
  it('three big wins in a row against a much stronger pair flag the account', () => {
    expect(computeRatings(players, warm).a.calibrating).toBe(false)
    const r = computeRatings(players, [...warm, ...ups])
    expect(r.a.flags).toMatchObject([{ kind: 'upsets', matchId: 'm12', value: 3 }])
    expect(r.a.flagged).toBe(true)
    expect(computeRatings(players, [...warm, ...ups.slice(0, 2)]).a.flagged).toBe(false)
    // the same wins with a close loss in between do not
    const broken = [...warm, ups[0], { ...ups[1], score: [10, 12], result: 1 }, ups[2]]
    expect(computeRatings(players, broken).a.flags).toHaveLength(0)
  })
  it(`a flag stays active for ${FLAG_KEEP} matches`, () => {
    const later = (n) => Array.from({ length: n }, (_, i) => ({ id: `l${i}`, date: `2026-03-${String(i + 1).padStart(2, '0')}`, a: ['a', 'b'],
      b: ['c', 'd'], score: [10, 12], result: 1 }))
    expect(computeRatings(players, [...warm, ...ups, ...later(FLAG_KEEP - 1)]).a.flagged).toBe(true)
    expect(computeRatings(players, [...warm, ...ups, ...later(FLAG_KEEP)]).a.flagged).toBe(false)
  })
  it('only calibrated players without an active flag may enter a level-limited event', () => {
    const r = computeRatings(P(3, 3, 3, 3), Array.from({ length: 4 }, (_, i) => M(i, i % 2, [12, 10])))
    expect(levelEligible(r.a)).toBe(true)
    expect(levelEligible(computeRatings(P(3, 3, 3, 3), [M(0, 0)]).a)).toBe(false)
    expect(levelEligible(undefined)).toBe(false)
  })
})

describe('confirmation by all players', () => {
  const online = (votes) => ({ ...M(0, 0), sets: [[6, 3]], online: true, votes })
  const sig = signature(online({}))
  const all = (v) => Object.fromEntries(['a', 'b', 'c', 'd'].map((x) => [x, v]))
  it('counts only when all four confirmed this score', () => {
    expect(computeRatings(P(3, 3, 3, 3), [online({})]).a.played).toBe(0)
    expect(computeRatings(P(3, 3, 3, 3), [online({ ...all(`ok:${sig}`), d: undefined })]).a.played).toBe(0)
    expect(computeRatings(P(3, 3, 3, 3), [online(all(`ok:${sig}`))]).a.played).toBe(1)
  })
  it('one player who disagrees blocks it', () => {
    const m = online({ ...all(`ok:${sig}`), c: `no:${sig}` })
    expect(matchStatus(m)).toMatchObject({ state: 'disputed', no: ['c'] })
    expect(computeRatings(P(3, 3, 3, 3), [m]).a.played).toBe(0)
  })
  it('a corrected score has to be confirmed again', () => {
    const m = { ...online(all(`ok:${sig}`)), sets: [[6, 4]], score: [6, 4] }
    expect(matchStatus(m)).toMatchObject({ state: 'waiting', ok: [] })
  })
  it('the organiser who plays confirms by entering the score, also after a correction; other votes are kept', () => {
    const profiles = { A: 'a', B: 'b', C: 'c', D: 'd' }
    let t = { ...newTournament({ players: ['A', 'B', 'C', 'D'], courts: 1, rounds: 1, seed: 1, rated: true, profiles }), owner: 'a' }
    t = setSets(t, 0, 0, [[6, 2]])
    let ms = recordTournament([], t)
    expect(matchStatus(ms[0]).ok).toEqual(['a'])
    ms[0].votes.b = `ok:${signature(ms[0])}`
    ms = recordTournament(ms, t)
    expect(matchStatus(ms[0]).ok.sort()).toEqual(['a', 'b'])
    ms = recordTournament(ms, setSets(t, 0, 0, [[6, 3]]))
    expect(matchStatus(ms[0]).ok).toEqual(['a'])
    // entered on somebody else's phone: the organiser confirms like everybody else
    expect(matchStatus(recordTournament([], t, undefined, { autoVote: false })[0]).ok).toEqual([])
  })
  it('a finished result that never reached the match list is found, without votes', () => {
    const profiles = { A: 'a', B: 'b', C: 'c', D: 'd' }
    let t = { ...newTournament({ players: ['A', 'B', 'C', 'D'], courts: 1, rounds: 2, seed: 1, rated: true, profiles }), owner: 'a' }
    t = setSets(setSets(t, 0, 0, [[6, 2]]), 1, 0, [[3, 6]])
    const all = recordTournament([], t)
    expect(missingResults(t, all)).toEqual([])
    const miss = missingResults(t, [all[0]])
    expect(miss.map((m) => m.id)).toEqual([all[1].id])
    expect(miss[0].votes).toEqual({})
    expect(missingResults(t, [all[0], { ...all[1], sets: [[4, 6]], score: [4, 6] }])).toHaveLength(1)
  })
  it('a team match counts after 24 hours unless disputed; a correction starts again; other matches never do', () => {
    const at = '2026-12-22T10:00:00.000Z'
    const h = (n) => Date.parse(at) + n * 3600000
    const m = { ...online({ a: `ok:${sig}` }), group: 't', date: at }
    expect(matchStatus(m, h(23)).state).toBe('waiting')
    expect(matchStatus(m, h(24))).toMatchObject({ state: 'confirmed', auto: true })
    expect(matchStatus({ ...m, votes: { c: `no:${sig}` } }, h(99)).state).toBe('disputed')
    expect(matchStatus({ ...m, scoredAt: '2026-12-23T10:00:00.000Z' }, h(30)).state).toBe('waiting')
    expect(matchStatus({ ...m, group: undefined }, h(99)).state).toBe('waiting')
    expect(matchStatus({ ...m, date: '2026-12-21T10:00:00.000Z' }, h(99)).state).toBe('waiting')
  })
  it('remembered ratings are calculated again when a result starts to count', () => {
    vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') })
    try {
      const players = P(3, 3, 3, 3)
      const list = [{ ...online({}), group: 't', date: '2026-12-22T10:00:00.000Z' }]
      expect(cachedRatings(players, list).a.played).toBe(0)
      vi.setSystemTime(new Date('2026-12-23T10:00:01Z'))
      expect(cachedRatings(players, list).a.played).toBe(1)
    } finally { vi.useRealTimers() }
  })
  it('all sets of a team match are one result with the total change, for the ratings and while waiting', () => {
    const players = P(3.5, 3, 3.1, 3.1)
    const set = (i, score, extra = {}) => ({ id: `t:${i}`, group: 't', team: { a: 'x', b: 'y', n: 2, winBy: 'sets', bestOf: 3 }, factor: 0.5, order: i,
      date: '2026-12-22T10:00:00.000Z', event: 'X vs Y', a: ['a', 'b'], b: ['c', 'd'], score, sets: [score], result: score[0] > score[1] ? 0 : 1, ...extra })
    const sets = [set(0, [4, 6]), set(1, [6, 7]), set(2, [6, 3])]
    const r = computeRatings(players, sets)
    expect(r.a).toMatchObject({ played: 1, won: 0, lost: 1, drawn: 0 })
    expect(r.a.history).toHaveLength(3)
    expect(r.a.results).toHaveLength(1)
    const [m] = r.a.results
    expect(m).toMatchObject({ matchId: 't', result: 'L', won: [1, 2], games: [16, 16], sets: [[4, 6], [6, 7], [6, 3]], partner: ['b'], opponents: ['c', 'd'], before: 3.5, after: r.a.rating })
    expect(m.change).toBeCloseTo(r.a.rating - 3.5, 6)
    expect(r.c.results[0]).toMatchObject({ result: 'W', won: [2, 1], sets: [[6, 4], [7, 6], [3, 6]] })
    // only one set counts so far: no result yet, and the other two wait as one entry with the full outcome
    vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z') })
    try {
      const some = [sets[0], ...sets.slice(1).map((s) => ({ ...s, online: true, votes: {} }))]
      expect(computeRatings(players, some).a).toMatchObject({ played: 1, won: 0, lost: 0 })
      expect(computeRatings(players, some).a.results[0].result).toBe(null)
      const wait = pendingResults(players, some, 'a')
      expect(wait).toHaveLength(1)
      expect(wait[0]).toMatchObject({ result: 'L', sets: [[6, 7], [6, 3]] })
      const all = some.map((s) => ({ ...s, votes: s.online && { a: `ok:${signature(s)}` } }))
      all[2].votes.b = `ok:${signature(all[2])}`
      expect(joinStatus(all.slice(1).map((s) => matchStatus(s)))).toMatchObject({ state: 'waiting', ok: ['a'], no: [], waiting: ['b', 'c', 'd'] })
      all[1].votes.c = `no:${signature(all[1])}`
      expect(joinStatus(all.slice(1).map((s) => matchStatus(s)))).toMatchObject({ state: 'disputed', no: ['c'] })
    } finally { vi.useRealTimers() }
  })
  it('waiting results are listed with the change they will bring, disputed ones without', () => {
    const players = P(3, 3, 3, 3)
    const m = online({ a: `ok:${sig}` })
    const [p] = pendingResults(players, [m], 'a')
    expect(p).toMatchObject({ result: 'W', partner: ['b'], opponents: ['c', 'd'], sets: [[6, 3]] })
    expect(p.change).toBe(computeRatings(players, [online(all(`ok:${sig}`))]).a.history[0].change)
    expect(pendingResults(players, [m], 'c')[0]).toMatchObject({ result: 'L', sets: [[3, 6]] })
    expect(pendingResults(players, [online({ c: `no:${sig}` })], 'a')[0].change).toBe(null)
    expect(pendingResults(players, [online(all(`ok:${sig}`))], 'a')).toEqual([])
  })
})

describe('rated tournaments', () => {
  const names = ['A', 'B', 'C', 'D']
  const players = P(3, 3, 3, 3)
  const profiles = { A: 'a', B: 'b', C: 'c', D: 'd' }
  const make = () => newTournament({ players: names, courts: 1, rounds: 3, seed: 1, rated: true, profiles })
  it('finished matches are recorded, corrected and removed again', () => {
    let t = setSets(make(), 0, 0, [[6, 2]])
    let ms = recordTournament([], t)
    expect(ms).toHaveLength(1)
    const first = computeRatings(players, ms)
    t = setSets(t, 0, 0, [[2, 6]])
    ms = recordTournament(ms, t)
    expect(ms).toHaveLength(1)
    const winner = t.rounds[0].matches[0].a[0].toLowerCase()
    expect(first[winner].rating).toBeGreaterThan(3)
    expect(computeRatings(players, ms)[winner].rating).toBeLessThan(3)
    expect(recordTournament(ms, setSets(t, 0, 0, []))).toHaveLength(0)
  })
  it('a rename in the tournament keeps the link to the player account', () => {
    const t = setSets(make(), 0, 0, [[6, 2]])
    const e = editTournament(t, { players: t.players.map((p) => ({ old: p, name: p === 'A' ? 'Alex' : p, active: activePlayers(t).includes(p) })) })
    expect(e.profiles).toEqual({ Alex: 'a', B: 'b', C: 'c', D: 'd' })
    expect(recordTournament([], e)[0].a.concat(recordTournament([], e)[0].b).sort()).toEqual(['a', 'b', 'c', 'd'])
  })
  it('unrated tournaments and other matches are left alone', () => {
    const t = setSets(newTournament({ players: names, courts: 1, rounds: 3, seed: 1 }), 0, 0, [[6, 2]])
    expect(recordTournament([M(0, 0)], t)).toEqual([M(0, 0)])
  })
})
