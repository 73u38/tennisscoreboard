// Security rules, run against the Firestore emulator: npm run test:rules
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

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

describe('co-organisers', () => {
  const TOKEN = 'k'.repeat(24)
  const days = (n) => Timestamp.fromMillis(Date.now() + n * 86400000)
  const invite = (owner, extra = {}) => ({ tournament: 't1', owner, expires: days(7), ...extra })
  const join = (uid, extra = {}) => setDoc(doc(db(uid), 'organisers', `t1_${uid}`), { tournament: 't1', owner: 'a', uid, name: 'Bo', token: TOKEN, ...extra })
  it('only the owner makes an invitation link, valid for a week at most', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertFails(setDoc(doc(db('b'), 'invites', TOKEN), invite('b')))
    await assertFails(setDoc(doc(db('a'), 'invites', 'short'), invite('a')))
    await assertFails(setDoc(doc(db('a'), 'invites', TOKEN), invite('a', { expires: days(30) })))
    await assertSucceeds(setDoc(doc(db('a'), 'invites', TOKEN), invite('a')))
    await assertFails(getDocs(collection(db('b'), 'invites')))
    await assertFails(getDoc(doc(db(null), 'invites', TOKEN)))
  })
  it('with the link a user becomes co-organiser and can run the tournament and its matches', async () => {
    await setDoc(doc(db('a'), 'tournaments', 't1'), tour('a'))
    await assertFails(join('b'))                                 // no invitation yet
    await setDoc(doc(db('a'), 'invites', TOKEN), invite('a'))
    await assertFails(setDoc(doc(db('b'), 'tournaments', 't1'), tour('a', { name: 'Mine' })))
    await assertFails(join('b', { owner: 'b' }))
    await assertFails(setDoc(doc(db('b'), 'organisers', 't1_c'), { tournament: 't1', owner: 'a', uid: 'c', name: 'C', token: TOKEN }))
    await assertSucceeds(join('b'))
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
    await join('b')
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
    await assertFails(join('b'))
    await env.withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), 'invites', TOKEN), invite('a')))
    await assertFails(deleteDoc(doc(db('b'), 'invites', TOKEN)))
    await assertSucceeds(deleteDoc(doc(db('a'), 'invites', TOKEN)))
    await assertFails(join('b'))
  })
})

describe('Ranked Team', () => {
  const team = (owner, extra = {}) => ({ owner, name: 'Startomic', members: [owner, 'b', 'c'], start: 3.1, deleted: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  it('a captain creates a team of up to 10 accounts, including himself', async () => {
    await assertSucceeds(setDoc(doc(db('a'), 'teams', 'x1'), team('a')))
    await assertSucceeds(getDoc(doc(db('z'), 'teams', 'x1')))
    await assertFails(getDoc(doc(db(null), 'teams', 'x1')))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('b')))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { members: ['b', 'c'] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { members: ['a', ...'bcdefghijk'] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { members: ['a', 'b', 'b'] })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { start: 9 })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { name: 'X' })))
    await assertFails(setDoc(doc(db('a'), 'teams', 'x2'), team('a', { extra: 1 })))
  })
  it('only the captain changes the roster; a player can only leave; the starting rating stays', async () => {
    await setDoc(doc(db('a'), 'teams', 'x1'), team('a'))
    const at = (uid) => doc(db(uid), 'teams', 'x1')
    await assertSucceeds(updateDoc(at('a'), { members: ['a', 'b', 'c', 'd'], name: 'Startomic 2', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('a'), { start: 5, updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('a'), { owner: 'b', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { name: 'Mine', updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { members: ['a', 'b', 'c', 'd', 'z'], updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('b'), { members: ['a', 'b', 'd'], updatedAt: serverTimestamp() }))
    await assertFails(updateDoc(at('z'), { members: ['a', 'b', 'c', 'd'], updatedAt: serverTimestamp() }))
    await assertSucceeds(updateDoc(at('b'), { members: ['a', 'c', 'd'], updatedAt: serverTimestamp() }))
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
  })
  const ch = (extra = {}) => ({ a: 'x', b: 'y', names: ['Xen', 'Yaw'], n: 2, venue: 'Club', date: '2026-12-20', time: '19:00', status: 'sent', locks: [false, false],
    host: '', match: '', invite: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...extra })
  const at = (uid, ...p) => doc(db(uid), 'challenges', 'c1', ...p)
  const set = (uid, data) => updateDoc(at(uid), { ...data, updatedAt: serverTimestamp() })
  const pick = (uid, side) => setDoc(at(uid, 'picks', uid), { side, updatedAt: serverTimestamp() })
  const lineup = (uid, side, players, locked) => setDoc(at(uid, 'lineups', side), { players, locked, updatedAt: serverTimestamp() })
  beforeEach(seedTeams)

  it('only a captain challenges, with his own team, a real format and a time', async () => {
    await assertFails(setDoc(at('b'), ch()))
    await assertFails(setDoc(at('a'), ch({ n: 5 })))
    await assertFails(setDoc(at('a'), ch({ b: 'x' })))
    await assertFails(setDoc(at('a'), ch({ time: '' })))
    await assertFails(setDoc(at('a'), ch({ status: 'accepted' })))
    await assertFails(setDoc(at('a'), ch({ match: 't1' })))
    await assertFails(setDoc(at('a'), ch({ locks: [true, false] })))
    await assertSucceeds(setDoc(at('a'), ch()))
    await assertSucceeds(getDoc(at('z')))
  })
  it('the challenged captain answers or proposes another time; the challenger answers the proposal', async () => {
    await setDoc(at('a'), ch())
    await assertFails(set('a', { status: 'accepted' }))
    await assertFails(set('q', { status: 'accepted' }))
    await assertFails(set('p', { status: 'countered', venue: 'Elsewhere' }))
    await assertSucceeds(set('p', { status: 'countered', time: '20:00' }))
    await assertFails(set('p', { status: 'accepted' }))
    await assertSucceeds(set('a', { status: 'accepted' }))
    await assertFails(set('a', { status: 'declined' }))
    await assertSucceeds(set('p', { status: 'cancelled' }))
  })
  it('an open slot on the board is taken by another captain with his own team', async () => {
    await setDoc(at('a'), ch({ status: 'open', b: '', names: ['Xen', ''] }))
    await assertFails(set('q', { status: 'accepted', b: 'y', names: ['Xen', 'Yaw'] }))
    await assertFails(set('a', { status: 'accepted', b: 'x', names: ['Xen', 'Xen'] }))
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
    await assertFails(set('q', { status: 'revealed', host: 'q', match: 't1' }))
    await assertFails(set('p', { status: 'revealed', host: 'a', match: 't1' }))
    await assertSucceeds(set('p', { status: 'revealed', host: 'p', match: 't1' }))
    await assertSucceeds(getDoc(at('a', 'lineups', 'b')))
    await assertFails(lineup('a', 'a', ['a', 'b'], false))
    await assertFails(set('a', { invite: 'tok' }))
    await assertSucceeds(set('p', { invite: 'tok' }))
  })
})
