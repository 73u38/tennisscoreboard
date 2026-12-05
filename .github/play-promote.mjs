// Puts a versionCode that is already on Google Play (uploaded to internal testing) on another testing track.
// Usage: PLAY_SERVICE_ACCOUNT_JSON=... node .github/play-promote.mjs <packageName> <track> <versionCode> [releaseName]
// No upload happens here, so it also works for a build that is already on Play. Uses only Node built-ins.
import { createSign } from 'node:crypto'

const [packageName, track, versionCode, releaseName] = process.argv.slice(2)
if (!packageName || !track || !/^\d+$/.test(versionCode || '')) {
  console.error('usage: play-promote.mjs <packageName> <track> <versionCode> [releaseName]')
  process.exit(2)
}
const key = JSON.parse(process.env.PLAY_SERVICE_ACCOUNT_JSON || '{}')
if (!key.client_email || !key.private_key) {
  console.error('PLAY_SERVICE_ACCOUNT_JSON is missing or not a service account key')
  process.exit(2)
}

const b64 = (v) => Buffer.from(typeof v === 'string' ? v : JSON.stringify(v)).toString('base64url')
async function token() {
  const now = Math.floor(Date.now() / 1000)
  const unsigned = b64({ alg: 'RS256', typ: 'JWT' }) + '.' + b64({
    iss: key.client_email,
    scope: 'https://www.googleapis.com/auth/androidpublisher',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  })
  const signature = createSign('RSA-SHA256').update(unsigned).sign(key.private_key, 'base64url')
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }),
  })
  const body = await res.json()
  if (!res.ok) throw new Error(`token: ${res.status} ${JSON.stringify(body)}`)
  return body.access_token
}

const base = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${packageName}/edits`
let auth
async function call(method, url, json) {
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${auth}`, ...(json ? { 'content-type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : undefined,
  })
  const text = await res.text()
  const body = text ? JSON.parse(text) : {}
  if (!res.ok) {
    const err = new Error(`${method} ${url.replace(base, 'edits')}: ${res.status} ${body.error?.message || text}`)
    err.message_ = body.error?.message || ''
    throw err
  }
  return body
}

auth = await token()
const edit = await call('POST', base, {})
const release = { versionCodes: [versionCode], status: 'completed' }
if (releaseName) release.name = releaseName
await call('PUT', `${base}/${edit.id}/tracks/${track}`, { track, releases: [release] })
try {
  await call('POST', `${base}/${edit.id}:commit`)
  console.log(`versionCode ${versionCode} is now on the ${track} track (sent for review where Play needs it).`)
} catch (e) {
  // While an earlier change is still in review or was rejected, Play refuses to send new changes for review by
  // itself. The change is then saved and has to be sent from Play Console > Publishing overview.
  if (!/changesNotSentForReview/i.test(e.message_)) throw e
  await call('POST', `${base}/${edit.id}:commit?changesNotSentForReview=true`)
  console.log(`::warning::versionCode ${versionCode} is on the ${track} track but NOT sent for review yet: ` +
    'open Play Console > Publishing overview and press "Send changes for review".')
}
