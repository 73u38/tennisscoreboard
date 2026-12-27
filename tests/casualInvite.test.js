import { describe, expect, it } from 'vitest'
import { freePlaces, joinProblem, parsePlay, parsePlayers, playProblem, playState, uniqueNames } from '../src/lib/casualInvite.js'

const now = new Date('2026-12-27T12:00').getTime()
const ts = (ms) => ({ toMillis: () => ms })
const play = { id: 'p1', owner: 'o', name: 'Friday', venue: '', start: now + 3600000, open: true, max: 4, tournament: '' }
const named = (...names) => names.map((name, nr) => ({ nr, name, at: nr }))

describe('invitation for casual play', () => {
  it('checks the form', () => {
    const f = { name: 'Friday', date: '2026-12-28', time: '19:00', max: '8' }
    expect(playProblem(f, now)).toBeNull()
    for (const bad of [{ name: ' ' }, { date: '' }, { time: '' }, { date: '2026-12-26' }, { max: '3' }, { max: '65' }, { max: '5.5' }, { max: '' }]) expect(playProblem({ ...f, ...bad }, now)).toBeTruthy()
  })
  it('reads downloaded data safely', () => {
    expect(parsePlay('p1', null)).toBeNull()
    expect(parsePlay('p1', { owner: 'o', name: 5, start: ts(1), max: 900, open: 'yes', tournament: '../x' })).toEqual({ id: 'p1', owner: 'o', name: '', venue: '', start: 1, open: false, max: 64, tournament: '' })
  })
  it('orders the players by when they said yes and leaves out free places', () => {
    expect(parsePlayers([['0', { name: 'Late', at: ts(9) }], ['1', { name: '', at: ts(1) }], ['2', { name: ' Early  Bird ', at: ts(3) }]]).map((p) => [p.nr, p.name])).toEqual([[2, 'Early Bird'], [0, 'Late']])
  })
  it('is open until the start, the organiser closes it or the tournament exists', () => {
    expect(playState(play, now)).toBe('open')
    expect(playState({ ...play, open: false }, now)).toBe('closed')
    expect(playState(play, play.start)).toBe('closed')
    expect(playState({ ...play, tournament: 't1' }, now)).toBe('ready')
  })
  it('refuses an empty or taken name and a full list', () => {
    expect(joinProblem(play, named('Ann'), 'Bob')).toBeNull()
    expect(joinProblem(play, named('Ann'), '  ')).toBeTruthy()
    expect(joinProblem(play, named('Ann'), ' ann ')).toBeTruthy()
    expect(joinProblem(play, named('A', 'B', 'C', 'D'), 'E')).toBeTruthy()
    expect(freePlaces(play, [{ nr: 1 }])).toEqual([0, 2, 3])
  })
  it('makes the names unique for the tournament', () => {
    expect(uniqueNames(named('Ann', 'ann', 'Bob', 'Ann'))).toEqual(['Ann', 'ann (2)', 'Bob', 'Ann (3)'])
  })
})
