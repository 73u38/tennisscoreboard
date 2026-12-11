// Language of the app (2.40.0). The English text in the code is the key; src/lib/i18n/id.js holds the Indonesian
// translation of each key. A key without a translation shows in English, so nothing ever breaks on a missing line.
// Use _t("Text") for fixed text and _t("Lock before {0}", [date]) for text with values in it.
import id from './i18n/id.js'

export const LANGS = [['id', 'Bahasa Indonesia'], ['en', 'English']]
const KEY = 'viborix-lang'
const DICTS = { id }

function initial() {
  if (import.meta.env?.MODE === 'test') return 'en'
  try {
    const saved = localStorage.getItem(KEY)
    if (saved && LANGS.some(([k]) => k === saved)) return saved
  } catch { /* no storage */ }
  return 'id'
}

let current = initial()
if (typeof document !== 'undefined') document.documentElement.lang = current

export const lang = () => current
/** Locale for dates and numbers: Indonesian formats in Bahasa Indonesia, the device default in English. */
export const locale = () => (current === 'id' ? 'id-ID' : undefined)

/** Switch the language; the app reloads so every screen picks it up. */
export function setLang(next, { reload = true } = {}) {
  if (!LANGS.some(([k]) => k === next) || next === current) return
  current = next
  try { localStorage.setItem(KEY, next) } catch { /* no storage */ }
  if (typeof document !== 'undefined') document.documentElement.lang = next
  if (reload && typeof location !== 'undefined') location.reload()
}

/** Translate a text; {0}, {1}… are filled from args (an array) or {name} from an object. */
export function _t(text, args) {
  const dict = DICTS[current]
  let out = dict && Object.prototype.hasOwnProperty.call(dict, text) ? dict[text] : text
  if (args != null) out = out.replace(/\{(\w+)\}/g, (m, k) => (args[k] != null ? String(args[k]) : m))
  return out
}

/** For tests: use a language without reloading. */
export function _setLangForTest(next) { current = next }
