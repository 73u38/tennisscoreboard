// toast('Saved') shows a short message at the bottom of the screen (ToastHost in components/ui.jsx).
const listeners = new Set()
let n = 0
export function onToast(fn) { listeners.add(fn); return () => listeners.delete(fn) }
/** kind: info | ok | error · ms: how long it stays. */
export function toast(text, { kind = 'info', ms = 3500 } = {}) {
  const t = { id: ++n, text: String(text), kind, ms }
  for (const l of listeners) l(t)
  return t.id
}
