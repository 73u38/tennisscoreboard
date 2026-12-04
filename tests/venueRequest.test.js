import { describe, expect, it } from 'vitest'
import { cleanVenueRequest } from '../src/lib/booking.js'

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
