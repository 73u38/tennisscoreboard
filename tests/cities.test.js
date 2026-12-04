import { describe, expect, it } from 'vitest'
import { cityOptions, playerCities } from '../src/lib/cities.js'

describe('city dropdowns', () => {
  it('adds new cities once, whatever the case', () => {
    const l = cityOptions(['surabaya', ' cirebon ', 'Cirebon'], ['kediri'])
    expect(l.filter((c) => c.toLowerCase() === 'surabaya')).toEqual(['Surabaya'])
    expect(l).toContain('Cirebon')
    expect(l).toContain('Kediri')
    expect(l.filter((c) => c === 'Cirebon').length).toBe(1)
  })
  it('counts public players per city', () => {
    const p = [{ city: 'Surabaya' }, { city: 'surabaya ' }, { city: 'Bandung' }, { city: 'Malang', visibility: 'private' }, { city: '' }, { city: 'Bali', deleted: true }]
    expect(playerCities(p)).toEqual([['Surabaya', 2], ['Bandung', 1]])
  })
})
