import { describe, expect, it } from 'vitest'
import { patchRow } from '../src/lib/store.js'

describe('patchRow: an own change is shown before the sync', () => {
  const teams = [{ id: 'x', name: 'X', members: ['a'], invites: ['me', 'b'] }, { id: 'y', name: 'Y', members: ['c'], invites: [] }]

  it('changes only the given fields of one row and keeps the others and the order', () => {
    const next = patchRow(teams, 'x', { members: ['a', 'me'], invites: ['b'] })
    expect(next).toEqual([{ id: 'x', name: 'X', members: ['a', 'me'], invites: ['b'] }, teams[1]])
    expect(teams[0].members).toEqual(['a'])   // the old list stays as it is
  })

  it('works from the newest row with a function', () => {
    expect(patchRow(teams, 'x', (t) => ({ members: [...t.members, 'z'] }))[0].members).toEqual(['a', 'z'])
  })

  it('adds a new row, but never half a row', () => {
    expect(patchRow(teams, 'n', { name: 'N', members: ['me'] })).toHaveLength(3)
    expect(patchRow(teams, 'n', { name: 'N', members: ['me'] })[2]).toEqual({ id: 'n', name: 'N', members: ['me'] })
    expect(patchRow(teams, 'n', (t) => ({ members: t.members }))).toEqual(teams)
  })
})
