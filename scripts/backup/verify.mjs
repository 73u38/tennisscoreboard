#!/usr/bin/env node
// Checks a backup completely: checksum, decryption of every chunk, header, footer counts and sha256.
// Usage: npm run backup:verify -- <file.vbk> [--key path\to\backup-private.pem]
import { parseArgs } from 'node:util'
import { PRIVATE_KEY, fail, passphrase, readKey } from './lib/cli.js'
import { openPrivateKey } from './lib/crypto.js'
import { verifyFile } from './lib/verify.js'

async function main() {
  const { values: o, positionals } = parseArgs({ allowPositionals: true, options: { key: { type: 'string', default: PRIVATE_KEY() } } })
  if (positionals.length !== 1) throw new Error('Usage: npm run backup:verify -- <file.vbk>')
  const key = openPrivateKey(readKey(o.key, 'Private key'), await passphrase())
  const { header, footer, manifest } = await verifyFile(positionals[0], key)
  console.log(`\nBACKUP VALID\n  project   ${header.projectId}\n  dibuat    ${header.startedAt}\n  dokumen   ${footer.totalDocs}` +
    `\n  akun Auth ${footer.authUsers}\n  manifest  ${manifest ? 'cocok' : 'tidak ada (sha256 file tidak dicek)'}`)
  for (const [k, n] of Object.entries(footer.docs)) console.log(`    ${k.padEnd(26)} ${n}`)
}

main().catch((e) => { fail(e); console.error('BACKUP TIDAK VALID: jangan dipakai untuk restore.') })
