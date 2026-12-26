import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { FEATURE_KEYS, TRIAL_KEYS, cleanOff, cleanOn, featureClosed, featureOfPath, trialOn, visibleItems } from '../src/lib/features.js'

describe('feature switches', () => {
  it('maps pages to their feature', () => {
    expect(featureOfPath('/control')).toBe('control')
    expect(featureOfPath('/overlay')).toBe('overlay')
    expect(featureOfPath('/team')).toBe('team')
    expect(featureOfPath('/team/booking')).toBe('team')
    expect(featureOfPath('/padel')).toBe('casual')
    expect(featureOfPath('/live/abc123')).toBe('live')
    expect(featureOfPath('/players/u1')).toBe('ratings')
    expect(featureOfPath('/me')).toBe('level')
    expect(featureOfPath('/')).toBe(null)
    expect(featureOfPath('/admin')).toBe(null)
    expect(featureOfPath('/account')).toBe(null)
  })
  it('keeps only known keys, once, in order', () => {
    expect(cleanOff(['team', 'x', 'overlay', 'team'])).toEqual(['overlay', 'team'])
    expect(cleanOff(null)).toEqual([])
  })
  it('closes a page that is off, except for administrators', () => {
    expect(featureClosed('/ranked', ['ranked'])).toBe(true)
    expect(featureClosed('/ranked', ['ranked'], true)).toBe(false)
    expect(featureClosed('/ranked', [])).toBe(false)
    expect(featureClosed('/admin', FEATURE_KEYS)).toBe(false)
  })
  it('hides menu entries for players and marks them for administrators', () => {
    const items = [['/', 'home', 'Home'], ['/ranked', 'swords', 'Ranked'], ['/team', 'shield', 'Startomic'], ['/admin', 'wrench', 'Admin']]
    expect(visibleItems(items, ['ranked', 'team']).map(([to]) => to)).toEqual(['/', '/admin'])
    const admin = visibleItems(items, ['team'], true)
    expect(admin).toHaveLength(4)
    expect(admin[2][2]).toBe('Startomic · off')
    expect(admin[1][2]).toBe('Ranked')
  })
  it('firestore.rules allows exactly the feature keys', () => {
    const rules = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8')
    const list = rules.match(/data\.off\.hasOnly\(\[([^\]]+)\]\)/)[1].match(/'([a-z]+)'/g).map((s) => s.slice(1, -1))
    expect(list).toEqual(FEATURE_KEYS)
    const on = rules.match(/data\.on\.hasOnly\(\[([^\]]+)\]\)/)[1].match(/'([a-z]+)'/g).map((s) => s.slice(1, -1))
    expect(on).toEqual(TRIAL_KEYS)
  })
  it('a trial is off until it is turned on, except for administrators', () => {
    expect(cleanOn(undefined)).toEqual([])
    expect(cleanOn(['x', 'design', 'design'])).toEqual(['design'])
    expect(trialOn('design', [])).toBe(false)
    expect(trialOn('design', [], true)).toBe(true)
    expect(trialOn('design', ['design'])).toBe(true)
  })
})
