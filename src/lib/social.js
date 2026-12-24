import { _t } from './i18n.js'
// Social basics: public player profile (city, bio, private or public, photo), player search, report and block.
// Pure helpers only; the Firestore calls live in cloud.js.

/** Switch parts of the social features off without a new release of the rules. */
export const SOCIAL = { photos: true }

export const CITY_MAX = 40
export const BIO_MAX = 160
export const NOTE_MAX = 500
export const PHOTO_SIZE = 256
export const PHOTO_MAX = 100000

export const REPORT_REASONS = [
  ['spam', _t('Spam or advertising')],
  ['abuse', _t('Harassment or hate')],
  ['impersonation', _t('Pretends to be somebody else')],
  ['inappropriate', _t('Inappropriate name, photo or text')],
  ['cheating', _t('Fake results or cheating')],
  ['other', _t('Something else')],
]

/** Lower case, without accents and extra spaces: "  Ánna  Putri " → "anna putri". */
export const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

const clean = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max)

/** The editable public part of a profile, trimmed to what the security rules accept. */
export function publicFields({ city = '', bio = '', visibility = 'public' } = {}) {
  return { city: clean(city, CITY_MAX), bio: clean(bio, BIO_MAX), visibility: visibility === 'private' ? 'private' : 'public' }
}

/**
 * Where the public part of a profile is stored. A public profile keeps city and bio in users/{uid}, which every
 * logged-in player can read. A private one keeps them out of it (empty there) and only in the owner's own copy
 * users/{uid}/private/profile (own = null: no copy needed, delete it).
 */
export function splitProfile(fields) {
  const f = publicFields(fields)
  if (f.visibility === 'public') return { pub: f, own: null }
  return { pub: { city: '', bio: '', visibility: 'private' }, own: { city: f.city, bio: f.bio } }
}

/** True when a readable profile document still holds the city or bio of a private profile (data from before 2.29.0). */
export const leaksPrivate = (d) => !!d && d.visibility === 'private' && !!(d.city || d.bio)

/** Teams whose captain the viewer blocked are left out of challenges, the board and invitations. */
export const blockedTeams = (teams, blocked) => new Set(teams.filter((t) => blocked.includes(t.owner)).map((t) => t.id))

/** A private profile shows only name, photo and tier to other players; its owner always sees everything. */
export const canSeeDetails = (player, viewer) => !!player && (player.id === viewer || player.visibility !== 'private')

/** A private profile shows its tier (Silver …) to others, never the rating number (owner, 2026-12-24). */
export const showsRating = (player, viewer) => canSeeDetails(player, viewer)
/** The average level of a team would give away the rating of a private player (a Duo of one public and one private
 *  player: 2 × average − the public one), so with a private player in it only the tier of the team is shown. */
export const showsTeamRating = (ids, byId, viewer) => ids.every((id) => !byId[id] || showsRating(byId[id], viewer))

/** How well a name matches the search words: 3 starts with the query, 2 a word starts with it, 1 contains it, 0 no match. */
export function nameScore(name, query) {
  const n = fold(name)
  const q = fold(query)
  if (!q) return 1
  if (n.startsWith(q)) return 3
  const words = q.split(' ')
  if (words.every((w) => n.split(' ').some((x) => x.startsWith(w)))) return 2
  return words.every((w) => n.includes(w)) ? 1 : 0
}

/** True when a player's own photo may stand on a picture that is shared: never of a private, deleted or blocked account. */
export const photoOnCard = (player, blocked = []) => !!player?.photo && !player.deleted && player.visibility !== 'private' && !blocked.includes(player.id)

/**
 * Players for the search list. players: synced accounts ({ id, name, online, deleted, city, visibility }),
 * ratings: computeRatings(), viewer: own account id, blocked: ids the viewer blocked.
 * Private profiles, deleted accounts, blocked players and the viewer are left out. Best name match first, then the closest level.
 */
export function searchPlayers(players, ratings, { query = '', min = 0.5, max = 7, city = '', viewer = null, blocked = [], near = null } = {}) {
  const hide = new Set(blocked)
  const c = fold(city)
  const out = []
  for (const p of players) {
    if (!p.online || p.deleted || p.id === viewer || hide.has(p.id) || p.visibility === 'private') continue
    const r = ratings[p.id]
    const level = r ? r.rating : p.start
    if (!(level >= min - 1e-9 && level <= max + 1e-9)) continue
    if (c && !fold(p.city).includes(c)) continue
    const score = nameScore(p.name, query)
    if (!score) continue
    out.push({ id: p.id, name: p.name, city: p.city || '', photo: !!p.photo, level, played: r ? r.played : 0, score })
  }
  const gap = (x) => (near == null ? 0 : Math.abs(x.level - near))
  return out.sort((a, b) => b.score - a.score || gap(a) - gap(b) || b.level - a.level || a.name.localeCompare(b.name))
}

/**
 * Registered accounts whose name matches what was typed in a player field (Ranked, Ranked Team, rated tournaments):
 * "adi" finds "Adi", "Adinda Putri" and "Rahadi". pool: accounts that may be picked (online, not deleted, not blocked),
 * taken: names already chosen in the other fields. Best match first, then by name; at most limit results.
 */
export function pickPlayers(pool, query, { taken = [], limit = 8 } = {}) {
  if (!fold(query)) return []
  const used = new Set(taken.map(fold).filter(Boolean))
  return pool
    .filter((p) => !used.has(fold(p.name)))
    .map((p) => ({ p, score: nameScore(p.name, query) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.p.name.localeCompare(b.p.name))
    .slice(0, limit)
    .map((x) => x.p)
}

/** The registered account with exactly this name (names are unique per account), or undefined. */
export const accountNamed = (pool, name) => { const n = fold(name); return n ? pool.find((p) => fold(p.name) === n) : undefined }

/** The teams a player is in (Startomic), newest first. */
export const teamsOf = (teams, id) => teams.filter((t) => !t.deleted && t.members.includes(id)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))

/** Checks a report before it is sent; returns the document body (without by / createdAt). */
export function reportBody({ kind, target, name = '', reason, note = '' }, viewer) {
  if (!['player', 'team'].includes(kind)) throw new Error(_t('Unknown report'))
  if (!target || target === viewer) throw new Error(_t('You cannot report yourself'))
  if (!REPORT_REASONS.some(([k]) => k === reason)) throw new Error(_t('Choose a reason'))
  return { kind, target: String(target).slice(0, 64), name: clean(name, 60), reason, note: String(note || '').trim().slice(0, NOTE_MAX), status: 'open' }
}

/** Adds or removes a player in the block list; returns the new list. */
export function toggleBlock(list, id, on) {
  const set = new Set(list)
  if (on) set.add(id)
  else set.delete(id)
  return [...set]
}

/** What a profile needs before a match that changes ratings (owner 2026-12-24): photo, city and "About you". */
export const PROFILE_NEEDS = ['photo', 'city', 'bio']

/**
 * The parts of a profile that are still empty (keys of PROFILE_NEEDS). own = true: the player's own profile. Of another
 * player with a private profile only the photo is known: the city and text are in his own copy, and the app saves a
 * private profile only when both are filled in.
 */
export function profileGaps(p, own = false) {
  if (!p) return []
  return PROFILE_NEEDS.filter((k) => {
    if (k === 'photo') return SOCIAL.photos && !p.photo
    if (!own && p.visibility === 'private') return false
    return !String(p[k] || '').trim()
  })
}
