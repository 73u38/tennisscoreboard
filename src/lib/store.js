// Shared state between the control panel and the overlay / big-screen views.
//
// Local (default): localStorage + BroadcastChannel — works between tabs/windows of the same browser profile, and
// between an OBS "Custom Browser Dock" and an OBS "Browser Source" (they share one profile).
// Remote (optional): a Firebase Realtime Database URL. Uses the plain REST API (PUT + EventSource streaming), so
// no SDK is needed — e.g. control from a phone, overlay on the streaming PC. Protect your database with rules.
import { useEffect, useState } from 'react'
import { mirror } from './native.js'

const PREFIX = 'tsb:'
const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('tsb') : null

export function readLocal(key, fallback = null) {
  try {
    const v = localStorage.getItem(PREFIX + key)
    return v ? JSON.parse(v) : fallback
  } catch { return fallback }
}

export function writeLocal(key, value) {
  const json = JSON.stringify(value)
  localStorage.setItem(PREFIX + key, json)
  mirror(key, json)
  channel && channel.postMessage({ key, value })
  window.dispatchEvent(new CustomEvent('tsb:write', { detail: { key, value } }))
}

export function removeLocal(key) {
  localStorage.removeItem(PREFIX + key)
  mirror(key, null)
}

// Only Firebase Realtime Database addresses are accepted, and only the scoreboards (board:…) are synced through them:
// players, matches, tournaments and settings never leave the device this way.
const REMOTE_HOSTS = ['.firebaseio.com', '.firebasedatabase.app']
const SESSION_REMOTE = 'tsb:remote.session'

/** Keys that may sync through the remote database: the scoreboards of Match control and the overlay. */
export const isRemoteKey = (key) => /^board:[^/]{1,80}$/.test(String(key))

/** A Firebase Realtime Database URL (https, *.firebaseio.com or *.firebasedatabase.app, no path, query or hash) without a
 *  trailing slash; '' when not usable. */
export function cleanRemoteUrl(value) {
  try {
    const u = new URL(String(value || '').trim())
    const host = u.hostname.toLowerCase()
    const firebase = REMOTE_HOSTS.some((h) => host.endsWith(h) && host.length > h.length)
    const plain = u.protocol === 'https:' && !u.search && !u.hash && !u.username && !u.password && !u.port && u.pathname === '/'
    return firebase && plain ? `https://${host}` : ''
  } catch { return '' }
}

/** A remote database URL from an overlay link (?remote=…): used by this browser tab only (an OBS Browser Source opens the
 *  link again every time), never saved in the settings of the device. */
export function applyRemoteParam(value) {
  const url = cleanRemoteUrl(value)
  try { if (url) sessionStorage.setItem(SESSION_REMOTE, url) } catch { /* no session storage */ }
}

/** The remote database of this tab ('' = none): from the overlay link, else from Match control → Remote sync. A saved
 *  address that is not a Firebase database (for example one saved by an older version from a link) is ignored. */
export function remoteUrl() {
  let session = ''
  try { session = sessionStorage.getItem(SESSION_REMOTE) || '' } catch { /* no session storage */ }
  return cleanRemoteUrl(session) || cleanRemoteUrl(readLocal('settings', {}).remoteUrl)
}

/** Save (or with '' remove) the remote database of this device; returns the saved address ('' when not a Firebase URL). */
export function saveRemoteUrl(value) {
  const url = cleanRemoteUrl(value)
  const rest = { ...(readLocal('settings', {}) || {}) }
  delete rest.remoteUrl
  writeLocal('settings', url ? { ...rest, remoteUrl: url } : rest)
  try { sessionStorage.removeItem(SESSION_REMOTE) } catch { /* no session storage */ }
  return url
}

/** A scoreboard from the remote database: a plain object (or null = empty board); anything else is ignored. */
export const validRemoteValue = (v) => v === null || (typeof v === 'object' && !Array.isArray(v)
  && (v.match === undefined || v.match === null || (typeof v.match === 'object' && !Array.isArray(v.match))))

async function writeRemote(key, value) {
  const base = remoteUrl()
  if (!base || !isRemoteKey(key)) return
  try {
    await fetch(`${base}/tsb/${encodeURIComponent(key)}.json`, { method: 'PUT', body: JSON.stringify(value) })
  } catch { /* offline: local copy still works */ }
}

/** React hook: [value, setValue] kept in sync across windows (and the optional remote database). */
export function useShared(key, initial) {
  const [value, setValue] = useState(() => readLocal(key, initial))
  useEffect(() => {
    setValue(readLocal(key, initial))
    const onMsg = (e) => { if (e.data && e.data.key === key) setValue(e.data.value) }
    const onStorage = (e) => { if (e.key === PREFIX + key && e.newValue) setValue(JSON.parse(e.newValue)) }
    const onWrite = (e) => { if (e.detail.key === key) setValue(e.detail.value) }
    channel && channel.addEventListener('message', onMsg)
    window.addEventListener('tsb:write', onWrite)
    window.addEventListener('storage', onStorage)
    let es = null
    const base = isRemoteKey(key) ? remoteUrl() : ''
    if (base && typeof EventSource !== 'undefined') {
      es = new EventSource(`${base}/tsb/${encodeURIComponent(key)}.json`)
      const apply = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          if (msg && msg.path === '/' && msg.data && validRemoteValue(msg.data)) {
            localStorage.setItem(PREFIX + key, JSON.stringify(msg.data))
            mirror(key, JSON.stringify(msg.data))
            setValue(msg.data)
          }
        } catch { /* ignore keep-alive */ }
      }
      es.addEventListener('put', apply)
    }
    return () => {
      channel && channel.removeEventListener('message', onMsg)
      window.removeEventListener('tsb:write', onWrite)
      window.removeEventListener('storage', onStorage)
      es && es.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const set = (next) => {
    const v = typeof next === 'function' ? next(readLocal(key, initial)) : next
    writeLocal(key, v)
    setValue(v)
    writeRemote(key, v)
  }
  return [value, set]
}
