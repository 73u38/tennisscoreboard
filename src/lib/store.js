// Shared state between the control panel and the overlay / big-screen views.
//
// localStorage + BroadcastChannel: works between tabs/windows of the same browser profile, and between an OBS
// "Custom Browser Dock" and an OBS "Browser Source" (they share one profile). Big screen and screen codes sync through
// Firestore (cloud.js).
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

/** A list with the row of this id changed: patch = the changed fields, or a function of the row that returns them. An
 *  unknown id is added when the patch is a whole new row (an object); a function has nothing to change then. */
export function patchRow(list, id, patch) {
  if (list.some((x) => x.id === id)) return list.map((x) => (x.id === id ? { ...x, ...(typeof patch === 'function' ? patch(x) : patch) } : x))
  return typeof patch === 'function' ? list : [...list, { ...patch, id }]
}

/** React hook: [value, setValue] kept in sync across windows of this browser. */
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
    return () => {
      channel && channel.removeEventListener('message', onMsg)
      window.removeEventListener('tsb:write', onWrite)
      window.removeEventListener('storage', onStorage)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  const set = (next) => {
    const v = typeof next === 'function' ? next(readLocal(key, initial)) : next
    writeLocal(key, v)
    setValue(v)
  }
  return [value, set]
}
