// Reads every Firestore document, including nested subcollections, page by page and in a fixed order.
// Nothing here writes to the database.
//
// Order: every top-level collection (db.listCollections), then every subcollection id found under the documents
// (doc.listCollections) or given as a known id, read with a collection-group query. The collection-group query also
// finds documents whose parent document does not exist (an "empty parent"), which a plain tree walk would miss.
import { FieldPath } from 'firebase-admin/firestore'

/** Counts what is read, so a backup stops before it uses the project's free daily read quota. */
export class ReadBudget {
  constructor(maxReads = Infinity, deadline = Infinity) {
    this.maxReads = maxReads
    this.deadline = deadline
    this.reads = 0
  }

  add(n) {
    this.reads += Math.max(1, n)          // a query that finds nothing still costs one read
    if (this.reads > this.maxReads) {
      throw new Error(`Stopped: this backup would use more than ${this.maxReads} reads (limit --max-reads)`)
    }
    if (Date.now() > this.deadline) {
      throw new Error('Stopped: the backup took too long for one consistent snapshot (about 1 hour); run it again')
    }
  }
}

/** Runs queries either directly or inside a read-only transaction at a fixed read time. */
export const reader = (tx) => (q) => (tx ? tx.get(q) : q.get())

async function* pages(get, query, pageSize, budget) {
  let last = null
  for (;;) {
    const q = (last ? query.startAfter(last) : query).limit(pageSize)
    const snap = await get(q)
    budget.add(snap.size)
    if (snap.empty) return
    yield snap.docs
    if (snap.size < pageSize) return
    last = snap.docs[snap.docs.length - 1]
  }
}

/**
 * Exports the whole database to writer.doc(path, data).
 * opts: { tx, pageSize = 300, knownGroups = [], discover = true, deepScan = false, budget, onProgress }
 * deepScan also lists the ids of top-level documents (1 extra read per document) to find subcollections below a
 * parent document that does not exist and whose subcollection id is not known yet. The app never leaves such data
 * behind today, so it is optional (recommended once a month).
 * Returns { collections: [...top-level ids], groups: [...subcollection ids] }.
 */
export async function exportFirestore(db, writer, opts = {}) {
  const { tx = null, pageSize = 300, knownGroups = [], discover = true, deepScan = false, budget = new ReadBudget(),
    onProgress = () => {} } = opts
  const get = reader(tx)
  const groups = new Set(knownGroups)
  const seen = async (doc) => {
    if (!discover) return
    const subs = await doc.ref.listCollections()
    budget.add(1)
    for (const s of subs) groups.add(s.id)
  }

  const roots = (await db.listCollections()).map((c) => c.id).sort()
  budget.add(1)
  const missingParents = []
  for (const id of roots) {
    let n = 0
    const exported = deepScan ? new Set() : null
    for await (const docs of pages(get, db.collection(id).orderBy(FieldPath.documentId()), pageSize, budget)) {
      for (const d of docs) {
        await writer.doc(d.ref.path, d.data())
        await seen(d)
        if (exported) exported.add(d.id)
      }
      n += docs.length
      onProgress({ collection: id, docs: n })
    }
    if (deepScan) {
      const refs = await db.collection(id).listDocuments()
      budget.add(refs.length)
      for (const r of refs) if (!exported.has(r.id)) missingParents.push(r)
    }
  }
  // below a missing parent: learn every subcollection id (their documents are read by the group queries below)
  const scanMissing = async (ref) => {
    const subs = await ref.listCollections()
    budget.add(1)
    for (const s of subs) {
      groups.add(s.id)
      const refs = await s.listDocuments()
      budget.add(refs.length)
      for (const r of refs) await scanMissing(r)
    }
  }
  for (const r of missingParents) await scanMissing(r)

  const done = new Set()
  for (;;) {
    const id = [...groups].filter((g) => !done.has(g)).sort()[0]
    if (id === undefined) break
    done.add(id)
    let n = 0
    for await (const docs of pages(get, db.collectionGroup(id).orderBy(FieldPath.documentId()), pageSize, budget)) {
      for (const d of docs) {
        if (d.ref.path.split('/').length === 2) continue      // a top-level document: already exported above
        await writer.doc(d.ref.path, d.data())
        await seen(d)
        n++
      }
      onProgress({ group: id, docs: n })
    }
  }
  return { collections: roots, groups: [...done].sort(), missingParents: missingParents.length }
}

/**
 * Cheap count before the backup (count() costs 1 read per 1,000 documents): documents per top-level collection and
 * per known subcollection id, and the reads a backup is expected to use.
 */
export async function estimate(db, opts = {}) {
  const { tx = null, knownGroups = [], discover = true, pageSize = 300 } = opts
  const get = reader(tx)
  const counts = {}
  let countReads = 1
  const roots = (await db.listCollections()).map((c) => c.id).sort()
  for (const id of roots) {
    counts[id] = (await get(db.collection(id).count())).data().count
    countReads += Math.max(1, Math.ceil(counts[id] / 1000))
  }
  for (const id of knownGroups) {
    let c = (await get(db.collectionGroup(id).count())).data().count
    if (roots.includes(id)) c -= counts[id]
    counts[`*/${id}`] = c
    countReads += Math.max(1, Math.ceil(c / 1000))
  }
  const docs = Object.values(counts).reduce((a, b) => a + b, 0)
  const pagesCount = Object.values(counts).reduce((a, c) => a + Math.floor(c / pageSize) + 1, 0)
  return { counts, docs, countReads, reads: countReads + docs * (discover ? 2 : 1) + pagesCount + 1 }
}

/** Exports every Firebase Authentication account (free: not part of the Firestore quota). */
// Returns { users, passwords, hashes }: accounts, accounts with an e-mail/password sign-in, and how many of those came
// with their password hash (0 hashes for >0 passwords means the service account may not read hashes).
export async function exportAuth(auth, writer, { onProgress = () => {} } = {}) {
  let token
  const r = { users: 0, passwords: 0, hashes: 0 }
  do {
    const page = await auth.listUsers(1000, token)
    for (const u of page.users) {
      await writer.user(u.toJSON())
      if (u.providerData.some((p) => p.providerId === 'password')) r.passwords++
      if (u.passwordHash) r.hashes++
    }
    r.users += page.users.length
    onProgress({ auth: r.users })
    token = page.pageToken
  } while (token)
  return r
}
