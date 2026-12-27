// Invitation for casual play (2.93.0, owner 2026-12-27): the organiser (with an account) sends a link, everybody who has it
// sees where and when, types a name and says yes, without an account. plays/{id} holds the invitation,
// plays/{id}/players/{0 … max-1} one numbered place per player, so a link can never collect more names than places.
// Nothing of this reaches ratings or a history: it only fills the names of a casual tournament.
import { _t } from './i18n.js'

export const PLAY_MIN = 4
export const PLAY_MAX = 64
export const PLAY_NAME = 30
/** The organiser's device removes invitations (with the names in them) this long after the start. */
export const PLAY_KEEP = 30 * 86400000

const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '')
const millis = (x) => x?.toMillis?.() ?? 0
export const cleanPlayer = (x) => String(x || '').replace(/\s+/g, ' ').trim().slice(0, PLAY_NAME)

/** Start (ms) of the form { date, time }, or null when not filled in. */
export const startOf = (f) => { const x = f.date && f.time ? new Date(`${f.date}T${f.time}`).getTime() : NaN; return Number.isNaN(x) ? null : x }

/** What is wrong with a new invitation, or null. */
export function playProblem(f, now = Date.now()) {
  if (!String(f.name || '').trim()) return _t('Give the event a name.')
  const at = startOf(f)
  if (at === null) return _t('Choose the date and the time.')
  if (at <= now) return _t('This time has already passed.')
  const max = Number(f.max)
  return Number.isInteger(max) && max >= PLAY_MIN && max <= PLAY_MAX ? null : _t('Between {0} and {1} players.', [PLAY_MIN, PLAY_MAX])
}

/** Downloaded invitation (untrusted), or null. */
export function parsePlay(id, d) {
  if (!d || typeof d.owner !== 'string') return null
  return { id, owner: d.owner, name: text(d.name, 80), venue: text(d.venue, 120), start: millis(d.start), open: d.open === true,
    max: Math.min(PLAY_MAX, Math.max(PLAY_MIN, Number(d.max) || PLAY_MIN)), tournament: /^[A-Za-z0-9]+$/.test(d.tournament || '') ? d.tournament : '' }
}
/** The players who said yes, first come first. docs: [[place, data]]; a place without a name is free again. */
export const parsePlayers = (docs) => docs.map(([nr, d]) => ({ nr: Number(nr), name: cleanPlayer(d?.name), at: millis(d?.at) || Date.now() }))
  .filter((p) => p.name && Number.isInteger(p.nr)).sort((a, b) => a.at - b.at || a.nr - b.nr)

/** 'open' | 'closed' | 'ready' (the tournament exists) */
export const playState = (p, now = Date.now()) => (p.tournament ? 'ready' : p.open && p.start > now ? 'open' : 'closed')

/** Free places, lowest first. */
export const freePlaces = (p, players) => {
  const taken = new Set(players.map((x) => x.nr))
  return Array.from({ length: p.max }, (_, i) => i).filter((i) => !taken.has(i))
}
/** Why this name can not say yes, or null. */
export function joinProblem(p, players, name) {
  const n = cleanPlayer(name)
  if (!n) return _t('Type your name.')
  if (!freePlaces(p, players).length) return _t('All places are taken.')
  return players.some((x) => x.name.toLowerCase() === n.toLowerCase()) ? _t('{0} is already on the list. Add a letter or your last name.', [n]) : null
}
/** Names for the tournament form: unique, because two phones can send the same name at the same moment. */
export function uniqueNames(players) {
  const seen = new Set()
  return players.map(({ name }) => {
    let n = name
    for (let i = 2; seen.has(n.toLowerCase()); i++) n = `${name} (${i})`
    seen.add(n.toLowerCase())
    return n
  })
}
