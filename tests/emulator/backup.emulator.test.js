// End-to-end backup and restore against the emulators: npm run test:backup (JDK 21). Uses only demo-* projects.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore'
import { encodeValue } from '../../scripts/backup/lib/codec.js'
import { generateKeys, openPrivateKey } from '../../scripts/backup/lib/crypto.js'
import { writeBackupFile } from '../../scripts/backup/lib/files.js'
import { verifyFile } from '../../scripts/backup/lib/verify.js'
import { ReadBudget, estimate, exportAuth, exportFirestore } from '../../scripts/backup/lib/walk.js'
import { compareCounts, nonEmptyTargets, restoreBackup } from '../../scripts/backup/lib/restore.js'

const run = promisify(execFile)
const SRC = 'demo-viborix'
const PASS = 'emulator test passphrase'
const keys = generateKeys(PASS)
const priv = openPrivateKey(keys.privateKey, PASS)
const dir = mkdtempSync(join(tmpdir(), 'vbk-emu-'))
const USERS = 1050

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Run with npm run test:backup (emulators)')

const project = (id) => {
  const app = initializeApp({ projectId: id }, id)
  return { db: getFirestore(app), auth: getAuth(app) }
}
const src = project(SRC)

async function wipe(id) {
  const h = process.env.FIRESTORE_EMULATOR_HOST
  await fetch(`http://${h}/emulator/v1/projects/${id}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/emulator/v1/projects/${id}/accounts`, { method: 'DELETE' })
}

/** Every document of a database as { path: encoded data }, read with a simple full tree walk (independent of walk.js). */
async function dump(db) {
  const out = {}
  const walk = async (cols) => {
    for (const c of cols) {
      for (const ref of await c.listDocuments()) {
        const s = await ref.get()
        if (s.exists) out[ref.path] = encodeValue(s.data())
        await walk(await ref.listCollections())
      }
    }
  }
  await walk(await db.listCollections())
  return out
}

async function seed() {
  const { db, auth } = src
  let b = db.batch()
  for (let i = 0; i < USERS; i++) {
    b.set(db.doc(`users/u${String(i).padStart(4, '0')}`), { name: `Player ${i}`, key: `player ${i}`, start: 3.5, updatedAt: Timestamp.fromMillis(1764900000000 + i) })
    if (i % 400 === 399) { await b.commit(); b = db.batch() }
  }
  await b.commit()
  await db.doc('users/u0001/private/profile').set({ city: 'Surabaya', bio: 'private bio' })
  await db.doc('challenges/c1').set({ a: 't1', b: 't2', status: 'accepted', createdAt: Timestamp.fromMillis(1) })
  await db.doc('challenges/c1/lineups/a').set({ players: ['u0001', 'u0002'], locked: true })
  await db.doc('challenges/c1/lineups/b').set({ players: [], locked: false })
  await db.doc('challenges/c1/picks/u0001').set({ side: 'a' })
  await db.doc('challenges/ghost/lineups/a').set({ players: ['u0003'] })          // parent document does not exist
  await db.doc('teams/t1').set({ name: 'Team', members: ['u0001'] })
  await db.doc('teams/t1/history/h1').set({ season: 1 })                         // subcollections the app does not use
  await db.doc('teams/t1/history/h1/notes/n1').set({ deep: true })
  await db.doc('lost/x/unknown/y/deeper/z').set({ orphan: true })                // two missing parents, unknown ids
  await db.doc('config/empty').set({})
  await db.doc('venues/v1').set({
    name: 'Court', at: new Timestamp(1764900000, 987654321), geo: new GeoPoint(-7.29, 112.73), logo: Buffer.from([1, 2, 3]),
    ref: db.doc('cities/surabaya'), nan: NaN, inf: -Infinity, nested: { list: [{ x: null }, { y: [1, 2] }], empty: {} }, odd: { $type: 'ts' },
  })
  await auth.createUser({ uid: 'u0001', email: 'ana@demo.test', password: 'secret123', emailVerified: true, displayName: 'Ana' })
  await auth.createUser({ uid: 'u0002', email: 'budi@demo.test', disabled: true })
  await auth.createUser({ uid: 'u0003' })
}

async function backup(name, opts = {}) {
  const file = join(dir, `${name}.vbk`)
  const readTime = opts.readTime
  const go = (tx) => writeBackupFile(file, keys.publicKey, async (w) => {
    await w.header({ projectId: SRC, startedAt: new Date().toISOString() })
    await exportFirestore(src.db, w, { tx, pageSize: opts.pageSize || 100, knownGroups: ['private', 'lineups', 'picks'], budget: opts.budget, deepScan: opts.deepScan !== false })
    await exportAuth(src.auth, w)
    return { footer: await w.footer() }
  })
  const r = readTime ? await src.db.runTransaction((tx) => go(tx), { readOnly: true, readTime }) : await go(null)
  return { file, ...r }
}

let before
let full
beforeAll(async () => {
  for (const p of [SRC, 'demo-restore', 'demo-restore2']) await wipe(p)
  await seed()
  before = await dump(src.db)
  full = await backup('full')
})
afterAll(() => rmSync(dir, { recursive: true, force: true }))

describe('backup on the emulator', () => {
  it('exports every collection, subcollection, deep and orphan document, page by page', async () => {
    const f = full.footer
    expect(f.totalDocs).toBe(Object.keys(before).length)
    expect(f.docs.users).toBe(USERS)
    expect(f.docs['users/*/private']).toBe(1)
    expect(f.docs['challenges/*/lineups']).toBe(3)
    expect(f.docs['challenges/*/picks']).toBe(1)
    expect(f.docs['teams/*/history/*/notes']).toBe(1)
    expect(f.docs['lost/*/unknown/*/deeper']).toBe(1)
    expect(f.authUsers).toBe(3)
    const v = await verifyFile(full.file, priv)
    expect(v.footer.sha256).toBe(f.sha256)
  })

  it('without the deep scan, only data below missing parents with unknown subcollection ids is left out', async () => {
    const quick = await backup('quick', { deepScan: false })
    expect(quick.footer.totalDocs).toBe(full.footer.totalDocs - 1)
    expect(quick.footer.docs['lost/*/unknown/*/deeper']).toBeUndefined()
    expect(quick.footer.docs['challenges/*/lineups']).toBe(3)
  })

  it('estimates the reads before a backup', async () => {
    const e = await estimate(src.db, { knownGroups: ['private', 'lineups', 'picks'] })
    expect(e.counts.users).toBe(USERS)
    expect(e.counts['*/lineups']).toBe(3)
    expect(e.reads).toBeGreaterThan(2 * USERS)
  })

  it('reads one consistent snapshot: a write after the read time is not in the backup', async () => {
    const readTime = Timestamp.fromMillis(Date.now() - 1000)
    await new Promise((r) => setTimeout(r, 1500))
    await src.db.doc('users/zz-late').set({ name: 'Late' })
    try {
      const snap = await backup('snapshot', { readTime })
      expect(snap.footer.docs.users).toBe(USERS)
    } finally {
      await src.db.doc('users/zz-late').delete()
    }
  })

  it('stops and leaves no file when the read limit is reached', async () => {
    await expect(backup('limited', { budget: new ReadBudget(50) })).rejects.toThrow(/max-reads/)
    expect(readdirSync(dir).filter((f) => f.startsWith('limited'))).toEqual([])
  })
})

describe('restore on the emulator', () => {
  it('restores everything exactly into an empty test project', async () => {
    const t = project('demo-restore')
    expect(await nonEmptyTargets(t.db, t.auth, full.footer)).toEqual([])
    const s = await restoreBackup(t.db, t.auth, full.file, priv)
    expect(s.errors).toEqual([])
    expect(s.created).toBe(full.footer.totalDocs)
    expect(s.usersImported).toBe(3)
    expect(await dump(t.db)).toEqual(before)
    expect(await compareCounts(t.db, full.footer)).toEqual([])
    const ana = await t.auth.getUser('u0001')
    expect(ana.email).toBe('ana@demo.test')
    expect(ana.emailVerified).toBe(true)
    expect((await t.auth.getUser('u0002')).disabled).toBe(true)
  })

  it('never overwrites what is already in the target', async () => {
    const t = project('demo-restore')
    await t.db.doc('users/u0005').update({ name: 'Changed in target' })
    expect((await nonEmptyTargets(t.db, t.auth, full.footer)).length).toBeGreaterThan(0)
    const s = await restoreBackup(t.db, t.auth, full.file, priv)
    expect(s.created).toBe(0)
    expect(s.skipped).toBe(full.footer.totalDocs)
    expect(s.usersSkipped).toBe(3)
    expect((await t.db.doc('users/u0005').get()).data().name).toBe('Changed in target')
  })

  it('stops at the write limit and continues later (resume)', async () => {
    const t = project('demo-restore2')
    const a = await restoreBackup(t.db, t.auth, full.file, priv, { maxWrites: 100 })
    expect(a.stoppedAtLimit).toBe(true)
    expect(a.created).toBe(100)
    const b = await restoreBackup(t.db, t.auth, full.file, priv)
    expect(b.created).toBe(full.footer.totalDocs - 100)
    expect(b.skipped).toBe(100)
    expect(await dump(t.db)).toEqual(before)
  })

  it('writes nothing when the backup file is damaged', async () => {
    const { readFileSync, writeFileSync } = await import('node:fs')
    const bad = join(dir, 'bad.vbk')
    const buf = Buffer.from(readFileSync(full.file))
    buf[Math.floor(buf.length / 2)] ^= 0xff
    writeFileSync(bad, buf)
    await expect(verifyFile(bad, priv)).rejects.toThrow(/damaged|changed/)
  })
})

describe('command line', () => {
  const env = () => ({ ...process.env, VIBORIX_BACKUP_PASSPHRASE: PASS, VIBORIX_BACKUP_KEY_DIR: join(dir, 'keys') })
  const node = (args) => run(process.execPath, args, { env: env(), cwd: process.cwd() })

  it('keygen, backup, verify and restore with the real scripts', async () => {
    await node(['scripts/backup/keygen.mjs'])
    await expect(node(['scripts/backup/keygen.mjs'])).rejects.toThrow(/already exist/)
    const out = join(dir, 'cli')
    const b = await node(['scripts/backup/backup.mjs', '--project', SRC, '--out', out, '--page-size', '200'])
    expect(b.stdout).toMatch(/BACKUP BERHASIL/)
    const file = readdirSync(out).find((f) => f.endsWith('.vbk'))
    expect(readdirSync(out)).toContain(file.replace('.vbk', '.manifest.json'))
    const v = await node(['scripts/backup/verify.mjs', join(out, file)])
    expect(v.stdout).toMatch(/BACKUP VALID/)
    await wipe('demo-cli')
    const r = await node(['scripts/backup/restore.mjs', join(out, file), '--target', 'demo-cli', '--yes'])
    expect(r.stdout).toMatch(/RESTORE BERHASIL/)
  })

  it('refuses production, a dry run writes nothing, and a too small read limit stops the backup', async () => {
    const out = join(dir, 'cli')
    const file = readdirSync(out).find((f) => f.endsWith('.vbk'))
    await expect(node(['scripts/backup/restore.mjs', join(out, file), '--target', 'viborix-9a6c6', '--yes'])).rejects.toThrow(/PRODUCTION/)
    await expect(node(['scripts/backup/backup.mjs', '--project', 'viborix-9a6c6'])).rejects.toThrow(/demo-/)
    const d = await node(['scripts/backup/backup.mjs', '--project', SRC, '--out', join(dir, 'dry'), '--dry-run'])
    expect(d.stdout).toMatch(/Dry run/)
    await expect(node(['scripts/backup/backup.mjs', '--project', SRC, '--out', join(dir, 'small'), '--max-reads', '100'])).rejects.toThrow(/max-reads/)
  })
})
