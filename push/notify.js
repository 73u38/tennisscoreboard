// From "this document changed" to messages. The app only names the document; what changed is worked out here from the
// document itself and pushes/{collection_id}, its state at the last message. So a call can never invent a message, and
// calling twice (or by two phones at once) sends once.
import { EVENTS } from './events.js'
import { render } from './texts.js'

const FIELDS = {
  teams: ['name', 'owner', 'members', 'invites', 'deleted'],
  challenges: ['a', 'b', 'names', 'venue', 'date', 'time', 'status', 'locks', 'host'],
  bookings: ['venue', 'team', 'captain', 'opponent', 'date', 'hour', 'courts', 'status', 'reason', 'decidedBy', 'expiresAt'],
  venues: ['name', 'city', 'admins', 'tz', 'pending', 'active', 'requestedBy'],
  reports: ['by'],
  matches: ['owner', 'players', 'votes', 'deleted', 'json'],
  tournaments: ['owner', 'name', 'members', 'deleted', 'finished'],
  users: ['startWish'],
  entries: ['signup', 'owner', 'title', 'cat', 'players', 'status', 'approved', 'by', 'at'],
}
const LANGS = ['id', 'en']
const HOUR = 3600000
const chunks = (list, n) => Array.from({ length: Math.ceil(list.length / n) }, (_, i) => list.slice(i * n, i * n + n))
const sorted = (o) => JSON.stringify(Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]])))

export const validDoc = (col, id) => Object.hasOwn(FIELDS, col) && typeof id === 'string' && /^[\w-]{1,120}$/.test(id)

/** db: firestore() of firebase.js, uid: who called. Returns the messages to send, one per phone. */
export async function messagesFor(db, uid, col, id, now = Date.now()) {
  const doc = `${col}/${id}`
  const seen = `pushes/${col}_${id}`
  const got = await db.get([doc, seen, `bans/${uid}`], [...FIELDS[col], 'state'])
  if (got[`bans/${uid}`] || !got[doc]) return []
  const after = got[doc].data
  const state = sorted(after)
  const last = got[seen]
  if (last?.data.state === state) return []
  if (!await db.claim(seen, state, last?.updated)) return []
  // tournaments and results from before push notifications existed: only remember them
  if (!last && ['tournaments', 'matches'].includes(col) && now - got[doc].created > HOUR) return []

  const one = async (path) => (await db.get([path]))[path]?.data || null
  const look = { team: (x) => one(`teams/${x}`), venue: (x) => one(`venues/${x}`), admins: () => db.ids('admins'), signup: (x) => one(`signups/${x}`), entries: async (x) => (await db.whereIn('entries', 'signup', [x])).map((d) => d.data), name: async (x) => (await one(`users/${x}`))?.name || '?' }
  const events = (await EVENTS[col](id, last ? JSON.parse(last.data.state) : null, after, look)).filter((e) => e.to.length)
  const everyone = [...new Set(events.flatMap((e) => e.to))]
  const blocks = await db.get(events.flatMap((e) => (e.by ? e.to.map((x) => `blocks/${x}`) : [])))
  const phones = (await Promise.all(chunks(everyone, 30).map((part) => db.whereIn('devices', 'uid', part)))).flat()
  return events.flatMap((e) => {
    const to = e.to.filter((x) => !(e.by && blocks[`blocks/${x}`]?.data.list?.includes(e.by)))
    return phones.filter((p) => to.includes(p.data.uid)).map((p) => ({ token: p.id, data: { href: e.href },
      notification: render(e.key, e.values, LANGS.includes(p.data.lang) ? p.data.lang : 'id'),
      android: { priority: 'HIGH', notification: { channel_id: e.cat, tag: e.tag } } }))
  })
}
