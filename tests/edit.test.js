import { describe, expect, it } from 'vitest'
import { activePlayers, addRounds, editTournament, newTournament, setLive, setSets, standings } from '../src/lib/padel.js'
import { PRESETS, newMatch, point, statusText } from '../src/lib/scoring.js'

const names = (n) => Array.from({ length: n }, (_, i) => `P${i + 1}`)
const asList = (t) => t.players.map((p) => ({ old: p, name: p, active: activePlayers(t).includes(p) }))
const make = (n = 8, extra = {}) => newTournament({ players: names(n), courts: 2, rounds: 5, seed: 12, ...extra })
const playRound = (t, r) => t.rounds[r].matches.reduce((x, _, c) => setSets(x, r, c, [[6, 3]]), t)

describe('editing a tournament', () => {
  it('name and rules change without touching the schedule', () => {
    const t = make()
    const e = editTournament(t, { name: 'New', rules: { ...PRESETS.race6, starPointAfter: 1 } })
    expect(e.name).toBe('New')
    expect(e.rules.starPointAfter).toBe(1)
    expect(e.rounds).toEqual(t.rounds)
  })
  it('a rename keeps results and running matches', () => {
    let t = playRound(make(), 0)
    const p = t.rounds[1].matches[0].a[0]
    t = setLive(t, 1, 0, point(newMatch(t.rules, ['x', 'y']), 0))
    const before = standings(t).find((s) => s.player === p)
    const e = editTournament(t, { players: asList(t).map((x) => (x.old === p ? { ...x, name: 'Zoe' } : x)) })
    expect(standings(e).find((s) => s.player === 'Zoe')).toMatchObject({ points: before.points, won: before.won })
    expect(JSON.stringify(e)).not.toContain(`"${p}"`)
    expect(e.rounds[1].matches[0].live.names[0]).toContain('Zoe')
    expect(e.rounds).toHaveLength(t.rounds.length)
  })
  it('adding a player replans only rounds without a score', () => {
    const t = playRound(make(), 0)
    const e = editTournament(t, { players: [...asList(t), { old: null, name: 'Late', active: true }] })
    expect(e.rounds[0]).toEqual(t.rounds[0])
    expect(e.rounds).toHaveLength(5)
    for (const r of e.rounds.slice(1)) {
      const all = [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]
      expect(new Set(all).size).toBe(9)
    }
  })
  it('a late player counts from the next round: plays at once and then sits out in turn like the others', () => {
    for (const [n, done] of [[8, 3], [10, 3], [8, 7], [10, 7]]) {
      let t = make(n, { rounds: 7 })
      for (let r = 0; r < done; r++) t = playRound(t, r)
      let e = editTournament(t, { players: [...asList(t), { old: null, name: 'Late', active: true }] })
      if (done === 7) e = addRounds(e)
      expect(e.rounds.slice(0, done)).toEqual(t.rounds.slice(0, done))
      expect(e.rounds[done].byes).not.toContain('Late')
      const games = (p, from = 0) => e.rounds.slice(from).filter((r) => !r.byes.includes(p)).length
      const others = names(n).map((p) => games(p))
      const late = games('Late', done) + e.joined.Late
      expect(late).toBeGreaterThanOrEqual(Math.min(...others) - 1)
      expect(late).toBeLessThanOrEqual(Math.max(...others) + 1)
      if (done === 7 && n === 10) expect(games('Late', done)).toBeLessThan(7)
    }
  })
  it('a player who returns does not have to catch up either, also after a rename', () => {
    let t = playRound(make(10, { rounds: 20 }), 0)
    t = editTournament(t, { players: asList(t).map((x) => (x.old === 'P1' ? { ...x, active: false } : x)) })
    for (let r = 1; r < 6; r++) t = playRound(t, r)
    t = editTournament(t, { players: asList(t).map((x) => ({ ...x, active: true })) })
    expect(t.rounds[6].byes).not.toContain('P1')
    expect(t.rounds.slice(6).some((r) => r.byes.includes('P1'))).toBe(true)
    const e = editTournament(t, { players: asList(t).map((x) => (x.old === 'P1' ? { ...x, name: 'Zoe' } : x)) })
    expect(e.joined).toEqual({ Zoe: t.joined.P1 })
  })
  it('a player who left keeps the results but is not scheduled any more', () => {
    const t = playRound(make(), 0)
    const e = editTournament(t, { players: asList(t).map((x) => (x.old === 'P1' ? { ...x, active: false } : x)) })
    expect(activePlayers(e)).toHaveLength(7)
    expect(e.courts).toBe(1)
    expect(standings(e).find((s) => s.player === 'P1').played).toBe(1)
    expect(JSON.stringify(e.rounds.slice(1))).not.toContain('"P1"')
    const back = editTournament(e, { players: asList(e).map((x) => ({ ...x, active: true })), courts: 2 })
    expect(activePlayers(back)).toHaveLength(8)
    expect(back.rounds[0]).toEqual(t.rounds[0])
  })
  it('refuses to lose results', () => {
    const t = playRound(make(), 0)
    expect(() => editTournament(t, { players: asList(t).filter((x) => x.old !== 'P1') })).toThrow('already played')
    expect(() => editTournament(t, { scoring: 'points' })).toThrow('cannot change')
    const half = setSets(make(), 0, 0, [[6, 2]])
    const p = half.rounds[0].matches[1].a[0]
    expect(() => editTournament(half, { players: asList(half).map((x) => (x.old === p ? { ...x, active: false } : x)) })).toThrow('unfinished')
    expect(() => editTournament(t, { players: asList(t).slice(0, 3) })).toThrow()
  })
  it('rounds can be shortened to what was played, and extended', () => {
    const t = playRound(playRound(make(), 0), 1)
    expect(editTournament(t, { rounds: 1 }).rounds).toHaveLength(2)
    const longer = editTournament(t, { rounds: 8 })
    expect(longer.rounds).toHaveLength(8)
    expect(longer.rounds.slice(0, 5)).toEqual(t.rounds)
  })
  it('before the first score everything can change, also to Mexicano and points', () => {
    const e = editTournament(make(), { format: 'mexicano', scoring: 'points', pointsPerMatch: 32 })
    expect(e).toMatchObject({ format: 'mexicano', scoring: 'points', pointsPerMatch: 32, rules: null })
    expect(e.rounds).toHaveLength(1)
  })
})

describe('deuce options', () => {
  const at4040 = (n) => [...'000111'].reduce((s, c) => point(s, Number(c)), newMatch({ starPointAfter: n }))
  it('golden point: the first 40-40 is decisive, no deuce and no advantage', () => {
    const s = at4040(1)
    expect(statusText(s)).toBe('Golden point')
    expect(point(s, 0).games).toEqual([1, 0])
  })
  it('1x deuce, then golden point', () => {
    let s = at4040(2)
    expect(statusText(s)).toBe('Deuce')
    s = point(point(s, 0), 1)
    expect(statusText(s)).toBe('Golden point')
    expect(point(s, 1).games).toEqual([0, 1])
  })
})

describe('several organisers', () => {
  it('keeps the newest score of every court and the newest settings', async () => {
    const { mergeTournament, setSets } = await import('../src/lib/padel.js')
    const t = newTournament({ players: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], courts: 2, rounds: 3, seed: 4 })
    const one = setSets(t, 0, 0, [[6, 2]])       // organiser 1 enters court 1
    const two = setSets(t, 0, 1, [[3, 6]])       // organiser 2 enters court 2 at the same time
    const m = mergeTournament(one, two)
    expect(m.rounds[0].matches[0].sets).toEqual([[6, 2]])
    expect(m.rounds[0].matches[1].sets).toEqual([[3, 6]])
    expect(mergeTournament(two, one)).toEqual(m)
    // a later correction wins
    const fix = setSets(one, 0, 0, [[6, 4]])
    expect(mergeTournament(m, fix).rounds[0].matches[0].sets).toEqual([[6, 4]])
    // settings changed by one organiser are kept, the other one's new score too
    const renamed = editTournament(one, { name: 'Friday' })
    const scored = setSets(two, 1, 0, [[6, 5]])
    const both = mergeTournament(scored, renamed)
    expect(both.name).toBe('Friday')
    expect(both.rounds[0].matches[1].sets).toEqual([[3, 6]])
    expect(both.rounds[1].matches[0].sets).toEqual([[6, 5]])
  })
})

describe('finished tournament', () => {
  it('locks scores, rounds and settings until it is opened again', async () => {
    const { addRound, finishTournament, reopenTournament, setScore, setSets, setLive } = await import('../src/lib/padel.js')
    let t = newTournament({ players: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], courts: 2, rounds: 2, seed: 4 })
    t = setSets(t, 0, 0, [[6, 2]])
    const done = finishTournament(t)
    expect(done.finished).toBeTruthy()
    expect(() => setSets(done, 0, 1, [[6, 3]])).toThrow(/finished/)
    expect(() => setScore(done, 0, 1, 0, 3)).toThrow(/finished/)
    expect(() => setLive(done, 0, 1, null)).toThrow(/finished/)
    expect(() => addRound(done)).toThrow(/finished/)
    expect(() => editTournament(done, { name: 'X' })).toThrow(/finished/)
    expect(standings(done)).toEqual(standings(t))
    const open = reopenTournament(done)
    expect(open.finished).toBeUndefined()
    expect(setSets(open, 0, 1, [[6, 3]]).rounds[0].matches[1].sets).toEqual([[6, 3]])
  })
  it('a score entered on another phone after the finish is not taken over', async () => {
    const { finishTournament, mergeTournament, setSets } = await import('../src/lib/padel.js')
    const t = newTournament({ players: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], courts: 2, rounds: 2, seed: 4 })
    const before = setSets(t, 0, 1, [[6, 1]])
    const done = finishTournament(t)
    const late = setSets(before, 0, 0, [[6, 0]])
    const m = mergeTournament(done, late)
    expect(m.finished).toBeTruthy()
    expect(m.rounds[0].matches[1].sets).toEqual([[6, 1]])
    expect(m.rounds[0].matches[0].sets).toBeFalsy()
    // the other phone did not know yet and changed the name afterwards: still finished, late score still ignored
    const renamed = editTournament(late, { name: 'Later' })
    const m2 = mergeTournament(renamed, done)
    expect(m2.finished).toBeTruthy()
    expect(m2.rounds[0].matches[0].sets).toBeFalsy()
    expect(m2.rounds[0].matches[1].sets).toEqual([[6, 1]])
    // a reopen after the finish wins
    const { reopenTournament } = await import('../src/lib/padel.js')
    expect(mergeTournament(done, reopenTournament(done)).finished).toBeUndefined()
  })
})
