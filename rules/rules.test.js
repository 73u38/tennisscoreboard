// Security rules, run against the Firestore emulator: npm run test:rules
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, collection, deleteDoc, deleteField, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

let env
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-viborix',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 } })
})
afterAll(() => env.cleanup())
beforeEach(() => env.clearFirestore())

// a normal user: e-mail address confirmed (as with Google, or after the link in the confirmation e-mail)
const db = (uid, token = { email_verified: true, firebase: { sign_in_provider: 'password' } }) =>
  (uid ? env.authenticatedContext(uid, token) : env.unauthenticatedContext()).firestore()
const unconfirmed = (uid) => db(uid, { email_verified: false, firebase: { sign_in_provider: 'password' } })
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
const match = (owner, extra = {}) => ({ owner, tournament: 't1', players: four, deleted: false, updatedAt: serverTimestamp(), json: '{}', votes: {}, ...extra })

describe('confirmed e-mail', () => {
  it('an e-mail account that is not confirmed can neither read nor write', async () => {
    await signUp('b', 'Bob')
    const d = unconfirmed('a')
    const b = writeBatch(d)
    b.set(doc(d, 'users', 'a'), profile('Ann'))
    b.set(doc(d, 'names', 'ann'), { uid: 'a' })
    await assertFails(b.commit())
    await assertFails(getDoc(doc(d, 'users', 'b')))
    await assertFails(setDoc(doc(d, 'tournaments', 't1'), tour('a')))
  })
  it('a Google account counts as confirmed', async () => {
    await assertSucceeds(getDoc(doc(db('a', { firebase: { sign_in_provider: 'google.com' } }), 'users', 'b')))
  })
  it('other ways to log in never count, even when switched on in the console', async () => {
    for (const p of ['anonymous', 'phone', 'custom', 'facebook.com']) {
      await assertFails(getDoc(doc(db('a', { firebase: { sign_in_provider: p } }), 'users', 'b')))
      await assertFails(setDoc(doc(db('a', { firebase: { sign_in_provider: p } }), 'tournaments', 't1'), tour('a')))
    }
  })
})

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
  it('a starting level above 3.5 is only a wish, which an administrator approves or declines', async () => {
    await assertFails(signUp('a', 'Ann', profile('Ann', 4)))
    await assertFails(signUp('a', 'Ann', profile('Ann', 3, { startWish: 6 })))
    await assertFails(signUp('a', 'Ann', profile('Ann', 3.5, { startWish: 3.5 })))
    await assertFails(signUp('a', 'Ann', profile('Ann', 3.5, { startWish: 7.5 })))
    await assertSucceeds(signUp('d', 'Dan', profile('Dan', 3.5)))
    await assertSucceeds(signUp('a', 'Ann', profile('Ann', 3.5, { startWish: 6 })))
    await assertSucceeds(signUp('b', 'Bob', profile('Bob', 3.5, { startWish: 4 })))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'adm'), {}))
    const answer = (by, uid, extra) => updateDoc(doc(db(by), 'users', uid), { startWish: deleteField(), updatedAt: serverTimestamp(), ...extra })
    await assertFails(answer('a', 'a', { start: 6 }))
    await assertFails(answer('a', 'a', {}))
    await assertFails(answer('b', 'a', { start: 6 }))
    await assertFails(answer('adm', 'a', { start: 7 }))
    await assertFails(answer('adm', 'a', { start: 6, name: 'X' }))
    await assertFails(updateDoc(doc(db('adm'), 'users', 'a'), { start: 6, updatedAt: serverTimestamp() }))
    await assertFails(answer('adm', 'd', { start: 6 }))
    await assertSucceeds(answer('adm', 'a', { start: 6 }))
    await assertSucceeds(answer('adm', 'b', {}))
    await assertFails(answer('adm', 'a', { start: 3.5 }))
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
  it('a tournament id is never read as a pattern: nobody takes the match id of another tournament (S-8)', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    for (const tid of ['.*', 't.', '[a-z0-9]+', 't1|x']) {
      await setDoc(doc(db('x'), 'tournaments', tid), tour('x', { members: ['x', 'b', 'c', 'd'] }))
      await assertFails(setDoc(doc(db('x'), 'matches', 't1_0_0'), match('x', { tournament: tid, players: ['x', 'b', 'c', 'd'] })))
    }
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_0_0_1'), match('a')))
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_x_0'), match('a')))
    await assertFails(setDoc(doc(db('a'), 'matches', 't1_'), match('a')))
    // the owner still uploads, also when the tournament id itself holds an underscore
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't1_12_3'), match('a')))
    await setDoc(doc(db('a'), 'tournaments', 't_2'), tour('a'))
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't_2_0_1'), match('a', { tournament: 't_2' })))
  })
  it('visitors can read online tournaments but change nothing', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertSucceeds(getDoc(doc(db(null), 'tournaments', 't1')))
    await assertSucceeds(getDocs(query(collection(db(null), 'tournaments'), limit(50))))
    await assertFails(getDocs(query(collection(db(null), 'tournaments'), limit(500))))
    await assertFails(setDoc(doc(db(null), 'tournaments', 't1'), tour('a')))
    await assertFails(getDocs(query(collection(db(null), 'users'), limit(5))))
  })
  it('votes: every player only for himself, score and players cannot be changed with a vote', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    const at = (uid) => doc(db(uid), 'matches', 't1_0_0')
    await assertFails(setDoc(at('a'), match('a', { votes: { b: 'ok:x' } })))
    await assertSucceeds(setDoc(at('a'), match('a', { votes: { a: 'ok:x' } })))
    await assertSucceeds(updateDoc(at('b'), { 'votes.b': 'ok:x', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(at('c'), { 'votes.c': 'no:x', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(at('c'), { 'votes.c': 'ok:x', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { 'votes.d': 'ok:x', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('z'), { 'votes.z': 'ok:x', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { 'votes.b': 'ok:y', json: '{"x":1}', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { 'votes.b': 'ok:' + 'x'.repeat(900), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { votes: { b: 'ok:x' }, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('a'), { 'votes.d': 'ok:x', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(at('a'), match('a', { votes: {} })))
    await assertSucceeds(updateDoc(at('a'), { json: '{"x":1}', 'votes.a': 'ok:z', updatedAt: serverTimestamp() }))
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

describe('cancel a stuck tournament', () => {
  it('a Viborix administrator marks it deleted; nobody else who is not an organiser can', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), 'admins', 'boss'), {})
      await setDoc(doc(c.firestore(), 'tournaments', 't9'), { ...tour('a'), updatedAt: Timestamp.now() })
    })
    const gone = { owner: 'a', name: 'T', members: four, deleted: true, shared: false, updatedAt: serverTimestamp(), json: '{}' }
    await assertFails(setDoc(doc(db('z'), 'tournaments', 't9'), gone))
    await assertFails(setDoc(doc(db('boss'), 'tournaments', 't9'), { ...gone, deleted: false }))
    await assertFails(setDoc(doc(db('boss'), 'tournaments', 't9'), { ...gone, owner: 'boss' }))
    await assertSucceeds(setDoc(doc(db('boss'), 'tournaments', 't9'), gone))
  })
})

describe('app update', () => {
  it('everybody reads config/app; only an administrator announces a version', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
    const cfg = { latest: '2.24.0', notes: 'New', updatedAt: serverTimestamp() }
    await assertSucceeds(getDoc(doc(db(null), 'config', 'app')))
    await assertFails(setDoc(doc(db('a'), 'config', 'app'), cfg))
    await assertFails(setDoc(doc(db('boss'), 'config', 'app'), { ...cfg, latest: 'soon' }))
    await assertFails(setDoc(doc(db('boss'), 'config', 'other'), cfg))
    await assertSucceeds(setDoc(doc(db('boss'), 'config', 'app'), cfg))
  })
  it('everybody reads config/features; only an administrator turns known features off', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
    const f = { off: ['overlay', 'team'], updatedAt: serverTimestamp() }
    await assertSucceeds(getDoc(doc(db(null), 'config', 'features')))
    await assertFails(setDoc(doc(db('a'), 'config', 'features'), f))
    await assertFails(setDoc(doc(db('boss'), 'config', 'features'), { ...f, off: ['admin'] }))
    await assertFails(setDoc(doc(db('boss'), 'config', 'features'), { ...f, off: 'overlay' }))
    await assertFails(setDoc(doc(db('boss'), 'config', 'features'), { ...f, latest: '2.0.0' }))
    await assertSucceeds(setDoc(doc(db('boss'), 'config', 'features'), f))
    // trials (new design): only an administrator, only known keys
    await assertFails(setDoc(doc(db('a'), 'config', 'features'), { ...f, on: ['design'] }))
    await assertFails(setDoc(doc(db('boss'), 'config', 'features'), { ...f, on: ['other'] }))
    await assertFails(setDoc(doc(db('boss'), 'config', 'features'), { ...f, on: 'design' }))
    await assertSucceeds(setDoc(doc(db('boss'), 'config', 'features'), { ...f, on: ['design'] }))
    await assertSucceeds(setDoc(doc(db('boss'), 'config', 'features'), { ...f, on: [] }))
    await assertSucceeds(setDoc(doc(db('boss'), 'config', 'features'), { off: [], updatedAt: serverTimestamp() }))
  })
})

describe('banned accounts', () => {
  it('only an administrator bans; a banned account can no longer read or write, only see its own ban', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
    await signUp('b', 'Bob')
    const ban = (by) => ({ reason: 'cheating', by, createdAt: serverTimestamp() })
    await assertFails(setDoc(doc(db('a'), 'bans', 'b'), ban('a')))
    await assertFails(setDoc(doc(db('boss'), 'bans', 'boss'), ban('boss')))
    await assertSucceeds(setDoc(doc(db('a'), 'tournaments', 't1'), tour('a')))
    await assertSucceeds(setDoc(doc(db('boss'), 'bans', 'a'), ban('boss')))
    await assertSucceeds(getDoc(doc(db('a'), 'bans', 'a')))
    await assertFails(getDoc(doc(db('b'), 'bans', 'a')))
    await assertFails(getDoc(doc(db('a'), 'users', 'b')))
    await assertFails(setDoc(doc(db('a'), 'tournaments', 't2'), tour('a')))
    await assertFails(getDocs(collection(db('a'), 'bans')))
    await assertSucceeds(getDocs(collection(db('boss'), 'bans')))
    await assertSucceeds(deleteDoc(doc(db('boss'), 'bans', 'a')))
    await assertSucceeds(setDoc(doc(db('a'), 'tournaments', 't2'), tour('a')))
  })
})

describe('co-organisers', () => {
  const TOKEN = 'k'.repeat(24)
  const days = (n) => Timestamp.fromMillis(Date.now() + n * 86400000)
  const invite = (owner, extra = {}) => ({ tournament: 't1', owner, expires: days(7), ...extra })
  const ask = (uid, extra = {}) => setDoc(doc(db(uid), 'joins', `t1_${uid}`), { tournament: 't1', owner: 'a', uid, name: 'Bo', token: TOKEN, createdAt: serverTimestamp(), ...extra })
  const organiserDoc = (uid, extra = {}) => ({ tournament: 't1', owner: 'a', uid, name: 'Bo', token: 'approved', ...extra })
  // as the app does it: the co-organiser is added and the request removed in one write
  const approve = (uid, by = 'a', extra = {}) => {
    const d = db(by)
    const b = writeBatch(d)
    b.set(doc(d, 'organisers', `t1_${uid}`), organiserDoc(uid, extra))
    b.delete(doc(d, 'joins', `t1_${uid}`))
    return b.commit()
  }
  beforeEach(() => signUp('b', 'Bo'))
  it('only the owner makes an invitation link, valid for a week at most', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertFails(setDoc(doc(db('b'), 'invites', TOKEN), invite('b')))
    await assertFails(setDoc(doc(db('a'), 'invites', 'short'), invite('a')))
    await assertFails(setDoc(doc(db('a'), 'invites', TOKEN), invite('a', { expires: days(30) })))
    await assertSucceeds(setDoc(doc(db('a'), 'invites', TOKEN), invite('a')))
    await assertFails(getDocs(collection(db('b'), 'invites')))
    await assertFails(getDoc(doc(db(null), 'invites', TOKEN)))
  })
  it('the link alone gives no access: the user asks and the owner approves', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertFails(ask('b'))                                  // no invitation yet
    await setDoc(doc(db('a'), 'invites', TOKEN), invite('a'))
    await assertFails(approve('b'))                              // the owner cannot add somebody who did not ask
    await assertFails(setDoc(doc(db('b'), 'organisers', 't1_b'), organiserDoc('b', { token: TOKEN })))   // no way in with the link only
    await assertFails(ask('b', { name: 'Owner’s friend' }))      // only under the real profile name
    await assertFails(ask('b', { owner: 'b' }))
    await assertFails(setDoc(doc(unconfirmed('b'), 'joins', 't1_b'), { tournament: 't1', owner: 'a', uid: 'b', name: 'Bo', token: TOKEN, createdAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db(null), 'joins', 't1_b'), { tournament: 't1', owner: 'a', uid: 'b', name: 'Bo', token: TOKEN, createdAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('b'), 'joins', 't1_c'), { tournament: 't1', owner: 'a', uid: 'c', name: 'Bo', token: TOKEN, createdAt: serverTimestamp() }))
    await assertSucceeds(ask('b'))
    // still nothing to change, and nobody but the owner can approve
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Mine' })))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_0'), match('a')))
    await assertFails(approve('b', 'b'))
    await assertFails(approve('b', 'c'))
    await assertFails(approve('b', 'c', { owner: 'c' }))
    await assertFails(approve('b', 'a', { name: 'Other' }))
    // the owner and the person who asked see the request, others do not
    await assertSucceeds(getDocs(query(collection(db('a'), 'joins'), where('owner', '==', 'a'), where('tournament', '==', 't1'))))
    await assertSucceeds(getDocs(query(collection(db('b'), 'joins'), where('uid', '==', 'b'), where('tournament', '==', 't1'))))
    await assertFails(getDocs(collection(db('c'), 'joins')))
    await assertFails(getDoc(doc(db('c'), 'joins', 't1_b')))
    await assertFails(deleteDoc(doc(db('c'), 'joins', 't1_b')))
    await assertSucceeds(approve('b'))
    await assertSucceeds(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Ours' })))
  })
  it('a request can be declined or taken back; a co-organiser cannot approve others', async () => {
    await signUp('c', 'Cy')
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await setDoc(doc(db('a'), 'invites', TOKEN), invite('a'))
    await assertSucceeds(ask('b'))
    await assertSucceeds(deleteDoc(doc(db('a'), 'joins', 't1_b')))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Mine' })))
    await assertSucceeds(ask('b'))
    await assertSucceeds(deleteDoc(doc(db('b'), 'joins', 't1_b')))
    await assertSucceeds(ask('b'))
    await assertSucceeds(approve('b'))
    await assertSucceeds(ask('c', { name: 'Cy' }))
    await assertFails(approve('c', 'b', { name: 'Cy' }))
    await assertFails(approve('c', 'b', { name: 'Cy', owner: 'b' }))
  })
  it('an approved co-organiser can run the tournament and its matches', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await setDoc(doc(db('a'), 'invites', TOKEN), invite('a'))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Mine' })))
    await ask('b')
    await assertSucceeds(approve('b'))
    await assertSucceeds(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Ours' })))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('b')))   // the owner never changes
    await assertSucceeds(setDoc(doc(db('b'), 'matches', 't1_0_0'), match('a')))
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't1_0_0'), match('a', { deleted: true })))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_1'), match('b')))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_1'), match('a', { votes: { a: 'ok:x' } })))   // no votes for others
    // the owner sees his co-organisers and removes one
    await assertSucceeds(getDocs(query(collection(db('a'), 'organisers'), where('owner', '==', 'a'))))
    await assertSucceeds(getDocs(query(collection(db('b'), 'organisers'), where('uid', '==', 'b'))))
    await assertFails(getDocs(collection(db('c'), 'organisers')))
    await assertSucceeds(deleteDoc(doc(db('a'), 'organisers', 't1_b')))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Again' })))
  })
  it('a finished tournament is locked for co-organisers; only the owner opens it again', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await setDoc(doc(db('a'), 'invites', TOKEN), invite('a'))
    await ask('b')
    await approve('b')
    await assertSucceeds(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { finished: true })))   // a co-organiser may finish
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { finished: false })))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { finished: true, name: 'Changed' })))
    await assertFails(setDoc(doc(db('b'), 'matches', 't1_0_0'), match('a')))
    await assertFails(setDoc(doc(db('a'), 'tournaments', 't1'), tour('a', { finished: 'yes' })))
    await assertSucceeds(setDoc(doc(db('a'), 'matches', 't1_0_0'), match('a')))                 // the owner uploads what was played
    await assertSucceeds(setDoc(doc(db('a'), 'tournaments', 't1'), tour('a', { finished: false })))
    await assertSucceeds(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Open again' })))
  })
  it('an expired or withdrawn link does not work', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'invites', TOKEN), invite('a', { expires: days(-1) })))
    await assertFails(ask('b'))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'invites', TOKEN), invite('a')))
    await assertFails(deleteDoc(doc(db('b'), 'invites', TOKEN)))
    await assertSucceeds(deleteDoc(doc(db('a'), 'invites', TOKEN)))
    await assertFails(ask('b'))
  })
})

describe('casual play without an account', () => {
  const sha = (x) => createHash('sha256').update(x).digest('hex')
  const SECRET = 'ab'.repeat(16), KEY = sha(SECRET), TOKEN = 'cd'.repeat(16)
  const later = (h = 1) => Timestamp.fromMillis(Date.now() + h * 3600000)
  const play = (extra = {}) => ({ owner: 'o', name: 'Friday', venue: '', start: later(), max: 4, open: true, tournament: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const place = (nr, uid = null) => doc(db(uid), 'plays', 'p1', 'players', String(nr))
  const yes = (extra = {}) => ({ name: 'Ann', key: KEY, at: serverTimestamp(), ...extra })
  const change = (patch) => updateDoc(doc(db('o'), 'plays', 'p1'), { ...patch, updatedAt: serverTimestamp() })

  describe('invitation', () => {
    beforeEach(() => setDoc(doc(db('o'), 'plays', 'p1'), play()))
    it('only an account opens one, only its owner changes it, everybody with the link reads it', async () => {
      await assertFails(setDoc(doc(db(null), 'plays', 'p2'), play()))
      await assertFails(setDoc(doc(db('a'), 'plays', 'p2'), play()))
      await assertFails(setDoc(doc(db('o'), 'plays', 'p2'), play({ max: 65 })))
      await assertFails(setDoc(doc(db('o'), 'plays', 'p2'), play({ start: later(-1) })))
      await assertSucceeds(getDoc(doc(db(null), 'plays', 'p1')))
      await assertFails(getDocs(query(collection(db(null), 'plays'), limit(10))))
      await assertFails(getDocs(query(collection(db('a'), 'plays'), limit(10))))
      await assertSucceeds(getDocs(query(collection(db('o'), 'plays'), where('owner', '==', 'o'))))
      await assertFails(updateDoc(doc(db(null), 'plays', 'p1'), { open: false, updatedAt: serverTimestamp() }))
      await assertFails(updateDoc(doc(db('a'), 'plays', 'p1'), { open: false, updatedAt: serverTimestamp() }))
      await assertFails(change({ max: 64 }))
      await assertSucceeds(change({ open: false }))
      await assertFails(deleteDoc(doc(db(null), 'plays', 'p1')))
    })
    it('a visitor takes a free place with a name, never the place of somebody else or one that does not exist', async () => {
      await assertSucceeds(setDoc(place(0), yes()))
      await assertFails(setDoc(place(0), yes({ name: 'Bob' })))
      await assertFails(setDoc(place(0, 'a'), yes({ name: 'Bob' })))
      for (const nr of ['4', '64', '01', '-1', 'x', '100']) await assertFails(setDoc(place(nr), yes()))
      for (const bad of [{ name: '' }, { name: 'x'.repeat(31) }, { name: 5 }, { key: 'no' }, { at: later(-1) }, { uid: 'a' }]) await assertFails(setDoc(place(1), yes(bad)))
      await assertSucceeds(setDoc(place(3), yes({ key: '' })))
      await assertSucceeds(getDocs(query(collection(db(null), 'plays', 'p1', 'players'), limit(64))))
      await assertFails(getDocs(collection(db(null), 'plays', 'p1', 'players')))
      await assertFails(setDoc(doc(db(null), 'plays', 'nope', 'players', '0'), yes()))
    })
    it('only the secret of the phone, or the organiser, frees a place', async () => {
      await setDoc(place(0), yes())
      await assertFails(updateDoc(place(0), { name: '', at: serverTimestamp() }))
      await assertFails(setDoc(place(0), yes({ name: '', key: KEY })))
      await assertFails(setDoc(place(0), yes({ name: '', key: 'ef'.repeat(16) })))
      await assertFails(setDoc(place(0), yes({ name: 'Bob', key: SECRET })))
      await assertFails(deleteDoc(place(0)))
      await assertFails(deleteDoc(place(0, 'a')))
      await assertSucceeds(setDoc(place(0), yes({ name: '', key: SECRET })))
      await assertSucceeds(setDoc(place(0), yes({ name: 'Bob', key: '' })))
      await assertFails(setDoc(place(0), yes({ name: '', key: SECRET })))
      await assertSucceeds(deleteDoc(place(0, 'o')))
    })
    it('closed: only the organiser adds names; with a tournament the list is fixed', async () => {
      await setDoc(place(0), yes())
      await change({ open: false })
      await assertFails(setDoc(place(1), yes()))
      await assertSucceeds(setDoc(place(1, 'o'), yes({ key: '' })))
      await change({ open: true, tournament: 't1' })
      await assertFails(setDoc(place(2), yes()))
      await assertFails(setDoc(place(0), yes({ name: '', key: SECRET })))
    })
    it('after the start nobody says yes any more', async () => {
      await env.withSecurityRulesDisabled((x) => updateDoc(doc(x.firestore(), 'plays', 'p1'), { start: later(-1) }))
      await assertFails(setDoc(place(0), yes()))
    })
  })

  describe('organiser link', () => {
    const link = (uid = 'o', token = TOKEN, extra = {}, tid = 't1') => {
      const d = db(uid)
      const b = writeBatch(d)
      b.set(doc(d, 'helps', token), { tournament: tid, owner: uid, expires: later(24 * 7), at: serverTimestamp(), ...extra })
      b.set(doc(d, 'helpers', tid), { owner: uid, token })
      return b.commit()
    }
    const help = (patch = {}, { token = TOKEN, tid = 't1', uid = null, at = serverTimestamp() } = {}) => {
      const d = db(uid)
      const b = writeBatch(d)
      b.update(doc(d, 'tournaments', tid), { json: '{"x":1}', updatedAt: serverTimestamp(), ...patch })
      if (token) b.update(doc(d, 'helps', token), { at })
      return b.commit()
    }
    beforeEach(() => setDoc(doc(db('o'), 'tournaments', 't1'), tour('o', { members: [] })))
    it('only the owner makes one, never for a tournament with accounts, for at most 8 days', async () => {
      await assertFails(link('a'))
      await assertFails(link('o', TOKEN, { expires: later(24 * 9) }))
      await assertFails(link('o', 'short'))
      await setDoc(doc(db('o'), 'tournaments', 't2'), tour('o'))
      await assertFails(link('o', TOKEN, {}, 't2'))
      await assertSucceeds(link())
      await assertFails(getDoc(doc(db(null), 'helpers', 't1')))
      await assertFails(getDoc(doc(db('a'), 'helpers', 't1')))
      await assertSucceeds(getDoc(doc(db('o'), 'helpers', 't1')))
      await assertFails(getDocs(query(collection(db(null), 'helps'), limit(1))))
      await assertFails(getDocs(query(collection(db('a'), 'helpers'), limit(1))))
    })
    it('with the link anybody changes scores and settings, without it nobody does', async () => {
      await assertFails(help({}, { token: null }))
      await link()
      await assertFails(help({}, { token: null }))
      await assertFails(help({}, { token: null, uid: 'a' }))
      await assertFails(help({}, { token: 'ef'.repeat(16) }))
      await assertFails(help({}, { at: later(-1) }))
      await assertSucceeds(help())
      await assertSucceeds(help({ name: 'New' }, { uid: 'a' }))
      // the use of the link right before does not open it for the next one
      await assertFails(help({}, { token: null }))
    })
    it('a helper never deletes it, takes it over or adds accounts, and a finished one is locked', async () => {
      await link()
      for (const bad of [{ deleted: true }, { owner: 'a' }, { members: ['a'] }, { shared: true }, { extra: 1 }]) await assertFails(help(bad))
      await assertFails(deleteDoc(doc(db(null), 'tournaments', 't1')))
      await assertSucceeds(help({ finished: true }))
      await assertFails(help())
      await assertFails(help({ finished: false }))
    })
    it('the link of one tournament does not open another', async () => {
      await link()
      await setDoc(doc(db('o'), 'tournaments', 't3'), tour('o', { members: [] }))
      await assertFails(help({}, { tid: 't3' }))
      await setDoc(doc(db('a'), 'tournaments', 't4'), tour('a', { members: [] }))
      await setDoc(doc(db('a'), 'helpers', 't4'), { owner: 'a', token: TOKEN })
      await assertFails(help({}, { tid: 't4' }))
    })
    it('a stopped, replaced or old link does nothing; a visitor can not change the link itself', async () => {
      await link()
      await assertFails(updateDoc(doc(db(null), 'helps', TOKEN), { expires: later(24 * 8), at: serverTimestamp() }))
      await assertFails(deleteDoc(doc(db(null), 'helps', TOKEN)))
      await link('o', 'ef'.repeat(16))
      await assertFails(help())
      await assertSucceeds(help({}, { token: 'ef'.repeat(16) }))
      await env.withSecurityRulesDisabled((x) => updateDoc(doc(x.firestore(), 'helps', 'ef'.repeat(16)), { expires: later(-1) }))
      await assertFails(help({}, { token: 'ef'.repeat(16) }))
      const third = { token: '12'.repeat(16) }
      await link('o', third.token)
      await assertSucceeds(help({}, third))
      await deleteDoc(doc(db('o'), 'helpers', 't1'))
      await assertFails(help({}, third))
    })
  })
})

describe('tournament registration', () => {
  const later = () => Timestamp.fromMillis(Date.now() + 3600000)
  const signup = (extra = {}) => ({ owner: 'o', name: 'Cup', date: '2027-02-13', venue: '', address: '', closes: later(), open: true, deleted: false, tournament: '', fee: '', pay: '',
    calibrating: true, rated: true, waitlist: true, approve: false, cats: [{ name: 'A', max: 8, from: null, to: null }], setup: '{}', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const entry = (by, players, extra = {}) => ({ signup: 'r1', owner: 'o', title: 'Cup', cat: 0, players, status: 'invited', approved: false, paid: false, by, at: null,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const put = (uid, players, extra, id = `r1_0_${players[0]}`) => setDoc(doc(db(uid), 'entries', id), entry(uid, players, extra))
  const change = (uid, patch, id = 'r1_0_a') => updateDoc(doc(db(uid), 'entries', id), { by: uid, updatedAt: serverTimestamp(), ...patch })
  const yes = { status: 'in', at: serverTimestamp() }
  beforeEach(async () => {
    for (const u of ['o', 'a', 'b', 'c']) await signUp(u, `N${u}x`)
    await setDoc(doc(db('o'), 'signups', 'r1'), signup())
  })
  it('only the organiser opens and changes it; everybody with the link reads it', async () => {
    await assertSucceeds(getDoc(doc(db(null), 'signups', 'r1')))
    await assertFails(getDocs(query(collection(db(null), 'signups'), limit(10))))
    await assertSucceeds(getDocs(query(collection(db('a'), 'signups'), limit(10))))
    await assertFails(setDoc(doc(db('a'), 'signups', 'r2'), signup()))
    await assertFails(updateDoc(doc(db('a'), 'signups', 'r1'), { open: false, updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db('o'), 'signups', 'r1'), { open: false, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(db('o'), 'signups', 'r1'), { cats: [], updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(db('o'), 'signups', 'r1'), { owner: 'a', updatedAt: serverTimestamp() }))
  })
  it('a player registers himself with a partner, who has to say yes', async () => {
    await assertFails(put('a', ['b', 'a']))
    await assertFails(put('a', ['a', 'b'], yes))
    await assertFails(put('a', ['a', 'b'], { paid: true }))
    await assertFails(put('a', ['a', 'b'], { cat: 1 }, 'r1_1_a'))
    await assertFails(put('a', ['a', 'nobody']))
    await assertFails(put('a', ['a', 'b'], {}, 'r1_0_b'))
    await assertSucceeds(put('a', ['a', 'b']))
    await assertFails(getDoc(doc(db(null), 'entries', 'r1_0_a')))
    await assertFails(change('a', yes))
    await assertFails(change('c', yes))
    await assertFails(change('b', { status: 'in', at: Timestamp.fromMillis(1000) }))
    await assertFails(change('b', { ...yes, players: ['a', 'c'] }))
    await assertSucceeds(change('b', yes))
    await assertFails(put('a', ['a', 'c']))
  })
  it('a declined or cancelled pair can register again, a removed one only through the organiser', async () => {
    await put('a', ['a', 'b'])
    await assertSucceeds(change('b', { status: 'declined' }))
    await assertSucceeds(put('a', ['a', 'c']))
    await assertSucceeds(change('c', yes))
    await assertSucceeds(change('c', { status: 'cancelled' }))
    await assertSucceeds(put('a', ['a', 'b']))
    await assertSucceeds(change('o', { status: 'removed' }))
    await assertFails(put('a', ['a', 'b']))
    await assertSucceeds(put('o', ['a', 'b'], { ...yes, approved: true }))
  })
  it('only the organiser accepts, marks as paid and adds complete pairs', async () => {
    await put('a', ['a', 'b'])
    await change('b', yes)
    await assertFails(change('a', { paid: true }))
    await assertFails(change('b', { approved: true }))
    await assertSucceeds(change('o', { paid: true }))
    await assertSucceeds(change('o', { approved: true }))
    await assertFails(change('o', { status: 'cancelled' }))
    await assertFails(put('b', ['c', 'b'], { ...yes, approved: true }))
    await assertSucceeds(put('o', ['c', 'b'], { ...yes, approved: true }))
  })
  it('after closing nobody enters, accepts or leaves; the organiser still can', async () => {
    await put('a', ['a', 'b'])
    await put('c', ['c', 'b'])
    await change('b', yes)
    await env.withSecurityRulesDisabled((x) => updateDoc(doc(x.firestore(), 'signups', 'r1'), { closes: Timestamp.fromMillis(Date.now() - 1000) }))
    await assertFails(change('b', yes, 'r1_0_c'))
    await assertSucceeds(change('b', { status: 'declined' }, 'r1_0_c'))
    await assertFails(change('a', { status: 'cancelled' }))
    await assertFails(put('b', ['b', 'c']))
    await assertSucceeds(change('o', { status: 'removed' }))
  })
  it('no registration with somebody who blocked the player', async () => {
    await setDoc(doc(db('b'), 'blocks', 'b'), { list: ['a'], updatedAt: serverTimestamp() })
    await assertFails(put('a', ['a', 'b']))
  })
})

describe('Ranked Team', () => {
  const team = (owner, extra = {}) => ({ owner, name: 'Startomic', members: [owner], invites: ['b', 'c'], start: 3.1, n: 3, deleted: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  it('a captain creates a team with only himself as member and invites as many accounts as he likes (up to 100)', async () => {
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x1'), team('a')))
    const many = (k) => Array.from({ length: k }, (_, i) => `p${i}`)
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'big'), team('a', { invites: many(99) })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'big2'), team('a', { invites: many(101) })))
    await assertSucceeds(getDoc(doc(db('z'), 'teams', 'x1')))
    await assertFails(getDoc(doc(db(null), 'teams', 'x1')))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('b')))
    // nobody is put in a roster without saying yes
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { members: ['a', 'b', 'c'], invites: [] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { members: ['b'] })))
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x5'), team('a', { invites: [...'bcdefghijkl'] })))
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x4'), team('a', { invites: [...'bcdefghijk'] })))
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x3'), team('a', { invites: [] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { invites: ['b', 'b'] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { invites: ['a'] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { start: 9 })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { name: 'X' })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { extra: 1 })))
  })
  it('teams are flexible (2.47.0): no format needed; an old format may stay, change or go', async () => {
    const noFormat = team('a')
    delete noFormat.n
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x2'), noFormat))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x3'), team('a', { n: 1 })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x3'), team('a', { n: 11 })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x3'), team('a', { n: '3' })))
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x1'), team('a')))   // an older app still sends one
    const up = (uid, id, x) => updateDoc(doc(db(uid), 'teams', id), { ...x, updatedAt: serverTimestamp() })
    await assertSucceeds(up('a', 'x1', { name: 'Startomic 2' }))
    await assertSucceeds(up('a', 'x1', { n: 2 }))
    await assertFails(up('a', 'x1', { n: 12 }))
    await assertFails(up('b', 'x1', { name: 'Mine' }))
  })
  it('an invited player joins or declines by himself; the captain never adds a member', async () => {
    await setDoc(doc(db('a'), 'teams', 'x1'), team('a', { invites: ['b', 'c', 'd'] }))
    const at = (uid) => doc(db(uid), 'teams', 'x1')
    const up = (uid, x) => updateDoc(at(uid), { ...x, updatedAt: serverTimestamp() })
    await assertFails(up('a', { members: ['a', 'b'], invites: ['c', 'd'] }))
    await assertFails(up('z', { members: ['a', 'z'], invites: ['b', 'c', 'd'] }))
    await assertFails(up('b', { members: ['a', 'b', 'c'], invites: ['d'] }))
    await assertFails(up('b', { members: ['a', 'b'], invites: ['c', 'd'], name: 'Mine' }))
    await assertSucceeds(up('b', { members: ['a', 'b'], invites: ['c', 'd'] }))
    await assertSucceeds(up('c', { invites: ['d'] }))
    await assertFails(up('c', { members: ['a', 'b', 'c'], invites: ['d'] }))
    // the captain renames, invites again and removes members or invitations
    await assertSucceeds(up('a', { name: 'Startomic 2', invites: ['d', 'e'] }))
    await assertFails(up('a', { invites: ['b'] }))
    await assertSucceeds(up('a', { members: ['a'], invites: ['d', 'e'] }))
  })
  it('a player can only leave; the starting rating stays', async () => {
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'teams', 'x1'),
      { owner: 'a', name: 'Startomic', members: ['a', 'b', 'c'], start: 3.1, deleted: false, createdAt: Timestamp.now(), updatedAt: Timestamp.now() }))
    const at = (uid) => doc(db(uid), 'teams', 'x1')
    await assertFails(updateDoc(at('a'), { start: 5, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('a'), { owner: 'b', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { name: 'Mine', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { members: ['a', 'b', 'c', 'z'], updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { members: ['a', 'b'], updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('z'), { members: ['a', 'b'], updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(at('b'), { members: ['a', 'c'], updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(at('a'), { deleted: true, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(at('a')))
  })
})

describe('Startomic challenges', () => {
  // team x: captain a with b, c, s · team y: captain p with q, r, s (s plays in both teams)
  const seedTeams = () => env.withSecurityRulesDisabled(async (ctx) => {
    const d = ctx.firestore()
    const t = (owner, members) => ({ owner, name: owner === 'a' ? 'Xen' : 'Yaw', members, start: 3, deleted: false, createdAt: serverTimestamp(), updatedAt: serverTimestamp() })
    await setDoc(doc(d, 'teams', 'x'), t('a', ['a', 'b', 'c', 's']))
    await setDoc(doc(d, 'teams', 'y'), t('p', ['p', 'q', 'r', 's']))
    await setDoc(doc(d, 'bookings', 'bk'), { team: 'x', captain: 'a', format: 'duo', date: '2026-12-20', status: 'pending' })
    await setDoc(doc(d, 'bookings', 'bky'), { team: 'y', captain: 'p', format: 'duo', date: '2026-12-20', status: 'pending' })
  })
  const bookingStatus = (status) => env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'bookings', 'bk'), { status }))
  const ch = (extra = {}) => ({ a: 'x', b: 'y', names: ['Xen', 'Yaw'], n: 2, booking: 'bk', venue: 'Club', date: '2026-12-20', time: '19:00', status: 'sent', locks: [false, false],
    host: '', match: '', invite: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const at = (uid, ...p) => doc(db(uid), 'challenges', 'c1', ...p)
  const set = (uid, data) => updateDoc(at(uid), { ...data, updatedAt: serverTimestamp() })
  const pick = (uid, side) => setDoc(at(uid, 'picks', uid), { side, updatedAt: serverTimestamp() })
  const lineup = (uid, side, players, locked) => setDoc(at(uid, 'lineups', side), { players, locked, updatedAt: serverTimestamp() })
  beforeEach(seedTeams)

  it('only a captain challenges, with his own team and its own court booking', async () => {
    await assertFails(setDoc(at('b'), ch()))
    await assertFails(setDoc(at('a'), ch({ n: 3 })))
    await assertFails(setDoc(at('a'), ch({ booking: 'bky' })))
    await assertFails(setDoc(at('a'), ch({ date: '2026-12-21' })))
    await assertFails(setDoc(at('a'), ch({ b: 'x' })))
    await assertFails(setDoc(at('a'), ch({ time: '' })))
    await assertFails(setDoc(at('a'), ch({ status: 'accepted' })))
    await assertFails(setDoc(at('a'), ch({ match: 't1' })))
    await assertFails(setDoc(at('a'), ch({ locks: [true, false] })))
    await assertFails(setDoc(at('a'), ch({ names: ['Xen', 'Fake'] })))
    await assertFails(setDoc(at('a'), ch({ names: ['Other', 'Yaw'] })))
    await assertSucceeds(setDoc(at('a'), ch()))
    await assertSucceeds(getDoc(at('z')))
  })
  it('only the challenged captain answers; either captain cancels', async () => {
    await setDoc(at('a'), ch())
    await assertFails(set('a', { status: 'accepted' }))
    await assertFails(set('q', { status: 'accepted' }))
    await assertFails(set('p', { status: 'accepted', time: '20:00' }))
    await assertSucceeds(set('p', { status: 'accepted' }))
    await assertFails(set('p', { status: 'declined' }))
    await assertSucceeds(set('p', { status: 'cancelled' }))
  })
  it('teams of any old format meet each other: the format is the booking\'s (2.47.0)', async () => {
    const format = (id, n) => env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', id), { n }))
    await format('x', 3)
    await format('y', 6)
    await assertSucceeds(setDoc(at('a'), ch()))           // old Trio team challenges an old Six team on a Duo booking
    await assertSucceeds(set('p', { status: 'accepted' }))
  })
  describe('match posters (2.66.0)', () => {
    const PIC = 'data:image/webp;base64,AAAA'
    const save = (uid, { data = PIC, by = uid, link = true, poster = serverTimestamp(), extra = {} } = {}) => {
      const d = db(uid)
      const b = writeBatch(d)
      b.set(doc(d, 'posters', 'c1'), { data, by, updatedAt: serverTimestamp() })
      if (link) b.update(doc(d, 'challenges', 'c1'), { poster, updatedAt: serverTimestamp(), ...extra })
      return b.commit()
    }
    const drop = (uid) => {
      const d = db(uid)
      const b = writeBatch(d)
      b.delete(doc(d, 'posters', 'c1'))
      b.update(doc(d, 'challenges', 'c1'), { poster: deleteField(), updatedAt: serverTimestamp() })
      return b.commit()
    }
    beforeEach(async () => {
      await env.withSecurityRulesDisabled(async (ctx) => {
        const d = ctx.firestore()
        await setDoc(doc(d, 'admins', 'boss'), {})
        await setDoc(doc(d, 'venues', 'v1'), { admins: ['court'] })
        await setDoc(doc(d, 'venues', 'v2'), { admins: ['rival'] })
        await updateDoc(doc(d, 'bookings', 'bk'), { venue: 'v1' })
      })
      await setDoc(at('a'), ch())
      await set('p', { status: 'accepted' })
    })
    it('the admin of the venue and a Viborix administrator upload, replace and remove; players only look', async () => {
      await assertSucceeds(save('court'))
      await assertSucceeds(getDoc(doc(db('z'), 'posters', 'c1')))
      await assertFails(getDoc(doc(db(null), 'posters', 'c1')))
      await assertFails(getDocs(collection(db('z'), 'posters')))
      await assertSucceeds(save('boss'))
      for (const uid of ['a', 'p', 'z', 'rival']) { await assertFails(save(uid)); await assertFails(drop(uid)) }
      await assertSucceeds(drop('court'))
      await assertSucceeds(save('court'))
      await assertSucceeds(drop('boss'))
    })
    it('only a picture of a limited size, together with its time on the match and nothing else', async () => {
      await assertSucceeds(save('court', { data: `data:image/jpeg;base64,${'A'.repeat(399_900)}` }))
      await assertFails(save('court', { data: `data:image/jpeg;base64,${'A'.repeat(400_100)}` }))
      await assertFails(save('court', { data: 'data:image/svg+xml;base64,AAAA' }))
      await assertFails(save('court', { data: 'https://example.com/x.jpg' }))
      await assertFails(save('court', { by: 'boss' }))
      await assertFails(save('court', { link: false }))
      await assertFails(save('court', { poster: Timestamp.fromMillis(1) }))
      await assertFails(save('court', { extra: { status: 'cancelled' } }))
      await assertFails(set('court', { poster: serverTimestamp() }))
    })
    it('no poster before the opponent accepted; the match goes on normally with a poster', async () => {
      await save('court')
      await assertSucceeds(set('p', { status: 'cancelled' }))
      await assertFails(save('court'))
      await assertSucceeds(drop('court'))
      await assertFails(setDoc(at('a'), ch({ poster: serverTimestamp() })))
    })
  })
  it('a booking that was rejected cannot be used', async () => {
    await bookingStatus('rejected')
    await assertFails(setDoc(at('a'), ch()))
  })
  it('an open slot on the board is taken by another captain with his own team', async () => {
    await setDoc(at('a'), ch({ status: 'open', b: '', names: ['Xen', ''] }))
    await assertFails(set('q', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
    await assertFails(set('a', { status: 'accepted', b: 'x', names: ['Xen', 'Xen'] }))
    await assertFails(set('p', { status: 'accepted', b: 'y', names: ['Xen', 'Fake'] }))
    await assertSucceeds(set('p', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
  })
  const blocking = (uid, list) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'blocks', uid), { list, updatedAt: Timestamp.now() }))
  it('no challenge between captains when one blocked the other (either way)', async () => {
    await blocking('p', ['a'])
    await assertFails(setDoc(at('a'), ch()))
    await blocking('p', [])
    await blocking('a', ['p'])
    await assertFails(setDoc(at('a'), ch()))
    await blocking('a', ['z'])
    await assertSucceeds(setDoc(at('a'), ch()))
    // the block list itself stays private
    await assertFails(getDoc(doc(db('p'), 'blocks', 'a')))
  })
  it('a blocked captain cannot take an open slot (either way)', async () => {
    await setDoc(at('a'), ch({ status: 'open', b: '', names: ['Xen', ''] }))
    await blocking('a', ['p'])
    await assertFails(set('p', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
    await blocking('a', [])
    await blocking('p', ['a'])
    await assertFails(set('p', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
    await blocking('p', [])
    await assertSucceeds(set('p', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
  })
  it('lineups are sealed until both are locked, and every player says "I play" for one side only', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'challenges', 'c1'), ch({ status: 'accepted' })))
    await assertSucceeds(lineup('a', 'a', ['a', 's'], false))
    await assertFails(lineup('a', 'b', ['p', 'q'], false))
    await assertFails(lineup('a', 'a', ['a', 'p'], false))
    await assertFails(lineup('a', 'a', ['a', 'b', 'c'], false))
    // the other team cannot peek
    await assertSucceeds(getDoc(at('b', 'lineups', 'a')))
    await assertFails(getDoc(at('p', 'lineups', 'a')))
    await assertFails(getDoc(at('z', 'lineups', 'a')))
    // locking needs the players' own "I play"
    await assertFails(lineup('a', 'a', ['a', 's'], true))
    await assertFails(pick('a', 'b'))
    await assertFails(setDoc(at('s', 'picks', 'a'), { side: 'a', updatedAt: serverTimestamp() }))
    await assertSucceeds(pick('a', 'a'))
    await assertSucceeds(pick('s', 'a'))
    await assertFails(setDoc(at('s', 'picks', 's'), { side: 'b', updatedAt: serverTimestamp() }))
    await assertSucceeds(lineup('a', 'a', ['a', 's'], true))
    // the lock is shown to the other team on the challenge, only as it really is
    await assertFails(set('a', { locks: [false, true] }))
    await assertFails(set('p', { locks: [true, false] }))
    await assertSucceeds(set('a', { locks: [true, false] }))
    // a player in a locked lineup cannot step out; the other captain sees nothing of him
    await assertFails(deleteDoc(at('s', 'picks', 's')))
    await assertFails(getDoc(at('p', 'picks', 's')))
    await assertSucceeds(getDoc(at('a', 'picks', 's')))
    await assertSucceeds(getDoc(at('p', 'picks', 'q')))
    // no reveal before both are locked
    await assertFails(set('p', { status: 'revealed', host: 'p', match: 't1' }))
    await assertSucceeds(pick('p', 'b'))
    await assertSucceeds(pick('q', 'b'))
    await assertSucceeds(lineup('p', 'b', ['p', 'q'], true))
    // not before the venue confirmed the court
    await assertFails(set('p', { status: 'revealed', host: 'p', match: 't1' }))
    await bookingStatus('confirmed')
    await assertFails(set('q', { status: 'revealed', host: 'q', match: 't1' }))
    await assertFails(set('p', { status: 'revealed', host: 'a', match: 't1' }))
    await assertSucceeds(set('p', { status: 'revealed', host: 'p', match: 't1' }))
    await assertSucceeds(getDoc(at('a', 'lineups', 'b')))
    await assertFails(lineup('a', 'a', ['a', 'b'], false))
    // no invitation token is stored in the challenge any more (every player reads it)
    await assertFails(set('a', { invite: 'tok' }))
    await assertFails(set('p', { invite: 'tok' }))
  })
  describe('vice-captains (2.78.0)', () => {
    const vices = (id, list) => env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', id), { vices: list }))
    beforeEach(async () => { await vices('x', ['b']); await vices('y', ['q']) })
    it('a vice-captain does the whole match: challenge, answer, lineup, lock, reveal, scores', async () => {
      await assertFails(setDoc(at('c'), ch()))                       // a normal member still cannot
      await assertSucceeds(setDoc(at('b'), ch()))
      await assertFails(set('r', { status: 'accepted' }))
      await assertSucceeds(set('q', { status: 'accepted' }))
      await assertFails(lineup('c', 'a', ['b', 'c'], false))
      await assertFails(lineup('b', 'b', ['p', 'q'], false))
      await assertSucceeds(lineup('b', 'a', ['b', 'c'], false))      // the captain does not have to play
      await assertSucceeds(pick('b', 'a'))
      await assertSucceeds(pick('c', 'a'))
      await assertSucceeds(getDoc(at('b', 'picks', 'c')))
      await assertFails(getDoc(at('q', 'picks', 'c')))
      await assertSucceeds(lineup('b', 'a', ['b', 'c'], true))
      await assertFails(set('b', { locks: [true, true] }))
      await assertSucceeds(set('b', { locks: [true, false] }))
      await pick('q', 'b')
      await pick('r', 'b')
      await assertSucceeds(lineup('q', 'b', ['q', 'r'], true))
      await assertSucceeds(set('q', { locks: [true, true] }))
      await bookingStatus('confirmed')
      await assertFails(set('c', { status: 'revealed', host: 'c', match: 'tcc1' }))
      await assertSucceeds(set('b', { status: 'revealed', host: 'b', match: 'tcc1' }))
      await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'tournaments', 'tcc1'), { owner: 'b', name: 'T', members: [], deleted: false, shared: true, updatedAt: Timestamp.now(), json: '{}' }))
      const join = (uid) => setDoc(doc(db(uid), 'organisers', `tcc1_${uid}`), { tournament: 'tcc1', owner: 'b', uid, name: 'N', token: 'challenge:c1' })
      await assertSucceeds(join('q'))
      await assertSucceeds(join('a'))
      await assertFails(join('r'))
    })
    it('a vice-captain takes an open slot and cancels', async () => {
      await setDoc(at('b'), ch({ status: 'open', b: '', names: ['Xen', ''] }))
      await assertFails(set('r', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
      await assertSucceeds(set('q', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
      await assertFails(set('r', { status: 'cancelled' }))
      await assertSucceeds(set('b', { status: 'cancelled' }))
    })
    it('a block between captains also counts when a vice-captain acts, and so does his own', async () => {
      await blocking('p', ['a'])
      await assertFails(setDoc(at('b'), ch()))
      await blocking('p', ['b'])
      await assertFails(setDoc(at('b'), ch()))
      await blocking('p', [])
      await assertSucceeds(setDoc(at('b'), ch()))
    })
    it('the role ends when the captain takes it back or the player is no longer in the team', async () => {
      await vices('x', [])
      await assertFails(setDoc(at('b'), ch()))
      await vices('x', ['b', 'z'])                                   // z never was a member
      await assertFails(setDoc(at('z'), ch()))
      await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', 'x'), { members: ['a', 'c', 's'] }))
      await assertFails(setDoc(at('b'), ch()))
    })
    it('only the captain names vice-captains; a vice-captain does not change the team', async () => {
      const up = (uid, x) => updateDoc(doc(db(uid), 'teams', 'x'), { ...x, updatedAt: serverTimestamp() })
      await assertSucceeds(up('a', { vices: ['b', 'c'] }))
      await assertFails(up('b', { vices: ['b', 'c', 's'] }))
      await assertFails(up('s', { vices: ['b', 'c', 's'] }))
      await assertFails(up('b', { name: 'Mine' }))
      await assertFails(up('b', { invites: ['z'] }))
      await assertFails(up('b', { members: ['a', 'b', 's'] }))
      await assertFails(up('b', { deleted: true }))
      await assertFails(up('b', { members: ['a', 'c', 's'], vices: [] }))        // not the role of somebody else
      await assertSucceeds(up('b', { members: ['a', 'c', 's'], vices: ['c'] }))  // leaves and gives up his own
      await assertSucceeds(up('c', { members: ['a', 's'] }))                     // an older app leaves the entry behind
    })
  })
  it('the other captain joins the team match without an invitation; nobody else does', async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore()
      await setDoc(doc(d, 'tournaments', 'tcc1'), { owner: 'p', name: 'Xen vs Yaw', members: [], deleted: false, shared: true, updatedAt: Timestamp.now(), json: '{}' })
      await setDoc(doc(d, 'challenges', 'c1'), ch({ status: 'revealed', host: 'p', match: 'tcc1', updatedAt: Timestamp.now() }))
    })
    const join = (uid, extra = {}) => setDoc(doc(db(uid), 'organisers', `tcc1_${uid}`), { tournament: 'tcc1', owner: 'p', uid, name: 'N', token: 'challenge:c1', ...extra })
    await assertFails(join('z'))                                    // not a captain of the two teams
    await assertFails(join('b'))                                    // a member, not the captain
    await assertFails(join('a', { tournament: 'other' }))
    await assertFails(join('a', { token: 'challenge:c2' }))
    await assertSucceeds(join('a'))
    await assertSucceeds(setDoc(doc(db('a'), 'tournaments', 'tcc1'), { owner: 'p', name: 'Xen vs Yaw', members: [], deleted: false, shared: true, updatedAt: serverTimestamp(), json: '{"x":1}' }))
  })
  it('the venue admin joins the team matches booked at his own venue to enter the scores; other venues do not', async () => {
    const T = { owner: 'p', name: 'Xen vs Yaw', members: ['a', 's', 'p', 'q'], deleted: false, shared: true, json: '{}' }
    const seed = (extra = {}, book = {}) => env.withSecurityRulesDisabled(async (ctx) => {
      const d = ctx.firestore()
      await setDoc(doc(d, 'venues', 'v1'), { name: 'Padel Club', admins: ['adm'] })
      await setDoc(doc(d, 'venues', 'v2'), { name: 'Other Club', admins: ['adm2'] })
      await setDoc(doc(d, 'tournaments', 'tcc1'), { ...T, updatedAt: Timestamp.now() })
      await updateDoc(doc(d, 'bookings', 'bk'), { venue: 'v1', status: 'confirmed', ...book })
      await setDoc(doc(d, 'challenges', 'c1'), ch({ status: 'revealed', host: 'p', match: 'tcc1', updatedAt: Timestamp.now(), ...extra }))
    })
    const join = (uid, extra = {}) => setDoc(doc(db(uid), 'organisers', `tcc1_${uid}`), { tournament: 'tcc1', owner: 'p', uid, name: 'N', token: 'venue:c1', ...extra })
    await seed({ status: 'accepted', host: '', match: '' })
    await assertFails(join('adm'))                                  // lineups still sealed
    await seed({}, { status: 'pending' })
    await assertFails(join('adm'))                                  // court not confirmed
    await seed({}, { status: 'cancelled' })
    await assertFails(join('adm'))
    await seed({ host: 'q' })
    await assertFails(join('adm'))                                  // the challenge points at somebody else's tournament
    await seed()
    await assertFails(join('adm2'))                                 // admin of another venue
    await assertFails(join('z'))
    await assertFails(join('a'))                                    // a captain is no venue admin
    await assertFails(join('adm', { token: 'venue:c2' }))
    await assertFails(join('adm', { token: 'challenge:c1' }))
    await assertFails(updateDoc(doc(db('adm'), 'tournaments', 'tcc1'), { json: '{"x":1}', updatedAt: serverTimestamp() }))
    await assertSucceeds(join('adm'))
    await assertSucceeds(updateDoc(doc(db('adm'), 'tournaments', 'tcc1'), { json: '{"x":1}', updatedAt: serverTimestamp() }))
    // he enters the score, but never confirms it for a player
    const m = { owner: 'p', tournament: 'tcc1', players: ['a', 's', 'p', 'q'], deleted: false, updatedAt: serverTimestamp(), json: '{}' }
    await assertFails(setDoc(doc(db('adm'), 'matches', 'tcc1_0_0'), { ...m, votes: { a: 'ok:6-3' } }))
    await assertSucceeds(setDoc(doc(db('adm'), 'matches', 'tcc1_0_0'), { ...m, votes: {} }))
    await assertFails(updateDoc(doc(db('adm'), 'matches', 'tcc1_0_0'), { 'votes.a': 'ok:6-3', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db('a'), 'matches', 'tcc1_0_0'), { 'votes.a': 'ok:6-3', updatedAt: serverTimestamp() }))
    // also after he marked the booking as played
    await env.withSecurityRulesDisabled((ctx) => deleteDoc(doc(ctx.firestore(), 'organisers', 'tcc1_adm')))
    await seed({}, { status: 'done' })
    await assertSucceeds(join('adm'))
  })
  it('the host clears an invitation token an older app stored in the challenge', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'challenges', 'c1'),
      ch({ status: 'revealed', host: 'p', match: 'tcc1', invite: 'k'.repeat(32), updatedAt: Timestamp.now() })))
    await assertFails(set('a', { invite: '' }))
    await assertFails(set('p', { invite: 'x'.repeat(32) }))
    await assertSucceeds(set('p', { invite: '' }))
  })
})

describe('partner courts (Startomic)', () => {
  const H = 3600000
  const VENUE = { name: 'Padel Club', city: 'Surabaya', address: '', maps: '', whatsapp: '0812', courts: 3, open: 7, close: 23, tz: 7,
    formats: ['duo', 'trio', 'quatro', 'sextet'], priceNote: '', admins: ['adm'], active: true }
  // a date a few days ahead, 18:00 at the venue (UTC+7)
  const date = new Date(Date.now() + 5 * 24 * H).toISOString().slice(0, 10)
  const start = Date.parse(`${date}T00:00:00Z`) + (18 - 7) * H
  const pad = (n) => String(n).padStart(2, '0')
  const booking = (extra = {}) => ({ venue: 'v1', format: 'quatro', date, month: date.slice(0, 7), hour: 18, hours: 2, courts: [1, 2],
    start: Timestamp.fromMillis(start), team: 'tA', captain: 'a', opponent: '', status: 'pending', expiresAt: Timestamp.fromMillis(Date.now() + 12 * H),
    reason: '', decidedBy: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const locks = (b) => b.courts.flatMap((court) => Array.from({ length: b.hours }, (_, i) => ({ venue: b.venue, date: b.date, hour: b.hour + i, court })))
  const book = (uid, id, extra = {}, only = null) => {
    const d = db(uid)
    const b = booking({ captain: uid, ...extra })
    const w = writeBatch(d)
    w.set(doc(d, 'bookings', id), b)
    for (const s of only || locks(b)) w.set(doc(d, 'slots', `${s.venue}_${s.date}_${pad(s.hour)}_${s.court}`), { ...s, booking: id, by: uid })
    return w.commit()
  }
  const release = (uid, id, status, extra = {}) => {
    const d = db(uid)
    const w = writeBatch(d)
    w.update(doc(d, 'bookings', id), { status, updatedAt: serverTimestamp(), ...extra })
    for (const s of locks(booking())) w.delete(doc(d, 'slots', `${s.venue}_${s.date}_${pad(s.hour)}_${s.court}`))
    return w.commit()
  }
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const f = c.firestore()
      await setDoc(doc(f, 'admins', 'boss'), {})
      await setDoc(doc(f, 'venues', 'v1'), { ...VENUE, updatedAt: Timestamp.now() })
      await setDoc(doc(f, 'teams', 'tA'), { owner: 'a', name: 'A', members: ['a', 'b'], start: 3, deleted: false })
      await setDoc(doc(f, 'teams', 'tB'), { owner: 'z', name: 'B', members: ['z'], start: 3, deleted: false })
    })
  })

  it('only Viborix administrators add partner venues; everybody sees them', async () => {
    await assertSucceeds(getDoc(doc(db(null), 'venues', 'v1')))
    await assertSucceeds(getDocs(query(collection(db(null), 'venues'), where('active', '==', true))))
    await assertFails(setDoc(doc(db('a'), 'venues', 'v2'), { ...VENUE, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('adm'), 'venues', 'v2'), { ...VENUE, updatedAt: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(db('boss'), 'venues', 'v2'), { ...VENUE, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('boss'), 'venues', 'v3'), { ...VENUE, formats: ['octet'], updatedAt: serverTimestamp() }))
  })
  it('a map link is empty or an https:// web link, never a script', async () => {
    const put = (uid, id, maps, x = {}) => setDoc(doc(db(uid), 'venues', id), { ...VENUE, maps, updatedAt: serverTimestamp(), ...x })
    const req = { admins: ['a'], active: false, exclusive: false, pending: true, requestedBy: 'a' }
    for (const bad of ['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,x', 'http://maps.example', 'https://a b', 'maps.app.goo.gl/x']) {
      await assertFails(put('boss', 'v3', bad))
      await assertFails(put('a', 'r9', bad, req))
    }
    await assertSucceeds(put('boss', 'v3', 'https://maps.app.goo.gl/abc'))
    await assertSucceeds(put('a', 'r9', 'https://maps.app.goo.gl/abc', req))
  })
  it('a venue owner registers a pending venue; only a Viborix administrator approves it', async () => {
    const req = (uid, x = {}) => ({ ...VENUE, admins: [uid], active: false, exclusive: false, pending: true, requestedBy: uid, updatedAt: serverTimestamp(), ...x })
    await assertFails(setDoc(doc(db(null), 'venues', 'r0'), req('a')))
    await assertFails(setDoc(doc(unconfirmed('a'), 'venues', 'r0'), req('a')))
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { active: true })))
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { exclusive: true })))
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { admins: ['a', 'b'] })))
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { requestedBy: 'b' })))
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { pending: false })))
    await assertFails(setDoc(doc(db('a'), 'venues', 'v1'), req('a')))   // not over an existing venue
    await assertSucceeds(setDoc(doc(db('a'), 'venues', 'r1'), req('a')))
    await assertSucceeds(setDoc(doc(db('a'), 'venues', 'r1'), req('a', { courts: 4 })))
    // a pending request (with the WhatsApp number) is seen only by its requester and the administrators
    await assertSucceeds(getDoc(doc(db('a'), 'venues', 'r1')))
    await assertSucceeds(getDocs(query(collection(db('a'), 'venues'), where('admins', 'array-contains', 'a'))))
    await assertSucceeds(getDoc(doc(db('boss'), 'venues', 'r1')))
    await assertSucceeds(getDocs(collection(db('boss'), 'venues')))
    await assertFails(getDoc(doc(db('b'), 'venues', 'r1')))
    await assertFails(getDoc(doc(db(null), 'venues', 'r1')))
    await assertFails(getDocs(collection(db('b'), 'venues')))
    await assertFails(setDoc(doc(db('b'), 'venues', 'r1'), req('b')))
    await assertFails(updateDoc(doc(db('a'), 'venues', 'r1'), { active: true, pending: false, updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(db('b'), 'venues', 'r1')))
    await assertSucceeds(updateDoc(doc(db('boss'), 'venues', 'r1'), { active: true, pending: false, updatedAt: serverTimestamp() }))
    // approved: the owner no longer changes or deletes it by himself
    await assertFails(setDoc(doc(db('a'), 'venues', 'r1'), req('a')))
    await assertFails(deleteDoc(doc(db('a'), 'venues', 'r1')))
    await assertSucceeds(setDoc(doc(db('a'), 'venues', 'r2'), req('a')))
    await assertSucceeds(deleteDoc(doc(db('a'), 'venues', 'r2')))
  })
  it('brand formats: 5 a side on 2 courts, one round books half the hours (rounded up)', async () => {
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'venues', 'v1'), { formats: ['duo', 'n5', 'n10'] }))
    await assertSucceeds(book('a', 'bk5', { format: 'n5', hours: 3, courts: [1, 2] }))
    const at = (hour) => ({ hour, start: Timestamp.fromMillis(start + (hour - 18) * H) })
    await assertSucceeds(book('a', 'bk6', { format: 'n5', hours: 2, courts: [3, 1], ...at(8) }))
    await assertFails(book('a', 'bk7', { format: 'n5', hours: 1, courts: [1, 2], ...at(12) }))
    await assertFails(book('a', 'bk8', { format: 'quatro', courts: [1, 2], ...at(14) }))   // venue does not offer it any more
    await assertFails(book('a', 'bk9', { format: 'n10', hours: 2, courts: [1, 2, 3, 4, 5], ...at(16) }))   // only 3 courts
  })
  it('a team books any format, whatever format it had before', async () => {
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', 'tA'), { n: 3 }))
    await assertSucceeds(book('a', 'bk1'))
  })
  it('the captain books with the courts locked; nobody can take the same court and hour', async () => {
    await assertSucceeds(book('a', 'bk1'))
    await assertFails(book('z', 'bk2', { team: 'tB', courts: [2, 3] }))
    await assertSucceeds(book('z', 'bk3', { team: 'tB', courts: [3], format: 'trio', hours: 3 }))
  })
  it('every court is locked for every hour, so a booking cannot leave a court or hour open for another team', async () => {
    const b = booking()
    const all = locks(b)
    for (let skip = 0; skip < all.length; skip++) {
      await assertFails(book('a', 'bk1', {}, all.filter((_, i) => i !== skip)))
    }
    await assertFails(book('a', 'bk1', {}, all.slice(0, 1)))
    // the court and hour another booking holds stay taken
    await assertSucceeds(book('z', 'bk0', { team: 'tB', courts: [3], format: 'duo', hours: 2, hour: 19, start: Timestamp.fromMillis(start + H) }))
    await assertFails(book('a', 'bk2', { courts: [1, 3], hours: 2 }, locks(booking({ courts: [1, 3] })).filter((s) => !(s.court === 3 && s.hour === 19))))
    await assertSucceeds(book('a', 'bk3', { courts: [1, 2] }))
  })
  it('the largest format locks 4 courts for 3 hours (12 locks) in one write', async () => {
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'venues', 'v1'), { formats: ['n9'], courts: 4 }))
    const big = { format: 'n9', hours: 3, courts: [4, 1, 3, 2] }
    await assertFails(book('a', 'bk9', big, locks(booking(big)).slice(0, 11)))
    await assertSucceeds(book('a', 'bk9', big))
    await assertFails(book('z', 'bkx', { team: 'tB', format: 'duo', hours: 2, courts: [2], hour: 20, start: Timestamp.fromMillis(start + 2 * H) }))
  })
  it('no booking for another team, without locks, with the wrong courts or hours, or outside opening hours', async () => {
    await assertFails(book('b', 'bk1', { team: 'tA' }))
    await assertFails(book('a', 'bk1', {}, []))
    await assertFails(book('a', 'bk1', { courts: [1] }))
    await assertFails(book('a', 'bk1', { hours: 3 }))
    await assertFails(book('a', 'bk1', { courts: [1, 4] }))
    await assertFails(book('a', 'bk1', { hour: 22, start: Timestamp.fromMillis(start + 4 * H) }))
    await assertFails(book('a', 'bk1', { start: Timestamp.fromMillis(start + H) }))
    await assertFails(book('a', 'bk1', { status: 'confirmed' }))
    await assertFails(book('a', 'bk1', { expiresAt: Timestamp.fromMillis(Date.now() + 24 * H) }))
  })
  it('the venue admin confirms; the captain cannot', async () => {
    await book('a', 'bk1')
    const set = (uid, status) => updateDoc(doc(db(uid), 'bookings', 'bk1'), { status, decidedBy: uid, updatedAt: serverTimestamp() })
    await assertFails(set('a', 'confirmed'))
    await assertFails(set('z', 'confirmed'))
    await assertSucceeds(set('adm', 'confirmed'))
    await assertFails(release('a', 'bk1', 'cancelled'))
    await assertSucceeds(set('adm', 'done'))
  })
  it('a vice-captain books, names the opponent and cancels, also a booking of the captain; other members do not', async () => {
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', 'tA'), { members: ['a', 'b', 'c'], vices: ['b'] }))
    const opponent = (uid, id) => updateDoc(doc(db(uid), 'bookings', id), { opponent: 'tB', updatedAt: serverTimestamp() })
    await assertFails(book('c', 'bk1'))
    await assertFails(book('b', 'bk1', { captain: 'a' }))      // under his own name
    await assertSucceeds(book('b', 'bk1'))
    await assertFails(opponent('c', 'bk1'))
    await assertSucceeds(opponent('a', 'bk1'))
    await assertSucceeds(release('a', 'bk1', 'cancelled'))
    await assertSucceeds(book('a', 'bk2'))
    await assertSucceeds(opponent('b', 'bk2'))
    await assertFails(release('c', 'bk2', 'cancelled'))
    await assertSucceeds(release('b', 'bk2', 'cancelled'))
    // the role was taken back: his booking stays with the team
    await assertSucceeds(book('b', 'bk3'))
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'teams', 'tA'), { vices: [] }))
    await assertFails(release('b', 'bk3', 'cancelled'))
  })
  it('the largest format can be booked by a vice-captain', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      await updateDoc(doc(c.firestore(), 'venues', 'v1'), { formats: ['n9'], courts: 4 })
      await updateDoc(doc(c.firestore(), 'teams', 'tA'), { vices: ['b'] })
    })
    await assertSucceeds(book('b', 'bk9', { format: 'n9', hours: 3, courts: [4, 1, 3, 2] }))
  })
  it('cancel or reject frees the courts', async () => {
    await book('a', 'bk1')
    await assertFails(release('z', 'bk1', 'cancelled'))
    await assertSucceeds(release('a', 'bk1', 'cancelled'))
    await assertSucceeds(book('z', 'bk2', { team: 'tB' }))
    await assertSucceeds(release('adm', 'bk2', 'rejected', { decidedBy: 'adm', reason: 'closed' }))
  })
  it('an expired booking can no longer be confirmed and its locks can be removed', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const f = c.firestore()
      await setDoc(doc(f, 'bookings', 'old'), { ...booking(), expiresAt: Timestamp.fromMillis(Date.now() - 1000), createdAt: Timestamp.now(), updatedAt: Timestamp.now() })
      await setDoc(doc(f, 'slots', `v1_${date}_18_1`), { venue: 'v1', date, hour: 18, court: 1, booking: 'old', by: 'a' })
    })
    await assertFails(updateDoc(doc(db('adm'), 'bookings', 'old'), { status: 'confirmed', decidedBy: 'adm', updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(db('z'), 'slots', `v1_${date}_18_1`)))
  })
  it('in an exclusive city only the exclusive venue takes bookings', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const f = c.firestore()
      await setDoc(doc(f, 'venues', 'v2'), { ...VENUE, admins: [], updatedAt: Timestamp.now() })
      await setDoc(doc(f, 'cities', 'surabaya'), { venues: ['v2'], updatedAt: Timestamp.now() })
    })
    await assertFails(book('a', 'bk1'))
    await assertSucceeds(book('a', 'bk2', { venue: 'v2' }))
    await assertFails(setDoc(doc(db('a'), 'cities', 'surabaya'), { venues: ['v1'], updatedAt: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(db('boss'), 'cities', 'surabaya'), { venues: ['v1'], updatedAt: serverTimestamp() }))
  })
  // moves bk1 (or b) from one court to another; hours: locked on the new court; close: the old court is closed, else freed
  const move = (uid, { from = 1, to = 3, b = booking(), hours = null, courts = null, close = false, old = true, extra = {} } = {}) => {
    const d = db(uid)
    const w = writeBatch(d)
    const slot = (h, c) => doc(d, 'slots', `v1_${b.date}_${pad(h)}_${c}`)
    w.update(doc(d, 'bookings', 'bk1'), { courts: courts || b.courts.map((c) => (c === from ? to : c)), updatedAt: serverTimestamp(), ...extra })
    for (const h of hours || [b.hour, b.hour + 1]) {
      w.set(slot(h, to), { venue: 'v1', date: b.date, hour: h, court: to, booking: 'bk1', by: uid })
      if (old) { if (close) w.update(slot(h, from), { booking: '', by: uid }); else w.delete(slot(h, from)) }
    }
    return w.commit()
  }
  const slotOf = async (h, c, day = date) => (await getDoc(doc(db('adm'), 'slots', `v1_${day}_${pad(h)}_${c}`))).data()?.booking
  it('the venue admin moves a booking to a free court; nobody else does', async () => {
    await book('a', 'bk1')
    await assertFails(move('a'))
    await assertFails(move('z'))
    await assertFails(move('boss'))
    await assertSucceeds(move('adm'))                                  // still waiting for confirmation
    expect([await slotOf(18, 3), await slotOf(19, 3), await slotOf(18, 1), await slotOf(18, 2)]).toEqual(['bk1', 'bk1', undefined, 'bk1'])
    await assertSucceeds(updateDoc(doc(db('adm'), 'bookings', 'bk1'), { status: 'confirmed', decidedBy: 'adm', updatedAt: serverTimestamp() }))
    await assertSucceeds(move('adm', { from: 3, to: 1, b: booking({ courts: [3, 2] }), close: true }))
    expect([await slotOf(18, 1), await slotOf(18, 3)]).toEqual(['bk1', ''])
    await assertFails(book('z', 'bk2', { team: 'tB', format: 'duo', courts: [3] }))      // the leaking court is closed
  })
  it('a move locks every hour of an existing, free court and changes nothing else', async () => {
    await book('a', 'bk1')
    await assertFails(move('adm', { hours: [18] }))
    await assertFails(move('adm', { hours: [19] }))
    await assertFails(move('adm', { to: 4 }))
    await assertFails(move('adm', { courts: [3, 1] }))                 // court 1 freed but still in the booking
    await assertFails(move('adm', { extra: { hour: 19 } }))
    await assertFails(move('adm', { extra: { team: 'tB' } }))
    await assertFails(updateDoc(doc(db('adm'), 'bookings', 'bk1'), { courts: [3, 2], updatedAt: serverTimestamp() }))
    await assertFails(deleteDoc(doc(db('adm'), 'slots', `v1_${date}_18_1`)))
    await assertFails(updateDoc(doc(db('adm'), 'slots', `v1_${date}_18_1`), { booking: '', by: 'adm' }))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'slots', `v1_${date}_19_3`), { venue: 'v1', date, hour: 19, court: 3, booking: 'other', by: 'z' }))
    await assertFails(move('adm'))                                     // taken for the second hour
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'bookings', 'bk1'), { status: 'done' }))
    await env.withSecurityRulesDisabled((c) => deleteDoc(doc(c.firestore(), 'slots', `v1_${date}_19_3`)))
    await assertFails(move('adm'))                                     // already played
  })
  it('during the match only the hours that are left need the new court; not after it', async () => {
    const running = async (startMs) => {
      const day = new Date(startMs + 7 * H).toISOString().slice(0, 10)
      const hour = new Date(startMs + 7 * H).getUTCHours()
      const b = { ...booking(), date: day, month: day.slice(0, 7), hour, start: Timestamp.fromMillis(startMs), status: 'confirmed', decidedBy: 'adm', createdAt: Timestamp.now(), updatedAt: Timestamp.now() }
      await env.withSecurityRulesDisabled(async (c) => {
        const f = c.firestore()
        await setDoc(doc(f, 'bookings', 'bk1'), b)
        for (const s of locks(b)) await setDoc(doc(f, 'slots', `v1_${day}_${pad(s.hour)}_${s.court}`), { ...s, booking: 'bk1', by: 'a' })
        await setDoc(doc(f, 'slots', `v1_${day}_${pad(hour)}_3`), { venue: 'v1', date: day, hour, court: 3, booking: 'other', by: 'z' })
      })
      return b
    }
    const b = await running(Date.now() - 1.2 * H)                      // in its second hour; court 3 was taken in the first
    await assertFails(move('adm', { b, hours: [], old: false }))
    await assertSucceeds(move('adm', { b, hours: [b.hour + 1], close: true }))
    expect([await slotOf(b.hour + 1, 3, b.date), await slotOf(b.hour + 1, 1, b.date)]).toEqual(['bk1', ''])
    const over = await running(Date.now() - 2.1 * H)
    await assertFails(move('adm', { b: over, hours: [], old: false }))
  })
  it('the venue admin names the courts of his venue and changes nothing else there', async () => {
    const put = (uid, x) => updateDoc(doc(db(uid), 'venues', 'v1'), { updatedAt: serverTimestamp(), ...x })
    await assertSucceeds(put('adm', { courtNames: ['Center', '', 'Garden'] }))
    await assertSucceeds(put('boss', { courtNames: ['Center', '', ''] }))
    await assertFails(put('a', { courtNames: ['Mine'] }))
    await assertFails(put('adm', { courtNames: 'Center' }))
    await assertFails(put('adm', { courtNames: Array(21).fill('x') }))
    await assertFails(put('adm', { courtNames: ['x'.repeat(401)] }))
    await assertFails(put('adm', { courtNames: ['Center'], courts: 9 }))
    await assertFails(put('adm', { exclusive: true }))
    await assertFails(put('adm', { admins: ['adm', 'z'] }))
  })
  it('the venue admin closes and opens a court hour', async () => {
    const lock = { venue: 'v1', date, hour: 9, court: 2, booking: '' }
    await assertFails(setDoc(doc(db('a'), 'slots', `v1_${date}_09_2`), { ...lock, by: 'a' }))
    await assertFails(setDoc(doc(db('adm'), 'slots', `v1_${date}_09_4`), { ...lock, court: 4, by: 'adm' }))
    await assertSucceeds(setDoc(doc(db('adm'), 'slots', `v1_${date}_09_2`), { ...lock, by: 'adm' }))
    await assertFails(deleteDoc(doc(db('a'), 'slots', `v1_${date}_09_2`)))
    await assertSucceeds(deleteDoc(doc(db('adm'), 'slots', `v1_${date}_09_2`)))
  })
})

describe('city brands', () => {
  const BRAND = { name: 'Malang Padel League', tagline: '', poweredBy: true, logo: '', colors: { primary: '#265f58', accent: '#d29d2b', nav: '#132d46' },
    cities: ['malang'], formats: ['duo', 'trio'], status: 'beta', tournaments: false, league: { pointsWin: 3, pointsLoss: 0, season: 'monthly' },
    bookingRequired: true, confirmBy: 'venue', maxVsSameTeam: 0, billing: { type: 'venue', freeRankedPerMonth: 0, captainPremium: false } }
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), 'admins', 'boss'), {}) })
  })
  it('everybody reads brands, even without an account; only Viborix administrators write them', async () => {
    await assertSucceeds(getDoc(doc(db(null), 'brands', 'mpl')))
    await assertFails(setDoc(doc(db('a'), 'brands', 'mpl'), { ...BRAND, updatedAt: serverTimestamp() }))
    await assertSucceeds(setDoc(doc(db('boss'), 'brands', 'mpl'), { ...BRAND, updatedAt: serverTimestamp() }))
    await assertSucceeds(getDocs(collection(db(null), 'brands')))
    await assertFails(deleteDoc(doc(db('a'), 'brands', 'mpl')))
    await assertSucceeds(deleteDoc(doc(db('boss'), 'brands', 'mpl')))
  })
  it('a brand needs a known status and formats, a short name and a small logo', async () => {
    const put = (extra) => setDoc(doc(db('boss'), 'brands', 'x'), { ...BRAND, ...extra, updatedAt: serverTimestamp() })
    await assertFails(put({ status: 'public' }))
    await assertFails(put({ formats: ['octet'] }))
    await assertFails(put({ name: 'X' }))
    await assertFails(put({ logo: 'x'.repeat(150001) }))
    await assertFails(put({ extra: 1 }))
  })
  it('a brand can be saved without fees in its public document', async () => {
    await assertSucceeds(setDoc(doc(db('boss'), 'brands', 'mpl'), { ...BRAND, updatedAt: serverTimestamp() }))
    const { billing, ...noBilling } = BRAND
    await assertSucceeds(setDoc(doc(db('boss'), 'brands', 'mpl2'), { ...noBilling, updatedAt: serverTimestamp() }))
  })
  it('the public brand document never takes the fees again; an older one can still be cleaned', async () => {
    const put = (fees) => setDoc(doc(db('boss'), 'brands', 'mpl'), { ...BRAND, billing: { ...BRAND.billing, ...fees }, updatedAt: serverTimestamp() })
    await assertFails(put({ perPlayer: 2500 }))
    await assertFails(put({ exclusiveFee: 1000000 }))
    await assertFails(put({ perPlayer: 2500, exclusiveFee: 0 }))
    // a brand saved before 2.29.5 still holds them: the Admin panel moves them out (Brands → Make the fees private)
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'brands', 'old'),
      { ...BRAND, billing: { ...BRAND.billing, perPlayer: 2500, exclusiveFee: 1000000 }, updatedAt: Timestamp.now() }))
    await assertFails(updateDoc(doc(db('boss'), 'brands', 'old'), { tagline: 'x', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(db('boss'), 'brands', 'old'), { 'billing.perPlayer': deleteField(), 'billing.exclusiveFee': deleteField(), updatedAt: serverTimestamp() }))
  })
  it('only Viborix administrators read and write the private fees of a brand', async () => {
    const fees = (extra = {}) => ({ perPlayer: 2500, exclusiveFee: 1000000, updatedAt: serverTimestamp(), ...extra })
    const path = ['brands', 'mpl', 'private', 'billing']
    await assertSucceeds(setDoc(doc(db('boss'), 'brands', 'mpl'), { ...BRAND, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('a'), ...path), fees()))
    await assertSucceeds(setDoc(doc(db('boss'), ...path), fees()))
    await assertFails(getDoc(doc(db(null), ...path)))
    await assertFails(getDoc(doc(db('a'), ...path)))
    await assertSucceeds(getDoc(doc(db('boss'), ...path)))
    await assertFails(getDocs(collection(db('a'), 'brands', 'mpl', 'private')))
    await assertFails(setDoc(doc(db('boss'), 'brands', 'mpl', 'private', 'other'), fees()))
    await assertFails(setDoc(doc(db('boss'), ...path), fees({ perPlayer: -1 })))
    await assertFails(setDoc(doc(db('boss'), ...path), fees({ exclusiveFee: '1000000' })))
    await assertFails(setDoc(doc(db('boss'), ...path), fees({ note: 'x' })))
    await assertFails(deleteDoc(doc(db('a'), ...path)))
    await assertSucceeds(deleteDoc(doc(db('boss'), ...path)))
  })
})

describe('premium', () => {
  const ent = (plan, days) => ({ plan, until: Timestamp.fromMillis(Date.now() + days * 86400000), subs: {} })
  const wall = (owner, extra = {}) => ({ owner, title: 'Center courts', boards: ['b1234567890123456'], updatedAt: serverTimestamp(), ...extra })
  const give = (uid, e) => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'entitlements', uid), e))
  it('only the account reads its entitlement and nobody can write it or the purchases', async () => {
    await give('a', ent('plus', 30))
    await assertSucceeds(getDoc(doc(db('a'), 'entitlements', 'a')))
    await assertFails(getDoc(doc(db('b'), 'entitlements', 'a')))
    await assertFails(setDoc(doc(db('a'), 'entitlements', 'a'), ent('club', 365)))
    await assertFails(setDoc(doc(db('b'), 'entitlements', 'b'), ent('plus', 30)))
    await assertFails(setDoc(doc(db('a'), 'purchases', 'x'), { uid: 'a' }))
    await assertFails(getDoc(doc(db('a'), 'purchases', 'x')))
  })
  it('a player cannot give themselves a plan on the public profile', async () => {
    const d = db('a')
    const b = writeBatch(d)
    b.set(doc(d, 'users', 'a'), profile('Ann', 3, { plan: 'club' }))
    b.set(doc(d, 'names', 'ann'), { uid: 'a' })
    await assertFails(b.commit())
    await signUp('a', 'Ann')
    await assertFails(updateDoc(doc(d, 'users', 'a'), { plan: 'plus', updatedAt: serverTimestamp() }))
  })
  it('a score wall needs an active Club plan; everybody may watch it', async () => {
    await assertFails(setDoc(doc(db('a'), 'walls', 'w1234567890123456'), wall('a')))
    await give('a', ent('plus', 30))
    await assertFails(setDoc(doc(db('a'), 'walls', 'w1234567890123456'), wall('a')))
    await give('a', ent('club', -1))
    await assertFails(setDoc(doc(db('a'), 'walls', 'w1234567890123456'), wall('a')))
    await give('a', ent('club', 30))
    await assertSucceeds(setDoc(doc(db('a'), 'walls', 'w1234567890123456'), wall('a')))
    await assertFails(setDoc(doc(db('a'), 'walls', 'w2234567890123456'), wall('a', { boards: [] })))
    await assertFails(setDoc(doc(db('a'), 'walls', 'w3234567890123456'), wall('a', { extra: 1 })))
    await assertSucceeds(getDoc(doc(db(null), 'walls', 'w1234567890123456')))
    await give('b', ent('club', 30))
    await assertFails(setDoc(doc(db('b'), 'walls', 'w1234567890123456'), wall('b')))
    await assertSucceeds(deleteDoc(doc(db('a'), 'walls', 'w1234567890123456')))
  })
})

describe('public profile, report and block', () => {
  const jpeg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ=='
  const admin = () => env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
  it('the player sets city, bio and private; nothing else, not too long, not for somebody else', async () => {
    await signUp('a', 'Ann')
    const d = db('a')
    await assertSucceeds(updateDoc(doc(d, 'users', 'a'), { city: 'Jakarta', bio: 'Left side', visibility: 'public', photo: false, updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(db('b'), 'users', 'a')))
    await assertFails(updateDoc(doc(d, 'users', 'a'), { bio: 'x'.repeat(161), updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(d, 'users', 'a'), { visibility: 'friends', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(d, 'users', 'a'), { city: 'Bali', start: 6, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(doc(db('b'), 'users', 'a'), { city: 'Bali', updatedAt: serverTimestamp() }))
  })
  it('a private profile keeps city and bio out of the readable profile; only the owner keeps a copy', async () => {
    await signUp('a', 'Ann')
    const d = db('a')
    const users = doc(d, 'users', 'a')
    const own = doc(d, 'users', 'a', 'private', 'profile')
    await assertFails(updateDoc(users, { city: 'Jakarta', bio: 'Left side', visibility: 'private', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(users, { city: 'Jakarta', visibility: 'private', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(users, { bio: 'Left side', visibility: 'private', updatedAt: serverTimestamp() }))
    const b = writeBatch(d)
    b.update(users, { city: '', bio: '', visibility: 'private', updatedAt: serverTimestamp() })
    b.set(own, { city: 'Jakarta', bio: 'Left side', updatedAt: serverTimestamp() })
    await assertSucceeds(b.commit())
    // while private, the city cannot come back into the readable document
    await assertFails(updateDoc(users, { city: 'Jakarta', updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(own))
    await assertFails(getDoc(doc(db('b'), 'users', 'a', 'private', 'profile')))
    await assertFails(getDocs(collection(db('a'), 'users', 'a', 'private')))
    await assertFails(setDoc(doc(db('b'), 'users', 'a', 'private', 'profile'), { city: 'X', bio: '', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(own, { city: 'Jakarta', bio: 'x'.repeat(161), updatedAt: serverTimestamp() }))
    await assertFails(setDoc(own, { city: 'Jakarta', bio: '', email: 'x@y.z', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(d, 'users', 'a', 'private', 'other'), { city: '', bio: '', updatedAt: serverTimestamp() }))
    // public again: city and bio back where everybody sees them
    const p = writeBatch(d)
    p.update(users, { city: 'Jakarta', bio: 'Left side', visibility: 'public', updatedAt: serverTimestamp() })
    p.delete(own)
    await assertSucceeds(p.commit())
    // an administrator moves the data of an old private profile and can read the copy
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'admins', 'boss'), {}))
    await env.withSecurityRulesDisabled((c) => updateDoc(doc(c.firestore(), 'users', 'a'), { visibility: 'private' }))
    const boss = db('boss')
    const m = writeBatch(boss)
    m.set(doc(boss, 'users', 'a', 'private', 'profile'), { city: 'Jakarta', bio: 'Left side', updatedAt: serverTimestamp() })
    m.update(doc(boss, 'users', 'a'), { city: '', bio: '', updatedAt: serverTimestamp() })
    await assertSucceeds(m.commit())
    await assertSucceeds(getDoc(doc(boss, 'users', 'a', 'private', 'profile')))
    await assertFails(getDoc(doc(db('b'), 'users', 'a', 'private', 'profile')))
  })
  it('deleting the account also clears the public part', async () => {
    await signUp('a', 'Ann')
    const d = db('a')
    await updateDoc(doc(d, 'users', 'a'), { city: 'Jakarta', bio: 'Hi', photo: true, updatedAt: serverTimestamp() })
    const keep = writeBatch(d)
    keep.update(doc(d, 'users', 'a'), { name: 'Deleted player', key: '', deleted: true, updatedAt: serverTimestamp() })
    keep.delete(doc(d, 'names', 'ann'))
    await assertFails(keep.commit())
    const b = writeBatch(d)
    b.update(doc(d, 'users', 'a'), { name: 'Deleted player', key: '', deleted: true, city: '', bio: '', photo: false, updatedAt: serverTimestamp() })
    b.delete(doc(d, 'names', 'ann'))
    b.delete(doc(d, 'photos', 'a'))
    await assertSucceeds(b.commit())
    await assertFails(updateDoc(doc(d, 'users', 'a'), { city: 'Bali', updatedAt: serverTimestamp() }))
  })
  it('photo: only your own small JPEG; other players see it, also of a private profile', async () => {
    await signUp('a', 'Ann')
    await signUp('b', 'Bob')
    await assertSucceeds(setDoc(doc(db('a'), 'photos', 'a'), { data: jpeg, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('b'), 'photos', 'a'), { data: jpeg, updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('a'), 'photos', 'a'), { data: 'data:image/svg+xml;base64,PHN2Zz4=', updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('a'), 'photos', 'a'), { data: jpeg + 'A'.repeat(100000), updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(db('b'), 'photos', 'a')))
    await assertFails(getDoc(doc(db(null), 'photos', 'a')))
    await updateDoc(doc(db('a'), 'users', 'a'), { visibility: 'private', updatedAt: serverTimestamp() })
    await assertSucceeds(getDoc(doc(db('b'), 'photos', 'a')))
    await assertFails(getDoc(doc(db(null), 'photos', 'a')))
    await assertSucceeds(getDoc(doc(db('a'), 'photos', 'a')))
    await assertFails(getDocs(collection(db('a'), 'photos')))
    await admin()
    await assertSucceeds(getDoc(doc(db('boss'), 'photos', 'a')))
  })
  it('a report is sent by its author and read only by administrators, who can clear a profile', async () => {
    await signUp('a', 'Ann')
    const rep = { by: 'b', kind: 'player', target: 'a', name: 'Ann', reason: 'abuse', note: 'rude', status: 'open', createdAt: serverTimestamp() }
    await assertSucceeds(setDoc(doc(db('b'), 'reports', 'r1'), rep))
    await assertFails(setDoc(doc(db('c'), 'reports', 'r2'), rep))
    await assertFails(setDoc(doc(db('a'), 'reports', 'r3'), { ...rep, by: 'a' }))
    await assertFails(setDoc(doc(db('b'), 'reports', 'r4'), { ...rep, reason: 'boring' }))
    await assertFails(setDoc(doc(db('b'), 'reports', 'r5'), { ...rep, status: 'done' }))
    await assertFails(setDoc(doc(db(null), 'reports', 'r6'), rep))
    await assertFails(getDoc(doc(db('b'), 'reports', 'r1')))
    await assertFails(updateDoc(doc(db('b'), 'reports', 'r1'), { status: 'dismissed' }))
    await admin()
    const boss = db('boss')
    await assertSucceeds(getDocs(query(collection(boss, 'reports'), where('status', '==', 'open'))))
    await assertSucceeds(updateDoc(doc(boss, 'reports', 'r1'), { status: 'done' }))
    await assertFails(updateDoc(doc(boss, 'reports', 'r1'), { note: '' }))
    await updateDoc(doc(db('a'), 'users', 'a'), { city: 'Jakarta', bio: 'Rude text', photo: true, updatedAt: serverTimestamp() })
    await assertFails(updateDoc(doc(boss, 'users', 'a'), { name: 'X', updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(doc(boss, 'users', 'a'), { city: '', bio: '', photo: false, updatedAt: serverTimestamp() }))
    await assertSucceeds(deleteDoc(doc(boss, 'photos', 'a')))
  })
  it('the block list is private', async () => {
    await assertSucceeds(setDoc(doc(db('a'), 'blocks', 'a'), { list: ['b'], updatedAt: serverTimestamp() }))
    await assertSucceeds(getDoc(doc(db('a'), 'blocks', 'a')))
    await assertFails(getDoc(doc(db('b'), 'blocks', 'a')))
    await assertFails(setDoc(doc(db('b'), 'blocks', 'a'), { list: [], updatedAt: serverTimestamp() }))
    await assertFails(setDoc(doc(db('a'), 'blocks', 'a'), { list: ['b'], extra: 1, updatedAt: serverTimestamp() }))
  })
})

describe('phones for push notifications', () => {
  const token = 'fcm-token-0123456789:abc'
  const phone = (uid, extra = {}) => ({ uid, lang: 'id', updatedAt: serverTimestamp(), ...extra })
  it('an account registers, lists and removes its own phones; nobody sees the phones of others', async () => {
    const ref = doc(db('a'), 'devices', token)
    await assertSucceeds(setDoc(ref, phone('a')))
    await assertSucceeds(getDoc(ref))
    await assertSucceeds(getDocs(query(collection(db('a'), 'devices'), where('uid', '==', 'a'))))
    await assertFails(getDoc(doc(db('b'), 'devices', token)))
    await assertFails(getDocs(collection(db('b'), 'devices')))
    await assertFails(getDocs(query(collection(db('b'), 'devices'), where('uid', '==', 'a'))))
    await assertFails(deleteDoc(doc(db('b'), 'devices', token)))
    await assertSucceeds(deleteDoc(ref))
  })
  it('only for the own account, with a known language and no other fields', async () => {
    await assertFails(setDoc(doc(db('a'), 'devices', token), phone('b')))
    await assertFails(setDoc(doc(db('a'), 'devices', token), phone('a', { lang: 'xx' })))
    await assertFails(setDoc(doc(db('a'), 'devices', token), phone('a', { admin: true })))
    await assertFails(setDoc(doc(db('a'), 'devices', 'short'), phone('a')))
    await assertFails(setDoc(doc(db(null), 'devices', token), phone('a')))
    await assertFails(setDoc(doc(unconfirmed('a'), 'devices', token), phone('a')))
  })
  it('a phone goes to the account that logged in last', async () => {
    await assertSucceeds(setDoc(doc(db('a'), 'devices', token), phone('a')))
    await assertSucceeds(setDoc(doc(db('b'), 'devices', token), phone('b')))
    await assertFails(getDoc(doc(db('a'), 'devices', token)))
  })
})
