// Backup file content (before gzip + encryption): JSON Lines.
//   line 1   {"kind":"header","format":"viborix-backup","version":1,...}
//   then     {"p":"<document path>","d":{...encoded data}}   one line per Firestore document
//   then     {"a":{...Auth user record}}                     one line per Firebase Authentication account
//   last     {"kind":"footer","docs":{kind:count},"totalDocs":n,"authUsers":n,"sha256":"..."}
// sha256 covers every document and account line (with its "\n"), so a missing, extra or changed line is detected.
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { encodeDoc, kindOf } from './codec.js'

export const FORMAT = 'viborix-backup'
export const VERSION = 1

export class BackupWriter {
  constructor(write) {
    this.write = write            // async (string) => void
    this.hash = createHash('sha256')
    this.docs = {}
    this.totalDocs = 0
    this.authUsers = 0
    this.state = 'new'
  }

  async header(info) {
    if (this.state !== 'new') throw new Error('Header already written')
    this.state = 'body'
    await this.write(JSON.stringify({ kind: 'header', format: FORMAT, version: VERSION, ...info }) + '\n')
  }

  async doc(path, data) {
    if (this.state !== 'body') throw new Error('Write the header first')
    const k = kindOf(path)
    const line = JSON.stringify({ p: path, d: encodeDoc(data) }) + '\n'
    this.hash.update(line)
    this.docs[k] = (this.docs[k] || 0) + 1
    this.totalDocs++
    await this.write(line)
  }

  async user(record) {
    if (this.state !== 'body') throw new Error('Write the header first')
    const line = JSON.stringify({ a: record }) + '\n'
    this.hash.update(line)
    this.authUsers++
    await this.write(line)
  }

  async footer(extra = {}) {
    if (this.state !== 'body') throw new Error('Nothing to close')
    this.state = 'closed'
    const footer = { kind: 'footer', docs: sortKeys(this.docs), totalDocs: this.totalDocs, authUsers: this.authUsers,
      sha256: this.hash.digest('hex'), ...extra }
    await this.write(JSON.stringify(footer) + '\n')
    return footer
  }
}

const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)))

/**
 * Reads a decrypted, gunzipped backup stream line by line and checks it while reading.
 * Yields {type:'header', header}, {type:'doc', path, data}, {type:'user', record}; at the end it checks the footer
 * and returns { header, footer }. Any problem throws, also after the last item, so a caller must finish the loop
 * before it trusts the data.
 */
export async function* readBackup(stream) {
  const lines = createInterface({ input: stream, crlfDelay: Infinity })
  const hash = createHash('sha256')
  const docs = {}
  let totalDocs = 0
  let authUsers = 0
  let header = null
  let footer = null
  let n = 0
  for await (const line of lines) {
    n++
    if (footer) throw new Error(`Backup has data after its footer (line ${n})`)
    let x
    try { x = JSON.parse(line) } catch { throw new Error(`Backup line ${n} is not valid JSON`) }
    if (!header) {
      if (x.kind !== 'header' || x.format !== FORMAT) throw new Error('Backup has no header: not a Viborix backup')
      if (x.version !== VERSION) throw new Error(`Backup format version ${x.version} is not supported by this tool (expects ${VERSION})`)
      header = x
      yield { type: 'header', header }
    } else if (x.kind === 'footer') {
      footer = x
    } else if (typeof x.p === 'string') {
      hash.update(line + '\n')
      const k = kindOf(x.p)
      docs[k] = (docs[k] || 0) + 1
      totalDocs++
      yield { type: 'doc', path: x.p, data: x.d }
    } else if (x.a && typeof x.a.uid === 'string') {
      hash.update(line + '\n')
      authUsers++
      yield { type: 'user', record: x.a }
    } else {
      throw new Error(`Backup line ${n} is not recognised`)
    }
  }
  if (!header) throw new Error('Backup is empty')
  if (!footer) throw new Error('Backup is incomplete: the footer is missing (the backup did not finish)')
  const problems = []
  if (footer.totalDocs !== totalDocs) problems.push(`documents: footer says ${footer.totalDocs}, file has ${totalDocs}`)
  if (footer.authUsers !== authUsers) problems.push(`accounts: footer says ${footer.authUsers}, file has ${authUsers}`)
  for (const k of new Set([...Object.keys(footer.docs || {}), ...Object.keys(docs)])) {
    if ((footer.docs || {})[k] !== docs[k]) problems.push(`${k}: footer says ${(footer.docs || {})[k] || 0}, file has ${docs[k] || 0}`)
  }
  if (footer.sha256 !== hash.digest('hex')) problems.push('checksum (sha256) does not match')
  if (problems.length) throw new Error('Backup failed the integrity check:\n  ' + problems.join('\n  '))
  return { header, footer }
}
