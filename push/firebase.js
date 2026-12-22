// The few Google calls the worker needs, with plain fetch and Web Crypto (no SDK fits in a small worker).
const enc = new TextEncoder()
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const unb64 = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const RSA = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }
const KEYS = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

let keys = { at: 0, list: [] }
async function publicKey(kid) {
  // Google changes these keys every few days; a new key id is looked up at most once a minute
  const known = keys.list.find((k) => k.kid === kid)
  if (known ? Date.now() - keys.at > 6 * 3600000 : Date.now() - keys.at > 60000) {
    const r = await fetch(KEYS)
    if (!r.ok) throw new Error(`keys ${r.status}`)
    keys = { at: Date.now(), list: (await r.json()).keys }
  }
  return keys.list.find((k) => k.kid === kid)
}

/** Checks a Firebase ID token. Returns the user id, or null when it is not valid. Same accounts as signedIn() in
 *  firestore.rules: Google, or a confirmed e-mail address. */
export async function verifyUser(token, project, now = Date.now()) {
  try {
    const [h, p, sig] = String(token).split('.')
    const head = JSON.parse(new TextDecoder().decode(unb64(h)))
    const c = JSON.parse(new TextDecoder().decode(unb64(p)))
    const jwk = head.alg === 'RS256' && await publicKey(head.kid)
    if (!jwk) return null
    const key = await crypto.subtle.importKey('jwk', jwk, RSA, false, ['verify'])
    if (!await crypto.subtle.verify(RSA.name, key, unb64(sig), enc.encode(`${h}.${p}`))) return null
    const s = now / 1000
    const ok = c.aud === project && c.iss === `https://securetoken.google.com/${project}` && c.exp > s && c.iat <= s + 60
      && typeof c.sub === 'string' && c.sub && (c.email_verified === true || c.firebase?.sign_in_provider === 'google.com')
    return ok ? c.sub : null
  } catch { return null }
}

let access = { until: 0, token: '', who: '' }
/** Access token of the service account (kept for almost an hour). */
export async function accessToken(sa) {
  if (access.who === sa.client_email && access.until > Date.now()) return access.token
  const now = Math.floor(Date.now() / 1000)
  const part = (o) => b64url(enc.encode(JSON.stringify(o)))
  const body = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({ iss: sa.client_email, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/firebase.messaging' })}`
  const der = unb64(sa.private_key.replace(/-----[^-]+-----|\s/g, ''))
  const key = await crypto.subtle.importKey('pkcs8', der, RSA, false, ['sign'])
  const assertion = `${body}.${b64url(await crypto.subtle.sign(RSA.name, key, enc.encode(body)))}`
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }) })
  if (!r.ok) throw new Error(`access token ${r.status}`)
  const d = await r.json()
  access = { who: sa.client_email, token: d.access_token, until: Date.now() + (d.expires_in - 300) * 1000 }
  return access.token
}

/** A Firestore REST value as a plain one; timestamps become milliseconds. */
export function plain(v) {
  if ('stringValue' in v) return v.stringValue
  if ('booleanValue' in v) return v.booleanValue
  if ('integerValue' in v) return Number(v.integerValue)
  if ('doubleValue' in v) return v.doubleValue
  if ('timestampValue' in v) return Date.parse(v.timestampValue)
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(plain)
  if ('mapValue' in v) return fields(v.mapValue.fields)
  return null
}
const fields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, plain(v)]))

/** Firestore over REST. base: https://firestore.googleapis.com/v1, or the emulator in tests. */
export function firestore({ base, project, token }) {
  const root = `projects/${project}/databases/(default)/documents`
  const call = async (path, body) => {
    const r = await fetch(`${base}/${root}${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, ...(body ? { body: JSON.stringify(body) } : {}) })
    if (!r.ok) { const e = new Error(`firestore ${r.status} ${(await r.text()).slice(0, 200)}`); e.status = r.status; throw e }
    return r.json()
  }
  const idOf = (name) => name.slice(name.lastIndexOf('/') + 1)
  return {
    /** Several documents in one request: path → { data, created, updated } (missing ones are left out). mask: only these fields. */
    async get(paths, mask) {
      if (!paths.length) return {}
      const rows = await call(':batchGet', { documents: [...new Set(paths)].map((p) => `${root}/${p}`), ...(mask ? { mask: { fieldPaths: mask } } : {}) })
      return Object.fromEntries(rows.filter((x) => x.found).map(({ found: d }) =>
        [d.name.slice(root.length + 1), { data: fields(d.fields), created: Date.parse(d.createTime), updated: d.updateTime }]))
    },
    async ids(col) { return ((await call(`/${col}?pageSize=100&mask.fieldPaths=__name__`)).documents || []).map((d) => idOf(d.name)) },
    /** Documents of col whose field is one of values (at most 30): [{ id, data }] */
    async whereIn(col, field, values) {
      const rows = await call(':runQuery', { structuredQuery: { from: [{ collectionId: col }],
        where: { fieldFilter: { field: { fieldPath: field }, op: 'IN', value: { arrayValue: { values: values.map((stringValue) => ({ stringValue })) } } } } } })
      return rows.filter((x) => x.document).map(({ document: d }) => ({ id: idOf(d.name), data: fields(d.fields) }))
    },
    /** Saves text in path, only when it did not change since it was read (updated; none = must be new). false = somebody else was first. */
    async claim(path, state, updated) {
      const currentDocument = updated ? { updateTime: updated } : { exists: false }
      try {
        await call(':commit', { writes: [{ update: { name: `${root}/${path}`, fields: { state: { stringValue: state }, at: { timestampValue: new Date().toISOString() } } }, currentDocument }] })
        return true
      } catch (e) { if (e.status === 409 || /FAILED_PRECONDITION|ALREADY_EXISTS/.test(e.message)) return false; throw e }
    },
    async remove(paths) { if (paths.length) await call(':commit', { writes: paths.map((p) => ({ delete: `${root}/${p}` })) }) },
  }
}

/** One push message through Firebase Cloud Messaging: 'sent' | 'gone' (the app is no longer on that phone) | 'failed' */
export async function sendPush({ project, token }, message) {
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`, { method: 'POST',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ message }) })
  const text = await r.text()
  if (r.ok) return 'sent'
  if (text.includes('UNREGISTERED')) return 'gone'
  console.error('fcm', r.status, text.slice(0, 300))
  return 'failed'
}
