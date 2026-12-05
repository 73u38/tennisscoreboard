#!/usr/bin/env node
// Restores a backup into a TEST project or the emulator. Never into production. Never overwrites a document.
// Usage: npm run backup:restore -- <file.vbk> --target viborix-restore-test [--hash-config C:\viborix-secret\hash.json]
import { readFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { PRIVATE_KEY, REPO_ROOT, adminFor, ask, emulatorOn, fail, passphrase, readKey } from './lib/cli.js'
import { openPrivateKey } from './lib/crypto.js'
import { allowedTargets, checkCredential, checkRestoreTarget } from './lib/guard.js'
import { compareCounts, nonEmptyTargets, restoreBackup } from './lib/restore.js'
import { verifyFile } from './lib/verify.js'

/** Firebase Auth password hash parameters of the SOURCE project (Console > Authentication > Users > ⋮). */
export function loadHashConfig(file) {
  const j = JSON.parse(readFileSync(file, 'utf8'))
  const key = j.base64_signer_key || j.signerKey || j.key
  const sep = j.base64_salt_separator || j.saltSeparator
  if (!key || !sep || !j.rounds || !(j.mem_cost || j.memoryCost)) throw new Error('Hash config needs base64_signer_key, base64_salt_separator, rounds, mem_cost')
  return { algorithm: 'SCRYPT', key: Buffer.from(key, 'base64'), saltSeparator: Buffer.from(sep, 'base64'),
    rounds: Number(j.rounds), memoryCost: Number(j.mem_cost || j.memoryCost) }
}

async function main() {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: {
    target: { type: 'string' },
    key: { type: 'string', default: PRIVATE_KEY() },
    'hash-config': { type: 'string' },
    'max-writes': { type: 'string', default: '18000' },
    'allow-nonempty': { type: 'boolean', default: false },
    resume: { type: 'boolean', default: false },
    'skip-auth': { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
  } })
  if (positionals.length !== 1) throw new Error('Usage: npm run backup:restore -- <file.vbk> --target <test-project>')
  const file = positionals[0]
  const emulator = emulatorOn()
  const cred = emulator ? null : checkCredential(REPO_ROOT)
  checkRestoreTarget({ target: o.target, emulator, credentialProject: cred && cred.projectId, allowed: allowedTargets() })
  if (o.yes && !emulator) throw new Error('--yes only works with the emulator; for an online project type the project id')
  const maxWrites = Number(o['max-writes'])
  if (!(maxWrites > 0)) throw new Error('Bad --max-writes')
  const hash = o['hash-config'] ? loadHashConfig(o['hash-config']) : null

  const key = openPrivateKey(readKey(o.key, 'Private key'), await passphrase())
  console.log('1/4 Memeriksa backup (dekripsi + integritas)...')
  const { header, footer } = await verifyFile(file, key)

  const { db, auth } = await adminFor(o.target, `restore-${o.target}`)
  const busy = await nonEmptyTargets(db, o['skip-auth'] ? null : auth, footer)
  if (busy.length && !o['allow-nonempty'] && !o.resume) {
    throw new Error(`Target is not empty (${busy.join(', ')}). Use an empty test project, or --resume to continue an earlier restore.`)
  }
  console.log(`\n2/4 Ringkasan\n  backup     ${file}\n  dari       ${header.projectId} (${header.startedAt})` +
    `\n  ke         ${o.target}${emulator ? ' (EMULATOR)' : ''}\n  dokumen    ${footer.totalDocs} (batas tulis ${maxWrites})` +
    `\n  akun Auth  ${o['skip-auth'] ? 'dilewati' : footer.authUsers}${!o['skip-auth'] && !hash ? ' (tanpa hash sandi: akun e-mail harus reset sandi)' : ''}` +
    `\n  dokumen/akun yang sudah ada TIDAK ditimpa.`)
  if (!(emulator && o.yes)) {
    const typed = (await ask(`\nKetik ulang ID project tujuan untuk melanjutkan (${o.target}): `)).trim()
    if (typed !== o.target) throw new Error('Not confirmed: nothing was written')
  }

  console.log('\n3/4 Menulis...')
  const stats = await restoreBackup(db, auth, file, key, { maxWrites, skipAuth: o['skip-auth'], hash,
    onProgress: (s) => process.stdout.write(`\r  dibuat ${s.created}  dilewati ${s.skipped}        `) })
  process.stdout.write('\n')
  console.log(`  dokumen dibuat ${stats.created}, sudah ada ${stats.skipped}; akun diimpor ${stats.usersImported}, sudah ada ${stats.usersSkipped}`)
  if (stats.errors.length) {
    console.error(`  ${stats.errors.length} kesalahan:\n    ` + stats.errors.slice(0, 20).join('\n    '))
    throw new Error('Restore finished WITH ERRORS')
  }
  if (stats.stoppedAtLimit) {
    console.log(`\nBatas --max-writes ${maxWrites} tercapai. Lanjutkan besok (kuota tulis harian) dengan perintah yang sama + --resume.`)
    return
  }
  console.log('\n4/4 Mencocokkan jumlah dokumen di tujuan...')
  const diff = await compareCounts(db, footer)
  if (diff.length) {
    for (const d of diff) console.log(`  ${d.what}: backup ${d.expected}, tujuan ${d.found}`)
    if (!o['allow-nonempty']) throw new Error('Counts in the target differ from the backup')
  }
  console.log('\nRESTORE BERHASIL')
}

main().catch((e) => { fail(e); console.error('RESTORE GAGAL atau dibatalkan.') })
