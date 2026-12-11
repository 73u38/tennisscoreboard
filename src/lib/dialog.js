import { _t } from './i18n.js'
// Viborix's own confirm / prompt dialogs instead of window.confirm and window.prompt (which look different on every
// phone, cannot be styled and block the page). Pure queue without React: DialogHost (components/Dialog.jsx) shows it.

let queue = []
const listeners = new Set()
const emit = () => { for (const l of listeners) l(queue[0] || null) }

/** The dialog on screen now (or null) and a way to follow it. */
export const currentDialog = () => queue[0] || null
export function onDialog(fn) { listeners.add(fn); return () => listeners.delete(fn) }

function open(d) {
  return new Promise((resolve) => {
    queue = [...queue, { id: Math.random().toString(36).slice(2), ...d, resolve }]
    if (queue.length === 1) emit()   // a later question waits until the one on screen is answered
  })
}

/** Closes the dialog on screen with an answer (confirm: true/false · prompt: the text or null). */
export function answerDialog(value) {
  const [d, ...rest] = queue
  if (!d) return
  queue = rest
  d.resolve(value)
  emit()
}

/**
 * Asks a yes/no question. Resolves true (OK) or false (Cancel, Escape, back button, tap outside).
 * opts: title, ok (button text), cancel, danger (red OK button, focus starts on Cancel).
 */
export const ask = (message, opts = {}) => open({ kind: 'confirm', message: String(message), ok: 'OK', cancel: _t('Cancel'), ...opts })

/** Asks for a short text. Resolves the text (trimmed) or null when cancelled. opts as ask, plus value, label, maxLength. */
export const askText = (message, opts = {}) => open({ kind: 'prompt', message: String(message), ok: 'OK', cancel: _t('Cancel'), value: '', ...opts })

/** For tests: forget every open dialog. */
export function resetDialogs() { for (const d of queue) d.resolve(d.kind === 'prompt' ? null : false); queue = []; emit() }
