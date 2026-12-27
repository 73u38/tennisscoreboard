import { beforeEach, describe, expect, it, vi } from 'vitest'

const mem = new Map()
vi.mock('../src/lib/store.js', () => ({
  readLocal: (k, d = null) => (mem.has(k) ? JSON.parse(mem.get(k)) : d),
  writeLocal: (k, v) => mem.set(k, JSON.stringify(v)),
  removeLocal: (k) => mem.delete(k),
}))
const { GUEST_KEEP, dropGuest, guestRows, tidyGuest } = await import('../src/lib/guestPlay.js')

const now = Date.parse('2026-12-24T12:00:00Z')
const put = (id, row, t) => {
  mem.set('tournaments', JSON.stringify([...JSON.parse(mem.get('tournaments') || '[]'), { id, ...row }]))
  mem.set(`tournament:${id}`, JSON.stringify({ id, ...t }))
}
const ids = () => JSON.parse(mem.get('tournaments')).map((x) => x.id)
const old = new Date(now - GUEST_KEEP - 1000).toISOString()

describe('casual play without an account', () => {
  beforeEach(() => {
    mem.clear()
    put('run', { kind: 'casual', guest: true }, {})
    put('fresh', { kind: 'casual', guest: true }, { finished: new Date(now - 3600000).toISOString() })
    put('gone', { kind: 'casual', guest: true }, { finished: old })
    put('before', { kind: 'casual' }, { finished: old })
    put('cup', { kind: 'cup', guest: true }, {})
  })
  it('a guest loses only what was finished more than a day ago, never tournaments without the mark', () => {
    tidyGuest(false, now)
    expect(ids()).toEqual(['run', 'fresh', 'before', 'cup'])
    expect(mem.has('tournament:gone')).toBe(false)
    expect(mem.has('tournament:before')).toBe(true)
  })
  it('a tournament run through an organiser link goes a day after it was finished', () => {
    put('help', { kind: 'casual', owner: 'o', helper: true }, { finished: old })
    put('helpNow', { kind: 'casual', owner: 'o', helper: true }, {})
    tidyGuest(false, now)
    expect(ids()).toEqual(['run', 'fresh', 'before', 'cup', 'helpNow'])
  })
  it('logging in keeps everything', () => {
    tidyGuest(true, now)
    expect(ids()).toHaveLength(5)
    expect(JSON.parse(mem.get('tournaments')).some((x) => x.guest)).toBe(false)
    tidyGuest(false, now)
    expect(ids()).toHaveLength(5)
  })
  it('a new tournament replaces the guest ones of its kind', () => {
    dropGuest(guestRows(JSON.parse(mem.get('tournaments')), 'casual'))
    expect(ids()).toEqual(['before', 'cup'])
  })
})
