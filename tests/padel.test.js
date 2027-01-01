import { describe, expect, it } from 'vitest'
import { addRound, addRounds, editTournament, newTournament, nextRounds, partnerMatrix, roundComplete, setScore, standings } from '../src/lib/padel.js'

const names = (n) => Array.from({ length: n }, (_, i) => `P${i + 1}`)

function fillRandom(t, r) {
  let x = t
  x.rounds[r].matches.forEach((_, c) => { x = setScore(x, r, c, 0, (r * 7 + c * 5) % 25) })
  return x
}

describe('Americano', () => {
  it('8 players / 2 courts: everyone partners everyone exactly once in 7 rounds', () => {
    const t = newTournament({ players: names(8), courts: 2, rounds: 7, seed: 42 })
    expect(t.rounds).toHaveLength(7)
    const pm = partnerMatrix(t)
    expect(Object.keys(pm)).toHaveLength(28)          // all 8*7/2 pairs
    expect(Math.max(...Object.values(pm))).toBe(1)
  })
  it('every round uses each player at most once', () => {
    const t = newTournament({ players: names(13), courts: 3, seed: 7 })
    for (const r of t.rounds) {
      const seen = [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]
      expect(new Set(seen).size).toBe(13)
      expect(r.matches).toHaveLength(3)
      expect(r.byes).toHaveLength(1)
    }
  })
  it('byes are spread evenly', () => {
    const t = newTournament({ players: names(10), courts: 2, rounds: 10, seed: 3 })
    const count = Object.fromEntries(t.players.map((p) => [p, 0]))
    t.rounds.forEach((r) => r.byes.forEach((p) => { count[p]++ }))
    const byes = Object.values(count)
    expect(Math.max(...byes)).toBeGreaterThan(0)
    expect(Math.max(...byes) - Math.min(...byes)).toBeLessThanOrEqual(1)
  })
  it('limits courts to what the players can fill', () => {
    const t = newTournament({ players: names(9), courts: 4, seed: 1 })
    expect(t.courts).toBe(2)
  })
  it('rejects too few or duplicate players', () => {
    expect(() => newTournament({ players: names(3) })).toThrow()
    expect(() => newTournament({ players: ['A', 'B', 'C', 'a'] })).toThrow()
  })
})

describe('next rounds in one go', () => {
  const play = (t) => t.rounds.reduce((x, r, i) => r.matches.reduce((y, _, c) => setScore(y, i, c, 0, 14), x), t)
  const make = (x) => newTournament({ players: 'ABCDEFGH'.split(''), courts: 2, rounds: 7, scoring: 'points', seed: 3, ...x })

  it('Americano adds as many rounds as were set up, every time', () => {
    let t = make()
    expect(() => addRounds(t)).toThrow(/Finish all scores/)
    for (const total of [14, 21]) {
      const before = play(t)
      expect(nextRounds(before)).toBe(7)
      t = addRounds(before)
      expect(t.rounds).toHaveLength(total)
      expect(t.plannedRounds).toBe(total)
      expect(t.rounds.slice(0, total - 7)).toEqual(before.rounds)
    }
    expect(Math.max(...Object.values(partnerMatrix(t)))).toBeLessThanOrEqual(5)
  })

  it('one extra round or a change of the settings in between', () => {
    expect(nextRounds(addRound(play(make())))).toBe(7)
    expect(nextRounds(editTournament(make(), { rounds: 5 }))).toBe(5)
    expect(addRounds(play(make({ rounds: 40 }))).rounds).toHaveLength(60)
  })

  it('Mexicano stays one round at a time', () => {
    const t = addRounds(play(make({ format: 'mexicano' })))
    expect(t.rounds).toHaveLength(2)
  })
})

describe('scores & standings', () => {
  it('fills the other side up to the points per match', () => {
    let t = newTournament({ players: names(4), courts: 1, rounds: 3, scoring: 'points', pointsPerMatch: 24, seed: 5 })
    t = setScore(t, 0, 0, 0, 15)
    expect(t.rounds[0].matches[0].score).toEqual([15, 9])
    t = setScore(t, 0, 0, 1, 30)
    expect(t.rounds[0].matches[0].score).toEqual([0, 24])
  })
  it('standings add each player their team points', () => {
    let t = newTournament({ players: ['A', 'B', 'C', 'D'], courts: 1, rounds: 1, scoring: 'points', pointsPerMatch: 24, seed: 9 })
    const m = t.rounds[0].matches[0]
    t = setScore(t, 0, 0, 0, 16)
    const st = Object.fromEntries(standings(t).map((s) => [s.player, s]))
    for (const p of m.a) expect(st[p]).toMatchObject({ points: 16, won: 1, diff: 8 })
    for (const p of m.b) expect(st[p]).toMatchObject({ points: 8, lost: 1, diff: -8 })
    expect(standings(t)[0].rank).toBe(1)
  })
})

describe('Mexicano', () => {
  it('next round pairs 1+4 against 2+3 from the standings', () => {
    let t = newTournament({ format: 'mexicano', scoring: 'points', players: names(8), courts: 2, seed: 11 })
    expect(t.rounds).toHaveLength(1)
    expect(() => addRound(t)).toThrow()
    t = fillRandom(t, 0)
    expect(roundComplete(t.rounds[0])).toBe(true)
    t = addRound(t)
    const rank = standings({ ...t, rounds: t.rounds.slice(0, 1) }).map((s) => s.player)
    const m = t.rounds[1].matches[0]
    expect(m.a).toEqual([rank[0], rank[3]])
    expect(m.b).toEqual([rank[1], rank[2]])
  })
})

describe('games scoring (race to 6, star point)', () => {
  it('uses the race-to-6 rules by default and ranks by matches won', async () => {
    const { newMatch, point } = await import('../src/lib/scoring.js')
    const { setLive, setSets } = await import('../src/lib/padel.js')
    let t = newTournament({ players: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], courts: 2, rounds: 2, seed: 4 })
    expect(t.scoring).toBe('games')
    expect(t.rules).toMatchObject({ setGames: 6, tiebreakAt: 5, starPointAfter: 3, bestOf: 1, twoClear: false })
    // court 1 played live: side A wins every point
    let live = newMatch(t.rules, ['x', 'y'])
    for (let i = 0; i < 24; i++) live = point(live, 0)
    t = setLive(t, 0, 0, live)
    expect(t.rounds[0].matches[0]).toMatchObject({ score: [6, 0], result: 0, sets: [[6, 0]] })
    // court 2 typed in by hand
    t = setSets(t, 0, 1, [[5, 6]])
    expect(t.rounds[0].matches[1].result).toBe(1)
    expect(roundComplete(t.rounds[0])).toBe(true)
    const st = standings(t)
    expect(st.filter((s) => s.won === 1)).toHaveLength(4)
    expect(st[0].won).toBe(1)
    expect(st[0].diff).toBe(6)
  })
  it('best of 2 sets can end in a draw', async () => {
    const { setSets } = await import('../src/lib/padel.js')
    let t = newTournament({ players: names(4), courts: 1, rounds: 1, seed: 2 })
    t = setSets(t, 0, 0, [[6, 4], [3, 6]])
    expect(t.rounds[0].matches[0]).toMatchObject({ result: 'draw', score: [9, 10] })
    expect(standings(t).every((s) => s.drawn === 1)).toBe(true)
  })
})

describe('weekly setup: player count → courts', () => {
  it('recommends 1 court for 4-7 players, 2 for 8-15, 3 for 16-23', async () => {
    const { idealCourts, maxCourts } = await import('../src/lib/padel.js')
    expect([3, 4, 6, 7].map(idealCourts)).toEqual([0, 1, 1, 1])
    expect([8, 12, 15].map(idealCourts)).toEqual([2, 2, 2])
    expect([16, 23].map(idealCourts)).toEqual([3, 3])
    expect(maxCourts(15)).toBe(3)
  })
  it('6 players on 1 court: 2 rest each round, everyone plays the same number of matches', () => {
    const t = newTournament({ players: names(6), courts: 1, seed: 6 })
    expect(t.plannedRounds).toBe(8)
    const played = Object.fromEntries(t.players.map((p) => [p, 0]))
    for (const r of t.rounds) {
      expect(r.byes).toHaveLength(2)
      for (const m of r.matches) for (const p of [...m.a, ...m.b]) played[p]++
    }
    const v = Object.values(played)
    expect(Math.max(...v) - Math.min(...v)).toBeLessThanOrEqual(1)
  })
})

describe('compensation for fewer matches', () => {
  // 5 players on 1 court: one player sits out every round
  const play = (t, score) => {
    for (let r = 0; r < t.rounds.length; r++) t = setScore(t, r, 0, 0, score)
    return t
  }
  it('adds the own average for every missing match (points scoring)', () => {
    let t = newTournament({ players: names(5), courts: 1, rounds: 4, scoring: 'points', pointsPerMatch: 24, seed: 3 })
    expect(t.compensation).toBe('average')
    t = play(t, 14)
    const st = standings(t)
    const most = Math.max(...st.map((s) => s.played))
    for (const s of st) {
      expect(s.missing).toBe(most - s.played)
      expect(s.total).toBeCloseTo(s.points + (s.missing * s.points) / s.played)
    }
    // ranked by total with compensation
    for (let i = 1; i < st.length; i++) expect(st[i - 1].total).toBeGreaterThanOrEqual(st[i].total - 1e-9)
  })
  it('compensates wins in games scoring and can be switched off', async () => {
    const { setSets, editTournament } = await import('../src/lib/padel.js')
    let t = newTournament({ players: names(5), courts: 1, rounds: 4, seed: 8 })
    for (let r = 0; r < 4; r++) t = setSets(t, r, 0, [[6, 3]])
    const sitter = t.rounds[0].byes[0]
    const row = standings(t).find((s) => s.player === sitter)
    expect(row.missing).toBeGreaterThan(0)
    expect(row.wins).toBeCloseTo(row.won + (row.missing * row.won) / row.played)
    const off = editTournament(t, { compensation: 'none' })
    expect(standings(off).every((s) => s.comp === 0 && s.missing === 0)).toBe(true)
    // old tournaments (no setting) stay without compensation
    const old = { ...t }
    delete old.compensation
    expect(standings(old).every((s) => s.comp === 0)).toBe(true)
  })
  it('does not compensate players who left', async () => {
    const { editTournament } = await import('../src/lib/padel.js')
    let t = newTournament({ players: names(5), courts: 1, rounds: 4, scoring: 'points', pointsPerMatch: 24, seed: 3 })
    t = setScore(t, 0, 0, 0, 14)
    const p = t.rounds[0].matches[0].a[0]
    t = editTournament(t, { players: t.players.map((x) => ({ old: x, name: x, active: x !== p })) })
    t = play(t, 14)
    expect(standings(t).find((s) => s.player === p).comp).toBe(0)
  })
})
