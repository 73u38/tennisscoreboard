import { describe, expect, it } from 'vitest'
import { FieldValue, GeoPoint, Timestamp, getFirestore } from 'firebase-admin/firestore'
import { initializeApp } from 'firebase-admin/app'
import { decodeValue, encodeDoc, encodeValue, kindOf } from '../scripts/backup/lib/codec.js'

const db = getFirestore(initializeApp({ projectId: 'demo-codec' }, 'codec'))
const types = { Timestamp, GeoPoint, FieldValue, ref: (p) => db.doc(p) }
const roundTrip = (v) => decodeValue(JSON.parse(JSON.stringify(encodeValue(v))), types)

describe('backup codec', () => {
  it('keeps plain JSON values as they are', () => {
    const v = { s: 'Ana', n: 4.25, i: 7, b: true, z: null, list: [1, 'x', [2, 3]], map: { deep: { deeper: 'ok' } } }
    expect(encodeValue(v)).toEqual(v)
    expect(roundTrip(v)).toEqual(v)
  })

  it('round-trips Firestore types', () => {
    const v = {
      at: new Timestamp(1764900000, 123456789), where: new GeoPoint(-7.25, 112.75),
      raw: Buffer.from([0, 1, 2, 250, 255]), who: db.doc('users/u1'), nested: { arr: [new Timestamp(1, 2), { r: db.doc('teams/t/x/y') }] },
    }
    const out = roundTrip(v)
    expect(out.at).toBeInstanceOf(Timestamp)
    expect(out.at.isEqual(v.at)).toBe(true)
    expect(out.where.isEqual(v.where)).toBe(true)
    expect(Buffer.compare(out.raw, v.raw)).toBe(0)
    expect(out.who.path).toBe('users/u1')
    expect(out.nested.arr[0].nanoseconds).toBe(2)
    expect(out.nested.arr[1].r.path).toBe('teams/t/x/y')
  })

  it('round-trips special numbers', () => {
    const out = roundTrip({ a: NaN, b: Infinity, c: -Infinity, d: -0, e: 0 })
    expect(out.a).toBeNaN()
    expect(out.b).toBe(Infinity)
    expect(out.c).toBe(-Infinity)
    expect(Object.is(out.d, -0)).toBe(true)
    expect(Object.is(out.e, 0)).toBe(true)
  })

  it('handles empty documents, maps and arrays', () => {
    expect(encodeDoc(undefined)).toEqual({})
    expect(roundTrip({})).toEqual({})
    expect(roundTrip({ m: {}, a: [], s: '' })).toEqual({ m: {}, a: [], s: '' })
  })

  it('never confuses a user map with a "$type" key for a tagged value', () => {
    const v = { odd: { $type: 'ts', s: 1, n: 2 }, odd2: { $type: 'map', v: { x: 1 } } }
    expect(roundTrip(v)).toEqual(v)
  })

  it('refuses unknown classes and unknown tags', () => {
    class Weird {}
    expect(() => encodeValue({ w: new Weird() })).toThrow(/Weird/)
    expect(() => decodeValue({ $type: 'alien' }, types)).toThrow(/Unknown/)
  })

  it('names the collection kind of a path', () => {
    expect(kindOf('users/u1')).toBe('users')
    expect(kindOf('challenges/c1/lineups/a')).toBe('challenges/*/lineups')
    expect(() => kindOf('users')).toThrow()
    expect(() => kindOf('users//x/y')).toThrow()
  })
})
