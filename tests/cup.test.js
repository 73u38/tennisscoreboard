import { describe, expect, it } from 'vitest'
import { GROWING, minutesOf, phasesOf, rulesOf, setCupRules, cupChecks, cupWhen, catOf, drawGroups, drawOrder, drawPairs, editCup, findTeams, groupTable, matchLabel, newCup, nowAndNext, parsePairs, parsePlayers, planSummary, podium, resolve, roundRobin, schedule, seedOrder, setMatchPlan, sourceLabel, swapPairs, timeline, playable } from '../src/lib/cup.js'
import { PRESETS } from '../src/lib/scoring.js'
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

describe('draw', () => {
  it('seeded as a snake, random with a seed; two pairs can be swapped', () => {
    expect(drawGroups([0, 1, 2, 3, 4, 5, 6, 7], 2)).toEqual([[0, 3, 4, 7], [1, 2, 5, 6]])
    expect(drawGroups([2, 0, 1], 0)).toEqual([[2, 0, 1]])
    const r = drawOrder(8, { seed: 5 })
    expect(r).toEqual(drawOrder(8, { seed: 5 }))
    expect([...r].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(drawOrder(8, { random: false })).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect(swapPairs([[0, 3], [1, 2]], 3, 1)).toEqual([[0, 1], [3, 2]])
  })
  it('seeded pairs never meet in a group', () => {
    for (let seed = 1; seed < 40; seed++) {
      const split = drawGroups(drawOrder(12, { top: 3, seed }), 3)
      for (const g of split) expect(g.filter((i) => i < 3)).toHaveLength(1)
    }
  })
  it('the tournament has exactly the groups that were confirmed', () => {
    const split = [[0, 1, 2, 3], [4, 5, 6, 7]]
    const t = newCup({ teams: pairs(8), groups: 2, split })
    expect(t.groups.map((g) => g.teams)).toEqual(split)
    const ko = newCup({ teams: pairs(4), groups: 0, split: [[2, 3, 1, 0]] })
    expect(resolve(ko).rounds[0].matches.map((m) => [m.ta, m.tb])).toEqual([[2, 0], [3, 1]])
  })
  it('reads pasted pairs', () => {
    expect(parsePairs('Andi & Budi\n\nCitra / Dewi')).toEqual([['Andi', 'Budi'], ['Citra', 'Dewi']])
    expect(parsePlayers('Andi, Budi\nCitra')).toEqual(['Andi', 'Budi', 'Citra'])
  })
})

describe('schedule with rest and hours', () => {
  const opt = { teams: pairs(8), groups: 2, advance: 2, third: true, start: '09:00', minutes: 30, courts: 4, date: '2026-12-26' }
  const min = (m) => Number(m.day.slice(-2)) * 1440 + Number(m.time.slice(0, 2)) * 60 + Number(m.time.slice(3))
  const breaks = (t) => {
    const by = {}
    for (const { m } of timeline(t)) if (m.group !== undefined) for (const i of [m.ta, m.tb]) (by[i] ||= []).push(min(m))
    return Object.values(by).flatMap((x) => x.slice(1).map((v, i) => v - x[i] - t.minutes))
  }
  it('a pair rests between two matches', () => {
    const t = newCup({ ...opt, rest: 30, until: '21:00' })
    expect([...new Set(t.rounds.filter((r) => r.stage === 'group').flatMap((r) => r.matches.map((m) => m.time)))]).toEqual(['09:00', '10:00', '11:00'])
    expect(t.rounds.find((r) => r.stage === 'SF').matches[0].time).toBe('12:00')
    expect(t.rounds.at(-1).matches.map((m) => m.time)).toEqual(['13:00', '13:00'])
    expect(planSummary(t)).toEqual({ matches: 16, days: [{ day: '2026-12-26', matches: 16, from: '09:00', to: '13:30' }], wait: 30 })
    expect(cupChecks(t)).toEqual([])
  })
  it('never breaks the rest, double-books a court or leaves the hours, for many sizes', () => {
    for (const n of [6, 9, 12, 16]) for (const courts of [1, 2, 3, 5]) for (const rest of [0, 20, 45]) {
      const t = newCup({ ...opt, teams: pairs(n), groups: null, courts, rest, until: '13:00' })
      expect(Math.min(...breaks(t))).toBeGreaterThanOrEqual(rest)
      expect(cupChecks(t)).toEqual([])
    }
  })
  it('what does not fit goes on the next day, and moves with the date', () => {
    const t = newCup({ ...opt, courts: 1, until: '12:00' })
    const s = planSummary(t)
    expect(s.days.map((d) => [d.day, d.matches])).toEqual([['2026-12-26', 6], ['2026-12-27', 6], ['2026-12-28', 4]])
    expect(planSummary(editCup(t, { date: '2027-01-02' })).days[1].day).toBe('2027-01-03')
    expect(() => newCup({ ...opt, until: '09:20' })).toThrow(/No match fits/)
  })
  it('plans around a match typed by hand', () => {
    let t = newCup({ ...opt, courts: 1, rest: 0, until: '21:00' })
    t = setMatchPlan(t, 2, 0, { time: '09:00', court: 1 })
    t = schedule(t, { rest: 30 })
    expect(t.rounds[2].matches[0].time).toBe('09:00')
    expect(cupChecks(t)).toEqual([])
    expect(Math.min(...breaks(t))).toBeGreaterThanOrEqual(30)
  })
  it('finds the mistakes of times typed by hand', () => {
    const t = newCup({ ...opt, until: '21:00' })
    expect(cupChecks(setMatchPlan(t, 0, 0, { court: 2 }))[0]).toMatch(/Court 2: .* overlap/)
    expect(cupChecks(setMatchPlan(t, 1, 0, { time: '09:00', court: 9 })).join()).toMatch(/two matches at the same time/)
    const [ri, ci] = find(t, 'F')
    expect(cupChecks(setMatchPlan(t, ri, ci, { time: '08:00' })).join()).toMatch(/starts before .*outside the hours/)
    expect(cupChecks(setMatchPlan(t, ri, ci, { time: '' }))).toEqual(['Matches without a time or court: 1'])
  })
})

describe('lists and visitors', () => {
  const t = newCup({ teams: pairs(4), groups: 0, date: '2026-12-26', courts: 2 })
  it('today, coming up or past', () => {
    expect(cupWhen(t, '2026-12-25')).toBe('upcoming')
    expect(cupWhen(t, '2026-12-26')).toBe('today')
    expect(cupWhen(t, '2026-12-27')).toBe('past')
    expect(cupWhen({ ...t, finished: 'x' }, '2026-12-25')).toBe('past')
  })
  it('next match per court, and the pairs of a player', () => {
    expect(nowAndNext(t).next.map((x) => x.m.id)).toEqual(['SF1', 'SF2'])
    expect(nowAndNext(setSets(t, 0, 0, [[6, 0]])).next.map((x) => x.m.id)).toEqual(['F', 'SF2'].reverse())
    expect(findTeams(t, 'b3')).toEqual([2])
    expect(findTeams(t, ' ')).toEqual([])
  })
})

describe('categories', () => {
  const named = (p, n) => Array.from({ length: n }, (_, i) => [`${p}${i + 1}a`, `${p}${i + 1}b`])
  const opt = { name: 'Open', date: '2026-12-26', start: '08:00', until: '22:00', minutes: 30, courts: 3, rest: 30 }
  const cup = () => newCup({ ...opt, categories: [
    { name: 'Men Rookie', teams: named('R', 8), groups: 2, advance: 2, third: true },
    { name: 'Men Beginner', teams: named('B', 6), groups: 2, advance: 1 },
    { name: 'Men Gold Open', teams: [['R1a', 'G1b'], ...named('G', 5).slice(1)], groups: 0, third: true },
  ] })
  const at = (m) => Number(m.day.slice(-2)) * 1440 + Number(m.time.slice(0, 2)) * 60 + Number(m.time.slice(3))

  it('each category has its own groups, bracket and champion', () => {
    let t = cup()
    expect(t.cats.map((c) => c.name)).toEqual(['Men Rookie', 'Men Beginner', 'Men Gold Open'])
    expect(t.groups.map((g) => [g.cat, g.name])).toEqual([[0, 'A'], [0, 'B'], [1, 'A'], [1, 'B']])
    const ids = t.rounds.flatMap((r) => r.matches.map((m) => m.id))
    expect(new Set(ids).size).toBe(ids.length)
    t = playAll(t)
    expect([0, 1, 2].map((c) => podium(t, c)[0].name)).toEqual(['R1a & R1b', 'B1a & B1b', 'R1a & G1b'])
    expect(podium(t, 1).map((x) => x.rank)).toEqual([1, 2])
    expect(groupTable(t, 2).filter((r) => r.through)).toHaveLength(1)
    for (const { m } of timeline(t)) for (const i of [m.ta, m.tb]) expect(t.teams[i].cat).toBe(catOf(m))
  })
  it('one schedule for all: no court twice, and a player of two categories gets the rest everywhere', () => {
    for (const courts of [1, 2, 3, 6]) {
      const t = schedule(cup(), { courts })
      expect(cupChecks(t)).toEqual([])
      const done = playAll(t)
      expect(cupChecks({ ...done, rounds: done.rounds.map((r) => ({ ...r, matches: r.matches.map((m) => ({ ...m, score: null })) })) })).toEqual([])
      const mine = timeline(done).filter(({ m }) => [...m.a, ...m.b].includes('R1a')).map(({ m }) => at(m)).sort((x, y) => x - y)
      expect(mine.length).toBeGreaterThan(5)
      mine.slice(1).forEach((x, i) => expect(x - mine[i]).toBeGreaterThanOrEqual(60))
    }
  })
  it('categories run side by side instead of one after the other', () => {
    const t = schedule(cup(), { courts: 6 })
    expect(new Set(timeline(t).filter(({ m }) => m.time === '08:00').map(({ m }) => catOf(m))).size).toBeGreaterThan(1)
  })
  it('labels name the category; codes do not show its number', () => {
    const t = cup()
    const sf = timeline(t).find(({ m }) => m.stage === 'SF' && catOf(m) === 0).m
    expect(matchLabel(t, sf)).toBe('Men Rookie · Semi-final 1')
    expect(matchLabel(t, sf, { cat: false })).toBe('Semi-final 1')
    const f = t.rounds.flatMap((r) => r.matches).find((m) => m.stage === 'F')
    expect(sourceLabel(t, f.src[0])).toBe('Winner SF1')
  })
  it('names must be there and differ; one tournament without categories stays as it was', () => {
    const c = (name) => ({ name, teams: named(name || 'x', 3), groups: 1 })
    expect(() => newCup({ categories: [c('A'), c('')] })).toThrow(/needs a name/)
    expect(() => newCup({ categories: [c('A'), c('a')] })).toThrow(/same name/)
    expect(() => newCup({ categories: [c('A'), { name: 'B', teams: [['q', 'w']] }] })).toThrow(/^B: At least 2/)
    const t = newCup({ teams: named('x', 4), groups: 0 })
    expect(t.cats).toBeUndefined()
    expect(t.rounds[0].matches[0].id).toBe('SF1')
  })
})

describe('rules per round', () => {
  const match = (t, id) => { const [r, c] = find(t, id); return t.rounds[r].matches[c] }
  const opt = { teams: pairs(32), groups: 8, advance: 2, third: true, start: '08:00', until: '22:00', courts: 4, rest: 0, date: '2026-12-26' }
  it('without own rules every match has the default: full FIP', () => {
    const t = newCup({ teams: pairs(8), groups: 2 })
    for (const { m } of timeline(t)) expect(rulesOf(t, m)).toEqual(PRESETS.padel)
    delete t.stageRules   // tournaments from before 2.90
    delete t.stageMinutes
    expect(rulesOf(t, match(t, 'F'))).toEqual(PRESETS.padel)
    expect(minutesOf(t, match(t, 'F'))).toBe(60)
    expect(cupChecks(schedule(t))).toEqual([])
  })
  it('groups, first knockout rounds, semi-finals and final each follow their own rules', () => {
    const t = newCup({ ...opt, ...GROWING })
    expect(phasesOf(t)).toEqual(['group', 'early', 'QF', 'SF', 'F'])
    const r = (id) => { const x = rulesOf(t, match(t, id)); return [x.bestOf, x.twoClear, x.starPointAfter] }
    expect(r('GA1.1')).toEqual([1, false, 1])
    expect(r('R161')).toEqual([1, true, 3])
    expect(r('QF1')).toEqual([1, true, 3])
    expect(r('SF1')).toEqual([3, true, 3])
    expect(r('F')).toEqual([3, true, 3])
    expect(r('3RD')).toEqual([3, true, 3])
  })
  it('a round without own rules follows a new default, and rules can be taken away again', () => {
    let t = newCup({ ...opt, ...GROWING })
    t = setCupRules(t, { rules: PRESETS.tennis, stageRules: { group: PRESETS.race6 } })
    expect(rulesOf(t, match(t, 'GA1.1'))).toEqual(PRESETS.race6)
    expect(rulesOf(t, match(t, 'QF1'))).toEqual(PRESETS.tennis)
    expect(() => setCupRules(finishTournament(t), t)).toThrow()
  })
  it('the schedule plans every round with its own match length', () => {
    for (const courts of [1, 2, 4]) for (const rest of [0, 20]) {
      const t = newCup({ ...opt, ...GROWING, courts, rest })
      expect(cupChecks(t)).toEqual([])
      expect(timeline(t).find(({ m }) => m.time !== '08:00').m.time).toBe('08:30')
    }
    const t = newCup({ ...opt, ...GROWING })
    const min = (m) => Number(m.time.slice(0, 2)) * 60 + Number(m.time.slice(3))
    expect(min(match(t, 'F')) - min(match(t, 'SF1'))).toBe(90)
    expect(() => newCup({ ...opt, ...GROWING, until: '09:00' })).toThrow(/No match fits/)
  })
})
