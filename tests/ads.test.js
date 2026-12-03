import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { adsAllowedOn, AD_UNITS, TESTING } from '../src/lib/ads.js'

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

describe('ads', () => {
  it('never shows a banner on scoring, account and welcome pages', () => {
    for (const p of ['/control', '/account', '/confirm', '/welcome', '/padel/abc123']) expect(adsAllowedOn(p)).toBe(false)
    for (const p of ['/', '/ranked', '/team', '/players', '/about', '/cup']) expect(adsAllowedOn(p)).toBe(true)
  })

  it('test ids and real ids are never mixed', () => {
    const testApp = read('android/app/build.gradle').includes('ca-app-pub-3940256099942544~')
    const testUnit = AD_UNITS.banner.android.startsWith('ca-app-pub-3940256099942544/')
    expect(testApp).toBe(testUnit)
    expect(TESTING).toBe(testUnit)
  })

  it('the privacy policy covers AdMob and the contact e-mail', () => {
    const p = read('PRIVACY.md')
    expect(p).toContain('Google AdMob')
    expect(p).toContain('viborix@kakatoa.my.id')
    expect(p).not.toMatch(/no advertising/i)
  })
})
