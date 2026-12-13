import { describe, expect, it } from 'vitest'
import { cleanMaps, cleanVenueRequest, safeLink } from '../src/lib/booking.js'

const form = (x = {}) => ({ name: '  Bandung  Padel ', city: ' Bandung ', whatsapp: '0812-3456 7890', courts: '3', open: '7', close: '23', tz: '7',
  formats: ['duo', 'trio', 'octet'], address: ' Jl. Riau 1 ', maps: '', priceNote: '', ...x })

describe('register your venue', () => {
  it('makes a pending, inactive, non-exclusive venue with the requester as its only admin', () => {
    const v = cleanVenueRequest(form({ active: true, exclusive: true, admins: ['x', 'y'] }), 'u1')
    expect(v).toMatchObject({ name: 'Bandung Padel', city: 'Bandung', whatsapp: '081234567890', courts: 3, open: 7, close: 23, tz: 7,
      formats: ['duo', 'trio'], address: 'Jl. Riau 1', admins: ['u1'], active: false, exclusive: false, pending: true, requestedBy: 'u1' })
  })
  it('refuses missing or wrong details', () => {
    expect(() => cleanVenueRequest(form({ name: 'X' }), 'u1')).toThrow(/Name/)
    expect(() => cleanVenueRequest(form({ city: '' }), 'u1')).toThrow(/City/)
    expect(() => cleanVenueRequest(form({ whatsapp: '12' }), 'u1')).toThrow(/WhatsApp/)
    expect(() => cleanVenueRequest(form({ courts: 0 }), 'u1')).toThrow(/Courts/)
    expect(() => cleanVenueRequest(form({ open: 22, close: 8 }), 'u1')).toThrow(/Opening/)
    expect(() => cleanVenueRequest(form({ formats: [] }), 'u1')).toThrow(/format/)
    expect(() => cleanVenueRequest(form({ maps: 'javascript:alert(1)' }), 'u1')).toThrow(/Maps/)
  })
})

describe('map links (2.43.2)', () => {
  it('keeps an https link, upgrades http, refuses other schemes', () => {
    expect(cleanMaps('')).toBe('')
    expect(cleanMaps('  https://maps.app.goo.gl/abc ')).toBe('https://maps.app.goo.gl/abc')
    expect(cleanMaps('http://maps.google.com/x')).toBe('https://maps.google.com/x')
    for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'maps.app.goo.gl/x', 'https://a b', `https://${'x'.repeat(300)}`]) {
      expect(() => cleanMaps(bad)).toThrow(/Maps/)
    }
  })
  it('shows only web links as links', () => {
    expect(safeLink('https://maps.app.goo.gl/abc')).toBe('https://maps.app.goo.gl/abc')
    expect(safeLink('http://x.example')).toBe('http://x.example')
    expect(safeLink('javascript:alert(1)')).toBe('')
    expect(safeLink(' JaVaScRiPt:alert(1)')).toBe('')
    expect(safeLink(undefined)).toBe('')
  })
})
