// Full check of a backup file (used by verify.mjs and restore.mjs).
import { existsSync, readFileSync } from 'node:fs'
import { scanBackup, sha256File } from './files.js'

/** Full check of a backup file. Returns { header, footer, manifest }; throws on any problem. */
export async function verifyFile(file, privateKey) {
  if (!existsSync(file)) throw new Error(`File not found: ${file}`)
  const mf = file.replace(/\.vbk$/, '.manifest.json')
  const manifest = existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : null
  if (manifest) {
    const sha = await sha256File(file)
    if (sha !== manifest.sha256) throw new Error('The file does not match its manifest (sha256 differs): it was changed or damaged')
  }
  const { header, footer } = await scanBackup(file, privateKey)
  if (manifest && (manifest.totalDocs !== footer.totalDocs || manifest.authUsers !== footer.authUsers || manifest.projectId !== header.projectId)) {
    throw new Error('The manifest and the backup content disagree')
  }
  return { header, footer, manifest }
}
