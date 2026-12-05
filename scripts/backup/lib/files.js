// File plumbing: gzip + encryption around the JSON Lines writer/reader, written atomically.
import { createHash } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { open, rename, rm, stat } from 'node:fs/promises'
import { PassThrough } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createGunzip, createGzip } from 'node:zlib'
import { createDecryptStream, createEncryptStream } from './crypto.js'
import { BackupWriter, readBackup } from './format.js'

/**
 * Writes an encrypted backup to `file` (via `file.partial`). `produce(writer)` fills it; the file gets its final name
 * only after the footer was written and the data is on disk. Any error removes the partial file and is re-thrown.
 */
export async function writeBackupFile(file, publicKeyPem, produce) {
  const partial = `${file}.partial`
  const gzip = createGzip({ level: 6 })
  const enc = createEncryptStream(publicKeyPem)
  const out = createWriteStream(partial, { flags: 'wx', mode: 0o600 })
  const done = pipeline(gzip, enc, out)
  done.catch(() => {})
  const write = async (s) => {
    if (!gzip.write(s)) await new Promise((res, rej) => {
      const ok = () => { gzip.off('error', bad); res() }
      const bad = (e) => { gzip.off('drain', ok); rej(e) }
      gzip.once('drain', ok)
      gzip.once('error', bad)
    })
  }
  try {
    const writer = new BackupWriter(write)
    const result = await produce(writer)
    if (writer.state !== 'closed') throw new Error('Backup was not finished (no footer)')
    gzip.end()
    await done
    const fh = await open(partial, 'r+')
    try { await fh.sync() } finally { await fh.close() }
    await rename(partial, file)
    return { ...result, file, bytes: (await stat(file)).size, sha256: await sha256File(file) }
  } catch (e) {
    gzip.destroy(e)
    await done.catch(() => {})
    await rm(partial, { force: true })
    throw e
  }
}

export async function sha256File(file) {
  const h = createHash('sha256')
  await pipeline(createReadStream(file), h)
  return h.digest('hex')
}

/** Plain-text stream of a backup file; errors (wrong key, damage, cut-off file) end it with that error. */
export function openBackupStream(file, privateKey) {
  const out = new PassThrough()
  pipeline(createReadStream(file), createDecryptStream(privateKey), createGunzip(), out).catch((e) => out.destroy(e))
  return out
}

/** Reads a backup to its end and checks it; calls onItem for each document / account. Returns { header, footer }. */
export async function scanBackup(file, privateKey, onItem = async () => {}) {
  const stream = openBackupStream(file, privateKey)
  let streamError = null
  stream.on('error', (e) => { streamError = e })
  try {
    const it = readBackup(stream)
    for (;;) {
      const r = await it.next()
      if (streamError) throw streamError
      if (r.done) return r.value
      await onItem(r.value)
    }
  } catch (e) {
    throw streamError || e
  } finally {
    stream.destroy()
  }
}
