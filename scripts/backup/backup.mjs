#!/usr/bin/env node
// Viborix Firestore + Auth backup (read only). Usage: npm run backup -- [--project viborix-9a6c6] [--dry-run]
// See docs/BACKUP_RESTORE.md. Exit code 0 only when the encrypted backup file is complete and checked.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { Timestamp } from 'firebase-admin/firestore'
import { REPO_ROOT, TOOL, PUBLIC_KEY, adminFor, emulatorOn, fail, readKey, stamp } from './lib/cli.js'
import { keyId } from './lib/crypto.js'
import { writeBackupFile } from './lib/files.js'
import { checkBackupSource, checkCredential, isInside } from './lib/guard.js'
import { ReadBudget, estimate, exportAuth, exportFirestore } from './lib/walk.js'
import { FORMAT, VERSION } from './lib/format.js'

const KNOWN_GROUPS = ['private', 'lineups', 'picks', 'players']   // subcollections the app uses today (others are found anyway)
const SNAPSHOT_MS = 55 * 60 * 1000

async function main() {
  const { values: o } = parseArgs({ options: {
    project: { type: 'string', default: 'viborix-9a6c6' },
    out: { type: 'string', default: join(REPO_ROOT, 'backups') },
    key: { type: 'string', default: PUBLIC_KEY() },
    'max-reads': { type: 'string', default: '15000' },
    'page-size': { type: 'string', default: '300' },
    'no-auth': { type: 'boolean', default: false },
    'no-snapshot': { type: 'boolean', default: false },
    'deep-scan': { type: 'boolean', default: false },
    'dry-run': { type: 'boolean', default: false },
  } })
  const emulator = emulatorOn()
  const cred = emulator ? null : checkCredential(REPO_ROOT)
  checkBackupSource({ project: o.project, emulator, credentialProject: cred && cred.projectId })
  const publicKey = readKey(o.key, 'Public key')
  const maxReads = Number(o['max-reads'])
  const pageSize = Number(o['page-size'])
  if (!(maxReads > 0) || !(pageSize >= 1 && pageSize <= 1000)) throw new Error('Bad --max-reads or --page-size')
  const outDir = resolve(o.out)
  if (isInside(REPO_ROOT, outDir) && !isInside(join(REPO_ROOT, 'backups'), outDir)) {
    throw new Error('Inside the repository, backups may only go to the backups/ folder (it is in .gitignore)')
  }

  console.log(`Viborix backup  project=${o.project}${emulator ? ' (EMULATOR)' : ''}  account=${cred ? cred.email : '-'}`)
  const { db, auth } = await adminFor(o.project)
  const started = new Date()
  const readTime = Timestamp.fromMillis(started.getTime() - 2000)
  const budget = new ReadBudget(maxReads, started.getTime() + SNAPSHOT_MS)

  const run = async (tx) => {
    const est = await estimate(db, { tx, knownGroups: KNOWN_GROUPS, pageSize })
    if (o['deep-scan']) est.reads += est.docs
    budget.add(est.countReads)
    console.log(`Dokumen: ~${est.docs}  perkiraan read: ~${est.reads} (batas ${maxReads})`)
    for (const [k, n] of Object.entries(est.counts)) console.log(`  ${k.padEnd(24)} ${n}`)
    if (est.reads > maxReads) throw new Error(`Stopped before reading: ~${est.reads} reads is above --max-reads ${maxReads}. ` +
      'Spark gives 50,000 reads/day for the app AND the backup together.')
    if (o['dry-run']) return null
    mkdirSync(outDir, { recursive: true })
    const file = join(outDir, `${o.project}_${stamp(started)}.vbk`)
    return writeBackupFile(file, publicKey, async (w) => {
      await w.header({ projectId: o.project, startedAt: started.toISOString(),
        readTime: o['no-snapshot'] ? null : { s: readTime.seconds, n: readTime.nanoseconds }, emulator, tool: TOOL, keyId: keyId(publicKey) })
      const walked = await exportFirestore(db, w, { tx, pageSize, knownGroups: KNOWN_GROUPS, budget, deepScan: o['deep-scan'],
        onProgress: (p) => process.stdout.write(`\r  ${p.collection || '*/' + p.group}: ${p.docs}        `) })
      process.stdout.write('\n')
      const users = o['no-auth'] ? null : await exportAuth(auth, w)
      const footer = await w.footer({ finishedAt: new Date().toISOString(), reads: budget.reads, auth: users,
        deepScan: o['deep-scan'], groups: walked.groups })
      return { footer, walked, users }
    })
  }

  const result = o['no-snapshot']
    ? await run(null)
    : await db.runTransaction((tx) => run(tx), { readOnly: true, readTime })
  if (!result) { console.log('\nDry run selesai: tidak ada file dibuat.'); return }

  const { footer } = result
  const manifest = { format: FORMAT, version: VERSION, projectId: o.project, file: result.file.split(/[\\/]/).pop(),
    createdAt: started.toISOString(), finishedAt: footer.finishedAt, snapshot: !o['no-snapshot'], bytes: result.bytes,
    sha256: result.sha256, keyId: keyId(publicKey), totalDocs: footer.totalDocs, authUsers: footer.authUsers,
    docs: footer.docs, reads: footer.reads, auth: footer.auth, deepScan: footer.deepScan, tool: TOOL }
  writeFileSync(result.file.replace(/\.vbk$/, '.manifest.json'), JSON.stringify(manifest, null, 2) + '\n')
  console.log(`\nBACKUP BERHASIL\n  file      ${result.file}\n  dokumen   ${footer.totalDocs}\n  akun Auth ${footer.authUsers}` +
    `\n  read      ${footer.reads}\n  sha256    ${result.sha256}\nLangkah berikut: npm run backup:verify -- "${result.file}"`)
  const a = footer.auth
  if (a && a.passwords > 0 && a.hashes === 0) {
    console.log('\nPERHATIAN: akun e-mail/sandi tercadang TANPA hash sandi (izin service account kurang).' +
      ' Restore tetap bisa, tetapi pengguna harus reset sandi. Lihat Troubleshooting di docs/BACKUP_RESTORE.md.')
  }
}

main().catch((e) => { fail(e); console.error('BACKUP GAGAL: tidak ada file backup yang dibuat.') })
