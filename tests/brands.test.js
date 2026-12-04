import { describe, expect, it } from 'vitest'
import { EMPTY_BRAND, brandFor, brandId, brandInvoice, brandTitle, cleanBrand, parseBrand, venueFormats } from '../src/lib/brandRules.js'

const make = (over) => parseBrand(over.id, { ...EMPTY_BRAND, ...over })
const startomic = make({ id: 'startomic', name: 'Startomic', poweredBy: false, cities: ['surabaya'], status: 'live' })
const malang = make({ id: 'mpl', name: 'Malang Padel League', cities: ['malang'], status: 'beta', formats: ['duo', 'trio'] })
const all = [startomic, malang]

describe('city brands', () => {
  it('makes an id from the name', () => {
    expect(brandId('Malang Padel League')).toBe('malang-padel-league')
    expect(brandId('  Startomic!! ')).toBe('startomic')
  })
  it('picks the brand of the home city; beta only for administrators; preview wins for administrators', () => {
    expect(brandFor(all, 'Surabaya')?.id).toBe('startomic')
    expect(brandFor(all, ' surabaya ')?.id).toBe('startomic')
    expect(brandFor(all, 'Malang')).toBe(null)
    expect(brandFor(all, 'Malang', { admin: true })?.id).toBe('mpl')
    expect(brandFor(all, 'Bandung')).toBe(null)
    expect(brandFor(all, '', { admin: true, preview: 'mpl' })?.id).toBe('mpl')
    expect(brandFor(all, 'Surabaya', { admin: false, preview: 'mpl' })?.id).toBe('startomic')
  })
  it('a draft is never shown', () => {
    const d = make({ id: 'd', name: 'Draft', cities: ['bali'], status: 'draft' })
    expect(brandFor([d], 'Bali', { admin: true })).toBe(null)
  })
  it('checks the form: name, one brand per city, formats, logo, a city before beta', () => {
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'X' })).toThrow('Name')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Surabaya League', cities: ['Surabaya'] }, all)).toThrow('Startomic')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', cities: ['Bali'], formats: [] })).toThrow('format')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', cities: ['Bali'], logo: 'http://x.png' })).toThrow('logo')
    expect(() => cleanBrand({ ...EMPTY_BRAND, name: 'Bali League', status: 'live' })).toThrow('city')
    const { id, doc } = cleanBrand({ ...EMPTY_BRAND, name: ' Bali  League ', cities: ['Bali', 'bali '], formats: ['trio', 'duo'], status: 'beta' }, all)
    expect(id).toBe('bali-league')
    expect(doc).toMatchObject({ name: 'Bali League', cities: ['bali'], formats: ['duo', 'trio'], status: 'beta', confirmBy: 'venue' })
    expect(doc.updatedAt).toBeUndefined()
  })
  it('editing a brand keeps its id and its own cities', () => {
    const { id } = cleanBrand({ ...malang, name: 'Malang League' }, all)
    expect(id).toBe('mpl')
  })
  it('without booking the captains confirm', () => {
    expect(cleanBrand({ ...EMPTY_BRAND, name: 'Nasional', bookingRequired: false }).doc.confirmBy).toBe('captains')
  })
  it('narrows the formats of a venue to its brand', () => {
    const v = { city: 'Malang', formats: ['duo', 'trio', 'quatro'] }
    expect(venueFormats(v, all)).toEqual(['duo', 'trio'])
    expect(venueFormats({ ...v, city: 'Bandung' }, all)).toEqual(['duo', 'trio', 'quatro'])
  })
  it('title and monthly invoice', () => {
    expect(brandTitle(malang)).toBe('Malang Padel League powered by Viborix')
    expect(brandTitle(startomic)).toBe('Startomic')
    expect(brandTitle(null)).toBe('Viborix')
    const b = make({ id: 's', name: 'S', billing: { type: 'venue', perPlayer: 2500, exclusiveFee: 1500000 } })
    expect(brandInvoice(b, 240)).toBe(2100000)
    expect(brandInvoice(make({ id: 'p', name: 'P', billing: { type: 'premium' } }), 240)).toBe(0)
  })
  it('broken data gets safe defaults', () => {
    const b = parseBrand('x', { name: 'X', colors: { primary: 'red' }, formats: ['octet', 'duo'], status: 'weird' })
    expect(b.colors.primary).toBe('#265f58')
    expect(b.formats).toEqual(['duo'])
    expect(b.status).toBe('draft')
    expect(parseBrand('y', {})).toBe(null)
  })
})
