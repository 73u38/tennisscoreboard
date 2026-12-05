// Writes a checked backup into a TEST database. Uses create() only: a document that already exists is never
// overwritten (it is counted as "skipped"), and the same holds for Auth accounts.
import { FieldValue, GeoPoint, Timestamp } from 'firebase-admin/firestore'
import { decodeValue } from './codec.js'
import { scanBackup } from './files.js'

const ALREADY_EXISTS = 6

/** Expected document counts per top-level collection and per subcollection id, from a footer. */
export function expectedCounts(footer) {
  const roots = {}
  const groups = {}
  for (const [kind, n] of Object.entries(footer.docs || {})) {
    const parts = kind.split('/*/')
    if (parts.length === 1) roots[parts[0]] = (roots[parts[0]] || 0) + n
    else { const g = parts[parts.length - 1]; groups[g] = (groups[g] || 0) + n }
  }
  return { roots, groups }
}

/** Collections of the backup that already hold documents in the target (should be empty before a restore). */
export async function nonEmptyTargets(db, auth, footer) {
  const { roots } = expectedCounts(footer)
  const busy = []
  for (const id of Object.keys(roots)) if (!(await db.collection(id).limit(1).get()).empty) busy.push(id)
  if (auth && footer.authUsers > 0 && (await auth.listUsers(1)).users.length) busy.push('(Auth accounts)')
  return busy
}

function importRecord(u, withHash) {
  const r = { uid: u.uid, emailVerified: !!u.emailVerified, disabled: !!u.disabled }
  for (const k of ['email', 'displayName', 'photoURL', 'phoneNumber']) if (u[k]) r[k] = u[k]
  if (u.customClaims) r.customClaims = u.customClaims
  if (u.metadata) r.metadata = { creationTime: u.metadata.creationTime, lastSignInTime: u.metadata.lastSignInTime }
  r.providerData = (u.providerData || []).map((p) => {
    const x = { uid: p.uid, providerId: p.providerId }
    for (const k of ['email', 'displayName', 'photoURL', 'phoneNumber']) if (p[k]) x[k] = p[k]
    return x
  })
  if (withHash && u.passwordHash) {
    r.passwordHash = Buffer.from(u.passwordHash, 'base64')
    if (u.passwordSalt) r.passwordSalt = Buffer.from(u.passwordSalt, 'base64')
  }
  return r
}

async function importBatch(auth, users, hash, stats) {
  if (!users.length) return
  const existing = new Set()
  for (let i = 0; i < users.length; i += 100) {
    const r = await auth.getUsers(users.slice(i, i + 100).map((u) => ({ uid: u.uid })))
    for (const u of r.users) existing.add(u.uid)
  }
  const fresh = users.filter((u) => !existing.has(u.uid))
  stats.usersSkipped += users.length - fresh.length
  if (!fresh.length) return
  const res = await auth.importUsers(fresh.map((u) => importRecord(u, !!hash)), hash ? { hash } : undefined)
  stats.usersImported += res.successCount
  for (const e of res.errors) stats.errors.push(`account ${fresh[e.index].uid}: ${e.error.message}`)
}

/**
 * Restores `file` into db/auth. Call only after the file passed scanBackup once (restore.mjs does that).
 * opts: { maxWrites = Infinity, skipAuth, hash (Auth password hash parameters of the SOURCE project), onProgress }
 * Returns stats { created, skipped, usersImported, usersSkipped, stoppedAtLimit, errors }.
 */
export async function restoreBackup(db, auth, file, privateKey, opts = {}) {
  const { maxWrites = Infinity, skipAuth = false, hash = null, onProgress = () => {} } = opts
  const types = { Timestamp, GeoPoint, FieldValue, ref: (p) => db.doc(p) }
  const stats = { created: 0, skipped: 0, usersImported: 0, usersSkipped: 0, stoppedAtLimit: false, errors: [] }
  const writer = db.bulkWriter()
  writer.onWriteError((err) => {
    if (err.code === ALREADY_EXISTS) return false
    return err.failedAttempts < 5
  })
  let attempts = 0
  const pendingWrites = []
  let users = []
  const STOP = Symbol('stop')
  try {
    await scanBackup(file, privateKey, async (item) => {
      if (item.type === 'doc') {
        if (attempts >= maxWrites) { stats.stoppedAtLimit = true; throw STOP }
        attempts++
        const p = writer.create(db.doc(item.path), decodeValue(item.data, types))
          .then(() => { stats.created++ })
          .catch((e) => { if (e.code === ALREADY_EXISTS) stats.skipped++; else stats.errors.push(`${item.path}: ${e.message}`) })
        pendingWrites.push(p)
        if (pendingWrites.length >= 500) { await writer.flush(); await Promise.all(pendingWrites.splice(0)); onProgress(stats) }
      } else if (item.type === 'user' && !skipAuth) {
        users.push(item.record)
        if (users.length >= 1000) { await importBatch(auth, users, hash, stats); users = [] }
      }
    })
  } catch (e) {
    if (e !== STOP) { await writer.close().catch(() => {}); throw e }
  }
  await writer.flush()
  await Promise.all(pendingWrites)
  await writer.close()
  if (!skipAuth && !stats.stoppedAtLimit) await importBatch(auth, users, hash, stats)
  onProgress(stats)
  return stats
}

/** Counts documents in the target and compares with the backup footer. Returns a list of differences. */
export async function compareCounts(db, footer) {
  const { roots, groups } = expectedCounts(footer)
  const diff = []
  for (const [id, n] of Object.entries(roots)) {
    const c = (await db.collection(id).count().get()).data().count
    if (c !== n) diff.push({ what: id, expected: n, found: c })
  }
  for (const [id, n] of Object.entries(groups)) {
    let c = (await db.collectionGroup(id).count().get()).data().count
    if (roots[id] !== undefined) c -= (await db.collection(id).count().get()).data().count
    if (c !== n) diff.push({ what: `*/${id}`, expected: n, found: c })
  }
  return diff
}
