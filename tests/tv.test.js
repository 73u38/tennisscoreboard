import { describe, expect, it } from 'vitest'
import { clonePlain, patch } from '../src/lib/compat.js'
import { leagueScreen } from '../src/lib/league.js'

describe('older TV browsers', () => {
  it('copies plain data deeply and keeps undefined values', () => {
    const src = { a: [{ b: 1 }], u: undefined, n: null, d: new Date(5) }
    const c = clonePlain(src)
    expect(c).toEqual(src)
    expect('u' in c).toBe(true)
    c.a[0].b = 2
    expect(src.a[0].b).toBe(1)
  })
  it('adds only what is missing', () => {
    const own = () => 'own'
    const [root, arr, str, obj] = [{ structuredClone: own }, {}, {}, {}]
    patch({ root, arr, str, obj })
    expect(root.structuredClone).toBe(own)
    expect(arr.at.call([1, 2, 3], -1)).toBe(3)
    expect(str.replaceAll.call('a:b:c', ':', '_')).toBe('a_b_c')
    expect(obj.hasOwn({ x: 1 }, 'x')).toBe(true)
  })
})

describe('league table on the TV', () => {
  const brand = { id: 'startomic', name: 'Startomic', maxVsSameTeam: 0, league: { pointsWin: 3, pointsLoss: 0, season: 'monthly' } }
  it('is empty but has a season when nothing is played', () => {
    expect(leagueScreen([], brand, undefined, '2026-12-22')).toMatchObject({ brand: 'Startomic', rows: [], total: 0 })
  })
})
