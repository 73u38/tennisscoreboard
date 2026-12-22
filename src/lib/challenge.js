import { _t } from './i18n.js'
// Startomic matchmaking: team A challenges team B (or posts an open slot on the "Find an opponent" board) for a partner
// court that team A booked (the booking fixes format, day and time; the venue must confirm it). Each captain
// picks his own lineup by hand and keeps it sealed; the picked players confirm with "I play"; once both lineups are
// locked they are revealed to both teams and the team match is created. Online documents: challenges/{id} with the
// sub-collections lineups/{a|b} and picks/{uid} (see firestore.rules).

export const ANSWER_HOURS = 48      // to answer a challenge or a proposed time
export const LATE_HOURS = 48        // after a walkover the captains may still enter a played match this long after the start
export const LOCK_HOURS = 0         // lineups are locked at the latest this long before the start (owner 2026-12-08: until the start)
export const WARN_GAP = 0.5         // a bigger difference in team rating shows a warning (the match is still allowed)

const H = 3600000

/** Start of the match as a timestamp (local time of the device). */
export const startsAt = (c) => Date.parse(`${c.date}T${c.time || '00:00'}`)

/** Where a challenge stands for the app: phase, deadlines and the walkover when a lineup was not locked in time.
 *  locked: { a, b } — which lineups are locked (unknown = false). */
export function challengeState(c, locked = {}, now = Date.now()) {
  const start = startsAt(c)
  const answerBy = (c.updatedAt || c.createdAt || now) + ANSWER_HOURS * H
  const lockBy = start - LOCK_HOURS * H
  let phase = c.status
  if (['sent', 'countered'].includes(c.status) && now > Math.min(answerBy, start)) phase = 'expired'
  if (c.status === 'open' && now > lockBy) phase = 'expired'
  let walkover = null
  if (c.status === 'accepted' && now > lockBy && !(locked.a && locked.b)) {
    phase = 'walkover'
    walkover = locked.a ? 'a' : locked.b ? 'b' : 'none'      // the side that did lock wins; none = nobody locked
  }
  // played anyway: both captains can still lock their lineups afterwards and enter the scores (every player confirms them)
  const lateUntil = start + LATE_HOURS * H
  const late = phase === 'walkover' && now < lateUntil
  return { phase, start, answerBy, lockBy, walkover, late, lateUntil, waitingFor: c.status === 'sent' ? 'b' : c.status === 'countered' ? 'a' : null }
}

/** Difference in team rating of the format; above WARN_GAP the captains see a warning. */
export function ratingGap(ra, rb) {
  if (!Number.isFinite(ra) || !Number.isFinite(rb)) return { gap: 0, warn: false }
  const gap = Math.round(Math.abs(ra - rb) * 100) / 100
  return { gap, warn: gap > WARN_GAP }
}

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim()

/** Teams whose name contains the search text; names starting with it come first. */
export function searchTeams(teams, q, exclude = []) {
  const k = norm(q)
  return teams.filter((t) => !t.deleted && !exclude.includes(t.id) && (!k || norm(t.name).includes(k)))
    .sort((x, y) => (norm(y.name).startsWith(k) ? 1 : 0) - (norm(x.name).startsWith(k) ? 1 : 0) || x.name.localeCompare(y.name))
}

/** Open slots of other teams that can still be taken, the closest team rating first. rating(teamId, n) → number */
export function boardSlots(challenges, myTeamIds, rating, myRating, now = Date.now()) {
  return challenges.filter((c) => c.status === 'open' && !myTeamIds.includes(c.a) && challengeState(c, {}, now).phase === 'open')
    .map((c) => ({ c, ...ratingGap(rating(c.a, c.n), myRating(c.n)) }))
    .sort((x, y) => x.gap - y.gap || startsAt(x.c) - startsAt(y.c))
}

/** The side ('a' | 'b') a team plays in a challenge, or null. */
export const sideOf = (c, teamId) => (c.a === teamId ? 'a' : c.b === teamId ? 'b' : null)

/** Matches of a player that overlap in time (a team match lasts `hours`); a player cannot say "I play" twice at once. */
export function clashes(c, others, hours = 3) {
  const s = startsAt(c)
  return others.filter((o) => o.id !== c.id && Math.abs(startsAt(o) - s) < hours * H)
}

/** A lineup can be locked once it is full, has no player twice and every player said "I play" for this side. */
export function lineupProblem(players, n, picks, side) {
  if (players.length !== n || players.some((p) => !p)) return _t('Choose {0} players', [n])
  if (new Set(players).size !== n) return _t('Every player only once')
  const missing = players.filter((p) => picks[p] !== side)
  return missing.length ? 'waiting' : ''
}

/** Valid challenge document from Firestore, or null. */
export function parseChallenge(id, d) {
  const str = (x, max) => typeof x === 'string' && x.length <= max
  const ok = str(d.a, 64) && d.a && str(d.b, 64) && Array.isArray(d.names) && d.names.length === 2 && d.names.every((x) => str(x, 30))
    && Number.isInteger(d.n) && d.n >= 2 && d.n <= 10 && str(d.booking, 64) && d.booking && str(d.venue, 60) && /^\d{4}-\d{2}-\d{2}$/.test(d.date) && /^\d{2}:\d{2}$/.test(d.time)
    && Array.isArray(d.locks) && d.locks.length === 2 && d.locks.every((x) => typeof x === 'boolean')
    && ['open', 'sent', 'countered', 'accepted', 'declined', 'cancelled', 'revealed'].includes(d.status)
    && str(d.host, 128) && str(d.match, 64) && str(d.invite, 64)
  if (!ok) return null
  return { id, a: d.a, b: d.b, names: [...d.names], n: d.n, booking: d.booking, venue: d.venue, date: d.date, time: d.time, status: d.status, locks: [...d.locks],
    host: d.host, match: d.match, invite: d.invite, poster: d.poster?.toMillis?.() ?? 0, createdAt: d.createdAt?.toMillis?.() ?? null, updatedAt: d.updatedAt?.toMillis?.() ?? null }
}

/** "2 days left", "5 h left", "35 min left" or "time is up" until a deadline (ms). */
export function timeLeft(until, now = Date.now()) {
  const ms = until - now
  if (ms <= 0) return _t('time is up')
  if (ms >= 48 * H) return _t('{0} days left', [Math.floor(ms / (24 * H))])
  if (ms >= H) return _t('{0} h left', [Math.floor(ms / H)])
  return _t('{0} min left', [Math.max(1, Math.floor(ms / 60000))])
}

/** How close a deadline is: 'late' (passed), 'soon' (under 3 hours), 'today' (under 24 hours) or 'ok'. */
export function urgency(until, now = Date.now()) {
  const ms = until - now
  return ms <= 0 ? 'late' : ms < 3 * H ? 'soon' : ms < 24 * H ? 'today' : 'ok'
}

/** The four steps of the lineup lock for one side, each 'done', 'now' (the next one to do) or 'todo'.
 *  players: the saved lineup (uids, may be empty), picks: uid → side, captain: the captain's uid (his "I play" comes
 *  with the lock), revealed: the lineups are revealed (the last step is only done then). */
export function lockSteps({ n, players = [], locked = false, picks = {}, side, captain, revealed = false }) {
  const full = players.length === n && players.every(Boolean)
  // a locked lineup was full and confirmed (the rules check it), whatever this viewer can read of the picks
  const waiting = full && !locked ? players.filter((p) => p !== captain && picks[p] !== side) : []
  const done = [full || locked, (full && !waiting.length) || locked, locked, revealed]
  const first = done.indexOf(false)
  const keys = ['pick', 'confirm', 'lock', 'reveal']
  return { waiting, steps: keys.map((key, i) => ({ key, state: done[i] ? 'done' : i === first ? 'now' : 'todo' })) }
}

/** Upcoming matches for everybody (the "who vs who" list, also the source for posters): accepted or revealed
 *  challenges that have not started more than `hours` ago, the soonest first. */
export function upcomingMatches(challenges, now = Date.now(), hours = 3) {
  return challenges.filter((c) => ['accepted', 'revealed'].includes(c.status) && c.b && startsAt(c) > now - hours * H)
    .sort((x, y) => startsAt(x) - startsAt(y) || x.id.localeCompare(y.id))
}

/** Upcoming matches that have a poster (poster = time of the uploaded picture), the soonest first. A poster disappears by
 *  itself: with the match, a few hours after the start or when the match is cancelled. */
export const matchPosters = (challenges, now = Date.now()) => upcomingMatches(challenges, now).filter((c) => c.poster > 0)

const RANK = { revealed: 3, accepted: 2, sent: 1, open: 1 }
/** Venue panel → Scores: the team matches on the venue's confirmed courts and whether their scores can be entered.
 *  state: 'ready' (lineups revealed), 'finished' (finished ids hold the match), 'lineups' (the captains still have to
 *  lock or reveal) or 'opponent' (no opponent yet). Matches that can be scored come first, the closest to now on top;
 *  a match nobody revealed disappears LATE_HOURS after its start. */
export function venueMatches(bookings, challenges, { finished = [], now = Date.now() } = {}) {
  const best = {}
  for (const c of challenges) {
    if (RANK[c.status] && !(RANK[best[c.booking]?.status] >= RANK[c.status])) best[c.booking] = c
  }
  const order = { ready: 0, lineups: 1, opponent: 1, finished: 2 }
  return bookings.filter((b) => ['confirmed', 'done'].includes(b.status)).map((b) => {
    const c = best[b.id] || null
    const state = c?.status === 'revealed' && c.match ? (finished.includes(c.match) ? 'finished' : 'ready') : c?.status === 'accepted' ? 'lineups' : 'opponent'
    return { booking: b, challenge: c, state }
  }).filter((x) => ['ready', 'finished'].includes(x.state) || x.booking.start > now - LATE_HOURS * H)
    .sort((x, y) => order[x.state] - order[y.state] || Math.abs(x.booking.start - now) - Math.abs(y.booking.start - now))
}

/** Plain text of one upcoming match for a poster or a chat: format, day and time, venue, the two teams and, once
 *  revealed, the lineups (lineups: { a: [names], b: [names] } or null). */
export function matchText(c, { format = '', day = `${c.date} ${c.time}`, lineups = null } = {}) {
  const head = [format, day, c.venue].filter(Boolean).join(' · ')
  const lines = [head, `${c.names[0]} vs ${c.names[1]}`]
  if (lineups?.a?.length && lineups?.b?.length) {
    lines.push('', `${c.names[0]}: ${lineups.a.join(', ')}`, `${c.names[1]}: ${lineups.b.join(', ')}`)
  }
  return lines.join('\n')
}
