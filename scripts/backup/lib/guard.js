// Safety checks shared by the backup and restore commands.
import { readFileSync, realpathSync } from 'node:fs'
import { isAbsolute, relative, resolve } from 'node:path'

/** Production Firebase projects: restore never writes here. */
export const PRODUCTION = ['viborix-9a6c6']
/** Test projects restore may write to unless VIBORIX_RESTORE_ALLOWED says otherwise. */
export const DEFAULT_ALLOWED = ['viborix-restore-test']

export const isInside = (dir, file) => {
  const r = relative(resolve(dir), resolve(file))
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}

/**
 * Checks the service account file named by GOOGLE_APPLICATION_CREDENTIALS: it must exist, be a service account and
 * lie outside the repository (so it can never be committed). Returns { projectId, email } (never the key itself).
 */
export function checkCredential(repoRoot, env = process.env) {
  const file = env.GOOGLE_APPLICATION_CREDENTIALS
  if (!file) throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS to the path of the service account JSON (see docs/BACKUP_RESTORE.md)')
  let real
  try { real = realpathSync(file) } catch { throw new Error(`Service account file not found: ${file}`) }
  if (isInside(realpathSync(repoRoot), real)) {
    throw new Error('The service account file is inside the repository folder. Move it outside (e.g. C:\\viborix-secret\\) so it can never be committed.')
  }
  let j
  try { j = JSON.parse(readFileSync(real, 'utf8')) } catch { throw new Error('The service account file is not valid JSON') }
  if (j.type !== 'service_account' || !j.project_id || !j.client_email) throw new Error('The credential file is not a service account key')
  return { projectId: j.project_id, email: j.client_email }
}

export function allowedTargets(env = process.env) {
  const s = (env.VIBORIX_RESTORE_ALLOWED || '').split(',').map((x) => x.trim()).filter(Boolean)
  return s.length ? s : DEFAULT_ALLOWED
}

/**
 * Decides whether restore may write to `target`. Throws with the reason when not.
 * emulator: true when FIRESTORE_EMULATOR_HOST is set. credentialProject: project of the service account (online only).
 */
export function checkRestoreTarget({ target, emulator, credentialProject, allowed = DEFAULT_ALLOWED }) {
  if (!target) throw new Error('Name the target project with --target <project-id>')
  if (!/^[a-z0-9-]{4,40}$/.test(target)) throw new Error(`Not a valid project id: ${target}`)
  if (PRODUCTION.includes(target)) {
    throw new Error(`Refused: ${target} is the PRODUCTION project. This tool never restores to production; ` +
      'see "Restore darurat ke produksi" in docs/BACKUP_RESTORE.md.')
  }
  if (allowed.some((a) => PRODUCTION.includes(a))) throw new Error('Refused: VIBORIX_RESTORE_ALLOWED must not list the production project')
  if (emulator) {
    if (!target.startsWith('demo-') && !allowed.includes(target)) throw new Error(`Refused: emulator project must start with "demo-" (got ${target})`)
    return { mode: 'emulator' }
  }
  if (!allowed.includes(target)) {
    throw new Error(`Refused: ${target} is not a test project. Allowed: ${allowed.join(', ')} (VIBORIX_RESTORE_ALLOWED)`)
  }
  if (credentialProject && PRODUCTION.includes(credentialProject)) {
    throw new Error('Refused: the service account belongs to the PRODUCTION project. Use the restore-writer key of the test project.')
  }
  if (credentialProject && credentialProject !== target) {
    throw new Error(`Refused: the service account is for ${credentialProject}, not for ${target}`)
  }
  return { mode: 'online' }
}

/** Backup source must be a real project id; the emulator may only be used with demo-* ids. */
export function checkBackupSource({ project, emulator, credentialProject }) {
  if (!project || !/^[a-z0-9-]{4,40}$/.test(project)) throw new Error('Name the project with --project <project-id>')
  if (emulator && !project.startsWith('demo-')) throw new Error('With the emulator, use a demo-* project id')
  if (!emulator && credentialProject !== project) {
    throw new Error(`The service account is for ${credentialProject}, not for ${project}`)
  }
}
