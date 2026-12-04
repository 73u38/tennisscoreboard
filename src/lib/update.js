// "A new version is available": the web app compares version.json of the hosting with its own version and reloads; the
// Android app compares config/app.latest (set in Admin → System once the version is in the Play Store) and opens the store.
import { useEffect, useState } from 'react'
import { VERSION } from './changelog.js'
import { isNative } from './native.js'
import { watchAppConfig } from './cloud.js'
import { newer } from './version.js'

export const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.kakatoanetwork.viborix'

const isAndroid = () => typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent)

/** The newer version this device can get: { version, notes, how: 'store' | 'reload' } or null. */
export function useUpdate() {
  const [found, setFound] = useState(null)
  useEffect(() => {
    if (isNative) {
      if (!isAndroid()) return undefined        // iOS: not in the App Store yet
      let off = () => {}
      let live = true
      watchAppConfig((c) => setFound(c && newer(c.latest, VERSION) ? { version: c.latest, notes: c.notes, how: 'store' } : null))
        .then((u) => { if (live) off = u; else u() }, () => {})
      return () => { live = false; off() }
    }
    if (import.meta.env.DEV) return undefined
    const check = () => fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j && newer(j.version, VERSION)) setFound({ version: j.version, notes: '', how: 'reload' }) }, () => {})
    check()
    const t = setInterval(check, 30 * 60000)
    const vis = () => { if (document.visibilityState === 'visible') check() }
    document.addEventListener('visibilitychange', vis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [])
  return found
}

/** Go to the update: the Play Store page of the app, or the new web version. */
export function getUpdate(u) {
  if (u.how === 'store') window.open(PLAY_URL, '_system')
  else window.location.reload()
}
