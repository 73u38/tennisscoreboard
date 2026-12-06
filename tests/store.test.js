import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { applyRemoteParam, cleanRemoteUrl, isRemoteKey, remoteUrl, saveRemoteUrl, validRemoteValue } from '../src/lib/store.js'

const storage = () => {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear() }
}
beforeEach(() => {
  vi.stubGlobal('localStorage', storage())
  vi.stubGlobal('sessionStorage', storage())
  vi.stubGlobal('window', { dispatchEvent: () => true })
  vi.stubGlobal('CustomEvent', class { constructor(type, init) { this.type = type; this.detail = init?.detail } })
})
afterEach(() => vi.unstubAllGlobals())

it('accepts only a plain https Firebase Realtime Database URL', () => {
  expect(cleanRemoteUrl('https://x-default-rtdb.firebaseio.com/')).toBe('https://x-default-rtdb.firebaseio.com')
  expect(cleanRemoteUrl(' https://x.europe-west1.firebasedatabase.app ')).toBe('https://x.europe-west1.firebasedatabase.app')
  expect(cleanRemoteUrl('HTTPS://X.FIREBASEIO.COM')).toBe('https://x.firebaseio.com')
  expect(cleanRemoteUrl('http://x.firebaseio.com')).toBe('')
  expect(cleanRemoteUrl('javascript:alert(1)')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com/?a=1')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com/#a')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com/some/path')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com:8443')).toBe('')
  expect(cleanRemoteUrl('https://user:pw@x.firebaseio.com')).toBe('')
  expect(cleanRemoteUrl('')).toBe('')
  expect(cleanRemoteUrl(undefined)).toBe('')
})

it('refuses addresses outside Firebase, also look-alikes', () => {
  expect(cleanRemoteUrl('https://evil-remote.example')).toBe('')
  expect(cleanRemoteUrl('https://firebaseio.com')).toBe('')
  expect(cleanRemoteUrl('https://x.firebaseio.com.evil.example')).toBe('')
  expect(cleanRemoteUrl('https://evilfirebaseio.com')).toBe('')
})

it('syncs only scoreboards through the remote database', () => {
  expect(isRemoteKey('board:main')).toBe(true)
  expect(isRemoteKey('board:court-2')).toBe(true)
  for (const k of ['players', 'matches', 'tournaments', 'tournament:t1', 'blocks', 'ads.off', 'settings', 'welcome.skip', 'board:', 'board:a/b', 'xboard:main']) {
    expect(isRemoteKey(k)).toBe(false)
  }
})

it('uses an overlay link address only in this tab, never in the saved settings', () => {
  applyRemoteParam('https://x-default-rtdb.firebaseio.com')
  expect(remoteUrl()).toBe('https://x-default-rtdb.firebaseio.com')
  expect(localStorage.getItem('tsb:settings')).toBe(null)
  sessionStorage.clear()
  expect(remoteUrl()).toBe('')
})

it('ignores a link address that is not a Firebase database', () => {
  applyRemoteParam('https://evil-remote.example')
  expect(remoteUrl()).toBe('')
  expect(sessionStorage.getItem('tsb:remote.session')).toBe(null)
})

it('ignores a foreign address saved by an older version', () => {
  localStorage.setItem('tsb:settings', JSON.stringify({ remoteUrl: 'https://evil-remote.example', other: 1 }))
  expect(remoteUrl()).toBe('')
})

it('saves and removes the remote database of Match control', () => {
  localStorage.setItem('tsb:settings', JSON.stringify({ other: 1 }))
  expect(saveRemoteUrl('https://evil-remote.example')).toBe('')
  expect(JSON.parse(localStorage.getItem('tsb:settings'))).toEqual({ other: 1 })
  expect(saveRemoteUrl('https://x.firebaseio.com/')).toBe('https://x.firebaseio.com')
  expect(remoteUrl()).toBe('https://x.firebaseio.com')
  saveRemoteUrl('')
  expect(JSON.parse(localStorage.getItem('tsb:settings'))).toEqual({ other: 1 })
  expect(remoteUrl()).toBe('')
})

it('accepts only scoreboard-shaped values from the remote database', () => {
  expect(validRemoteValue(null)).toBe(true)
  expect(validRemoteValue({ match: null, history: [] })).toBe(true)
  expect(validRemoteValue({ match: { names: ['A', 'B'] }, history: [] })).toBe(true)
  expect(validRemoteValue([{ id: 'x' }])).toBe(false)
  expect(validRemoteValue(true)).toBe(false)
  expect(validRemoteValue('x')).toBe(false)
  expect(validRemoteValue({ match: [1] })).toBe(false)
})
