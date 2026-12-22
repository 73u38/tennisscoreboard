import { describe, expect, it } from 'vitest'
import { resultCard } from '../src/lib/card.js'
import { photoOnCard } from '../src/lib/social.js'
import { newTournament, setSets, standings } from '../src/lib/padel.js'
import { addDecider, newTeamMatch } from '../src/lib/team.js'

const lineup = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1} Last`)
const make = (n) => {
  const [lineupA, lineupB] = [lineup('A', n), lineup('B', n)]
  return newTeamMatch({ teamA: { id: 'ta', name: 'Reds' }, teamB: { id: 'tb', name: 'Blues' }, lineupA, lineupB,
    profiles: Object.fromEntries([...lineupA, ...lineupB].map((x) => [x, x])), venue: 'Court One', date: '2026-12-22' })
}
const play = (t, sets) => sets.reduce((x, s, i) => setSets(x, i, 0, [s]), t)

describe('result card', () => {
  it('Duo: the score of every set and the winner, not a list of players', () => {
    const c = resultCard(play(make(2), [[6, 3], [5, 7], [5, 7]]), [])
    expect(c).toMatchObject({ kind: 'team', teams: ['Reds', 'Blues'], winner: 1, verdict: 'Blues wins', games: [16, 17], won: [1, 2] })
    expect(c.sets.map((x) => x.score)).toEqual([[6, 3], [5, 7], [5, 7]])
  })
  it('level games are explained by the sets', () => {
    const c = resultCard(play(make(2), [[6, 2], [4, 6], [4, 6]]), [])
    expect(c).toMatchObject({ winner: 1, games: [14, 14], detail: 'Sets 1–2 · games 14–14' })
  })
  it('a match that is not over has no winner', () => {
    const c = resultCard(play(make(2), [[6, 2]]), [])
    expect(c).toMatchObject({ winner: null, verdict: 'Score so far', detail: '1 of 3 sets played' })
    expect(c.sets.map((s) => s.score)).toEqual([[6, 2], null, null])
  })
  it('larger teams list every set with its pairs, and the super tie-break', () => {
    let t = make(3)
    t.rounds.forEach((_, i) => { t = setSets(t, i, 0, [i % 2 ? [4, 6] : [6, 4]]) })
    const [a, b] = t.team.lineups
    t = setSets(addDecider(t, a.slice(0, 2), b.slice(0, 2)), t.rounds.length, 0, [[10, 8]])
    const c = resultCard(t, [])
    expect(c.sets).toHaveLength(7)
    expect(c.sets[0]).toMatchObject({ a: ['A1', 'A2'], score: [6, 4] })
    expect(c).toMatchObject({ winner: 0, detail: 'Super tie-break 10–8 · games and sets equal' })
  })
  it('a ranked match shows its score, a Mexicano its standings', () => {
    const base = newTournament({ name: 'Game', format: 'mexicano', players: ['a', 'b', 'c', 'd'], courts: 1, scoring: 'games', rounds: 1 })
    const t = setSets(base, 0, 0, [[6, 3]])
    expect(resultCard(t, standings(t)).kind).toBe('tournament')
    expect(resultCard({ ...t, kind: 'ranked', rounds: t.rounds.slice(0, 1) }, [])).toMatchObject({ kind: 'match', sets: [[6, 3]], winner: 0 })
    expect(resultCard({ ...base, kind: 'ranked' }, standings(base)).kind).toBe('tournament')
  })
  it('a team match knows the account of every player for the profile photos', () => {
    expect(resultCard(make(2), [])).toMatchObject({ duo: true, ids: [['A1 Last', 'A2 Last'], ['B1 Last', 'B2 Last']] })
    expect(resultCard(make(4), []).duo).toBe(false)
  })
  it('the photo of a private, deleted or blocked player never stands on a card', () => {
    const p = { id: 'x', photo: true, visibility: 'public' }
    expect(photoOnCard(p)).toBe(true)
    expect(photoOnCard({ ...p, visibility: 'private' })).toBe(false)
    expect(photoOnCard({ ...p, deleted: true })).toBe(false)
    expect(photoOnCard({ ...p, photo: false })).toBe(false)
    expect(photoOnCard(p, ['x'])).toBe(false)
    expect(photoOnCard(undefined)).toBe(false)
  })
})
