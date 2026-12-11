import { describe, it, expect, afterEach } from 'vitest'
import { _t, _setLangForTest, lang, LANGS } from '../src/lib/i18n.js'
import id from '../src/lib/i18n/id.js'

describe('i18n', () => {
  afterEach(() => _setLangForTest('en'))
  it('tests run in English, so the English text is the key', () => {
    expect(lang()).toBe('en')
    expect(_t('Lock lineup')).toBe('Lock lineup')
    expect(_t('Lock lineups before')).toBe('Lock lineups before')
  })
  it('offers Indonesian and English', () => {
    expect(LANGS.map(([k]) => k)).toEqual(['id', 'en'])
  })
  it('translates to Indonesian and fills values', () => {
    _setLangForTest('id')
    expect(_t('Lock lineup')).toBe('Kunci lineup')
    expect(_t('{0} days left', [2])).toBe('Sisa 2 hari')
    expect(_t('Notifications ({0})', [4])).toBe('Notifikasi (4)')
  })
  it('falls back to English for an unknown text, and hides an English plural ending', () => {
    _setLangForTest('id')
    expect(_t('Something brand new')).toBe('Something brand new')
    expect(_t('s')).toBe('')
  })
  it('every Indonesian translation keeps the placeholders of its key', () => {
    // English plural endings ({1} in "group{1}", {2} in "match{2}") may be left out: Indonesian has no plural -s
    const plural = /(group|match|profile)\{(\d)\}/
    for (const [k, v] of Object.entries(id)) {
      const drop = k.match(plural)?.[2]
      for (const p of k.match(/\{\d+\}/g) || []) if (p !== `{${drop}}`) expect(v, k).toContain(p)
    }
  })
})
