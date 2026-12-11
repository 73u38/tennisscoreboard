// Announcements ("splash"): written by a Viborix administrator in Admin → Announcements, stored in meta/announcements
// as { items: [...] } (meta is readable by every signed-in account and writable by administrators only).
// Two looks: 'big' is a full-screen poster when the app opens, 'small' a compact card at the bottom of the screen.

export const MAX_ITEMS = 6
export const IMAGE_MAX = 170_000   // characters of one data URL; the whole document must stay well under 1 MiB
const DAY = 24 * 3600_000
const text = (v, max) => String(v ?? '').trim().slice(0, max)
const time = (v) => (Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0)

/** A link the button may open: a page of the app (#/…) or a secure web address. Anything else is dropped. */
export function safeLink(v) {
  const s = text(v, 300)
  if (/^#\/[\w\-/?=&.%]*$/.test(s)) return s
  if (/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[^\s"'<>]*)?$/i.test(s)) return s
  return ''
}

export function newAnnouncement(now = Date.now()) {
  return {
    id: `a${now.toString(36)}`, variant: 'big', active: true, once: false, theme: 'court',
    title: '', body: '', cta: '', titleEn: '', bodyEn: '', ctaEn: '', link: '', image: '',
    start: 0, end: 0, countdown: 0,
  }
}

/** Cleans one announcement as typed in the admin form; null when it has no title. */
export function cleanAnnouncement(a) {
  if (!a || typeof a !== 'object') return null
  const title = text(a.title, 80)
  if (!title) return null
  const image = typeof a.image === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(a.image) && a.image.length <= IMAGE_MAX ? a.image : ''
  return {
    id: text(a.id, 24).replace(/[^\w-]/g, '') || newAnnouncement().id,
    variant: a.variant === 'small' ? 'small' : 'big',
    active: a.active !== false,
    once: !!a.once,
    theme: ['court', 'trophy', 'spark'].includes(a.theme) ? a.theme : 'court',
    title, body: text(a.body, 280), cta: text(a.cta, 30),
    titleEn: text(a.titleEn, 80), bodyEn: text(a.bodyEn, 280), ctaEn: text(a.ctaEn, 30),
    link: safeLink(a.link), image,
    start: time(a.start), end: time(a.end), countdown: time(a.countdown),
  }
}

export const cleanAnnouncements = (list) => (Array.isArray(list) ? list : []).map(cleanAnnouncement).filter(Boolean).slice(0, MAX_ITEMS)

/** The words in the chosen language: English fields when the app is in English and they are filled in. */
export function words(a, lang) {
  const en = lang === 'en'
  return { title: (en && a.titleEn) || a.title, body: (en && a.bodyEn) || a.body, cta: (en && a.ctaEn) || a.cta }
}

/**
 * What to show now. seen = { [id]: 'never' | timestamp until which it is snoozed }.
 * Returns { big: [...], small: first small one or null }; big ones come first, the small card waits for them.
 */
export function pending(items, seen = {}, now = Date.now()) {
  const due = cleanAnnouncements(items).filter((a) => a.active && (!a.start || a.start <= now) && (!a.end || a.end > now)
    && seen[a.id] !== 'never' && !(typeof seen[a.id] === 'number' && seen[a.id] > now))
  return { big: due.filter((a) => a.variant === 'big'), small: due.find((a) => a.variant === 'small') || null }
}

/** "Later": not again for a day. "Don't show again", the button or the ×: never again on this device. */
export const snooze = (seen, id, now = Date.now()) => ({ ...seen, [id]: now + DAY })
export const never = (seen, id) => ({ ...seen, [id]: 'never' })

/** Time left to a countdown: { d, h, m, s } or null when it has passed. */
export function countdownParts(to, now = Date.now()) {
  const left = Math.floor((to - now) / 1000)
  if (!to || left <= 0) return null
  return { d: Math.floor(left / 86400), h: Math.floor(left / 3600) % 24, m: Math.floor(left / 60) % 60, s: left % 60 }
}

/** For <input type="datetime-local">: local "YYYY-MM-DDTHH:MM" and back to a timestamp (0 when empty). */
export function toLocalInput(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  const p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
export const fromLocalInput = (s) => (s ? new Date(s).getTime() || 0 : 0)
