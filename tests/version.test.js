import { describe, expect, it } from 'vitest'
import { newer } from '../src/lib/version.js'

describe('update check', () => {
  it('compares versions by number', () => {
    expect(newer('2.24.0', '2.23.0')).toBe(true)
    expect(newer('2.10.0', '2.9.9')).toBe(true)
    expect(newer('2.23.0', '2.23.0')).toBe(false)
    expect(newer('2.22.5', '2.23.0')).toBe(false)
    expect(newer('', '2.23.0')).toBe(false)
  })
})
