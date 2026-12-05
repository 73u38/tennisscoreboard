// Lossless JSON encoding of Firestore values for the backup file (format version 1).
// Plain JSON cannot hold Timestamps, GeoPoints, bytes, references or NaN/Infinity, so those become tagged objects
// {"$type": ...}. A map that itself has a "$type" key is wrapped as {"$type":"map","v":{...}} so it can never be
// mistaken for a tagged value.

/** Encodes one Firestore field value (as returned by the Admin SDK) into plain JSON. */
export function encodeValue(v) {
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v
  if (typeof v === 'number') {
    if (Number.isNaN(v)) return { $type: 'num', v: 'NaN' }
    if (v === Infinity) return { $type: 'num', v: 'Infinity' }
    if (v === -Infinity) return { $type: 'num', v: '-Infinity' }
    if (Object.is(v, -0)) return { $type: 'num', v: '-0' }
    return v
  }
  if (typeof v === 'bigint') return { $type: 'num', v: v.toString() }
  if (Array.isArray(v)) return v.map(encodeValue)
  if (v instanceof Uint8Array) return { $type: 'bytes', v: Buffer.from(v).toString('base64') }
  if (typeof v === 'object') {
    const kind = v.constructor && v.constructor.name
    if (kind === 'Timestamp' && typeof v.seconds === 'number' && typeof v.nanoseconds === 'number') {
      return { $type: 'ts', s: v.seconds, n: v.nanoseconds }
    }
    if (kind === 'GeoPoint' && typeof v.latitude === 'number') return { $type: 'geo', lat: v.latitude, lng: v.longitude }
    if (kind === 'DocumentReference' && typeof v.path === 'string') return { $type: 'ref', v: v.path }
    if (kind === 'VectorValue' && typeof v.toArray === 'function') return { $type: 'vector', v: v.toArray() }
    if (kind && kind !== 'Object') throw new Error(`Cannot back up a value of type ${kind}`)
    const out = {}
    for (const [k, x] of Object.entries(v)) out[k] = encodeValue(x)
    return Object.hasOwn(v, '$type') ? { $type: 'map', v: out } : out
  }
  throw new Error(`Cannot back up a value of type ${typeof v}`)
}

/** Encodes a whole document's data (a map). */
export const encodeDoc = (data) => encodeValue(data || {})

/**
 * Decodes a value written by encodeValue. `t` gives the Firestore classes of the target database:
 * { Timestamp, GeoPoint, FieldValue?, ref: (path) => DocumentReference }.
 */
export function decodeValue(v, t) {
  if (v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map((x) => decodeValue(x, t))
  if (Object.hasOwn(v, '$type')) {
    switch (v.$type) {
      case 'ts': return new t.Timestamp(v.s, v.n)
      case 'geo': return new t.GeoPoint(v.lat, v.lng)
      case 'bytes': return Buffer.from(v.v, 'base64')
      case 'ref': return t.ref(v.v)
      case 'num': return v.v === '-0' ? -0 : Number(v.v)
      case 'vector': return t.FieldValue.vector(v.v)
      case 'map': return decodeMap(v.v, t)
      default: throw new Error(`Unknown value type in backup: ${v.$type}`)
    }
  }
  return decodeMap(v, t)
}

function decodeMap(m, t) {
  const out = {}
  for (const [k, x] of Object.entries(m)) out[k] = decodeValue(x, t)
  return out
}

// Collection kind of a document path, ids replaced by a star: 'challenges/x/lineups/a' gives 'challenges/*/lineups'.
export function kindOf(path) {
  const parts = path.split('/')
  if (parts.length % 2 !== 0 || parts.some((p) => p === '')) throw new Error(`Not a document path: ${path}`)
  return parts.filter((_, i) => i % 2 === 0).join('/*/')
}
