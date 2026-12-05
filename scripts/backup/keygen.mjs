#!/usr/bin/env node
// Creates the backup key pair once. Usage: npm run backup:keygen -- [--dir C:\Users\<you>\.viborix-backup]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { KEY_DIR, PRIVATE_KEY, PUBLIC_KEY, REPO_ROOT, ask, fail } from './lib/cli.js'
import { generateKeys, keyId } from './lib/crypto.js'
import { isInside } from './lib/guard.js'

async function main() {
  const { values: o } = parseArgs({ options: { dir: { type: 'string', default: KEY_DIR } } })
  const dir = resolve(o.dir)
  if (isInside(REPO_ROOT, dir)) throw new Error('Keep the keys outside the repository folder')
  if (existsSync(PRIVATE_KEY(dir)) || existsSync(PUBLIC_KEY(dir))) {
    throw new Error(`Keys already exist in ${dir}. They are never overwritten: older backups need the old private key.`)
  }
  let pass = process.env.VIBORIX_BACKUP_PASSPHRASE
  if (!pass) {
    pass = await ask('Passphrase baru (min. 12 karakter): ', { hidden: true })
    if ((await ask('Ulangi passphrase: ', { hidden: true })) !== pass) throw new Error('The two passphrases differ')
  }
  const { publicKey, privateKey } = generateKeys(pass)
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(PUBLIC_KEY(dir), publicKey, { mode: 0o644, flag: 'wx' })
  writeFileSync(PRIVATE_KEY(dir), privateKey, { mode: 0o600, flag: 'wx' })
  console.log(`Kunci dibuat (id ${keyId(publicKey)}):\n  publik  ${PUBLIC_KEY(dir)}\n  privat  ${PRIVATE_KEY(dir)}` +
    '\nSimpan salinan kunci privat + passphrase di password manager dan flashdisk offline. Tanpa keduanya backup tidak bisa dibuka.')
}

main().catch(fail)
