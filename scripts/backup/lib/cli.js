// Small helpers for the command-line scripts (prompts, key files, Firebase Admin setup).
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

export const TOOL = { name: 'viborix-backup', version: '1.0.0' }
export const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url))
export const KEY_DIR = process.env.VIBORIX_BACKUP_KEY_DIR || join(homedir(), '.viborix-backup')
export const PUBLIC_KEY = (dir = KEY_DIR) => join(dir, 'backup-public.pem')
export const PRIVATE_KEY = (dir = KEY_DIR) => join(dir, 'backup-private.pem')
export const emulatorOn = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) return false
  if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('With the Firestore emulator, also set FIREBASE_AUTH_EMULATOR_HOST (e.g. 127.0.0.1:9099)')
  return true
}

export function readKey(file, what) {
  if (!existsSync(file)) throw new Error(`${what} not found: ${file} (create the keys once with: npm run backup:keygen)`)
  return readFileSync(file, 'utf8')
}

/** Asks a question on the terminal. hidden: the typed text is not shown (passphrases). */
export function ask(question, { hidden = false } = {}) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    if (hidden) {
      rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s) }
    }
    rl.question(question, (answer) => {
      rl.close()
      if (hidden) process.stdout.write('\n')
      resolve(answer)
    })
  })
}

/** Passphrase from VIBORIX_BACKUP_PASSPHRASE (tests, automation) or typed by the admin. */
export async function passphrase(prompt = 'Passphrase kunci backup: ') {
  if (process.env.VIBORIX_BACKUP_PASSPHRASE) return process.env.VIBORIX_BACKUP_PASSPHRASE
  return ask(prompt, { hidden: true })
}

/** Firebase Admin for one project: the emulator when FIRESTORE_EMULATOR_HOST is set, else the service account. */
export async function adminFor(projectId, name = projectId) {
  const { initializeApp, applicationDefault } = await import('firebase-admin/app')
  const { getFirestore } = await import('firebase-admin/firestore')
  const { getAuth } = await import('firebase-admin/auth')
  const app = initializeApp(emulatorOn() ? { projectId } : { projectId, credential: applicationDefault() }, name)
  const db = getFirestore(app)
  return { app, db, auth: getAuth(app) }
}

export const stamp = (d = new Date()) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z').replace('T', '-')

export function fail(e) {
  console.error(`\n${e && e.message ? e.message : e}`)
  process.exitCode = 1
}
