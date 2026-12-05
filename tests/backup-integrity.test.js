import { afterAll, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { BackupWriter, readBackup } from '../scripts/backup/lib/format.js'
import { generateKeys, openPrivateKey } from '../scripts/backup/lib/crypto.js'
import { scanBackup, writeBackupFile } from '../scripts/backup/lib/files.js'
import { verifyFile } from '../scripts/backup/lib/verify.js'

const PASS = 'integrity test passphrase'
const keys = generateKeys(PASS)
const priv = openPrivateKey(keys.privateKey, PASS)
const dir = mkdtempSync(join(tmpdir(), 'vbk-'))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

/** A valid backup as plain text lines. */
async function plain() {
  let s = ''
  const w = new BackupWriter(async (x) => { s += x })
  await w.header({ projectId: 'demo-x', startedAt: '2026-12-05T00:00:00Z' })
  await w.doc('users/u1', { name: 'Ana' })
  await w.doc('users/u2', {})
  await w.doc('challenges/c1/lineups/a', { players: ['u1'] })
  await w.user({ uid: 'u1', email: 'ana@demo.test' })
  await w.footer()
  return s.trimEnd().split('\n')
}
const read = async (lines) => {
  const items = []
  const it = readBackup(Readable.from(lines.length ? [lines.join('\n') + '\n'] : []))
  for (;;) { const r = await it.next(); if (r.done) return { items, ...r.value }; items.push(r.value) }
}

describe('backup integrity', () => {
  it('reads a valid backup and its counts', async () => {
    const { items, footer } = await read(await plain())
    expect(items.map((x) => x.type)).toEqual(['header', 'doc', 'doc', 'doc', 'user'])
    expect(footer.docs).toEqual({ 'challenges/*/lineups': 1, users: 2 })
    expect(footer.totalDocs).toBe(3)
    expect(footer.authUsers).toBe(1)
  })

  it('refuses a missing footer, a missing line, an extra line and a changed line', async () => {
    const ok = await plain()
    await expect(read(ok.slice(0, -1))).rejects.toThrow(/footer is missing/)
    await expect(read([...ok.slice(0, 2), ...ok.slice(3)])).rejects.toThrow(/integrity/)
    await expect(read([...ok.slice(0, 2), ok[1], ...ok.slice(2)])).rejects.toThrow(/integrity/)
    await expect(read(ok.map((l) => l.replace('Ana', 'Bob')))).rejects.toThrow(/sha256/)
    await expect(read([...ok, ok[1]])).rejects.toThrow(/after its footer/)
  })

  it('refuses an unknown format version and a file without header', async () => {
    const ok = await plain()
    await expect(read([ok[0].replace('"version":1', '"version":99'), ...ok.slice(1)])).rejects.toThrow(/version 99/)
    await expect(read(ok.slice(1))).rejects.toThrow(/no header/)
    await expect(read([])).rejects.toThrow(/empty/)
  })

  it('writes an encrypted file that verifies, and refuses a changed file', async () => {
    const file = join(dir, 'good.vbk')
    const r = await writeBackupFile(file, keys.publicKey, async (w) => {
      await w.header({ projectId: 'demo-x' })
      for (let i = 0; i < 2000; i++) await w.doc(`matches/m${i}`, { i, json: 'x'.repeat(200) })
      return { footer: await w.footer() }
    })
    expect(r.bytes).toBeGreaterThan(100)
    writeFileSync(join(dir, 'good.manifest.json'), JSON.stringify({ sha256: r.sha256, totalDocs: 2000, authUsers: 0, projectId: 'demo-x' }))
    const v = await verifyFile(file, priv)
    expect(v.footer.totalDocs).toBe(2000)
    const bad = Buffer.from(readFileSync(file))
    bad[bad.length - 30] ^= 0xff
    writeFileSync(file, bad)
    await expect(verifyFile(file, priv)).rejects.toThrow(/manifest/)
    rmSync(join(dir, 'good.manifest.json'))
    await expect(scanBackup(file, priv)).rejects.toThrow(/damaged|changed/)
  })

  it('leaves no backup file behind when the export fails half way', async () => {
    const file = join(dir, 'broken.vbk')
    await expect(writeBackupFile(file, keys.publicKey, async (w) => {
      await w.header({ projectId: 'demo-x' })
      await w.doc('users/u1', { a: 1 })
      throw new Error('network gone')
    })).rejects.toThrow('network gone')
    await expect(writeBackupFile(file, keys.publicKey, async (w) => { await w.header({}) })).rejects.toThrow(/not finished/)
    expect(existsSync(file)).toBe(false)
    expect(readdirSync(dir).filter((f) => f.startsWith('broken'))).toEqual([])
  })
})
