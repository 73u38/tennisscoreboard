// Native (Android / iOS) helpers. On the web every function is a harmless no-op or a web fallback.
import { App as CapApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { KeepAwake } from '@capacitor-community/keep-awake'
import { Preferences } from '@capacitor/preferences'
import { Share } from '@capacitor/share'
import { useEffect } from 'react'
import { _t } from './i18n.js'

export const isNative = Capacitor.isNativePlatform()
const PREFIX = 'tsb:'
const AUTH = 'fbauth:'
const quiet = (p) => p.catch(() => {})

/** Copy of every saved value in native storage: the system may clear WebView storage, Preferences survive. */
export function mirror(key, json) {
  if (!isNative) return
  quiet(json === null ? Preferences.remove({ key: PREFIX + key }) : Preferences.set({ key: PREFIX + key, value: json }))
}

/** Before the first render: restore values missing from localStorage, and register the Android back button. */
export async function initNative() {
  if (!isNative) return
  document.documentElement.classList.add('native')
  try {
    const { keys } = await Preferences.keys()
    for (const key of keys.filter((k) => k.startsWith(PREFIX))) {
      if (localStorage.getItem(key) !== null) continue
      const { value } = await Preferences.get({ key })
      if (value !== null) localStorage.setItem(key, value)
    }
    // the Firebase login: restored so the player stays logged in until they log out
    for (const key of keys.filter((k) => k.startsWith(AUTH))) {
      const name = key.slice(AUTH.length)
      if (localStorage.getItem(name) !== null) continue
      const { value } = await Preferences.get({ key })
      if (value !== null) localStorage.setItem(name, value)
    }
  } catch { /* start with what localStorage has */ }
  quiet(CapApp.addListener('backButton', () => {
    // an open dialog closes first (it cancels the event), then navigate back, then leave the app
    if (!window.dispatchEvent(new CustomEvent('app:back', { cancelable: true }))) return
    if ((window.location.hash || '#/') === '#/') CapApp.exitApp()
    else window.history.back()
  }))
}

/** Copy the Firebase login (localStorage) to native storage, or remove it after logging out. */
export async function mirrorAuth() {
  if (!isNative) return
  try {
    const now = Object.keys(localStorage).filter((k) => k.startsWith('firebase:'))
    for (const k of now) await Preferences.set({ key: AUTH + k, value: localStorage.getItem(k) })
    const { keys } = await Preferences.keys()
    for (const key of keys.filter((k) => k.startsWith(AUTH) && !now.includes(k.slice(AUTH.length)))) await Preferences.remove({ key })
  } catch { /* keep the old copy */ }
}

/** Close a dialog with the Android back button. */
export function useBackButton(onBack) {
  useEffect(() => {
    const h = (e) => { e.preventDefault(); onBack() }
    window.addEventListener('app:back', h)
    return () => window.removeEventListener('app:back', h)
  })
}

/** Keep the screen on while a scoring / big-screen view is open. */
export function useKeepAwake() {
  useEffect(() => {
    if (!isNative) return undefined
    quiet(KeepAwake.keepAwake())
    return () => { quiet(KeepAwake.allowSleep()) }
  }, [])
}

export function tap() {
  if (isNative) quiet(Haptics.impact({ style: ImpactStyle.Light }))
}

/** Native share sheet, Web Share API, or clipboard. Returns 'shared' | 'copied' | 'cancelled'. */
export async function shareText(title, text) {
  try {
    if (isNative) { await Share.share({ title, text }); return 'shared' }
    if (navigator.share) { await navigator.share({ title, text }); return 'shared' }
    await navigator.clipboard.writeText(text)
    return 'copied'
  } catch { return 'cancelled' }
}

/** Share or save a picture. Returns 'shared' | 'saved' | 'cancelled'. */
export async function shareImage(blob, name, title, how) {
  if (isNative) {
    const data = await new Promise((ok, bad) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result).split(',')[1])
      r.onerror = () => bad(new Error(_t('Cannot read the picture')))
      r.readAsDataURL(blob)
    })
    const { uri } = await Filesystem.writeFile({ path: name, data, directory: Directory.Cache })
    try { await Share.share({ title, files: [uri] }); return 'shared' } catch { return 'cancelled' }
  }
  const file = new File([blob], name, { type: blob.type })
  if (how === 'share' && navigator.canShare && navigator.canShare({ files: [file] })) {
    try { await navigator.share({ files: [file], title }); return 'shared' } catch (e) { if (e.name === 'AbortError') return 'cancelled' }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
  return 'saved'
}
