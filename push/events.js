// Which change in Firestore tells whom. Pure: every function gets the document before (as of the last message; null the
// first time) and after the change and look
// (reads other documents) and returns messages: { to: [uids], by, key (text), values, cat (Android channel), tag, href }.
//   by   account that caused it: people who blocked that account get nothing from it
//   tag  a newer message with the same tag replaces the older one on the phone 
import { atVenue } from './texts.js'

const uniq = (list, except = []) => [...new Set(list.filter(Boolean))].filter((x) => !except.includes(x))
const added = (after = [], before = []) => after.filter((x) => !before.includes(x))
/** Who prepares the matches of a team: the captain and his vice-captains (as long as they are members). */
const runners = (t) => (t ? [t.owner, ...(t.vices || []).filter((x) => t.members?.includes(x))] : [])
const CHALLENGES = '#/team/challenges'

/** teams/{id}: an invitation, and to the captain: somebody accepted. */
export async function teamEvents(id, before, after, look) {
  if (!after || after.deleted) return []
  const out = []
  const invited = added(after.invites, before?.invites)
  if (invited.length) out.push({ to: invited, by: after.owner, key: 'team.invite', values: { team: after.name }, cat: 'team', tag: `invite-${id}`, href: '#/team' })
  for (const uid of before ? added(after.members, before.members) : []) {
    if (uid === after.owner) continue
    out.push({ to: [after.owner], key: 'team.joined', values: { team: after.name, player: await look.name(uid) }, cat: 'team', tag: `joined-${id}-${uid}`, href: '#/team' })
  }
  return out
}

/** challenges/{id}: challenged, accepted (= new match for both teams), declined, cancelled, locked, revealed. */
export async function challengeEvents(id, before, after, look) {
  if (!after) return []
  const was = before?.status || ''
  const now = after.status
  const [a, b] = await Promise.all([look.team(after.a), after.b ? look.team(after.b) : null])
  const base = { values: { a: after.names[0], b: after.names[1], venue: after.venue, when: { date: after.date, time: after.time } }, cat: 'match', tag: `match-${id}`, href: CHALLENGES }
  const all = [...(a?.members || []), ...(b?.members || [])]
  if (was !== now) {
    if (now === 'sent') return [{ ...base, to: uniq(runners(b)), by: a?.owner, key: 'challenge.sent' }]
    // team b accepted, or took an open slot: its captain knows already, unless a vice-captain may have done it
    if (now === 'accepted') return [{ ...base, to: uniq(all, runners(b).length > 1 ? [] : [b?.owner]), key: 'challenge.accepted' }]
    if (now === 'declined') return [{ ...base, to: uniq(runners(a)), key: 'challenge.declined' }]
    if (now === 'cancelled' && was === 'accepted') return [{ ...base, to: uniq(all), key: 'challenge.cancelled' }]
    if (now === 'cancelled' && was === 'sent') return [{ ...base, to: uniq([...runners(a), ...runners(b)]), key: 'challenge.cancelled' }]
    if (now === 'revealed') return [{ ...base, to: uniq(all, [after.host]), key: 'challenge.revealed' }]
    return []
  }
  if (now !== 'accepted') return []
  const side = [0, 1].find((i) => after.locks[i] && !before.locks[i])
  if (side === undefined) return []
  const both = [runners(a), runners(b)]
  if (after.locks[0] && after.locks[1]) return [{ ...base, to: uniq(both.flat()), key: 'challenge.ready' }]
  return [{ ...base, to: uniq(both[1 - side]), key: 'challenge.lock' }]
}

/** The courts of a booking as the venue calls them: { courts: [numbers], names } (written out in texts.js). */
const courtsOf = (b, venue) => ({ courts: b.courts || [], names: venue?.courtNames || [] })

/** bookings/{id}: a new booking or a withdrawn one for the venue admins and Viborix administrators; the answer of the
 *  venue for the captain and vice-captains (and those of the opponent, once known); another court for all players. start and expiresAt in ms. */
export async function bookingEvents(id, before, after, look) {
  if (!after) return []
  const was = before?.status || ''
  const now = after.status
  // the venue moved the booking to another court (leak, broken light), maybe during the match
  const moved = was === now && ['pending', 'confirmed'].includes(now) && String(before.courts) !== String(after.courts)
  if (was === now && !moved) return []
  const [venue, team] = await Promise.all([look.venue(after.venue), look.team(after.team)])
  const base = { cat: 'match', tag: `booking-${id}`, href: '#/team',
    values: { venue: venue?.name || '', team: team?.name || '', courts: courtsOf(after, venue), reason: after.reason || '',
      when: { date: after.date, time: `${String(after.hour).padStart(2, '0')}:00` }, until: atVenue(after.expiresAt, venue?.tz) } }
  if (moved) {
    const opponent = after.opponent ? await look.team(after.opponent) : null
    return [{ ...base, to: uniq([...(team?.members || [after.captain]), ...(opponent?.members || [])]), key: 'booking.moved',
      values: { ...base.values, old: courtsOf(before, venue) } }]
  }
  // the captain can only withdraw; every decision of the venue carries decidedBy
  if (now === 'pending' || (now === 'cancelled' && !after.decidedBy)) {
    const key = now === 'pending' ? 'booking.new' : 'booking.withdrawn'
    const court = uniq(venue?.admins || [], [after.captain])
    const admins = uniq(await look.admins(), [after.captain, ...court])
    return [{ ...base, to: court, key, cat: 'venue', href: '#/partner' },
      { ...base, to: admins, key, cat: 'admin', href: `#/admin?tab=bookings&venue=${after.venue}` }]
  }
  const key = now === 'confirmed' ? 'booking.confirmed' : now === 'rejected' ? 'booking.rejected' : now === 'cancelled' ? 'booking.cancelled' : ''
  if (!key) return []
  const opponent = after.opponent ? await look.team(after.opponent) : null
  return [{ ...base, to: uniq([after.captain, ...runners(team), ...runners(opponent)], [after.decidedBy]), key }]
}

/** venues/{id}: a registration for the administrators, the approval for the one who asked. */
export async function venueEvents(id, before, after, look) {
  if (!after) return []
  const values = { venue: after.name, city: after.city || '' }
  if (after.pending && !before) return [{ to: uniq(await look.admins(), [after.requestedBy]), key: 'venue.request', values, cat: 'admin', tag: `venue-${id}`, href: '#/admin?tab=venues' }]
  if (before?.pending && !after.pending && after.active) return [{ to: uniq([after.requestedBy]), key: 'venue.approved', values, cat: 'venue', tag: `venue-${id}`, href: '#/partner' }]
  return []
}

/** reports/{id}: only that there is one; who and why stay in the Admin panel (a push shows on a locked phone). */
export async function reportEvents(id, before, after, look) {
  if (before || !after) return []
  return [{ to: uniq(await look.admins(), [after.by]), key: 'report.new', values: {}, cat: 'admin', tag: 'reports', href: '#/admin?tab=reports' }]
}

/** users/{uid}: a new player asks for a starting level above 3.5 (START_MAX in src/lib/rating.js), which a Viborix administrator approves or declines. */
export async function userEvents(id, before, after, look) {
  if (!after?.startWish || after.startWish === before?.startWish) return []
  return [{ to: uniq(await look.admins(), [id]), key: 'level.wish', values: { player: await look.name(id), level: after.startWish.toFixed(1) },
    cat: 'admin', tag: `level-${id}`, href: '#/admin?tab=players' }]
}

const readJson = (d) => { try { return JSON.parse(d.json) } catch { return null } }
const scoreText = (m) => (Array.isArray(m.sets) && m.sets.length ? m.sets : [m.score || []]).map((s) => s.join('-')).join(', ')

/** matches/{id}: a finished match (or a corrected score) that the players have to confirm. All share one tag, so an
 *  evening of Americano leaves one message on the phone, not ten. */
export async function matchEvents(id, before, after) {
  if (!after || after.deleted) return []
  const m = readJson(after)
  if (!m) return []
  const old = before && !before.deleted ? readJson(before) : null
  if (old && scoreText(old) === scoreText(m) && before.players.join() === after.players.join()) return []
  // who already confirmed this score (the organiser who plays and entered it himself) needs no message
  const sig = `ok:${JSON.stringify([m.a, m.b, m.sets || m.score, m.result])}`
  const voted = Object.keys(after.votes || {}).filter((x) => after.votes[x] === sig)
  return [{ to: uniq(after.players, voted), by: after.owner, key: m.group || m.auto ? 'match.confirm24' : 'match.confirm', values: { event: m.event || 'Viborix', score: scoreText(m) }, cat: 'result', tag: 'confirm', href: '#/confirm' }]
}

/** tournaments/{id}: players put on the list of a match or tournament. Team matches (tc…) have their own messages. */
export async function tournamentEvents(id, before, after) {
  if (!after || after.deleted || after.finished || id.startsWith('tc')) return []
  const to = uniq(added(after.members, before?.members), [after.owner])
  return to.length ? [{ to, by: after.owner, key: 'tournament.added', values: { name: after.name }, cat: 'match', tag: `tournament-${id}`, href: `#/view/${id}` }] : []
}

/** entries/{id}: the pairs that register for a tournament. The partner is asked, the player hears the answer, the organiser
 *  what he has to accept, and a pair of the waiting list that a place became free. */
export async function entryEvents(id, before, after, look) {
  if (!after) return []
  const was = ['invited', 'in'].includes(before?.status) ? before.status : ''
  const now = after.status
  const [one, two] = after.players
  const base = { values: { event: after.title }, cat: 'match', tag: `entry-${id}`, href: `#/signup/${after.signup}` }
  const who = async (uid) => ({ ...base.values, player: await look.name(uid) })
  if (now === 'invited' && was !== 'invited') return [{ ...base, to: [two], by: one, key: 'entry.invite', values: await who(one) }]
  if (now === 'declined' && was) return [{ ...base, to: [one], key: 'entry.declined', values: await who(two) }]
  if (now === 'in' && was !== 'in') {
    if (after.by === after.owner && after.by !== two) return [{ ...base, to: uniq(after.players, [after.by]), by: after.owner, key: 'entry.added' }]
    const s = await look.signup(after.signup)
    return [{ ...base, to: [one], key: 'entry.accepted', values: await who(two) },
      ...(s?.approve ? [{ ...base, to: uniq([after.owner], after.players), key: 'entry.ask', values: { ...base.values, pair: `${await look.name(one)} & ${await look.name(two)}` } }] : [])]
  }
  if (now === 'in' && !before.approved && after.approved) return [{ ...base, to: uniq(after.players, [after.by]), key: 'entry.approved' }]
  if (!was || !['cancelled', 'removed'].includes(now)) return []
  const out = [{ ...base, to: was === 'in' ? uniq(after.players, [after.by]) : now === 'removed' ? [one] : [], key: now === 'removed' ? 'entry.removed' : 'entry.cancelled' }]
  // the first pair of the waiting list moved up (same order as places() in src/lib/signup.js)
  const s = was === 'in' && await look.signup(after.signup)
  if (!s || (s.approve && !before.approved)) return out
  const seen = new Set()
  const list = (await look.entries(after.signup)).filter((e) => e.cat === after.cat && e.status === 'in' && (!s.approve || e.approved)).sort((x, y) => x.at - y.at)
    .filter((e) => !e.players.some((p) => seen.has(p)) && e.players.forEach((p) => seen.add(p)) === undefined)
  const up = list[s.cats[after.cat].max - 1]
  if (up && before.at < up.at) out.push({ ...base, to: up.players, key: 'entry.up', tag: `entry-${after.signup}-${after.cat}-up` })
  return out
}

export const EVENTS = { entries: entryEvents, teams: teamEvents, challenges: challengeEvents, bookings: bookingEvents, venues: venueEvents, reports: reportEvents, matches: matchEvents, tournaments: tournamentEvents, users: userEvents }
