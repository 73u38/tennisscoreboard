import { describe, expect, it } from 'vitest'
import { Readable } from 'node:stream'
import { buffer } from 'node:stream/consumers'
import { randomBytes } from 'node:crypto'
import { createDecryptStream, createEncryptStream, generateKeys, keyId, openPrivateKey, MAGIC } from '../scripts/backup/lib/crypto.js'

const PASS = 'correct horse battery staple'
const keys = generateKeys(PASS)
const other = generateKeys('another long passphrase')
const priv = openPrivateKey(keys.privateKey, PASS)

const encrypt = async (data, chunkSize = 1000) => buffer(Readable.from([data]).pipe(createEncryptStream(keys.publicKey, { chunkSize })))
const decrypt = async (data, key = priv) => {
  const out = Readable.from([data]).pipe(createDecryptStream(key))
  return buffer(out)
}

/** Splits an encrypted file into its parts so tests can damage it on purpose. */
function frames(file) {
  let i = MAGIC.length
  const h = file.readUInt32BE(i)
  i += 4 + h
  const head = file.subarray(0, i)
  const list = []
  while (i < file.length) {
    const n = file.readUInt32BE(i)
    list.push(file.subarray(i, i + 5 + n))
    i += 5 + n
  }
  return { head, list }
}

describe('backup encryption', () => {
  it('encrypts and decrypts many chunks (and an empty file)', async () => {
    const data = randomBytes(5555)
    const enc = await encrypt(data)
    expect(enc.includes(data.subarray(0, 32))).toBe(false)
    expect(frames(enc).list.length).toBe(6)
    expect(Buffer.compare(await decrypt(enc), data)).toBe(0)
    expect((await decrypt(await encrypt(Buffer.alloc(0)))).length).toBe(0)
  })

  it('decrypts when the file arrives in odd pieces', async () => {
    const data = randomBytes(4321)
    const enc = await encrypt(data, 777)
    const pieces = []
    for (let i = 0; i < enc.length; i += 13) pieces.push(enc.subarray(i, i + 13))
    const out = await buffer(Readable.from(pieces).pipe(createDecryptStream(priv)))
    expect(Buffer.compare(out, data)).toBe(0)
  })

  it('refuses a wrong passphrase and a key of another admin', async () => {
    expect(() => openPrivateKey(keys.privateKey, 'wrong passphrase!!')).toThrow(/passphrase/)
    const enc = await encrypt(Buffer.from('hello'))
    await expect(decrypt(enc, openPrivateKey(other.privateKey, 'another long passphrase'))).rejects.toThrow(/another key/)
    expect(keyId(keys.publicKey)).not.toBe(keyId(other.publicKey))
  })

  it('detects a changed byte', async () => {
    const enc = await encrypt(randomBytes(3000))
    const bad = Buffer.from(enc)
    bad[bad.length - 40] ^= 1
    await expect(decrypt(bad)).rejects.toThrow(/damaged|changed/)
  })

  it('detects swapped, removed and cut-off chunks', async () => {
    const enc = await encrypt(randomBytes(3500))
    const { head, list } = frames(enc)
    await expect(decrypt(Buffer.concat([head, list[1], list[0], ...list.slice(2)]))).rejects.toThrow(/damaged|changed/)
    await expect(decrypt(Buffer.concat([head, list[0], ...list.slice(2)]))).rejects.toThrow(/damaged|changed/)
    await expect(decrypt(Buffer.concat([head, ...list.slice(0, -1)]))).rejects.toThrow(/cut off/)
    await expect(decrypt(enc.subarray(0, enc.length - 7))).rejects.toThrow(/cut off/)
    await expect(decrypt(Buffer.concat([enc, list[0]]))).rejects.toThrow(/extra data|damaged/)
  })

  it('detects a changed header and a file that is not a backup', async () => {
    const enc = await encrypt(randomBytes(100))
    const bad = Buffer.from(enc)
    const i = bad.indexOf('"chunk":')
    bad[i + 9] = bad[i + 9] === 0x31 ? 0x32 : 0x31
    await expect(decrypt(bad)).rejects.toThrow()
    await expect(decrypt(Buffer.from('just some text, not a backup'))).rejects.toThrow(/Not a Viborix backup/)
    await expect(decrypt(Buffer.alloc(0))).rejects.toThrow(/empty|cut off/)
  })

  it('requires a long passphrase for new keys', () => {
    expect(() => generateKeys('short')).toThrow(/12/)
  })
})
