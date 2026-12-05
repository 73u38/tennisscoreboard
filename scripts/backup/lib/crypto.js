// Encryption of backup files with only node:crypto (no extra programs).
//
// A random AES-256 key per backup is wrapped with the admin's RSA-4096 public key (RSA-OAEP-SHA256), so the computer
// that makes backups needs no passphrase. The data is cut into chunks (1 MiB) and each chunk is sealed with AES-256-GCM.
// The nonce holds the chunk number and the authenticated data holds the file header, the chunk number and a "last chunk"
// flag, so a changed, swapped, removed or cut-off chunk is always detected.
//
// File layout: MAGIC | uint32 header length | header JSON | frames...
// Frame:       uint32 sealed length | uint8 flag (1 = last) | ciphertext + 16-byte GCM tag
import { createCipheriv, createDecipheriv, createHash, createPrivateKey, createPublicKey, generateKeyPairSync,
  privateDecrypt, publicEncrypt, randomBytes, constants } from 'node:crypto'
import { Transform } from 'node:stream'

export const MAGIC = Buffer.from('VIBORIX-BACKUP\n', 'utf8')
export const CHUNK = 1024 * 1024
const TAG = 16
const MAX_HEADER = 64 * 1024
const OAEP = { padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }

/** Creates the admin key pair; the private key is stored encrypted with the passphrase (PKCS#8, AES-256-CBC). */
export function generateKeys(passphrase) {
  if (typeof passphrase !== 'string' || passphrase.length < 12) throw new Error('The passphrase must have at least 12 characters')
  return generateKeyPairSync('rsa', {
    modulusLength: 4096,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase },
  })
}

/** Short id of a public key, written into every backup so the right private key can be found. */
export function keyId(publicKeyPem) {
  const der = createPublicKey(publicKeyPem).export({ type: 'spki', format: 'der' })
  return createHash('sha256').update(der).digest('hex').slice(0, 16)
}

/** Opens the private key; a wrong passphrase gives a clear error. */
export function openPrivateKey(privateKeyPem, passphrase) {
  try {
    return createPrivateKey({ key: privateKeyPem, passphrase })
  } catch {
    throw new Error('Cannot open the private key: wrong passphrase or not a Viborix backup key')
  }
}

function aad(headerHash, index, last) {
  const b = Buffer.alloc(5)
  b.writeUInt32BE(index, 0)
  b[4] = last ? 1 : 0
  return Buffer.concat([headerHash, b])
}

function nonce(prefix, index) {
  const b = Buffer.alloc(4)
  b.writeUInt32BE(index, 0)
  return Buffer.concat([prefix, b])
}

/** Stream that encrypts everything written to it for the given public key. */
export function createEncryptStream(publicKeyPem, { chunkSize = CHUNK } = {}) {
  const key = randomBytes(32)
  const prefix = randomBytes(8)
  const header = Buffer.from(JSON.stringify({
    v: 1, alg: 'AES-256-GCM+RSA-OAEP-SHA256', keyId: keyId(publicKeyPem), chunk: chunkSize,
    wrappedKey: publicEncrypt({ key: publicKeyPem, ...OAEP }, key).toString('base64'), nonce: prefix.toString('base64'),
  }))
  const len = Buffer.alloc(4)
  len.writeUInt32BE(header.length, 0)
  const headerHash = createHash('sha256').update(MAGIC).update(len).update(header).digest()
  let index = 0
  let pending = []
  let pendingLen = 0
  let started = false

  const seal = (plain, last) => {
    if (index >= 0xffffffff) throw new Error('Backup too large')
    const c = createCipheriv('aes-256-gcm', key, nonce(prefix, index), { authTagLength: TAG })
    c.setAAD(aad(headerHash, index, last))
    const body = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()])
    const head = Buffer.alloc(5)
    head.writeUInt32BE(body.length, 0)
    head[4] = last ? 1 : 0
    index++
    return Buffer.concat([head, body])
  }

  return new Transform({
    transform(data, _enc, cb) {
      try {
        if (!started) { this.push(Buffer.concat([MAGIC, len, header])); started = true }
        pending.push(data)
        pendingLen += data.length
        // keep at least one byte back, so the last chunk is always sealed in flush() with the "last" flag
        while (pendingLen > chunkSize) {
          const all = Buffer.concat(pending)
          this.push(seal(all.subarray(0, chunkSize), false))
          pending = [all.subarray(chunkSize)]
          pendingLen = pending[0].length
        }
        cb()
      } catch (e) { cb(e) }
    },
    flush(cb) {
      try {
        if (!started) this.push(Buffer.concat([MAGIC, len, header]))
        this.push(seal(Buffer.concat(pending), true))
        key.fill(0)
        cb()
      } catch (e) { cb(e) }
    },
  })
}

/** Reads only the header of an encrypted file (Buffer with at least its first bytes). */
export function readHeader(buf) {
  const m = Math.min(buf.length, MAGIC.length)
  if (!buf.subarray(0, m).equals(MAGIC.subarray(0, m))) throw new Error('Not a Viborix backup file')
  if (buf.length < MAGIC.length + 4) return null
  const n = buf.readUInt32BE(MAGIC.length)
  if (n > MAX_HEADER) throw new Error('Backup header is damaged')
  if (buf.length < MAGIC.length + 4 + n) return null
  const header = JSON.parse(buf.subarray(MAGIC.length + 4, MAGIC.length + 4 + n).toString('utf8'))
  if (header.v !== 1) throw new Error(`Unknown encryption format version ${header.v}`)
  return { header, size: MAGIC.length + 4 + n }
}

/** Stream that decrypts a backup file. Fails on a wrong key, any change to the file, or a cut-off file. */
export function createDecryptStream(privateKey) {
  let buf = Buffer.alloc(0)
  let state = null          // { key, prefix, headerHash, index, done }

  return new Transform({
    transform(data, _enc, cb) {
      try {
        buf = buf.length ? Buffer.concat([buf, data]) : data
        if (!state) {
          const h = readHeader(buf)
          if (!h) return cb()
          let key
          try {
            key = privateDecrypt({ key: privateKey, ...OAEP }, Buffer.from(h.header.wrappedKey, 'base64'))
          } catch {
            throw new Error('This backup was encrypted for another key')
          }
          state = { key, prefix: Buffer.from(h.header.nonce, 'base64'), index: 0, done: false,
            headerHash: createHash('sha256').update(buf.subarray(0, h.size)).digest(), max: h.header.chunk + TAG }
          buf = buf.subarray(h.size)
        }
        while (buf.length >= 5) {
          if (state.done) throw new Error('Backup file has extra data after its end')
          const n = buf.readUInt32BE(0)
          const last = buf[4]
          if (n < TAG || n > state.max || last > 1) throw new Error('Backup file is damaged')
          if (buf.length < 5 + n) break
          const body = buf.subarray(5, 5 + n)
          const d = createDecipheriv('aes-256-gcm', state.key, nonce(state.prefix, state.index), { authTagLength: TAG })
          d.setAAD(aad(state.headerHash, state.index, last === 1))
          d.setAuthTag(body.subarray(n - TAG))
          let plain
          try {
            plain = Buffer.concat([d.update(body.subarray(0, n - TAG)), d.final()])
          } catch {
            throw new Error(`Backup file is damaged or was changed (chunk ${state.index})`)
          }
          state.index++
          if (last === 1) state.done = true
          buf = buf.subarray(5 + n)
          if (plain.length) this.push(plain)
        }
        cb()
      } catch (e) { cb(e) }
    },
    flush(cb) {
      if (!state) return cb(new Error('Backup file is empty or cut off'))
      if (!state.done || buf.length) return cb(new Error('Backup file is cut off (the last part is missing)'))
      state.key.fill(0)
      cb()
    },
  })
}
