// Feature switches (2.46.0): a Viborix administrator turns whole parts of the app on or off for everybody in
// Admin panel → Features. Stored in config/features = { off: [keys] } (firestore.rules checks the keys below).
// A feature that is off disappears from the menu and Home; opening its page by a link shows a short message instead.
// Administrators keep seeing everything, so they can still check a feature before turning it on again.
import { _t } from './i18n.js'

/** [key, label, route of its page, short description] — the keys are also listed in firestore.rules (config/features). */
export const FEATURES = [
  ['control', 'Match control', '/control', 'Scoreboard for one match (tennis or padel rules).'],
  ['overlay', 'Overlay', '/overlay', 'Score bug for OBS / streaming, and its link on the Match control page.'],
  ['ranked', 'Ranked', '/ranked', 'Ranked matches of four players that move the level.'],
  ['team', 'Ranked Team / Startomic', '/team', 'Team against team matches with partner-court booking.'],
  ['casual', 'Casual', '/padel', 'Americano and Mexicano.'],
  ['cup', 'Tournament', '/cup', 'Group stage and knockout bracket.'],
  ['live', 'Live', '/live', 'Live tournaments and scoreboards for everybody.'],
  ['level', 'My level', '/me', 'Own level, progress and match history.'],
  ['ratings', 'Ratings', '/players', 'Ratings list and player profiles.'],
]
export const FEATURE_KEYS = FEATURES.map(([k]) => k)

/** Trials: the other way round, off until an administrator turns them on (config/features = { on: [keys] }), so a new version
 *  starts with the old look and can go back to it at once. Administrators always see them. [key, label, short description] */
export const TRIALS = [
  ['design', 'New design', 'New look of Home and Match control, and a menu at the bottom of the screen on phones. Off = the design you know.'],
]
export const TRIAL_KEYS = TRIALS.map(([k]) => k)
export const cleanOn = (list) => TRIAL_KEYS.filter((k) => Array.isArray(list) && list.includes(k))
/** True when this viewer gets the trial. */
export const trialOn = (key, on, admin = false) => admin || on.includes(key)

/** Translated label of a feature. */
export const featureLabel = (key) => _t(FEATURES.find(([k]) => k === key)?.[1] || key)

/** Only known keys, each once, in the order of FEATURES. */
export function cleanOff(list) {
  const set = new Set(Array.isArray(list) ? list : [])
  return FEATURE_KEYS.filter((k) => set.has(k))
}

/** The feature a page belongs to (its main page, or one live scoreboard / player profile), or null. */
export function featureOfPath(path) {
  if (/^\/live\/[A-Za-z0-9]+$/.test(path)) return 'live'
  if (/^\/signup\/[A-Za-z0-9]+$/.test(path)) return 'cup'
  if (/^\/(join|help)\/[A-Za-z0-9]+/.test(path)) return 'casual'
  if (/^\/players\/[^/]+$/.test(path)) return 'ratings'
  if (/^\/team(\/[a-z]+)?$/.test(path)) return 'team'
  return FEATURES.find(([, , route]) => route === path)?.[0] || null
}

/** True when this page may not be opened: its feature is off and the viewer is not an administrator. */
export function featureClosed(path, off, admin = false) {
  if (admin) return false
  const key = featureOfPath(path)
  return !!key && off.includes(key)
}

/** Menu entries ([route, icon, label]) without the pages of features that are off; administrators see all of them,
 *  those that are off marked "· off". */
export function visibleItems(items, off, admin = false) {
  if (!admin) return items.filter(([to]) => !featureClosed(to, off))
  return items.map((it) => (featureClosed(it[0], off) ? [it[0], it[1], `${it[2]} · ${_t('off')}`, ...it.slice(3)] : it))
}
