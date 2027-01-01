import { describe, expect, it } from 'vitest'
import { formatPatch, rulesText } from '../src/components/RulesForm.jsx'
import { PRESETS, decisivePoint, newMatch, point, pointLabels, setsWon, statusText } from '../src/lib/scoring.js'

const play = (s, seq) => [...seq].reduce((st, c) => point(st, Number(c)), s)
const game = (p) => String(p).repeat(4)

describe('game scoring', () => {
  it('counts 15-30-40 and wins a love game', () => {
    let s = newMatch()
    s = play(s, '00')
    expect(pointLabels(s)).toEqual(['30', '0'])
    s = play(s, '00')
    expect(s.games).toEqual([1, 0])
    expect(s.server).toBe(1)
  })
  it('handles deuce and advantage', () => {
    let s = play(newMatch(), '000111')
    expect(statusText(s)).toBe('Deuce')
    s = play(s, '0')
    expect(pointLabels(s)).toEqual(['AD', '40'])
    s = play(s, '1')
    expect(pointLabels(s)).toEqual(['40', '40'])
    s = play(s, '11')
    expect(s.games).toEqual([0, 1])
  })
  it('golden point decides the game at 40-40 (padel)', () => {
    let s = play(newMatch({ goldenPoint: true }), '000111')
    expect(statusText(s)).toBe('Golden point')
    s = play(s, '1')
    expect(s.games).toEqual([0, 1])
  })
})

describe('sets and tiebreaks', () => {
  it('wins a set 6-4', () => {
    const seq = (game(0) + game(1)).repeat(4) + game(0) + game(0)
    const s = play(newMatch(), seq)
    expect(s.sets[0].games).toEqual([6, 4])
    expect(s.games).toEqual([0, 0])
  })
  it('plays a 7-point tiebreak at 6-6', () => {
    let s = play(newMatch(), (game(0) + game(1)).repeat(6))
    expect(s.tiebreak).toBe(true)
    s = play(s, '0000001')
    expect(pointLabels(s)).toEqual(['6', '1'])
    s = play(s, '0')
    expect(s.sets[0]).toEqual({ games: [7, 6], tb: [7, 1], super: undefined })
  })
  it('tiebreak needs two clear points', () => {
    let s = play(newMatch(), (game(0) + game(1)).repeat(6))
    s = play(s, '010101010101')
    expect(s.tiebreak).toBe(true)
    s = play(s, '11')
    expect(s.sets[0].games).toEqual([6, 7])
  })
  it('super tiebreak replaces the deciding set', () => {
    const setTo = (p) => game(p).repeat(6)
    let s = play(newMatch({ finalSet: 'super' }), setTo(0) + setTo(1))
    expect(s.superTb).toBe(true)
    s = play(s, '0'.repeat(10))
    expect(s.winner).toBe(0)
    expect(setsWon(s)).toEqual([2, 1])
    expect(s.sets[2]).toMatchObject({ games: [1, 0], tb: [10, 0], super: true })
  })
  it('advantage final set has no tiebreak', () => {
    const setTo = (p) => game(p).repeat(6)
    let s = play(newMatch({ finalSet: 'advantage' }), setTo(0) + setTo(1) + (game(0) + game(1)).repeat(6))
    expect(s.tiebreak).toBe(false)
    s = play(s, game(0) + game(0))
    expect(s.winner).toBe(0)
    expect(s.sets[2].games).toEqual([8, 6])
  })
  it('ignores points after the match is over', () => {
    const s = play(newMatch(), game(0).repeat(12))
    expect(s.winner).toBe(0)
    expect(point(s, 1)).toBe(s)
  })
})

describe('tournament rules: race to 6, double deuce + star point', () => {
  const race = () => newMatch(PRESETS.race6, ['A', 'B'])
  it('FIP Star Point: advantage at most twice, the third deuce is a decisive point', () => {
    let s = play(race(), '000111')
    expect(statusText(s)).toBe('Deuce')
    s = play(s, '0')
    expect(pointLabels(s)).toEqual(['AD', '40'])
    s = play(s, '1')
    expect(statusText(s)).toBe('Deuce 2')
    expect(decisivePoint(s)).toBe(false)
    s = play(s, '1')
    expect(pointLabels(s)).toEqual(['40', 'AD'])
    s = play(s, '0')
    expect(statusText(s)).toBe('Star point')
    expect(decisivePoint(s)).toBe(true)
    s = play(s, '1')
    expect(s.games).toEqual([0, 1])
  })
  it('an advantage can still be converted before the star point', () => {
    const s = play(race(), '000111' + '01' + '00')
    expect(s.games).toEqual([1, 0])
  })
  it('race to 6 needs no 2-game lead and plays a tiebreak at 5-5', () => {
    let s = play(race(), (game(0) + game(1)).repeat(5))
    expect(s.games).toEqual([5, 5])
    expect(s.tiebreak).toBe(true)
    s = play(s, '0000000')
    expect(s.winner).toBe(0)
    expect(s.sets[0].games).toEqual([6, 5])
  })
  it('6-4 ends the 1-set match', () => {
    const s = play(race(), (game(0) + game(1)).repeat(4) + game(0) + game(0))
    expect(s.winner).toBe(0)
    expect(s.sets[0].games).toEqual([6, 4])
  })
  it('best of 2 sets: 1-1 is a draw', () => {
    const s = play(newMatch({ ...PRESETS.race6, bestOf: 2 }), game(0).repeat(6) + game(1).repeat(6))
    expect(s.winner).toBe('draw')
    expect(statusText(s)).toBe('Draw')
  })
  it('best of 2 sets with a super tiebreak decider', () => {
    let s = play(newMatch({ ...PRESETS.race6, bestOf: 2, finalSet: 'super' }), game(0).repeat(6) + game(1).repeat(6))
    expect(s.superTb).toBe(true)
    s = play(s, '1'.repeat(10))
    expect(s.winner).toBe(1)
  })
  it('2-0 in best of 2 sets', () => {
    const s = play(newMatch({ ...PRESETS.race6, bestOf: 2 }), game(1).repeat(12))
    expect(s.winner).toBe(1)
  })
})

describe('total games sets', () => {
  it('total 5 games: the set ends after the 5th game (3-2)', () => {
    let s = play(newMatch({ ...PRESETS.race6, totalGames: 5 }), game(0) + game(1) + game(0) + game(1))
    expect(s.games).toEqual([2, 2])
    s = play(s, game(0))
    expect(s.winner).toBe(0)
    expect(s.sets[0].games).toEqual([3, 2])
  })
  it('total 5 games: 5-0 is possible, no early finish at 3-0', () => {
    let s = play(newMatch({ ...PRESETS.race6, totalGames: 5 }), game(0).repeat(3))
    expect(s.winner).toBe(null)
    s = play(s, game(0).repeat(2))
    expect(s.sets[0].games).toEqual([5, 0])
  })
  it('even total (6) tied 3-3 is decided by a tiebreak', () => {
    let s = play(newMatch({ ...PRESETS.race6, totalGames: 6 }), (game(0) + game(1)).repeat(3))
    expect(s.tiebreak).toBe(true)
    s = play(s, '1111111')
    expect(s.sets[0]).toMatchObject({ games: [3, 4], tb: [0, 7] })
  })
})

describe('FIP tiebreak procedure & change of ends', () => {
  it('ends change after games 1, 3, 5 …', () => {
    let s = play(newMatch(PRESETS.padel), game(0))
    expect(s.changeEnds).toBe(true)
    expect(statusText(s)).toBe('Change ends')
    s = play(s, game(0))
    expect(s.changeEnds).toBe(false)
    s = play(s, '0')
    expect(s.changeEnds).toBe(false)
    s = play(s, '000')
    expect(s.changeEnds).toBe(true)
  })
  it('ends change every 6 points in a tiebreak and serve rotates 1-2-2', () => {
    let s = play(newMatch(PRESETS.padel), (game(0) + game(1)).repeat(6))
    const first = s.tbFirstServer
    const servers = []
    for (let i = 0; i < 6; i++) { servers.push(s.server); s = point(s, i % 2) }
    expect(servers).toEqual([first, 1 - first, 1 - first, first, first, 1 - first])
    expect(s.changeEnds).toBe(true)
    expect(statusText(s)).toBe('Tiebreak · Change ends')
  })
  it('a set that ends with an odd number of games changes ends (6-3), an even one does not (6-4)', () => {
    const a = play(newMatch(PRESETS.padel), game(0).repeat(3) + (game(1) + game(0)).repeat(3))
    expect(a.sets[0].games).toEqual([6, 3])
    expect(a.changeEnds).toBe(true)
    const b = play(newMatch(PRESETS.padel), (game(0) + game(1)).repeat(4) + game(0) + game(0))
    expect(b.sets[0].games).toEqual([6, 4])
    expect(b.changeEnds).toBe(false)
  })
  it('super tiebreak to 10 needs a 2-point lead (11-9)', () => {
    let s = play(newMatch(PRESETS.padelSuper), game(0).repeat(6) + game(1).repeat(6))
    expect(s.superTb).toBe(true)
    s = play(s, '01'.repeat(9))
    expect(pointLabels(s)).toEqual(['9', '9'])
    s = play(s, '0')
    expect(s.winner).toBe(null)
    s = play(s, '0')
    expect(s.winner).toBe(0)
    expect(s.sets[2]).toMatchObject({ games: [1, 0], tb: [11, 9], super: true })
  })
  it('the side that served first in the tiebreak receives first in the next set', () => {
    let s = play(newMatch(PRESETS.padel), (game(0) + game(1)).repeat(6))
    const first = s.tbFirstServer
    s = play(s, '0000000')
    expect(s.sets).toHaveLength(1)
    expect(s.server).toBe(1 - first)
  })
})

describe('own rules without a tiebreak (tiebreakAt 0)', () => {
  const own = (patch) => newMatch({ ...PRESETS.race6, tiebreakAt: 0, ...patch })
  const even = (n) => (game(0) + game(1)).repeat(n)
  it('race to 4, golden point: at 3-3 the next game wins 4-3', () => {
    let s = play(own({ setGames: 4, starPointAfter: 1 }), even(3))
    expect(s).toMatchObject({ games: [3, 3], tiebreak: false, winner: null })
    s = play(s, '0001110')   // 40-40, then the golden point
    expect(s.winner).toBe(0)
    expect(s.sets[0]).toMatchObject({ games: [4, 3], tb: null })
  })
  it('a classic set goes on until a lead of 2', () => {
    let s = play(own({ twoClear: true }), even(8))
    expect(s).toMatchObject({ games: [8, 8], tiebreak: false, winner: null })
    s = play(s, game(1) + game(1))
    expect(s.sets[0].games).toEqual([8, 10])
    expect(s.winner).toBe(1)
  })
  it('an even total of games can end in a tie', () => {
    const s = play(own({ totalGames: 6 }), even(3))
    expect(s.winner).toBe('draw')
    expect(s.sets[0].games).toEqual([3, 3])
  })
  it('a tied set counts for nobody; the match ends after the last set', () => {
    const won = game(0).repeat(2)
    expect(play(own({ totalGames: 2, bestOf: 3 }), even(1) + won + even(1)).winner).toBe(0)
    expect(play(own({ totalGames: 2, bestOf: 3 }), even(3)).winner).toBe('draw')
    expect(play(own({ totalGames: 2, bestOf: 2, finalSet: 'super' }), even(1) + won).winner).toBe(0)
    const s = play(own({ totalGames: 2, bestOf: 2, finalSet: 'super' }), even(2))
    expect(s).toMatchObject({ superTb: true, winner: null })
    expect(play(s, '1'.repeat(10)).winner).toBe(1)
  })
})

describe('rules form', () => {
  it('turns the tiebreak on and off for each set format', () => {
    expect(formatPatch('race', 4, false)).toEqual({ totalGames: 0, twoClear: false, setGames: 4, tiebreakAt: 0 })
    expect(formatPatch('race', 6, true)).toMatchObject({ setGames: 6, tiebreakAt: 5 })
    expect(formatPatch('classic', 6, true)).toMatchObject({ twoClear: true, tiebreakAt: 6 })
    expect(formatPatch('total', 6, false)).toMatchObject({ totalGames: 6, tiebreakAt: 0 })
  })
  it('says so in the one-line summary', () => {
    expect(rulesText({ ...PRESETS.race6Golden, ...formatPatch('race', 4, false) })).toMatch(/race to 4, no tiebreak · golden point/)
  })
})
