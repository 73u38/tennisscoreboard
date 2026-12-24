// Registration for a tournament (2.91.0, owner 2026-12-24). The organiser opens it instead of typing the pairs: signups/{id}
// holds the settings, entries/{signup}_{category}_{player} one pair. One player registers and names a partner; the pair has a
// place from the moment the partner said yes. When the registration is closed the pairs go into the wizard for the draw.
//
// Places are never stored: they follow from the order in which the pairs were complete (`at`, server time), so two pairs
// that finish at the same moment can not both take the last place, and the waiting list moves up by itself.
// Level and calibration are checked by the app only: ratings are worked out on every phone, the database does not know them.
import { _t } from './i18n.js'

export const PAIRS_MAX = 128
export const CATS_MAX = 20
/** What a new registration starts with (owner, 2026-12-24: calibrating players may enter at first). */
export const blankReg = () => ({ closeDate: '', closeTime: '21:00', fee: '', pay: '', calibrating: true, rated: true, waitlist: true, approve: false })
export const ACTIVE = ['invited', 'in']

const num = (v) => { const n = Number(String(v ?? '').trim().replace(',', '.')); return String(v ?? '').trim() === '' || !Number.isFinite(n) ? null : n }
/** Category limits as typed ('' = no limit) → { name, max, from, to }. */
export const readLimits = (c) => ({ name: String(c.name || '').trim(), max: Math.round(num(c.max) ?? 16), from: num(c.from), to: num(c.to) })
/** Closing moment (ms) of the form, null when not filled in. */
export const closesAt = (r) => { const x = r.closeDate ? new Date(`${r.closeDate}T${r.closeTime || '23:59'}`).getTime() : NaN; return Number.isNaN(x) ? null : x }

/** What is wrong with the settings, or null. cats: from readLimits. */
export function regProblem(r, cats, now = Date.now()) {
  const at = closesAt(r)
  if (at === null) return _t('Choose when the registration closes.')
  if (at <= now) return _t('The closing time has already passed.')
  if (cats.length > CATS_MAX) return _t('At most {0} categories.', [CATS_MAX])
  for (const c of cats) {
    const pre = c.name ? `${c.name}: ` : ''
    if (!(c.max >= 2 && c.max <= PAIRS_MAX)) return `${pre}${_t('between 2 and {0} pairs.', [PAIRS_MAX])}`
    if ([c.from, c.to].some((x) => x !== null && (x < 0.5 || x > 7))) return `${pre}${_t('a level is between 0.5 and 7.')}`
    if (c.from !== null && c.to !== null && c.from > c.to) return `${pre}${_t('the lowest level is above the highest.')}`
  }
  return null
}

const text = (x, n) => (typeof x === 'string' ? x.slice(0, n) : '')
const millis = (x) => x?.toMillis?.() ?? null
/** Downloaded registration (untrusted), or null. */
export function parseSignup(id, d) {
  if (!d || d.deleted || typeof d.owner !== 'string' || !Array.isArray(d.cats) || !d.cats.length) return null
  const lim = (x) => (typeof x === 'number' && x >= 0.5 && x <= 7 ? x : null)
  return { id, owner: d.owner, name: text(d.name, 80), date: /^\d{4}-\d{2}-\d{2}$/.test(d.date || '') ? d.date : '', venue: text(d.venue, 80), address: text(d.address, 200),
    closes: millis(d.closes) ?? 0, open: d.open === true, tournament: /^[A-Za-z0-9]+$/.test(d.tournament || '') ? d.tournament : '',
    fee: text(d.fee, 60), pay: text(d.pay, 200), calibrating: d.calibrating !== false, rated: d.rated === true, waitlist: d.waitlist === true, approve: d.approve === true,
    cats: d.cats.slice(0, CATS_MAX).map((c) => ({ name: text(c?.name, 40), max: Math.min(PAIRS_MAX, Math.max(2, Number(c?.max) || 2)), from: lim(c?.from), to: lim(c?.to) })),
    setup: text(d.setup, 20000) }
}
export function parseEntry(id, d) {
  const two = Array.isArray(d?.players) && d.players.length === 2 && d.players.every((x) => typeof x === 'string')
  if (!two || !Number.isInteger(d.cat)) return null
  return { id, signup: d.signup, owner: d.owner, title: text(d.title, 80), cat: d.cat, players: d.players, status: d.status, approved: d.approved === true, paid: d.paid === true,
    created: millis(d.createdAt) ?? Date.now(), at: d.status === 'invited' ? null : millis(d.at) ?? Date.now() }
}

/** 'open' | 'closed' | 'drawn' (the tournament exists) */
export const signupState = (s, now = Date.now()) => (s.tournament ? 'drawn' : s.open && s.closes > now ? 'open' : 'closed')

/** The pairs of one category: placed (in order, has a place), waiting (list, first = next), asking (complete, the organiser
 *  still has to accept), invited (the partner has not answered), twice (a player who already has an earlier pair here). */
export function places(s, entries, cat) {
  const out = { placed: [], waiting: [], asking: [], invited: [], twice: [] }
  const max = s.cats[cat]?.max || 0
  const seen = new Set()
  const list = entries.filter((e) => e.signup === s.id && e.cat === cat && ACTIVE.includes(e.status))
  for (const e of list.filter((x) => x.status === 'in').sort((x, y) => x.at - y.at || x.id.localeCompare(y.id))) {
    if (e.players.some((p) => seen.has(p))) { out.twice.push(e); continue }
    e.players.forEach((p) => seen.add(p))
    if (s.approve && !e.approved) out.asking.push(e)
    else if (out.placed.length < max) out.placed.push(e)
    else out.waiting.push(e)
  }
  out.invited = list.filter((x) => x.status === 'invited').sort((x, y) => x.created - y.created)
  return out
}
/** Where one pair stands: { in: 'placed' | 'waiting' | 'asking' | 'invited' | 'twice', nr }, or null. */
export function placeOf(s, entries, e) {
  const p = places(s, entries, e.cat)
  for (const k of Object.keys(p)) { const i = p[k].findIndex((x) => x.id === e.id); if (i >= 0) return { in: k, nr: i + 1 } }
  return null
}
/** No place and no waiting list: nobody can register any more. */
export function catFull(s, entries, cat) {
  if (s.waitlist) return false
  const p = places(s, entries, cat)
  return p.placed.length + p.asking.length >= s.cats[cat].max
}
/** The running pair of a player in a category (complete, or invited by himself), or undefined. */
export const entryOf = (entries, uid, cat) => entries.find((e) => e.cat === cat && e.players.includes(uid) && (e.status === 'in' || (e.status === 'invited' && e.players[0] === uid)))

const near = (x) => Math.round(x * 100) / 100
/** May this player enter the category? null = yes, otherwise the reason. r: computed rating ({ rating, calibrating, flagged,
 *  played }). shown: his level may be seen by the viewer; for a private profile the reason never says more than "no". */
export function levelProblem(s, cat, r, { shown = true } = {}) {
  const c = s.cats[cat]
  if (!r) return _t('No level known yet')
  const level = near(r.rating)
  const low = c.from !== null && level < c.from
  const high = c.to !== null && level > c.to
  // a flagged player (admins only know) counts as not settled, as in levelEligible()
  const unsettled = !s.calibrating && (r.calibrating || r.flagged)
  if (!low && !high && !unsettled) return null
  if (!shown) return _t('Does not meet the level requirement')
  if (low || high) return _t('Level {0} is outside this category', [level.toFixed(2)])
  return r.calibrating ? _t('Still calibrating after {0} matches', [r.played]) : _t('Level is not settled yet')
}
/** "Level 2 to 3.5", "Level up to 2.5", "All levels" */
export function limitText(c) {
  if (c.from !== null && c.to !== null) return _t('Level {0} to {1}', [c.from, c.to])
  if (c.to !== null) return _t('Level up to {0}', [c.to])
  return c.from !== null ? _t('Level {0} and up', [c.from]) : _t('All levels')
}

/** The wizard draft for the draw: the settings stored when the registration opened, with the placed pairs of every category
 *  (categories with fewer than 2 pairs are left out). accounts: { id: player }. */
export function drawDraft(s, entries, accounts, blankCat) {
  let setup = {}
  try { setup = JSON.parse(s.setup) || {} } catch { /* the wizard has its own defaults */ }
  const cats = s.cats.map((c, i) => ({ c, i, list: places(s, entries, i).placed.filter((e) => e.players.every((p) => accounts[p] && !accounts[p].deleted)) })).filter((x) => x.list.length >= 2)
  if (!cats.length) return null
  const all = [...new Set(cats.flatMap((x) => x.list.flatMap((e) => e.players)))]
  return { ...setup, name: s.name, date: s.date, venue: s.venue, address: s.address, online: true, signup: s.id, rated: s.rated,
    profiles: Object.fromEntries(all.map((p) => [accounts[p].name, p])), step: 3, cur: 0,
    cats: cats.map(({ c, i, list }) => ({ ...blankCat(c.name), ...(setup.cats?.[i] || {}), name: c.name, entry: 'pairs', pairs: list.map((e) => e.players.map((p) => accounts[p].name)) })) }
}
