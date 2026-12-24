// The push worker (push/worker.js) against the Firestore emulator over REST; Google login, tokens and Cloud Messaging are
// faked (npm run test:rules).
import { generateKeyPairSync, createSign } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase-admin/app'
import { Timestamp, getFirestore } from 'firebase-admin/firestore'
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import worker from '../push/worker.js'

const PROJECT = 'demo-viborix'
const pair = () => generateKeyPairSync('rsa', { modulusLength: 2048 })
const google = pair()
const sa = { client_email: 'push@test', private_key: pair().privateKey.export({ type: 'pkcs8', format: 'pem' }) }
const env = { PROJECT, FIRESTORE: `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8085'}/v1`, SERVICE_ACCOUNT: JSON.stringify(sa) }
env.SELF = { fetch: (url, init) => worker.fetch(new Request(url, init), env, { waitUntil() {} }) }

const jwt = (uid, extra = {}, key = google.privateKey) => {
  const now = Math.floor(Date.now() / 1000)
  const part = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const body = `${part({ alg: 'RS256', kid: 'k1' })}.${part({ iss: `https://securetoken.google.com/${PROJECT}`, aud: PROJECT, iat: now, exp: now + 3600, sub: uid, email_verified: true, ...extra })}`
  return `${body}.${createSign('RSA-SHA256').update(body).sign(key).toString('base64url')}`
}
const call = async (uid, col, id, token = jwt(uid)) => (await worker.fetch(new Request('https://push/notify', { method: 'POST',
  headers: { authorization: `Bearer ${token}`, origin: 'https://localhost' }, body: JSON.stringify({ col, id }) }), env, { waitUntil() {} }))

let app
let db
let sent = []
const real = globalThis.fetch
beforeAll(() => {
  app = initializeApp({ projectId: PROJECT }, 'push')
  db = getFirestore(app)
  vi.stubGlobal('fetch', async (url, init) => {
    const u = String(url)
    if (u.startsWith(env.FIRESTORE)) return real(url, { ...init, headers: { ...init.headers, authorization: 'Bearer owner' } })
    if (u.includes('/jwk/')) return Response.json({ keys: [{ ...google.publicKey.export({ format: 'jwk' }), kid: 'k1', alg: 'RS256' }] })
    if (u.includes('oauth2')) return Response.json({ access_token: 'at', expires_in: 3600 })
    if (u.includes('fcm.googleapis.com')) {
      const { message } = JSON.parse(init.body)
      if (message.token.startsWith('gone')) return new Response('{"error":{"details":[{"errorCode":"UNREGISTERED"}]}}', { status: 404 })
      sent.push(message)
      return Response.json({ name: 'x' })
    }
    throw new Error(`unexpected ${u}`)
  })
})
afterAll(async () => { vi.unstubAllGlobals(); await deleteApp(app) })
beforeEach(async () => {
  sent = []
  await real(`${env.FIRESTORE.replace('/v1', '')}/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
})
const phone = (token, uid, lang = 'id') => db.doc(`devices/${token}`).set({ uid, lang })
const to = () => sent.map((m) => m.token).sort()
const team = { name: 'Xen', owner: 'cap', members: ['cap'], invites: ['p1', 'p2'], deleted: false, updatedAt: Timestamp.now() }

it('sends to every phone in its language, not to people who blocked the sender, and forgets phones that are gone', async () => {
  await Promise.all([phone('p1-phone', 'p1'), phone('p1-tablet', 'p1', 'en'), phone('gone-1', 'p1'), phone('p2-phone', 'p2'), phone('other', 'zz'),
    db.doc('blocks/p2').set({ list: ['cap'] }), db.doc('teams/x').set(team)])
  const r = await call('cap', 'teams', 'x')
  expect(r.status).toBe(200)
  expect(r.headers.get('access-control-allow-origin')).toBe('https://localhost')
  expect(sent.map((m) => [m.token, m.notification.title]).sort()).toEqual([['p1-phone', 'Undangan tim'], ['p1-tablet', 'Team invitation']])
  expect(sent[0]).toMatchObject({ data: { href: '#/team' }, android: { notification: { channel_id: 'team', tag: 'invite-x' } } })
  expect((await db.doc('devices/gone-1').get()).exists).toBe(false)
})

it('a change is told once, however often and by whoever it is reported', async () => {
  await Promise.all([phone('p1-phone', 'p1'), phone('p3-phone', 'p3'), db.doc('teams/x').set(team)])
  await Promise.all([call('cap', 'teams', 'x'), call('p1', 'teams', 'x'), call('zz', 'teams', 'x')])
  expect(to()).toEqual(['p1-phone'])
  await call('cap', 'teams', 'x')
  await db.doc('teams/x').update({ invites: ['p1', 'p2', 'p3'] })
  await call('cap', 'teams', 'x')
  expect(to()).toEqual(['p1-phone', 'p3-phone'])
})

it('booking: venue admin and administrator, then the captain', async () => {
  await Promise.all([phone('va', 'va'), phone('boss', 'boss'), phone('cap', 'cap'), db.doc('admins/boss').set({}), db.doc('teams/x').set(team),
    db.doc('venues/v').set({ name: 'Club', city: 'Surabaya', tz: 7, admins: ['va'], active: true }),
    db.doc('bookings/b').set({ venue: 'v', team: 'x', captain: 'cap', opponent: '', date: '2026-12-26', hour: 9, courts: [1, 2], status: 'pending', reason: '', decidedBy: '', expiresAt: Timestamp.fromMillis(Date.UTC(2026, 11, 25, 16, 30)) })])
  await call('cap', 'bookings', 'b')
  expect(to()).toEqual(['boss', 'va'])
  expect(sent[0].notification.body).toBe('Xen, Sab, 26 Des 09:00, lapangan 1, 2. Konfirmasi sebelum Jum, 25 Des 23:30.')
  sent = []
  await db.doc('bookings/b').update({ status: 'confirmed', decidedBy: 'va' })
  await call('va', 'bookings', 'b')
  expect(sent.map((m) => [m.token, m.notification.title])).toEqual([['cap', 'Lapangan dikonfirmasi']])
})

it('a new player who asks for a level above 3.5: every administrator, once', async () => {
  await Promise.all([phone('boss', 'boss'), phone('p', 'p'), db.doc('admins/boss').set({}), db.doc('users/p').set({ name: 'Ann', start: 3.5, startWish: 4 }), db.doc('users/q').set({ name: 'Bob', start: 3 })])
  await call('p', 'users', 'p')
  await call('p', 'users', 'p')
  await call('q', 'users', 'q')
  expect(sent.map((m) => [m.token, m.notification.title, m.data.href])).toEqual([['boss', 'Permintaan level 4.0', '#/admin?tab=players']])
})

it('a big team is sent in parts', async () => {
  const many = Array.from({ length: 70 }, (_, i) => `u${i}`)
  await Promise.all([...many.map((u) => phone(`t-${u}`, u)), db.doc('teams/x').set({ ...team, invites: many })])
  await call('cap', 'teams', 'x')
  expect(new Set(to()).size).toBe(70)
})

it('nothing without a valid login, for a banned account, an unknown document or from outside to /send', async () => {
  await Promise.all([phone('p1-phone', 'p1'), db.doc('teams/x').set(team), db.doc('bans/bad').set({ reason: 'x' })])
  expect((await call('cap', 'teams', 'x', 'nonsense')).status).toBe(401)
  expect((await call('cap', 'teams', 'x', jwt('cap', {}, pair().privateKey))).status).toBe(401)
  expect((await call('cap', 'teams', 'x', jwt('cap', { exp: 1000 }))).status).toBe(401)
  expect((await call('cap', 'teams', 'x', jwt('cap', { aud: 'other' }))).status).toBe(401)
  expect((await call('cap', 'teams', 'x', jwt('cap', { email_verified: false, firebase: { sign_in_provider: 'password' } }))).status).toBe(401)
  expect((await call('cap', 'photos', 'cap')).status).toBe(400)
  expect((await call('bad', 'teams', 'x')).status).toBe(200)
  expect((await call('cap', 'teams', 'missing')).status).toBe(200)
  const out = await worker.fetch(new Request('https://push/send', { method: 'POST', body: '[]' }), env, { waitUntil() {} })
  expect(out.status).toBe(403)
  expect(sent).toEqual([])
})
