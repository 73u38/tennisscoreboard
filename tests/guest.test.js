import { describe, expect, it } from 'vitest'
import { guestAllowed, guestLocked } from '../src/lib/guest.js'

describe('website without an account', () => {
  it('opens only live tournaments and the login page when casual play is closed', () => {
    for (const p of ['/live', '/live/abc123', '/view/abc123', '/view/abc123/2/1', '/account', '/welcome', '/organise/abc/0123456789abcdef0123456789abcdef']) expect(guestAllowed(p, false)).toBe(true)
    for (const p of ['/', '/control', '/ranked', '/team', '/padel', '/padel/x1', '/cup', '/me', '/players', '/players/x', '/premium', '/admin', '/partner', '/metrics', '/confirm', '/about', '/changelog', '/view/../control']) expect(guestAllowed(p, false)).toBe(false)
  })
  it('casual play and Match control open with the testing switch, nothing else', () => {
    for (const p of ['/padel', '/padel/x1', '/control']) expect(guestAllowed(p, true)).toBe(true)
    for (const p of ['/', '/ranked', '/team', '/cup', '/me', '/players', '/admin', '/partner', '/confirm']) expect(guestAllowed(p, true)).toBe(false)
  })
  it('locks other pages for guests on the website only', () => {
    expect(guestLocked({ native: false, user: null, path: '/ranked' })).toBe(true)
    expect(guestLocked({ native: false, user: null, path: '/live' })).toBe(false)
    expect(guestLocked({ native: false, user: { uid: 'u' }, path: '/ranked' })).toBe(false)
    expect(guestLocked({ native: true, user: null, path: '/ranked' })).toBe(false)
  })
})
