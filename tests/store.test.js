import { expect, it } from 'vitest'
import { cleanRemoteUrl } from '../src/lib/store.js'

it('accepts only a plain https database URL from an overlay link', () => {
  expect(cleanRemoteUrl('https://x-default-rtdb.firebaseio.com/')).toBe('https://x-default-rtdb.firebaseio.com')
  expect(cleanRemoteUrl(' https://x.europe-west1.firebasedatabase.app ')).toBe('https://x.europe-west1.firebasedatabase.app')
  expect(cleanRemoteUrl('http://x.firebaseio.com')).toBe('')
  expect(cleanRemoteUrl('javascript:alert(1)')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com/?a=1')).toBe('')
  expect(cleanRemoteUrl('')).toBe('')
  expect(cleanRemoteUrl(undefined)).toBe('')
})
