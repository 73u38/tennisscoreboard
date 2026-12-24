import { afterEach, describe, expect, it } from 'vitest'
import { newCup } from '../src/lib/cup.js'
import { _setLangForTest } from '../src/lib/i18n.js'
import { kindLabel, liveSummary } from '../src/lib/liveList.js'
import { setSets } from '../src/lib/padel.js'

const round = (score) => ({ byes: [], matches: [{ a: ['A', 'B'], b: ['C', 'D'], score }] })
const social = (x) => ({ kind: 'casual', format: 'mexicano', players: ['A', 'B', 'C', 'D'], rounds: [round([6, 3]), round(null)], plannedRounds: 5, ...x })

describe('list on the Live page', () => {
  afterEach(() => _setLangForTest('en'))
  it('names every kind of tournament, not only the social formats', () => {
    expect(kindLabel(social())).toBe('Mexicano')
    expect(kindLabel(social({ format: 'americano' }))).toBe('Americano')
    expect(kindLabel(social({ kind: undefined }))).toBe('Mexicano')
    expect(kindLabel(social({ kind: 'ranked' }))).toBe('Ranked match')
    expect(kindLabel({ kind: 'team', format: 'team' })).toBe('Team match')
    expect(kindLabel({ kind: 'cup', format: 'cup' })).toBe('Tournament')
  })
  it('counts pairs and matches of a tournament with groups and bracket, without the byes', () => {
    const teams = Array.from({ length: 3 }, (_, i) => [`A${i}`, `B${i}`])
    const t = newCup({ teams, groups: 0, courts: 2 })
    expect(liveSummary(t)).toBe('Tournament · 3 pairs · 0 of 2 matches played')
    const c = t.rounds[0].matches.findIndex((m) => !m.bye)
    const next = setSets(t, 0, c, [[6, 2], [6, 4]])
    expect(liveSummary(next)).toBe('Tournament · 3 pairs · 1 of 2 matches played')
    _setLangForTest('id')
    expect(liveSummary(next)).toBe('Turnamen · 3 pasangan · 1 dari 2 pertandingan selesai')
  })
  it('keeps players and rounds for the other kinds', () => {
    expect(liveSummary(social({ rated: true }))).toBe('Mexicano · 4 players · 1/5 rounds · rated')
  })
})
