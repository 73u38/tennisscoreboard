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

/** A remote database URL given in a link (?remote=…): only https, without a trailing slash; '' when not usable. */
export function cleanRemoteUrl(value) {
  try {
    const u = new URL(String(value || '').trim())
    return u.protocol === 'https:' && !u.search && !u.hash ? u.href.replace(/\/+$/, '') : ''
  } catch { return '' }
}

/** Save a remote database URL from a link, so a page that cannot show the settings (OBS Browser Source) still syncs. */
export function applyRemoteParam(value) {
  const url = cleanRemoteUrl(value)
  if (url && url !== remoteUrl()) writeLocal('settings', { ...readLocal('settings', {}), remoteUrl: url })
}

export function remoteUrl() {
  return (readLocal('settings', {}).remoteUrl || '').replace(/\/+$/, '')
}

async function writeRemote(key, value) {
  const base = remoteUrl()
  if (!base) return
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
    const base = remoteUrl()
    if (base && typeof EventSource !== 'undefined') {
      es = new EventSource(`${base}/tsb/${encodeURIComponent(key)}.json`)
      const apply = (ev) => {
        try {
          const msg = JSON.parse(ev.data)
          if (msg && msg.path === '/' && msg.data) {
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
