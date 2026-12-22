// Full screen for the big screen pages, also on older TV browsers that only know the webkit names.
const root = () => document.documentElement
const call = async (el, ...names) => { const f = names.map((n) => el[n]).find(Boolean); if (f) await f.call(el) }

export const canFullscreen = () => !!(root().requestFullscreen || root().webkitRequestFullscreen)
export const isFullscreen = () => !!(document.fullscreenElement || document.webkitFullscreenElement)
/** Only works straight after a tap or a key; a browser that refuses is left as it is. */
export const enterFullscreen = () => call(root(), 'requestFullscreen', 'webkitRequestFullscreen').catch(() => {})
export const leaveFullscreen = () => (isFullscreen() ? call(document, 'exitFullscreen', 'webkitExitFullscreen').catch(() => {}) : Promise.resolve())
export function onFullscreen(fn) {
  const names = ['fullscreenchange', 'webkitfullscreenchange']
  names.forEach((n) => document.addEventListener(n, fn))
  return () => names.forEach((n) => document.removeEventListener(n, fn))
}
