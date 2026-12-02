import { describe, expect, it } from 'vitest'
import { drawPairs, groupTable, newCup, podium, resolve, roundRobin, schedule, seedOrder, setMatchPlan, timeline, playable } from '../src/lib/cup.js'
import { setSets, finishTournament, mergeTournament } from '../src/lib/padel.js'

const pairs = (n) => Array.from({ length: n }, (_, i) => [`A${i + 1}`, `B${i + 1}`])
const find = (t, id) => { for (const [ri, r] of t.rounds.entries()) for (const [ci, m] of r.matches.entries()) if (m.id === id) return [ri, ci]; return null }
/** Plays every playable, unscored match: the pair listed first wins 6-3 (or the lower team index). */
function playAll(t, stage) {
  let x = t
  for (;;) {
    const r = resolve(x)
    const next = r.rounds.flatMap((round, ri) => round.matches.map((m, ci) => ({ m, ri, ci })))
      .find(({ m, ri }) => !m.score && playable(m) && (!stage || r.rounds[ri].stage === stage))
    if (!next) return x
    const win = next.m.ta < next.m.tb ? [6, 3] : [3, 6]
    x = setSets(x, next.ri, next.ci, [win])
  }
}

describe('round robin & seeding', () => {
  it('every pair meets every other pair once, nobody plays twice on a matchday', () => {
    for (const n of [3, 4, 5, 6]) {
      const days = roundRobin(n)
      const seen = new Set()
      for (const d of days) {
        const ids = d.flat()
        expect(new Set(ids).size).toBe(ids.length)
        for (const [x, y] of d) seen.add([x, y].sort().join('-'))
      }
      expect(seen.size).toBe((n * (n - 1)) / 2)
    }
  })
  it('bracket order keeps the top seeds apart', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6])
    expect(seedOrder(4)).toEqual([1, 4, 2, 3])
  })
  it('draws pairs from single players', () => {
    expect(drawPairs(['a', 'b', 'c', 'd'], 'order')).toEqual([['a', 'b'], ['c', 'd']])
    const r = drawPairs(['a', 'b', 'c', 'd', 'e', 'f'], 'random', 7)
    expect(r.flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'f'])
  })
})

describe('group stage + knockout', () => {
  it('16 pairs, 4 groups, 2 advance: quarter-finals, semis, final; winners meet runners-up of another group', () => {
    const t = newCup({ teams: pairs(16), groups: 4, advance: 2, seed: 3 })
    expect(t.groups.map((g) => g.teams.length)).toEqual([4, 4, 4, 4])
    expect(t.rounds.filter((r) => r.stage === 'group')).toHaveLength(3)
    expect(t.rounds.filter((r) => r.stage !== 'group').map((r) => r.name)).toEqual(['Quarter-finals', 'Semi-finals', 'Final'])
    const qf = t.rounds.find((r) => r.stage === 'QF').matches
    for (const m of qf) {
      expect(m.src[0].pos).toBe(0)
      expect(m.src[1].pos).toBe(1)
      expect(m.src[0].g).not.toBe(m.src[1].g)
    }
    // before the groups are played nobody is in the quarter-finals
    expect(resolve(t).rounds.find((r) => r.stage === 'QF').matches.every((m) => m.a === null)).toBe(true)
  })

  it('group table and qualification, then the bracket fills in up to the champion', () => {
    let t = newCup({ teams: pairs(8), groups: 2, advance: 2, third: true, seed: 1 })
    t = playAll(t, 'group')
    const ta = groupTable(t, 0)
    expect(ta.every((r) => r.played === 3)).toBe(true)
    expect(ta[0].won).toBe(3)
    expect(ta.filter((r) => r.through)).toHaveLength(2)
    const sf = resolve(t).rounds.find((r) => r.stage === 'SF').matches
    expect(sf.every(playable)).toBe(true)
    t = playAll(t)
    const p = podium(t)
    expect(p.map((x) => x.rank)).toEqual([1, 2, 3])
    expect(p[0].team).toBe(0)                    // best seed wins every match in this simulation
    expect(resolve(t).rounds.at(-1).matches.map((m) => m.id)).toEqual(['3RD', 'F'])
  })

  it('6 pairs in 3 groups: byes for the best two group winners, no group rematch in the first round', () => {
    const t = newCup({ teams: pairs(9), groups: 3, advance: 2, seed: 5 })
    const qf = t.rounds.find((r) => r.stage === 'QF').matches
    expect(qf.filter((m) => m.bye)).toHaveLength(2)
    for (const m of qf.filter((x) => !x.bye)) expect(m.src[0].g).not.toBe(m.src[1].g)
    let x = playAll(t, 'group')
    const r = resolve(x)
    const sf = r.rounds.find((y) => y.stage === 'SF').matches
    // the bye winners are already in the semi-finals
    expect(sf.filter((m) => m.a !== null).length).toBeGreaterThan(0)
    x = playAll(x)
    expect(podium(x)[0].rank).toBe(1)
  })

  it('knockout only: 5 pairs seeded in entry order', () => {
    const t = newCup({ teams: pairs(5), groups: 0 })
    expect(t.rounds.map((r) => r.stage)).toEqual(['QF', 'SF', 'F'])
    const done = playAll(t)
    expect(podium(done)[0].team).toBe(0)
  })

  it('rejects groups that are too small and duplicate players', () => {
    expect(() => newCup({ teams: pairs(4), groups: 2, advance: 2 })).toThrow(/more than 2/)
    expect(() => newCup({ teams: [['a', 'b'], ['a', 'c']], groups: 0 })).toThrow(/unique/)
  })
})

describe('schedule', () => {
  it('fills courts, starts each round after the previous one, keeps times typed by hand', () => {
    let t = newCup({ teams: pairs(8), groups: 2, advance: 2, start: '09:00', minutes: 45, courts: 2, date: '2026-12-12' })
    const first = t.rounds[0].matches
    expect(first.map((m) => [m.time, m.court])).toEqual([['09:00', 1], ['09:00', 2], ['09:45', 1], ['09:45', 2]])
    expect(t.rounds[1].matches[0].time).toBe('10:30')
    const [ri, ci] = find(t, 'F')
    t = setMatchPlan(t, ri, ci, { time: '18:00', court: 1 })
    t = schedule(t, { start: '08:00', minutes: 60, courts: 3 })
    expect(t.rounds[ri].matches[ci].time).toBe('18:00')
    expect(t.rounds[0].matches[0].time).toBe('08:00')
    expect(timeline(t).at(-1).m.id).toBe('F')
    t = schedule(t, { start: '08:00', minutes: 60, courts: 3, all: true })
    expect(t.rounds[ri].matches[ci].time).not.toBe('18:00')
  })
})

describe('organisers & finish', () => {
  it('scores of different matches entered on two phones are merged; finished locks the scores', () => {
    const t = newCup({ teams: pairs(8), groups: 2, advance: 2 })
    const a = setSets(t, 0, 0, [[6, 2]])
    const b = setSets(t, 0, 1, [[4, 6]])
    const m = mergeTournament(a, b)
    expect(m.rounds[0].matches[0].sets).toEqual([[6, 2]])
    expect(m.rounds[0].matches[1].sets).toEqual([[4, 6]])
    const f = finishTournament(m)
    expect(() => setSets(f, 0, 2, [[6, 0]])).toThrow()
    expect(() => schedule(f)).toThrow()
  })
})