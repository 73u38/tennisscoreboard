import { describe, expect, it } from 'vitest'
import { cleanAnnouncement, cleanAnnouncements, countdownParts, never, pending, safeLink, snooze, words } from '../src/lib/announcements.js'

const base = { id: 'a1', title: 'Startomic Cup', body: 'Daftar', cta: 'Daftar', link: '#/team', variant: 'big' }
const NOW = Date.parse('2026-12-11T10:00:00Z')

describe('announcements', () => {
  it('cleans what the administrator typed', () => {
    expect(cleanAnnouncement({ title: '  ' })).toBeNull()
    const a = cleanAnnouncement({ ...base, variant: 'weird', theme: 'nope', image: 'javascript:alert(1)', title: 'x'.repeat(200) })
    expect(a.variant).toBe('big')
    expect(a.theme).toBe('court')
    expect(a.image).toBe('')
    expect(a.title.length).toBe(80)
    expect(cleanAnnouncements(Array.from({ length: 10 }, (_, i) => ({ ...base, id: `a${i}` })))).toHaveLength(6)
  })

  it('only keeps safe button links', () => {
    expect(safeLink('#/team')).toBe('#/team')
    expect(safeLink('https://viborix.kakatoa.my.id/cup')).toBe('https://viborix.kakatoa.my.id/cup')
    expect(safeLink('http://example.com')).toBe('')
    expect(safeLink('javascript:alert(1)')).toBe('')
    expect(safeLink('https://x.com/"><img')).toBe('')
  })

  it('picks what is due: big first, one small card, dates and seen respected', () => {
    const items = [
      { ...base, id: 'big1' },
      { ...base, id: 'off', active: false },
      { ...base, id: 'later', start: NOW + 1000 },
      { ...base, id: 'over', end: NOW - 1000 },
      { ...base, id: 'small1', variant: 'small' },
      { ...base, id: 'small2', variant: 'small' },
    ]
    const p = pending(items, {}, NOW)
    expect(p.big.map((a) => a.id)).toEqual(['big1'])
    expect(p.small.id).toBe('small1')
    const seen = never(snooze({}, 'big1', NOW), 'small1')
    const q = pending(items, seen, NOW + 1000)
    expect(q.big.map((a) => a.id)).toEqual(['later'])
    expect(q.small.id).toBe('small2')
    expect(pending(items, seen, NOW + 2 * 86400000).big.map((a) => a.id)).toContain('big1')
  })

  it('uses the English words only when they are there', () => {
    const a = cleanAnnouncement({ ...base, titleEn: 'Cup open' })
    expect(words(a, 'en')).toEqual({ title: 'Cup open', body: 'Daftar', cta: 'Daftar' })
    expect(words(a, 'id').title).toBe('Startomic Cup')
  })

  it('counts down', () => {
    expect(countdownParts(NOW + 90061000, NOW)).toEqual({ d: 1, h: 1, m: 1, s: 1 })
    expect(countdownParts(NOW - 1, NOW)).toBeNull()
  })
})
