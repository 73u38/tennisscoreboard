import { afterAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { allowedTargets, checkBackupSource, checkCredential, checkRestoreTarget } from '../scripts/backup/lib/guard.js'
import { ReadBudget } from '../scripts/backup/lib/walk.js'

const repo = resolve('.')
const outside = mkdtempSync(join(tmpdir(), 'cred-'))
afterAll(() => rmSync(outside, { recursive: true, force: true }))
const sa = (project) => JSON.stringify({ type: 'service_account', project_id: project, client_email: `backup-reader@${project}.iam.gserviceaccount.com`, private_key: 'x' })

describe('restore target guard', () => {
  const allowed = ['viborix-restore-test']
  it('never allows production', () => {
    expect(() => checkRestoreTarget({ target: 'viborix-9a6c6', emulator: false, credentialProject: 'viborix-9a6c6', allowed })).toThrow(/PRODUCTION/)
    expect(() => checkRestoreTarget({ target: 'viborix-9a6c6', emulator: true, allowed })).toThrow(/PRODUCTION/)
    expect(() => checkRestoreTarget({ target: 'viborix-restore-test', emulator: false, allowed: ['viborix-restore-test', 'viborix-9a6c6'] })).toThrow(/production/)
    expect(() => allowedTargets({ VIBORIX_RESTORE_ALLOWED: 'viborix-9a6c6' })).not.toThrow()
  })
  it('allows only listed test projects online, with their own service account', () => {
    expect(checkRestoreTarget({ target: 'viborix-restore-test', emulator: false, credentialProject: 'viborix-restore-test', allowed }).mode).toBe('online')
    expect(() => checkRestoreTarget({ target: 'some-other-project', emulator: false, credentialProject: 'some-other-project', allowed })).toThrow(/not a test project/)
    expect(() => checkRestoreTarget({ target: 'viborix-restore-test', emulator: false, credentialProject: 'viborix-9a6c6', allowed })).toThrow(/PRODUCTION/)
    expect(() => checkRestoreTarget({ target: 'viborix-restore-test', emulator: false, credentialProject: 'x-proj', allowed })).toThrow(/not for/)
    expect(() => checkRestoreTarget({ target: '', emulator: false, allowed })).toThrow(/--target/)
  })
  it('allows demo-* projects on the emulator', () => {
    expect(checkRestoreTarget({ target: 'demo-restore', emulator: true, allowed }).mode).toBe('emulator')
    expect(() => checkRestoreTarget({ target: 'my-project', emulator: true, allowed })).toThrow(/demo-/)
  })
  it('reads the allowed list from the environment', () => {
    expect(allowedTargets({})).toEqual(['viborix-restore-test'])
    expect(allowedTargets({ VIBORIX_RESTORE_ALLOWED: 'a-test, b-test' })).toEqual(['a-test', 'b-test'])
  })
})

describe('credential guard', () => {
  it('refuses a missing setting, a missing file and a file inside the repository', () => {
    expect(() => checkCredential(repo, {})).toThrow(/GOOGLE_APPLICATION_CREDENTIALS/)
    expect(() => checkCredential(repo, { GOOGLE_APPLICATION_CREDENTIALS: join(outside, 'nope.json') })).toThrow(/not found/)
    const inside = join(repo, 'backups-test-sa.json')
    writeFileSync(inside, sa('viborix-9a6c6'))
    try {
      expect(() => checkCredential(repo, { GOOGLE_APPLICATION_CREDENTIALS: inside })).toThrow(/inside the repository/)
    } finally { rmSync(inside) }
  })
  it('accepts a service account outside the repository and reports its project', () => {
    const f = join(outside, 'sa.json')
    writeFileSync(f, sa('viborix-9a6c6'))
    expect(checkCredential(repo, { GOOGLE_APPLICATION_CREDENTIALS: f })).toEqual({ projectId: 'viborix-9a6c6', email: 'backup-reader@viborix-9a6c6.iam.gserviceaccount.com' })
    writeFileSync(f, '{"type":"authorized_user"}')
    expect(() => checkCredential(repo, { GOOGLE_APPLICATION_CREDENTIALS: f })).toThrow(/not a service account/)
  })
  it('checks the backup source', () => {
    expect(() => checkBackupSource({ project: 'viborix-9a6c6', emulator: false, credentialProject: 'viborix-restore-test' })).toThrow(/not for/)
    expect(() => checkBackupSource({ project: 'viborix-9a6c6', emulator: true })).toThrow(/demo-/)
    expect(() => checkBackupSource({ project: 'viborix-9a6c6', emulator: false, credentialProject: 'viborix-9a6c6' })).not.toThrow()
  })
})

describe('read budget', () => {
  it('stops above the read limit and after the snapshot deadline', () => {
    const b = new ReadBudget(10)
    b.add(0)
    expect(b.reads).toBe(1)
    b.add(9)
    expect(() => b.add(1)).toThrow(/max-reads/)
    expect(() => new ReadBudget(100, Date.now() - 1).add(1)).toThrow(/too long/)
  })
})
