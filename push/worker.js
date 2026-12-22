// Cloudflare Worker that sends the push notifications of Viborix (the free Firebase plan has no server code).
//   POST /notify  { col, id }   from the app after it changed a document, with the Firebase ID token of the player
//   POST /send    [messages]    from this worker to itself: the free plan allows 50 requests per run, one per message
// Setup and deploy: docs/PUSH.md. Secret: SERVICE_ACCOUNT (JSON key, Firestore + Cloud Messaging).
import { accessToken, firestore, sendPush, verifyUser } from './firebase.js'
import { messagesFor, validDoc } from './notify.js'

const APPS = ['https://viborix.kakatoa.my.id', 'https://viborix-9a6c6.web.app', 'https://viborix-9a6c6.firebaseapp.com', 'https://localhost', 'capacitor://localhost']
const PART = 30

async function inside(sa) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`send:${sa.private_key}`))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function send(env, sa, list) {
  const token = await accessToken(sa)
  const got = await Promise.all(list.map((m) => sendPush({ project: env.PROJECT, token }, m)))
  await firestore({ base: env.FIRESTORE, project: env.PROJECT, token }).remove(list.filter((_, i) => got[i] === 'gone').map((m) => `devices/${m.token}`))
  return got.filter((x) => x === 'sent').length
}

async function notify(env, sa, uid, col, id) {
  const db = firestore({ base: env.FIRESTORE, project: env.PROJECT, token: await accessToken(sa) })
  const list = await messagesFor(db, uid, col, id)
  if (list.length <= PART) return list.length ? send(env, sa, list) : 0
  const key = await inside(sa)
  const parts = Array.from({ length: Math.ceil(list.length / PART) }, (_, i) => list.slice(i * PART, (i + 1) * PART))
  const got = await Promise.all(parts.map(async (p) => {
    const r = await env.SELF.fetch('https://push/send', { method: 'POST', headers: { 'x-inside': key }, body: JSON.stringify(p) })
    return r.ok ? (await r.json()).sent : 0
  }))
  return got.reduce((a, b) => a + b, 0)
}

export default {
  async fetch(req, env, ctx) {
    const origin = req.headers.get('origin')
    const cors = APPS.includes(origin) ? { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400', vary: 'origin' } : {}
    const reply = (status, body) => Response.json(body, { status, headers: cors })
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors })
    const { pathname } = new URL(req.url)
    if (req.method !== 'POST' || !['/notify', '/send'].includes(pathname)) return reply(404, { error: 'not found' })
    try {
      const sa = JSON.parse(env.SERVICE_ACCOUNT)
      if (pathname === '/send') {
        if (req.headers.get('x-inside') !== await inside(sa)) return reply(403, { error: 'forbidden' })
        return reply(200, { sent: await send(env, sa, await req.json()) })
      }
      if (Number(req.headers.get('content-length')) > 1000) return reply(413, { error: 'too big' })
      const uid = await verifyUser((req.headers.get('authorization') || '').replace(/^Bearer /, ''), env.PROJECT)
      if (!uid) return reply(401, { error: 'log in' })
      const { col, id } = await req.json().catch(() => ({}))
      if (!validDoc(col, id)) return reply(400, { error: 'bad request' })
      const work = notify(env, sa, uid, col, id)
      ctx.waitUntil(work.catch(() => {}))   // goes on when the phone hangs up
      const sent = await work
      if (sent) console.log('push', col, sent)
      return reply(200, { ok: true })
    } catch (e) {
      console.error(e.message)
      return reply(500, { error: 'failed' })
    }
  },
}
