// Security rules, run against the Firestore emulator: npm run test:rules
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

let env
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-viborix',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearFirestore())

const db = (uid) => (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore()
const profile = (name, start = 3, extra = {}) => ({ name, key: name.toLowerCase(), start, updatedAt: serverTimestamp(), ...extra })
const signUp = (uid, name, data = profile(name), owner = uid) => {
  const d = db(uid)
  const b = writeBatch(d)
  b.set(doc(d, 'users', owner), data)
  b.set(doc(d, 'names', data.key), { uid: owner })
  return b.commit()
}
const four = ['a', 'b', 'c', 'd']
const tour = (owner, extra = {}) => ({ owner, name: 'T', members: four, deleted: false, shared: false, updatedAt: serverTimestamp(), json: '{}', ...extra })
const match = (owner, extra = {}) => ({ owner, tournament: 't1', players: four, deleted: false, updatedAt: serverTimestamp(), json: '{}', ...extra })

describe('profiles', () => {
  it('a user can register; visitors see nothing', async () => {
    await assertSucceeds(signUp('a', 'Ann'))
    await assertSucceeds(getDoc(doc(db('b'), 'users', 'a')))
    await assertFails(getDoc(doc(db(null), 'users', 'a')))
    await assertFails(getDocs(collection(db(null), 'matches')))
  })
  it('names are unique and cannot be taken over', async () => {
    await assertSucceeds(signUp('a', 'Ann'))
    await assertFails(signUp('b', 'ANN'))
    await assertFails(setDoc(doc(db('b'), 'names', 'ann'), { uid: 'b' }))
    await assertFails(deleteDoc(doc(db('a'), 'names', 'ann')))
  })
  it('no profile for somebody else, without the name, with extra fields or an impossible level', async () => {
    await assertFails(signUp('b', 'Ann', profile('Ann'), 'a'))
    await assertFails(setDoc(doc(db('a'), 'users', 'a'), profile('Ann')))
    await assertFails(signUp('a', 'Ann', profile('Ann', 3, { email: 'x@y.z' })))
    await assertFails(signUp('a', 'Ann', profile('Ann', 8)))
    await assertFails(setDoc(doc(db('a'), 'names', 'free'), { uid: 'a' }))
  })
  it('the level cannot be changed later; deleting the account only removes the name', async () => {
    await signUp('a', 'Ann')
    const d = db('a')
    await assertFails(updateDoc(doc(d, 'users', 'a'), { start: 7, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(d, 'users', 'a'), { name: 'Other', key: 'other', updatedAt: serverTimestamp() }))
    const b = writeBatch(d)
    b.update(doc(d, 'users', 'a'), { name: 'Deleted player', key: '', deleted: true, updatedAt: serverTimestamp() })
    b.delete(doc(d, 'names', 'ann'))
    await assertSucceeds(b.commit())
    await assertSucceeds(signUp('b', 'Ann'))
  })
})

describe('tournaments and matches', () => {
  it('only the organiser changes a tournament', async () => {
    await assertSucceeds(setDoc(doc(db('a'), 'tournaments', 't1'), tour('a')))
    await assertSucceeds(getDoc(doc(db('b'), 'tournaments', 't1')))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('b')))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a')))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't2'), tour('a')))
    await assertFails(deleteDoc(doc(db('a'), 'tournaments', 't1')))
  })
  it('matches need a tournament of the same organiser and its players', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't1_0_0'), match('a')))
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't1_0_0'), match('a', { deleted: true })))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_1'), match('b')))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_0'), match('b')))
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_0_1'), match('a', { players: ['a', 'b', 'c', 'z'] })))
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_0_1'), match('a', { players: ['a', 'a', 'b', 'c'] })))
    await assertFails(setDoc(doc(db('a'), 'matches', 'other'), match('a')))
    await assertFails(setDoc(doc(db('a'), 'matches', 't9_0_0'), match('a', { tournament: 't9' })))
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_0_1'), match('a', { json: 'x'.repeat(6000) })))
    await assertFails(deleteDoc(doc(db('a'), 'matches', 't1_0_0')))
  })
  it('a shared tournament opens with the link only, read only, until it is unshared', async () => {
    const at = (uid) => doc(db(uid), 'tournaments', 't1')
    await setDoc(at('a'), tour('a'))
    await assertFails(getDoc(at(null)))
    await setDoc(at('a'), tour('a', { shared: true }))
    await assertSucceeds(getDoc(at(null)))
    await assertFails(getDocs(collection(db(null), 'tournaments')))
    await assertFails(setDoc(at(null), tour('a', { shared: true })))
    await setDoc(at('a'), tour('a', { shared: true, deleted: true }))
    await assertFails(getDoc(at(null)))
  })
  it('a shared match board: readable by link, changed only by its owner', async () => {
    const id = 'b1234567890abcdef'
    const board = (owner) => ({ owner, updatedAt: serverTimestamp(), json: '{}' })
    await assertSucceeds(setDoc(doc(db('a'), 'boards', id), board('a')))
    await assertSucceeds(getDoc(doc(db(null), 'boards', id)))
    await assertFails(setDoc(doc(db('b'), 'boards', id), board('b')))
    await assertFails(setDoc(doc(db(null), 'boards', id), board('a')))
    await assertFails(setDoc(doc(db('a'), 'boards', 'short'), board('a')))
    await assertFails(getDocs(collection(db('a'), 'boards')))
  })
  it('only an administrator can reset, and nobody can appoint himself', async () => {
    await signUp('a', 'Ann')
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await setDoc(doc(db('a'), 'matches', 't1_0_0'), match('a'))
    await assertFails(setDoc(doc(db('a'), 'admins', 'a'), { x: 1 }))
    await assertFails(setDoc(doc(db('a'), 'meta', 'app'), { epoch: 1 }))
    await assertFails(getDocs(collection(db('a'), 'names')))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
    const d = db('boss')
    await assertSucceeds(getDoc(doc(d, 'admins', 'boss')))
    await assertFails(getDoc(doc(db('a'), 'admins', 'boss')))
    await assertSucceeds(setDoc(doc(d, 'meta', 'app'), { epoch: 1 }))
    await assertSucceeds(getDocs(collection(d, 'boards')))
    for (const p of [['matches', 't1_0_0'], ['tournaments', 't1'], ['names', 'ann'], ['users', 'a']]) {
      await assertFails(deleteDoc(doc(db('b'), ...p)))
      await assertSucceeds(deleteDoc(doc(d, ...p)))
    }
  })
  it('anything else is closed', async () => {
    await assertFails(setDoc(doc(db('a'), 'other', 'x'), { a: 1 }))
  })
})
