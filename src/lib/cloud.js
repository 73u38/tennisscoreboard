// Online accounts and sync (Firebase Authentication + Firestore). The SDK is loaded only when it is needed, and the
// app keeps working offline: everything is saved locally first and uploaded later.
//   users/{uid}        public profile: name, starting level, city, bio, private/public       names/{key}  reserved names
//   photos/{uid}       profile photo (small JPEG data URL)       reports/{id}  reports for administrators       blocks/{uid}  own block list
//   tournaments/{id}   the organiser's tournament as JSON (readable by link once shared)
//   matches/{id}       finished rated matches; every device calculates the ratings from them
//   boards/{id}        a single match from Match control, shared by link
//   invites/{token}    invitation link to run a tournament together (7 days)
//   joins/{t_uid}      somebody opened the invitation link and waits until the owner approves (2.56.0)
//   signups/{id}       registration for a tournament (settings, readable by link)     entries/{signup_cat_uid}  one pair (2.91.0)
//   plays/{id}         invitation for casual play, players/{nr} the names that said yes, also without an account (2.93.0)
//   helps/{token}      organiser link of a casual tournament, also without an account; helpers/{t} which link is valid (2.93.0)
//   organisers/{t_uid} co-organisers: may change the tournament and its matches like the owner
//   teams/{id}         Startomic (team mode): name, captain and roster (up to 10 accounts); every device calculates the team ratings
//   challenges/{id}    Startomic matchmaking: challenge or open slot, with sealed lineups/{a|b} and the players' picks/{uid}
//   venues/{id}        partner courts (Startomic), added by Viborix administrators; admins = venue admins
//   bookings/{id}      court bookings of a home captain; the venue admin confirms (payment outside the app)
//   slots/{v_d_h_c}    one lock per court and hour, so two bookings never take the same court
//   devices/{token}    phones that get push notifications (account, language); read by the push worker (push/)
//   entitlements/{uid} Premium plan of the account, written only by the Cloud Functions after Google Play confirmed it
//   walls/{id}         score wall (Club): several shared scores on one TV
//   meta/announcements announcements (splash) from Viborix administrators, read once when a signed-in app starts
import { useEffect, useState } from 'react'
import { isNative, mirrorAuth } from './native.js'
import { mergeTournament, newId } from './padel.js'
import { ACTIVE, parseEntry, parseSignup } from './signup.js'
import { PLAY_KEEP, cleanPlayer, freePlaces, parsePlay, parsePlayers } from './casualInvite.js'
import { toast } from './toast.js'
import { ROSTER_MAX, TEAM_FACTOR, TEAM_MAX, TEAM_MIN, missingResults, recordTournament, signature, startFields } from './rating.js'
import { patchRow, readLocal, removeLocal, writeLocal } from './store.js'
import { parseChallenge } from './challenge.js'
import { FORMATS, cityKey, cleanCity, cleanMaps, cleanVenueRequest, hourLabel, slotId, slotsOf, canMove, checkCourtNames, cleanCourtNames, hoursLeft } from './booking.js'
import { PHOTO_MAX, leaksPrivate, publicFields, reportBody, splitProfile, toggleBlock } from './social.js'
import { rosterChange, runsTeam } from './team.js'
import { LOGO_MAX, parseBrand } from './brandRules.js'
import { IMAGE_MAX, cleanAnnouncements } from './announcements.js'
import { ask } from './dialog.js'
import { _t, lang } from './i18n.js'
import { stopPush } from './push.js'

// Public identifiers of the Firebase project (not secrets): access is controlled by firestore.rules.
const CONFIG = {
  apiKey: 'AIzaSyDwWNDIEY_RTJdPm3w4B8b8XlQPy3AoCwg', authDomain: 'viborix-9a6c6.firebaseapp.com', projectId: 'viborix-9a6c6',
  storageBucket: 'viborix-9a6c6.firebasestorage.app', messagingSenderId: '417903230923', appId: '1:417903230923:web:d8ef8d527f735464fe804e',
}
const EMULATOR = import.meta.env.VITE_FIREBASE_EMULATOR === '1'
// Public web address (Firebase Hosting, custom domain; viborix-9a6c6.web.app still serves the same site). Links use the address the web app is opened from; the Android / iOS app needs the public one.
export const WEB = 'https://viborix.kakatoa.my.id/'
export const PRIVACY_URL = `${WEB}privacy`
export const TERMS_URL = `${WEB}terms`
export const SITE = isNative ? WEB : `${window.location.origin}${window.location.pathname}`
// Switched on after the provider is configured in the Firebase console. Facebook: web only for now; switching it on also
// needs signedIn() in firestore.rules to accept 'facebook.com' (since 2.43.2 only Google and confirmed e-mail count).
const PROVIDERS = { google: true, facebook: false }
// OAuth clients of the Google Cloud project (public identifiers, not secrets). The Android client is bound to the package
// name and the SHA-1 of the signing key; the iOS client to the bundle id (URL scheme in ios/App/App/Info.plist).
const GOOGLE = {
  webClientId: '417903230923-kkoes3i4trbh3apbpg53qlra653ar7nk.apps.googleusercontent.com',
  iOSClientId: '417903230923-nl40hejc9bvtl2s4k1d4uds9b2knrqi4.apps.googleusercontent.com',
}
export const googleEnabled = PROVIDERS.google
export const facebookEnabled = !isNative && PROVIDERS.facebook

/** Android / iOS: the system account picker gives a Google ID token, which signs in to Firebase. */
async function nativeGoogle(A, auth) {
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  await SocialLogin.initialize({ google: { webClientId: GOOGLE.webClientId, iOSClientId: GOOGLE.iOSClientId,
    iOSServerClientId: GOOGLE.webClientId, mode: 'online', skipAuthOnlyAuthorizationAfterSignIn: true } })
  let res
  try { res = await SocialLogin.login({ provider: 'google', options: {} }) } catch (e) {
    throw new Error(/cancel/i.test(String(e?.message || e)) ? _t('Login cancelled') : _t('Google login failed: {0}', [e?.message || e]))
  }
  const idToken = res?.result?.idToken
  if (!idToken) throw new Error(_t('Google login failed: no ID token'))
  await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(idToken))
}

let sdkPromise = null
function sdk() {
  if (!sdkPromise) {
    sdkPromise = (async () => {
      const [app, A, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')])
      const fb = app.initializeApp(EMULATOR ? { ...CONFIG, projectId: 'demo-viborix' } : CONFIG)
      // initializeAuth without a redirect iframe: also works inside the Android / iOS app.
      // In the app localStorage comes first: it is copied to native storage (mirrorAuth), so the login survives until log out.
      const auth = A.initializeAuth(fb, {
        persistence: isNative ? [A.browserLocalPersistence, A.indexedDBLocalPersistence] : [A.indexedDBLocalPersistence, A.browserLocalPersistence],
        ...(isNative ? {} : { popupRedirectResolver: A.browserPopupRedirectResolver }) })
      const db = F.getFirestore(fb)
      if (EMULATOR) {
        A.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
        F.connectFirestoreEmulator(db, '127.0.0.1', 8085)
      }
      return { A, F, auth, db }
    })().catch((e) => { sdkPromise = null; throw e })
  }
  return sdkPromise
}

// ---------------------------------------------------------------- account state
let state = { admin: false, ready: false, user: null, profile: null, unverified: null, syncing: false, error: '', banned: '' }
const listeners = new Set()
const setState = (patch) => { state = { ...state, ...patch }; listeners.forEach((f) => f(state)) }
export const account = () => state
export function useAccount() {
  const [s, set] = useState(state)
  useEffect(() => { set(state); listeners.add(set); return () => listeners.delete(set) }, [])
  return s
}

const TEXT = {
  'auth/invalid-credential': _t('Wrong e-mail or password'), 'auth/wrong-password': _t('Wrong e-mail or password'), 'auth/user-not-found': _t('Wrong e-mail or password'),
  'auth/email-already-in-use': _t('This e-mail already has an account — log in instead'), 'auth/invalid-email': _t('Check the e-mail address'),
  'auth/weak-password': _t('The password needs at least 8 characters'), 'auth/too-many-requests': _t('Too many attempts, try again later'),
  'auth/network-request-failed': _t('No internet connection'), 'auth/requires-recent-login': _t('Log in again first'),
  'auth/popup-closed-by-user': _t('Login cancelled'), 'auth/cancelled-popup-request': _t('Login cancelled'),
  'auth/popup-blocked': _t('The browser blocked the login window — allow pop-ups for this site'),
  'auth/account-exists-with-different-credential': _t('This e-mail already has an account — use the same way to log in as before'),
  'auth/user-token-expired': _t('Log in again first'), 'auth/operation-not-allowed': _t('This login is not available yet'), 'auth/user-mismatch': _t('Choose the same account'), 'permission-denied': _t('Not allowed'), unavailable: _t('No internet connection'),
}
const fail = (e) => new Error(TEXT[e.code] || TEXT[String(e.code || '').replace('firestore/', '')] || e.message)

let started = false
export async function startCloud(force = false) {
  // visitors who never logged in do not load the SDK at all
  if (!force && !readLocal('account')) { setState({ ready: true }); return }
  const { A, auth } = await sdk()
  if (started) return
  started = true
  await new Promise((ok) => {
    let first = true
    A.onAuthStateChanged(auth, async (u) => {
      setTimeout(mirrorAuth, 300)
      await applyUser(u)
      if (first) { first = false; ok() }
    })
  })
}

// An e-mail / password account counts only after the address is confirmed (Google already confirms it).
const needsVerify = (u) => !u.emailVerified && u.providerData.some((p) => p.providerId === 'password')

async function applyUser(u) {
  if (!u) { setState({ ready: true, user: null, profile: null, admin: false, unverified: null, banned: '' }); return }
  writeLocal('account', { uid: u.uid })
  if (needsVerify(u)) { setState({ ready: true, user: null, profile: null, admin: false, unverified: { email: u.email } }); return }
  // confirmed after the last login: the security rules need a fresh ID token that says so
  try { if (!(await u.getIdTokenResult()).claims.email_verified) await u.getIdToken(true) } catch { /* offline */ }
  const cached = readLocal('account.profile')
  setState({ unverified: null, user: { uid: u.uid, email: u.email, password: u.providerData.some((p) => p.providerId === 'password'),
    facebook: u.providerData.some((p) => p.providerId === 'facebook.com') },
    profile: cached && cached.uid === u.uid ? cached : null })
  try {
    const profile = await loadProfile()
    // name and level given when the account was created, saved until the e-mail address is confirmed
    const wanted = readLocal('account.wanted')
    if (!profile && wanted && wanted.uid === u.uid) {
      try { await createProfile(wanted.name, wanted.start); removeLocal('account.wanted') } catch (e) { setState({ error: e.message }) }
    }
  } catch { /* offline: keep the cached profile */ }
  setState({ ready: true })
  sync()
}

async function loadProfile() {
  const { F, db } = await sdk()
  // a banned account can do nothing online: say why instead of failing everywhere
  const ban = await F.getDoc(F.doc(db, 'bans', state.user.uid)).catch(() => null)
  if (ban?.exists()) { setState({ banned: ban.data().reason || _t('Blocked by Viborix'), profile: null, admin: false }); return null }
  if (state.banned) setState({ banned: '' })
  const uid = state.user.uid
  const s = await F.getDoc(F.doc(db, 'users', uid))
  let fields = s.exists() ? publicFields(s.data()) : null
  if (fields && !s.data().deleted && fields.visibility === 'private') {
    const own = F.doc(db, 'users', uid, 'private', 'profile')
    if (leaksPrivate(s.data())) {
      // a private profile from before 2.29.0 still has city and bio where everybody can read them: move them to the own copy
      const b = F.writeBatch(db)
      b.set(own, { city: fields.city, bio: fields.bio, updatedAt: F.serverTimestamp() })
      b.update(F.doc(db, 'users', uid), { city: '', bio: '', updatedAt: F.serverTimestamp() })
      await b.commit().catch(() => {})
    } else {
      const c = await F.getDoc(own).catch(() => null)
      if (c?.exists()) fields = { ...fields, city: c.data().city || '', bio: c.data().bio || '' }
    }
  }
  const profile = s.exists() && !s.data().deleted ? { uid, name: s.data().name, start: s.data().start,
    ...fields, photo: !!s.data().photo } : null
  setState({ profile })
  F.getDoc(F.doc(db, 'admins', state.user.uid)).then((x) => setState({ admin: x.exists() }), () => {})
  if (profile) writeLocal('account.profile', profile)
  return profile
}

export async function createProfile(name, start) {
  const { F, db } = await sdk()
  const clean = String(name).trim().replace(/\s+/g, ' ')
  if (clean.length < 2 || clean.length > 30 || clean.includes('/') || /^\.{1,2}$/.test(clean)) throw new Error(_t('The player name needs 2 to 30 characters, without “/”'))
  const key = clean.toLowerCase()
  const uid = state.user.uid
  if ((await F.getDoc(F.doc(db, 'names', key))).exists()) throw new Error(_t('The name {0} is already taken', [clean]))
  const b = F.writeBatch(db)
  b.set(F.doc(db, 'users', uid), { name: clean, key, ...startFields(start), updatedAt: F.serverTimestamp() })
  b.set(F.doc(db, 'names', key), { uid })
  try { await b.commit() } catch (e) { throw fail(e) }
  if (startFields(start).startWish) tell('users', uid)   // the administrators approve or decline it
  await loadProfile()
  sync()
}

export async function register({ email, password, name, start }) {
  if (String(password).length < 8) throw new Error(TEXT['auth/weak-password'])
  const clean = String(name).trim()
  if (clean.length < 2 || clean.length > 30 || clean.includes('/')) throw new Error(_t('The player name needs 2 to 30 characters, without “/”'))
  await startCloud(true)
  const { A, auth } = await sdk()
  try { await A.createUserWithEmailAndPassword(auth, email.trim(), password) } catch (e) { throw fail(e) }
  // the profile is created once the e-mail address is confirmed
  writeLocal('account.wanted', { uid: auth.currentUser.uid, name: clean, start: Number(start) })
  await sendVerification()
}

/** Sends the confirmation link (again) to the e-mail address of the account. */
export async function sendVerification() {
  const { A, auth } = await sdk()
  if (!auth.currentUser) throw new Error(_t('Log in first'))
  // eslint-disable-next-line react-hooks/rules-of-hooks -- a Firebase function, not a React hook
  A.useDeviceLanguage(auth)
  try { await A.sendEmailVerification(auth.currentUser, { url: WEB }) } catch (e) { throw fail(e) }
}

/** After the link in the e-mail was opened: true once the address is confirmed. */
export async function checkVerified() {
  const { auth } = await sdk()
  const u = auth.currentUser
  if (!u) return false
  try { await u.reload() } catch (e) { throw fail(e) }
  if (needsVerify(u)) return false
  await u.getIdToken(true)
  await applyUser(u)
  return true
}

/** Name and level typed when the account was created (until the profile exists). */
export const wantedProfile = () => readLocal('account.wanted')

export async function logIn(email, password) {
  await startCloud(true)
  const { A, auth } = await sdk()
  try { await A.signInWithEmailAndPassword(auth, email.trim(), password) } catch (e) { throw fail(e) }
}

const provider = (A, name) => (name === 'facebook' ? new A.FacebookAuthProvider() : new A.GoogleAuthProvider())
export async function logInWith(name) {
  // the SDK is already loaded by the account page: the pop-up must open directly from the click
  const { A, auth } = await sdk()
  try {
    if (isNative && name === 'google') await nativeGoogle(A, auth)
    else await A.signInWithPopup(auth, provider(A, name))
  } catch (e) { throw fail(e) }
}

export async function resetPassword(email) {
  const { A, auth } = await sdk()
  try { await A.sendPasswordResetEmail(auth, email.trim()) } catch (e) { if (e.code !== 'auth/user-not-found') throw fail(e) }
}

/** Removes everything that came from the online account from this device. */
function clearOnline() {
  writeLocal('players', readLocal('players', []).filter((p) => !p.online))
  writeLocal('matches', readLocal('matches', []).filter((m) => !m.online))
  removeLocal('teams')
  removeLocal('challenges')
  const list = readLocal('tournaments', [])
  list.filter((t) => t.owner).forEach((t) => { removeLocal(`tournament:${t.id}`); removeLocal(`cloud.sent:${t.id}`) })
  writeLocal('tournaments', list.filter((t) => !t.owner))
  for (const k of ['blocks', 'account', 'account.profile', 'account.wanted', 'push.saved', 'cloud.since', 'cloud.stamps', 'cloud.pending', 'cloud.epoch', 'cloud.organising', 'cloud.joins', 'cloud.entries', 'helping']) removeLocal(k)
}

export async function logOut() {
  await flush()
  if (Object.keys(readLocal('cloud.pending', {})).length
    && !(await ask(_t('Some results are not uploaded yet and will be lost. Log out anyway?')))) return
  await dropDevice()
  const { A, auth } = await sdk()
  await A.signOut(auth)
  clearOnline()
  removeLocal('welcome.skip')
  mirrorAuth()
}

export async function deleteAccount(password) {
  const { A, F, auth, db } = await sdk()
  try {
    // deleting needs a fresh login
    if (state.user.password) await A.reauthenticateWithCredential(auth.currentUser, A.EmailAuthProvider.credential(state.user.email, password))
    else await A.reauthenticateWithPopup(auth.currentUser, provider(A, state.user.facebook ? 'facebook' : 'google'))
    const ref = F.doc(db, 'users', state.user.uid)
    const snap = await F.getDoc(ref)
    if (snap.exists() && !snap.data().deleted) {
      const b = F.writeBatch(db)
      const uid = state.user.uid
      b.update(ref, { name: _t('Deleted player'), key: '', deleted: true, city: '', bio: '', photo: false, updatedAt: F.serverTimestamp() })
      b.delete(F.doc(db, 'names', snap.data().key))
      b.delete(F.doc(db, 'photos', uid))
      b.delete(F.doc(db, 'users', uid, 'private', 'profile'))
      b.delete(F.doc(db, 'blocks', uid))
      await b.commit()
      // no more push notifications, on any phone of this account
      const phones = await F.getDocs(F.query(F.collection(db, 'devices'), F.where('uid', '==', uid)))
      await Promise.all(phones.docs.map((x) => F.deleteDoc(x.ref)))
      stopPush()
      // leave every team (a captain's team is closed), and decline open invitations; matches and ratings stay
      const col = F.collection(db, 'teams')
      const [inTeams, invited] = await Promise.all([F.getDocs(F.query(col, F.where('members', 'array-contains', uid))),
        F.getDocs(F.query(col, F.where('invites', 'array-contains', uid)))])
      for (const t of inTeams.docs) {
        const d = t.data()
        if (d.deleted) continue
        await F.updateDoc(t.ref, d.owner === uid ? { deleted: true, updatedAt: F.serverTimestamp() }
          : { members: d.members.filter((x) => x !== uid), updatedAt: F.serverTimestamp() }).catch(() => {})
      }
      const asked = await F.getDocs(F.query(F.collection(db, 'joins'), F.where('uid', '==', uid)))
      for (const j of asked.docs) await F.deleteDoc(j.ref).catch(() => {})
      // call off registrations for tournaments that are still open, and close the own ones
      for (const e of readLocal('cloud.entries', [])) await F.updateDoc(F.doc(db, 'entries', e.id), { status: 'cancelled', by: uid, updatedAt: F.serverTimestamp() }).catch(() => {})
      const signups = await F.getDocs(F.query(F.collection(db, 'signups'), F.where('owner', '==', uid), F.limit(100)))
      for (const s of signups.docs) if (!s.data().deleted && !s.data().tournament) await F.updateDoc(s.ref, { deleted: true, open: false, updatedAt: F.serverTimestamp() }).catch(() => {})
      // invitations for casual play and the names in them, and the organiser links of casual tournaments
      const plays = await F.getDocs(F.query(F.collection(db, 'plays'), F.where('owner', '==', uid)))
      for (const p of plays.docs) await dropPlay(p.id).catch(() => {})
      for (const x of readLocal('tournaments', [])) if (x.owner === uid && readLocal(`help:${x.id}`)) await stopHelpLink(x.id).catch(() => {})
      for (const t of invited.docs) {
        await F.updateDoc(t.ref, { invites: (t.data().invites || []).filter((x) => x !== uid), updatedAt: F.serverTimestamp() }).catch(() => {})
      }
    }
    await A.deleteUser(auth.currentUser)
  } catch (e) { throw fail(e) }
  clearOnline()
}

// ---------------------------------------------------------------- push notifications (this phone)
const PUSH_URL = 'https://push.kakatoa.my.id/notify'
/** A document changed that somebody may want to hear about: the push worker (push/) works out what is new and who gets a
 *  message. In the background; the app never waits for it and a failure changes nothing. */
async function tell(col, id) {
  if (typeof __PUSH__ === 'undefined' || !__PUSH__ || EMULATOR) return
  try {
    const { auth } = await sdk()
    const token = await auth.currentUser.getIdToken()
    await fetch(PUSH_URL, { method: 'POST', keepalive: true, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ col, id }) })
  } catch { /* offline: the next change of this document tells it */ }
}

const WEEK = 7 * 86400000
/** Remember the phone (its messaging token) for this account; written again only when something changed or after a week. */
export async function saveDevice(token) {
  const uid = state.user?.uid
  if (!uid || !state.profile) return
  const old = readLocal('push.saved')
  if (old && old.token === token && old.uid === uid && old.lang === lang() && Date.now() - old.at < WEEK) return
  const { F, db } = await sdk()
  if (old && old.uid === uid && old.token !== token) F.deleteDoc(F.doc(db, 'devices', old.token)).catch(() => {})
  await F.setDoc(F.doc(db, 'devices', token), { uid, lang: lang(), updatedAt: F.serverTimestamp() })
  writeLocal('push.saved', { token, uid, lang: lang(), at: Date.now() })
}

/** Log out or switched off: forget the phone. The token itself also ends, so nothing arrives even when this is offline. */
export async function dropDevice() {
  const old = readLocal('push.saved')
  removeLocal('push.saved')
  stopPush()
  if (!old) return
  const { F, db } = await sdk()
  // without a connection Firestore waits for one: do not hold up the log out
  await Promise.race([F.deleteDoc(F.doc(db, 'devices', old.token)).catch(() => {}), new Promise((ok) => setTimeout(ok, 3000))])
}

// ---------------------------------------------------------------- upload
const organises = (t) => !t.owner || t.owner === state.user?.uid || (!!state.user && readLocal('cloud.organising', []).includes(t.id))
/** The organiser link of a casual tournament that was opened on this device ({ token, expires }), also without an account. */
const helpKey = (id) => { const k = readLocal('helping', {})[id]; return k && k.expires > Date.now() ? k : null }
/** This device changes the tournament only through an organiser link (not as owner or approved co-organiser). */
export const isHelper = (t) => !organises(t) && !!helpKey(t.id)
/** The owner, a co-organiser or somebody with the organiser link may change the tournament. */
export const isMine = (t) => organises(t) || isHelper(t)
export const isOwner = (t) => !t.owner || t.owner === state.user?.uid
const uploading = {}
let timer = null

/** Call after every change of a tournament: remembers it and uploads a moment later. */
export function queueTournament(t) {
  if (!t.owner || !isMine(t)) return
  writeLocal('cloud.pending', { ...readLocal('cloud.pending', {}), [t.id]: Date.now() })
  clearTimeout(timer)
  timer = setTimeout(() => { flush() }, 1200)
}

/** After an administrator reset the online data, forget the old copy instead of uploading it again. */
async function checkEpoch() {
  const { F, db } = await sdk()
  const s = await F.getDoc(F.doc(db, 'meta', 'app'))
  const epoch = s.exists() ? s.data().epoch : 0
  if (epoch !== readLocal('cloud.epoch', 0)) {
    const acc = readLocal('account')
    clearOnline()
    writeLocal('account', acc)
    writeLocal('cloud.epoch', epoch)
    await loadProfile()
  }
}

export async function flush() {
  if (!Object.keys(readLocal('cloud.pending', {})).length) return
  if (state.user) { try { await checkEpoch() } catch (e) { setState({ error: fail(e).message }); return } }
  for (const id of Object.keys(readLocal('cloud.pending', {}))) {
    if (uploading[id]) continue
    const lt = readLocal(`tournament:${id}`)
    if (lt ? !isMine(lt) : !state.user) continue          // not an organiser (any more): sync replaces the local copy
    uploading[id] = true
    const stamp = readLocal('cloud.pending', {})[id]
    try {
      await (lt && isHelper(lt) ? uploadHelp(id) : upload(id))
      const p = readLocal('cloud.pending', {})
      if (p[id] === stamp) { delete p[id]; writeLocal('cloud.pending', p) }   // unchanged while uploading
      setState({ error: '' })
    } catch (e) { setState({ error: fail(e).message }) } finally { uploading[id] = false }
  }
}

/** Upload through the organiser link: only name, scores and settings, and the use of the link in the same transaction. */
async function uploadHelp(id) {
  const { F, db } = await sdk()
  const local = readLocal(`tournament:${id}`)
  const ref = F.doc(db, 'tournaments', id)
  let t = null
  let gone = false
  try {
    await F.runTransaction(db, async (tx) => {
      const s = await tx.get(ref)
      gone = !s.exists() || s.data().deleted
      if (gone) return
      const remote = parseTournament(id, s.data())
      if (s.data().finished) { t = remote; return }   // finished by somebody else: only the owner opens it again
      t = mergeTournament(local, remote)
      tx.update(ref, { name: t.name.slice(0, 100), json: JSON.stringify(t), ...(t.finished ? { finished: true } : {}), updatedAt: F.serverTimestamp() })
      tx.update(F.doc(db, 'helps', helpKey(id).token), { at: F.serverTimestamp() })
    })
  } catch (e) {
    // the owner stopped the link (or it is too old): the tournament stays here to watch, as it is online
    if (!['permission-denied', 'not-found'].includes(e.code)) throw e
    stopHelping(id)
    const s = await F.getDoc(ref)
    t = s.exists() && !s.data().deleted ? parseTournament(id, s.data()) : null
    if (t) writeLocal(`tournament:${id}`, t)
    toast(_t('The organiser link does not work any more. Ask the organiser for a new one.'))
    return
  }
  if (gone) { stopHelping(id); removeLocal(`tournament:${id}`); writeLocal('tournaments', readLocal('tournaments', []).filter((x) => x.id !== id)); return }
  // a score entered during the upload stays; it is uploaded next
  if (t && JSON.stringify(t) !== JSON.stringify(local) && JSON.stringify(readLocal(`tournament:${id}`)) === JSON.stringify(local)) writeLocal(`tournament:${id}`, t)
}

async function upload(id) {
  const { F, db } = await sdk()
  const local = readLocal(`tournament:${id}`)
  const ref = F.doc(db, 'tournaments', id)
  const sent = readLocal(`cloud.sent:${id}`, {})
  if (!local) {
    // deleted on this device: only the owner deletes it online
    const s = await F.getDoc(ref)
    if (s.exists() && s.data().owner === state.user.uid) {
      await F.setDoc(ref, { owner: state.user.uid, name: '', members: [], deleted: true, shared: false, updatedAt: F.serverTimestamp(), json: '{}' })
    }
    return
  }
  // another organiser may have changed it meanwhile: keep the newest settings and, court by court, the newest score
  let t = local
  let gone = false
  let joined = false
  let locked = false   // finished online by somebody else: the rules refuse every write of a co-organiser
  let hold = false     // a co-organiser finishes: the lock comes after the results, or the rules refuse the last ones
  await F.runTransaction(db, async (tx) => {
    const s = await tx.get(ref)
    // deleted online (by the owner on another device, or cancelled by a Viborix administrator): never bring it back
    if (s.exists() && s.data().deleted) { gone = true; return }
    const remote = s.exists() && !s.data().deleted ? parseTournament(id, s.data()) : null
    t = mergeTournament(local, remote)
    // finished online: only the owner may still write (to open it again); the others take the online version
    if (remote?.finished && s.data().finished && t.owner !== state.user.uid) { t = remote; locked = true; return }
    hold = !!t.finished && !!t.rated && t.owner !== state.user.uid
    const members = [...new Set([...Object.values(t.profiles || {}), ...Object.values(sent).flatMap((x) => { const m = JSON.parse(x); return [...m.a, ...m.b] })])]
    const had = s.exists() ? s.data().members || [] : []
    joined = members.some((x) => x !== state.user.uid && !had.includes(x))
    tx.set(ref, { owner: t.owner, name: t.name.slice(0, 100), members, deleted: false, shared: !!t.shared,
      ...(t.finished && !hold ? { finished: true } : {}), updatedAt: F.serverTimestamp(), json: JSON.stringify(t) })
  })
  if (gone) {
    removeLocal(`tournament:${id}`)
    writeLocal('tournaments', readLocal('tournaments', []).filter((x) => x.id !== id))
    return
  }
  if (joined) tell('tournaments', id)
  if (JSON.stringify(t) !== JSON.stringify(local) && JSON.stringify(readLocal(`tournament:${id}`)) === JSON.stringify(local)) writeLocal(`tournament:${id}`, t)
  const s = await F.getDoc(ref)
  writeLocal('cloud.stamps', { ...readLocal('cloud.stamps', {}), [id]: s.data().updatedAt.toMillis() })
  if (!t || !t.rated || locked) return          // a deleted tournament keeps its matches: ratings do not change
  const uid = state.user.uid
  const mine = recordTournament(readLocal('matches', []).filter((m) => m.tournament === id), t)
  const now = {}
  for (const m of mine) {
    const json = JSON.stringify({ ...m, online: undefined, votes: undefined })
    now[m.id] = json
    if (sent[m.id] !== json) {
      const mref = F.doc(db, 'matches', m.id.replaceAll(':', '_'))
      const body = { owner: t.owner, tournament: id, players: [...m.a, ...m.b], deleted: false, updatedAt: F.serverTimestamp(), json }
      const vote = m.votes?.[uid]
      const there = await F.getDoc(mref)
      // an update never touches the votes of the other players
      if (there.exists()) await F.updateDoc(mref, { ...body, ...(there.data().votes ? (vote ? { [`votes.${uid}`]: vote } : {}) : { votes: vote ? { [uid]: vote } : {} }) })
      else await F.setDoc(mref, { ...body, votes: vote ? { [uid]: vote } : {} })
      tell('matches', mref.id)
    }
  }
  for (const mid of Object.keys(sent)) {
    if (now[mid]) continue
    const old = JSON.parse(sent[mid])
    const mref = F.doc(db, 'matches', mid.replaceAll(':', '_'))
    if ((await F.getDoc(mref)).exists()) await F.updateDoc(mref, { players: [...old.a, ...old.b], deleted: true, updatedAt: F.serverTimestamp() })
  }
  writeLocal(`cloud.sent:${id}`, now)
  if (hold) await F.updateDoc(ref, { finished: true, updatedAt: F.serverTimestamp() })
}

const REPAIR_DAYS = 14
/** The owner's phone adds results of his finished matches that never reached the match list: before 2.65.0 the last set
 *  was refused when somebody else (venue admin, other captain) entered it and finished at once. Checked once per finish. */
async function repairResults(uid) {
  const { F, db } = await sdk()
  const done = readLocal('cloud.repaired', {})
  for (const { id } of readLocal('tournaments', [])) {
    const t = readLocal(`tournament:${id}`)
    if (!t?.rated || !t.finished || t.owner !== uid || done[id] === t.finished || readLocal('cloud.pending', {})[id]) continue
    if (Date.now() - Date.parse(t.finished) > REPAIR_DAYS * 86400000) continue
    const docs = (await F.getDocs(F.query(F.collection(db, 'matches'), F.where('tournament', '==', id)))).docs
    const there = new Set(docs.map((s) => s.id))
    const stored = docs.filter((s) => !s.data().deleted).map((s) => parseMatch(`${id}:${s.id.slice(id.length + 1).replaceAll('_', ':')}`, s.data())).filter(Boolean)
    const add = missingResults(t, stored)
    for (const m of add) {
      const mref = F.doc(db, 'matches', m.id.replaceAll(':', '_'))
      const body = { owner: uid, tournament: id, players: [...m.a, ...m.b], deleted: false, updatedAt: F.serverTimestamp(),
        json: JSON.stringify({ ...m, online: undefined, votes: undefined }) }
      if (there.has(mref.id)) await F.updateDoc(mref, body)
      else await F.setDoc(mref, { ...body, votes: {} })
      tell('matches', mref.id)
    }
    if (add.length) {
      const ids = new Set(add.map((m) => m.id))
      writeLocal('matches', [...readLocal('matches', []).filter((m) => !ids.has(m.id)), ...add])
    }
    done[id] = t.finished
    writeLocal('cloud.repaired', done)
  }
}

/** A player confirms (or rejects) the score of one of his matches. */
export async function castVote(m, ok) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  const value = `${ok ? 'ok' : 'no'}:${signature(m)}`
  try {
    await F.updateDoc(F.doc(db, 'matches', m.id.replaceAll(':', '_')), { [`votes.${uid}`]: value, updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  writeLocal('matches', readLocal('matches', []).map((x) => (x.id === m.id ? { ...x, votes: { ...x.votes, [uid]: value } } : x)))
}

// ---------------------------------------------------------------- download
/** Downloaded data is untrusted: accept only well-formed matches whose players are the ones checked by the rules. */
export function parseMatch(id, d) {
  try {
    const m = JSON.parse(d.json)
    const two = (x) => Array.isArray(x) && x.length === 2 && x.every((v) => typeof v === 'string')
    const nums = (x) => Array.isArray(x) && x.length === 2 && x.every((v) => Number.isFinite(v) && v >= 0 && v < 1000)
    if (!two(m.a) || !two(m.b) || [...m.a, ...m.b].join() !== d.players.join()) return null
    if (!nums(m.score) || ![0, 1, 'draw'].includes(m.result) || Number.isNaN(Date.parse(m.date))) return null
    if (m.sets && !(Array.isArray(m.sets) && m.sets.every(nums))) return null
    const out = { id, tournament: d.tournament, event: String(m.event || '').slice(0, 100), round: Number(m.round) || 0, order: Number(m.order) || 0,
      date: String(m.date), a: m.a, b: m.b, score: m.score, sets: m.sets || null, points: !!m.points, result: m.result, online: true,
      votes: Object.fromEntries(d.players.filter((p) => typeof d.votes?.[p] === 'string').map((p) => [p, d.votes[p]])) }
    // a set of a Ranked Team match: always grouped by its own tournament, with the fixed team factor
    const tm = m.team
    if (m.group !== undefined || tm !== undefined) {
      const ok = m.group === d.tournament && tm && typeof tm.a === 'string' && typeof tm.b === 'string' && tm.a.length <= 64 && tm.b.length <= 64
        && Number.isInteger(tm.n) && tm.n >= TEAM_MIN && tm.n <= TEAM_MAX
      if (!ok) return null
      Object.assign(out, { group: d.tournament, team: { a: tm.a, b: tm.b, n: tm.n, ...(tm.legs === 1 ? { legs: 1 } : {}), ...(tm.winBy === 'sets' ? { winBy: 'sets' } : {}), ...(tm.bestOf === 3 ? { bestOf: 3 } : {}), ...(typeof tm.brand === 'string' && /^[a-z0-9-]{2,40}$/.test(tm.brand) ? { brand: tm.brand } : {}) }, factor: m.decider ? 0 : TEAM_FACTOR, ...(m.decider ? { decider: true } : {}) })
      if (typeof m.venue === 'string' && m.venue.trim()) out.venue = m.venue.trim().slice(0, 60)
      if (typeof m.scoredAt === 'string' && !Number.isNaN(Date.parse(m.scoredAt))) out.scoredAt = m.scoredAt
      if (typeof m.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(m.day)) out.day = m.day
    }
    // a tournament with registered pairs: counts by itself after 24 hours, like a team match
    if (m.group === undefined && m.auto === true) {
      out.auto = true
      if (typeof m.scoredAt === 'string' && !Number.isNaN(Date.parse(m.scoredAt))) out.scoredAt = m.scoredAt
    }
    return out
  } catch { return null }
}

export function parseTournament(id, d) {
  try {
    const t = JSON.parse(d.json)
    const names = new Set(t.players)
    const ok = Array.isArray(t.players) && Array.isArray(t.rounds) && t.players.every((p) => typeof p === 'string')
      && t.rounds.every((r) => Array.isArray(r.byes) && Array.isArray(r.matches) && r.matches.every((m) => [m.a, m.b].every((x) => (x === null && Array.isArray(m.src)) || (Array.isArray(x)
        && x.length === 2 && x.every((p) => names.has(p))))))
      && (t.kind !== 'cup' || (Array.isArray(t.teams) && Array.isArray(t.groups) && t.teams.every((x) => Array.isArray(x.players) && x.players.every((p) => names.has(p)))))
    return ok && t.id === id ? { ...t, owner: d.owner, shared: !!d.shared } : null
  } catch { return null }
}

let syncing = null
const RETRY = [5000, 15000, 45000]
let retries = 0
let retryTimer = null
export function sync() {
  if (!state.user) return Promise.resolve()
  if (!syncing) syncing = doSync().then(() => { retries = 0; setState({ error: '' }) }, (e) => {
    const lost = e?.code === 'unavailable'
    setState({ error: lost && navigator.onLine !== false ? _t('the server did not answer, trying again') : fail(e).message })
    // a short break of the connection: try again after 5, 15 and 45 seconds instead of showing it until the next regular sync
    if (lost && retries < RETRY.length) { clearTimeout(retryTimer); retryTimer = setTimeout(() => sync(), RETRY[retries++]) }
  }).finally(() => { syncing = null; setState({ syncing: false }) })
  return syncing
}

/** An own change of a team or challenge that the server accepted: show it at once (patch: the changed fields, or the whole
 *  row of a new one) instead of after a complete sync, which takes many requests one after the other. The sync still runs,
 *  in the background; one that was already running may have read the old state, so then another one follows. */
function showOwn(key, id, patch) {
  writeLocal(key, patchRow(readLocal(key, []), id, patch))
  if (syncing) syncing.then(() => sync())
  else sync()
}

async function doSync() {
  setState({ syncing: true })
  const { F, db } = await sdk()
  const uid = state.user.uid
  await checkEpoch()
  await flush()
  const since = readLocal('cloud.since', {})
  // only what changed since the last sync (one minute overlap)
  const news = async (name) => {
    const q = F.query(F.collection(db, name), F.where('updatedAt', '>', F.Timestamp.fromMillis(Math.max(0, (since[name] || 0) - 60000))))
    const docs = (await F.getDocs(q)).docs
    for (const s of docs) since[name] = Math.max(since[name] || 0, s.data().updatedAt.toMillis())
    return docs
  }
  const users = await news('users')
  if (users.length) {
    const map = new Map(readLocal('players', []).map((p) => [p.id, p]))
    for (const s of users) {
      const d = s.data()
      map.set(s.id, { id: s.id, name: d.name, start: d.start, ...(d.startWish ? { startWish: d.startWish } : {}), online: true, deleted: !!d.deleted, ...publicFields(d), photo: !!d.photo,
        photoAt: d.photo ? d.updatedAt.toMillis() : 0,
        ...(d.plan ? { plan: d.plan, planUntil: d.planUntil?.toMillis() || 0 } : {}) })
    }
    // the own private city and bio are not in the shared document; this device knows them from the own copy
    const own = map.get(uid)
    if (own && state.profile?.visibility === 'private') map.set(uid, { ...own, city: state.profile.city || '', bio: state.profile.bio || '' })
    writeLocal('players', [...map.values()])
  }
  loadBlocks().catch(() => {})
  const teams = await news('teams')
  if (teams.length) {
    const map = new Map(readLocal('teams', []).map((x) => [x.id, x]))
    for (const s of teams) {
      const x = parseTeam(s.id, s.data())
      if (x) map.set(s.id, x)
      else map.delete(s.id)
    }
    writeLocal('teams', [...map.values()])
  }
  const chs = await news('challenges')
  if (chs.length) {
    const map = new Map(readLocal('challenges', []).map((x) => [x.id, x]))
    for (const s of chs) {
      const x = parseChallenge(s.id, s.data())
      if (x) map.set(s.id, x)
      else map.delete(s.id)
    }
    writeLocal('challenges', [...map.values()])
  }
  const found = await news('matches')
  if (found.length) {
    const map = new Map(readLocal('matches', []).map((m) => [m.id, m]))
    for (const s of found) {
      const id = `${s.data().tournament}:${s.id.slice(s.data().tournament.length + 1).replaceAll('_', ':')}`
      const m = s.data().deleted ? null : parseMatch(id, s.data())
      if (m) map.set(id, m)
      else map.delete(id)
    }
    writeLocal('matches', [...map.values()])
  }
  writeLocal('cloud.since', since)

  const col = F.collection(db, 'tournaments')
  const [own, joined] = await Promise.all([F.getDocs(F.query(col, F.where('owner', '==', uid), F.limit(100))),
    F.getDocs(F.query(col, F.where('members', 'array-contains', uid), F.limit(100)))])
  // tournaments this user runs together with their owner
  const org = await F.getDocs(F.query(F.collection(db, 'organisers'), F.where('uid', '==', uid), F.limit(100)))
  const organising = org.docs.map((x) => x.data().tournament)
  writeLocal('cloud.organising', organising)
  // people who wait for this owner's approval (shown in the notifications)
  const asking = await F.getDocs(F.query(F.collection(db, 'joins'), F.where('owner', '==', uid), F.limit(100))).catch(() => null)
  if (asking) writeLocal('cloud.joins', asking.docs.map(parseJoin))
  // registrations for tournaments of this player (partner invitations in the notifications, own list on the Tournament page)
  const entered = await F.getDocs(F.query(F.collection(db, 'entries'), F.where('players', 'array-contains', uid), F.limit(200))).catch(() => null)
  if (entered) writeLocal('cloud.entries', entered.docs.map((s) => parseEntry(s.id, s.data())).filter((e) => e && ACTIVE.includes(e.status)))
  const stamps = readLocal('cloud.stamps', {})
  // removed as co-organiser: own changes that were not uploaded are replaced by the online version
  const pending = readLocal('cloud.pending', {})
  const dropped = Object.keys(pending).filter((tid) => { const lt = readLocal(`tournament:${tid}`); return lt && !isMine(lt) })
  for (const tid of dropped) { delete pending[tid]; delete stamps[tid] }
  writeLocal('cloud.pending', pending)
  const known = new Set([...own.docs, ...joined.docs].map((x) => x.id))
  const ids = [...new Set([...organising, ...dropped])].filter((x) => !known.has(x))
  const extra = (await Promise.all(ids.map((x) => F.getDoc(F.doc(db, 'tournaments', x))))).filter((x) => x.exists())
  let list = readLocal('tournaments', [])
  for (const s of new Map([...own.docs, ...joined.docs, ...extra].map((x) => [x.id, x])).values()) {
    const d = s.data()
    const at = d.updatedAt.toMillis()
    if (readLocal('cloud.pending', {})[s.id] || stamps[s.id] >= at) continue
    stamps[s.id] = at
    if (d.deleted) { removeLocal(`tournament:${s.id}`); list = list.filter((x) => x.id !== s.id); continue }
    const t = parseTournament(s.id, d)
    if (!t) continue
    writeLocal(`tournament:${s.id}`, t)
    const row = { id: t.id, name: t.name, format: t.format, kind: t.kind, players: t.players.length, createdAt: t.createdAt, owner: t.owner }
    list = list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? row : x)) : [row, ...list]
  }
  writeLocal('cloud.stamps', stamps)
  writeLocal('tournaments', list)
  await repairResults(uid).catch(() => {})   // tried again at the next sync
  await joinRevealed(uid)
}

// ---------------------------------------------------------------- Ranked Team
/** Downloaded team: name, captain (owner) and roster of 1 … 10 accounts; the captain is always in the roster. */
export function parseTeam(id, d) {
  const ok = typeof d.name === 'string' && d.name.length >= 2 && d.name.length <= 30 && typeof d.owner === 'string'
    && Array.isArray(d.members) && d.members.length <= ROSTER_MAX && d.members.every((x) => typeof x === 'string')
    && Number.isFinite(d.start) && d.start >= 0.5 && d.start <= 7
  if (!ok) return null
  const invites = Array.isArray(d.invites) ? d.invites.filter((x) => typeof x === 'string') : []
  const vices = Array.isArray(d.vices) ? d.vices.filter((x) => x !== d.owner && d.members.includes(x)) : []
  return { id, name: d.name, owner: d.owner, members: [...d.members], invites, vices, start: d.start, deleted: !!d.deleted,
    createdAt: d.createdAt?.toMillis?.() ?? null }
}

const teamText = (name) => String(name || '').trim().replace(/\s+/g, ' ')

/** The captain creates a team. members: account ids (the captain included), start: average level of the roster now
 *  (kept for the record; the team's strength is always the average level of its players). A team has no format: it
 *  is chosen per match (2.47.0). vices: the vice-captains (null = as they are); only members count. */
export async function saveTeam({ id = null, name, members, start, max = ROSTER_MAX, vices = null }) {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  if (!uid) throw new Error(_t('Log in first'))
  const clean = teamText(name)
  if (clean.length < 2 || clean.length > 30) throw new Error(_t('The team name needs 2 to 30 characters'))
  const list = [...new Set(members)]
  if (!list.includes(uid)) throw new Error(_t('The captain plays in the team'))
  const most = Math.min(ROSTER_MAX, max)
  if (list.length > most) throw new Error(_t('A team has at most {0} players', [most]))
  const ref = id ? F.doc(db, 'teams', id) : F.doc(F.collection(db, 'teams'))
  // nobody joins without saying yes: new players are invited, they accept in their own app
  let now = null
  if (id) {
    try { const snap = await F.getDoc(ref); now = snap.exists() ? snap.data() : null } catch (e) { throw fail(e) }
    if (!now) throw new Error(_t('This team no longer exists'))
  }
  const roster = rosterChange(list, now, uid)
  const body = { owner: uid, name: clean, members: roster.members, invites: roster.invites, deleted: false, updatedAt: F.serverTimestamp() }
  // a vice-captain taken out of the roster is no longer one, also when he is invited again later
  const deputies = vices || now?.vices
  if (id && deputies) body.vices = deputies.filter((x) => x !== uid && roster.members.includes(x))
  try {
    if (id) await F.updateDoc(ref, body)
    else await F.setDoc(ref, { ...body, start: Math.round(Number(start) * 100) / 100, createdAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  tell('teams', ref.id)
  const shown = { name: clean, members: roster.members, invites: roster.invites, ...(body.vices ? { vices: body.vices } : {}) }
  showOwn('teams', ref.id, id ? shown : { ...shown, owner: uid, vices: [], start: Math.round(Number(start) * 100) / 100, deleted: false, createdAt: Date.now() })
  return ref.id
}

/** An invited player joins the team (yes = true) or declines the invitation. The answer is on the screen at once, before
 *  the server has it; when the server refuses it or cannot be reached, the invitation comes back and the error is thrown. */
export async function answerInvite(team, yes) {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  if (!uid) throw new Error(_t('Log in first'))
  const ref = F.doc(db, 'teams', team.id)
  const without = (list) => (list || []).filter((x) => x !== uid)
  const show = (patch) => writeLocal('teams', patchRow(readLocal('teams', []), team.id, patch))
  let now = null
  show((t) => ({ invites: without(t.invites), ...(yes ? { members: [...without(t.members), uid] } : {}) }))
  try {
    await F.runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data()
      if (!d || d.deleted || !(d.invites || []).includes(uid)) throw new Error(_t('This invitation is no longer open'))
      now = { invites: without(d.invites), ...(yes ? { members: [...d.members, uid] } : {}) }
      tx.update(ref, { ...now, updatedAt: F.serverTimestamp() })
    })
  } catch (e) {
    show((t) => ({ invites: [...without(t.invites), uid], members: without(t.members) }))
    if (!e?.code) sync()   // no longer open: the copy on this device is old
    throw e?.code ? fail(e) : e
  }
  tell('teams', team.id)
  showOwn('teams', team.id, now)
}

/** The captain names a member vice-captain (on = true) or takes the role back. */
export async function setVice(team, player, on) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  try {
    await F.updateDoc(F.doc(db, 'teams', team.id), { vices: on ? F.arrayUnion(player) : F.arrayRemove(player), updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  showOwn('teams', team.id, (t) => ({ vices: [...(t.vices || []).filter((x) => x !== player), ...(on ? [player] : [])] }))
}

/** The captain deletes the team (its matches and ratings stay), or a player leaves it. */
export async function leaveTeam(team) {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  const ref = F.doc(db, 'teams', team.id)
  try {
    if (team.owner === uid) await F.updateDoc(ref, { deleted: true, updatedAt: F.serverTimestamp() })
    else await F.updateDoc(ref, { members: team.members.filter((x) => x !== uid), ...((team.vices || []).includes(uid) ? { vices: F.arrayRemove(uid) } : {}), updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  showOwn('teams', team.id, team.owner === uid ? { deleted: true }
    : (t) => ({ members: t.members.filter((x) => x !== uid), vices: (t.vices || []).filter((x) => x !== uid) }))
}

/** Viborix administrator: removes a team for good (offensive name, abuse). Played matches and ratings stay. */
export async function deleteTeam(id) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(F.doc(db, 'teams', id)) } catch (e) { throw fail(e) }
  writeLocal('teams', readLocal('teams', []).filter((t) => t.id !== id))
}

// ---------------------------------------------------------------- public profile, report, block
/** Saves city, bio and private / public of the own profile. */
export async function saveProfile(fields) {
  const { F, db } = await sdk()
  if (!state.user || !state.profile) throw new Error(_t('Log in first'))
  const uid = state.user.uid
  // a private profile: city and bio only in the own copy, never in the document other players read
  const { pub, own } = splitProfile(fields)
  const b = F.writeBatch(db)
  b.update(F.doc(db, 'users', uid), { ...pub, updatedAt: F.serverTimestamp() })
  if (own) b.set(F.doc(db, 'users', uid, 'private', 'profile'), { ...own, updatedAt: F.serverTimestamp() })
  else b.delete(F.doc(db, 'users', uid, 'private', 'profile'))
  try { await b.commit() } catch (e) { throw fail(e) }
  await loadProfile()
  await sync()
}

/** Sets the profile photo (JPEG data URL from photoFromFile) or removes it (null). */
export async function savePhoto(data) {
  const { F, db } = await sdk()
  if (!state.user || !state.profile) throw new Error(_t('Log in first'))
  const uid = state.user.uid
  if (data && (data.length > PHOTO_MAX || !data.startsWith('data:image/jpeg;base64,'))) throw new Error(_t('This photo is too big'))
  const b = F.writeBatch(db)
  if (data) b.set(F.doc(db, 'photos', uid), { data, updatedAt: F.serverTimestamp() })
  else b.delete(F.doc(db, 'photos', uid))
  b.update(F.doc(db, 'users', uid), { photo: !!data, updatedAt: F.serverTimestamp() })
  try { await b.commit() } catch (e) { throw fail(e) }
  // this device knows the new photo already: every avatar of the account shows it at once (no extra read)
  photos.set(uid, { at: Date.now(), data: data || null })
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('viborix:photo', { detail: uid }))
  await loadProfile()
  await sync()
}

/** Square crop in the middle, PHOTO_SIZE px, JPEG: a few dozen kB, small enough for a Firestore document. */
export async function photoFromFile(file, size = 256) {
  if (!file || !/^image\//.test(file.type)) throw new Error(_t('Choose a photo'))
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(_t('This photo cannot be opened'))); i.src = url })
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    const c = document.createElement('canvas')
    c.width = size; c.height = size
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size)
    for (const q of [0.85, 0.7, 0.55, 0.4]) {
      const data = c.toDataURL('image/jpeg', q)
      if (data.length <= PHOTO_MAX) return data
    }
    throw new Error(_t('This photo is too big'))
  } finally { URL.revokeObjectURL(url) }
}

// photos are read only when a profile shows them (key: account id + time of the last change)
const photos = new Map()
export async function loadPhoto(uid, at = 0) {
  const hit = photos.get(uid)
  if (hit && hit.at >= at) return hit.data
  const { F, db } = await sdk()
  let data = null
  try { const s = await F.getDoc(F.doc(db, 'photos', uid)); data = s.exists() ? s.data().data : null } catch { data = null }
  photos.set(uid, { at, data })
  return data
}

/** Sends a report to the Viborix administrators. */
export async function report(input) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  const body = reportBody(input, state.user.uid)
  try { tell('reports', (await F.addDoc(F.collection(db, 'reports'), { ...body, by: state.user.uid, createdAt: F.serverTimestamp() })).id) } catch (e) { throw fail(e) }
}

async function loadBlocks() {
  const { F, db } = await sdk()
  if (!state.user) return
  const s = await F.getDoc(F.doc(db, 'blocks', state.user.uid))
  writeLocal('blocks', s.exists() ? s.data().list : [])
}

/** Blocks (on = true) or unblocks a player: they disappear from search and ratings, and their profile is hidden. */
export async function setBlocked(id, on) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  if (id === state.user.uid) throw new Error(_t('You cannot block yourself'))
  const list = toggleBlock(readLocal('blocks', []), id, on)
  try { await F.setDoc(F.doc(db, 'blocks', state.user.uid), { list, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
  writeLocal('blocks', list)
}

/** Administrator: open reports, newest first. */
export async function openReports() {
  const { F, db } = await sdk()
  const q = F.query(F.collection(db, 'reports'), F.where('status', '==', 'open'), F.limit(100))
  try {
    return (await F.getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data(), createdAt: d.data().createdAt?.toMillis?.() ?? 0 }))
      .sort((a, b) => b.createdAt - a.createdAt)
  } catch (e) { throw fail(e) }
}

export async function closeReport(id, status) {
  const { F, db } = await sdk()
  try { await F.updateDoc(F.doc(db, 'reports', id), { status }) } catch (e) { throw fail(e) }
}

/** Administrator: removes the photo, city and bio of a reported player. */
export async function clearPublicProfile(uid) {
  const { F, db } = await sdk()
  const b = F.writeBatch(db)
  b.update(F.doc(db, 'users', uid), { city: '', bio: '', photo: false, updatedAt: F.serverTimestamp() })
  b.delete(F.doc(db, 'photos', uid))
  b.delete(F.doc(db, 'users', uid, 'private', 'profile'))
  try { await b.commit() } catch (e) { throw fail(e) }
  photos.delete(uid)
  await sync()
}

/** Administrator: approves the starting level above START_MAX a player asked for, or declines it (the player keeps the
 *  level he started with). Ratings are replayed from the start, so matches already played are recalculated too. */
export async function decideStart(uid, startWish, approve) {
  const { F, db } = await sdk()
  try {
    await F.updateDoc(F.doc(db, 'users', uid), { ...(approve ? { start: startWish } : {}), startWish: F.deleteField(), updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  await sync()
}

/** Administrator, once after 2.29.0: private profiles from before still have city and bio in the readable document.
 *  Moves them to the owner's own copy. Returns how many profiles were moved. */
export async function movePrivateProfiles(progress = () => {}) {
  const { F, db } = await sdk()
  const docs = (await F.getDocs(F.query(F.collection(db, 'users'), F.where('visibility', '==', 'private')))).docs.filter((d) => leaksPrivate(d.data()))
  for (let i = 0; i < docs.length; i += 200) {
    progress(_t('Moving {0}/{1}…', [i, docs.length]))
    const b = F.writeBatch(db)
    for (const d of docs.slice(i, i + 200)) {
      const f = publicFields(d.data())
      b.set(F.doc(db, 'users', d.id, 'private', 'profile'), { city: f.city, bio: f.bio, updatedAt: F.serverTimestamp() })
      b.update(d.ref, { city: '', bio: '', updatedAt: F.serverTimestamp() })
    }
    try { await b.commit() } catch (e) { throw fail(e) }
  }
  await sync()
  return docs.length
}

// ---------------------------------------------------------------- Startomic matchmaking
// refused by the rules: also when one captain blocked the other (which side is not told)
const notPossible = (e) => (/permission/i.test(e?.code || e?.message || '') ? new Error(_t('This match is not possible with this team. Choose another team.')) : fail(e))
const chDoc = (F, db, id, ...rest) => F.doc(db, 'challenges', id, ...rest)
const ts = (F) => ({ updatedAt: F.serverTimestamp() })

/** A captain challenges another team (opp) or, without opp, posts an open slot on the "Find an opponent" board. The
 *  match is played at a partner court booked by his team: booking (pending or confirmed) gives format, court and time. */
export async function sendChallenge({ team, opp = null, booking, venueName = '' }) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  if (!booking) throw new Error(_t('Book a partner court first: the challenge uses that booking'))
  const n = FORMATS[booking.format]?.size
  const ref = F.doc(F.collection(db, 'challenges'))
  const body = { a: team.id, b: opp ? opp.id : '', names: [team.name, opp ? opp.name : ''], n, booking: booking.id,
    venue: teamText(venueName).slice(0, 60), date: booking.date, time: hourLabel(booking.hour), status: opp ? 'sent' : 'open',
    locks: [false, false], host: '', match: '', invite: '' }
  try { await F.setDoc(ref, { ...body, createdAt: F.serverTimestamp(), ...ts(F) }) } catch (e) { throw notPossible(e) }
  tell('challenges', ref.id)
  showOwn('challenges', ref.id, { ...body, poster: 0, createdAt: Date.now(), updatedAt: Date.now() })
  return ref.id
}

/** The home captain names the opponent of his booking once a challenge is accepted (or '' when it falls through). */
export async function setBookingOpponent(bookingId, team) {
  const { F, db } = await sdk()
  try { await F.updateDoc(F.doc(db, 'bookings', bookingId), { opponent: team, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}

/** Changes the status of a challenge: take an open slot (team), answer or cancel. */
export async function updateChallenge(c, status, extra = {}) {
  const { F, db } = await sdk()
  const body = { status }
  if (extra.team) Object.assign(body, { b: extra.team.id, names: [c.names[0], extra.team.name] })
  try { await F.updateDoc(chDoc(F, db, c.id), { ...body, ...ts(F) }) } catch (e) { throw extra.team ? notPossible(e) : fail(e) }
  tell('challenges', c.id)
  showOwn('challenges', c.id, { ...body, updatedAt: Date.now() })
}

/** What this user may see of a challenge right now: the lineups he can read, his own pick and (for a captain: uids =
 *  his roster) the picks of his players. picks: uid → 'a' | 'b' | 'other' (said "I play" for the other team) */
export async function loadChallenge(c, uids = []) {
  const { F, db } = await sdk()
  const get = async (...p) => { try { const s = await F.getDoc(chDoc(F, db, c.id, ...p)); return s.exists() ? s.data() : null } catch { return undefined } }
  const [a, b] = await Promise.all([get('lineups', 'a'), get('lineups', 'b')])
  const lineups = {}
  for (const [side, d] of [['a', a], ['b', b]]) if (d && Array.isArray(d.players)) lineups[side] = { players: d.players, locked: !!d.locked }
  const want = [...new Set([...uids, state.user?.uid].filter(Boolean))]
  const picks = {}
  await Promise.all(want.map(async (u) => {
    const d = await get('picks', u)
    if (d === undefined) picks[u] = 'other'
    else if (d && ['a', 'b'].includes(d.side)) picks[u] = d.side
  }))
  return { lineups, picks }
}

/** The captain saves his lineup (ordered: 1-2, 2-3 … are the pairs); locked = final. His own "I play" goes with it. */
export async function saveLineup(c, side, players, locked) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  const locks = side === 'a' ? [locked, !!c.locks?.[1]] : [!!c.locks?.[0], locked]
  try {
    if (locked && players.includes(uid)) {
      const mine = await F.getDoc(chDoc(F, db, c.id, 'picks', uid))
      if (!mine.exists()) await F.setDoc(chDoc(F, db, c.id, 'picks', uid), { side, ...ts(F) })
    }
    // the lineup stays sealed; the challenge only shows whether it is locked
    const b = F.writeBatch(db)
    b.set(chDoc(F, db, c.id, 'lineups', side), { players, locked, ...ts(F) })
    b.update(chDoc(F, db, c.id), { locks, ...ts(F) })
    await b.commit()
  } catch (e) { throw fail(e) }
  tell('challenges', c.id)
  showOwn('challenges', c.id, { locks, updatedAt: Date.now() })
}

/** A player says "I play" for his side (on = true) or takes it back. */
export async function setPick(c, side, on) {
  const { F, db } = await sdk()
  const ref = chDoc(F, db, c.id, 'picks', state.user.uid)
  try { if (on) await F.setDoc(ref, { side, ...ts(F) }); else await F.deleteDoc(ref) } catch (e) { throw fail(e) }
}

/** Both lineups are locked: reveal them and create the team match (this captain hosts it; the other captain joins
 *  as co-organiser through the revealed challenge, see joinRevealed). make(challenge, lineups) → the new tournament. */
export async function revealChallenge(c, make) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  const ref = chDoc(F, db, c.id)
  let won = false
  try {
    await F.runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data()
      won = d.status === 'accepted'
      if (won) tx.update(ref, { status: 'revealed', host: uid, match: `tc${c.id}`, ...ts(F) })
    })
  } catch (e) { throw fail(e) }
  if (!won) { await sync(); return null }
  tell('challenges', c.id)
  return hostMatch({ ...c, status: 'revealed', host: uid, match: `tc${c.id}` }, make)
}

/** The host creates the team match of a revealed challenge (again, if that did not finish the first time). */
export async function hostMatch(c, make) {
  const uid = state.user.uid
  const tid = c.match
  let t = readLocal(`tournament:${tid}`)
  if (!t) {
    const { lineups } = await loadChallenge(c)
    if (!lineups.a || !lineups.b) throw new Error(_t('The lineups could not be read, try again'))
    t = make(c, lineups)
    Object.assign(t, { id: tid, owner: uid, booking: c.booking })
    writeLocal(`tournament:${tid}`, t)
    writeLocal('tournaments', [{ id: t.id, name: t.name, format: t.format, kind: t.kind, players: t.players.length, createdAt: t.createdAt, owner: uid },
      ...readLocal('tournaments', []).filter((x) => x.id !== tid)])
    writeLocal('cloud.pending', { ...readLocal('cloud.pending', {}), [tid]: Date.now() })
  }
  await flush()
  await clearChallengeInvite(c)
  await sync()
  return t
}

/** Apps before 2.43.2 stored an invitation token in the challenge, which every player can read: the host removes it
 *  and the invitation itself (the other captain joins without it, see joinRevealed). */
async function clearChallengeInvite(c) {
  if (!c.invite || c.host !== state.user?.uid) return
  const { F, db } = await sdk()
  await F.deleteDoc(F.doc(db, 'invites', c.invite)).catch(() => {})
  await F.updateDoc(chDoc(F, db, c.id), { invite: '', ...ts(F) }).catch(() => {})
}

/** The other captain of a revealed challenge becomes co-organiser of its team match by himself (no invitation needed:
 *  the security rules check that he is captain or vice-captain of one of the two teams). The host clears tokens of older apps. */
async function joinRevealed(uid) {
  const teams = new Map(readLocal('teams', []).map((t) => [t.id, t]))
  const organising = readLocal('cloud.organising', [])
  for (const c of readLocal('challenges', [])) {
    if (c.status === 'revealed' && c.invite && c.host === uid) await clearChallengeInvite(c)
    if (c.status !== 'revealed' || !c.match || c.host === uid || organising.includes(c.match)) continue
    if (!runsTeam(teams.get(c.a), uid) && !runsTeam(teams.get(c.b), uid)) continue
    if (c.updatedAt && c.updatedAt < Date.now() - 7 * 86400000) continue
    try { await joinTournament(c.match, `challenge:${c.id}`) } catch { /* try again at the next sync */ }
  }
}

/** Venue panel: the admin of the venue opens a revealed team match on his courts to enter its scores (the rules check the
 *  booking). Returns the id of the match. */
export async function scoreAsVenue(c) {
  const mine = readLocal(`tournament:${c.match}`)
  if (!mine || !isMine(mine)) await joinTournament(c.match, `venue:${c.id}`)
  return c.match
}

// ---------------------------------------------------------------- partner courts (Startomic)
const ms = (t) => t?.toMillis?.() ?? null

export function parseVenue(id, d) {
  if (typeof d.name !== 'string' || !Number.isInteger(d.courts)) return null
  return { id, name: d.name, city: d.city || '', address: d.address || '', maps: d.maps || '', whatsapp: d.whatsapp || '',
    courts: d.courts, open: d.open, close: d.close, tz: d.tz, formats: [...(d.formats || [])], priceNote: d.priceNote || '',
    admins: [...(d.admins || [])], active: !!d.active, exclusive: !!d.exclusive, pending: !!d.pending, requestedBy: d.requestedBy || '',
    courtNames: cleanCourtNames(d.courtNames, d.courts) }
}

export function parseBooking(id, d) {
  return { id, venue: d.venue, format: d.format, date: d.date, month: d.month, hour: d.hour, hours: d.hours, courts: [...d.courts],
    start: ms(d.start), team: d.team, captain: d.captain, opponent: d.opponent || '', status: d.status, expiresAt: ms(d.expiresAt),
    reason: d.reason || '', decidedBy: d.decidedBy || '', createdAt: ms(d.createdAt) }
}

/** Live list of partner venues. cb(venues) */
export async function watchVenues(cb) {
  const { F, db } = await sdk()
  const col = F.collection(db, 'venues')
  // everybody sees active venues; inactive and pending ones only their venue admins and the administrators
  let key = null
  let offs = []
  let parts = {}
  const send = () => cb([...new Map(Object.values(parts).flat().map((v) => [v.id, v])).values()].sort((a, b) => a.name.localeCompare(b.name)))
  const listen = (name, q) => F.onSnapshot(q, (s) => { parts[name] = s.docs.map((x) => parseVenue(x.id, x.data())).filter(Boolean); send() }, () => { parts[name] = []; send() })
  const follow = (st) => {
    const uid = st.user?.uid || ''
    const k = `${uid}|${st.admin}`
    if (k === key) return
    key = k
    offs.forEach((u) => u())
    parts = {}
    offs = [st.admin ? listen('all', col) : listen('active', F.query(col, F.where('active', '==', true)))]
    if (uid && !st.admin) offs.push(listen('mine', F.query(col, F.where('admins', 'array-contains', uid))))
  }
  follow(state)
  listeners.add(follow)
  return () => { listeners.delete(follow); offs.forEach((u) => u()) }
}

/** Viborix administrator: add (id null) or change a partner venue. */
export async function saveVenue(v) {
  const maps = cleanMaps(v.maps)
  const { F, db } = await sdk()
  const ref = v.id ? F.doc(db, 'venues', v.id) : F.doc(F.collection(db, 'venues'))
  const int = (x) => Math.round(Number(x))
  const body = { name: String(v.name).trim(), city: cleanCity(v.city), address: String(v.address || '').trim(), maps,
    whatsapp: String(v.whatsapp || '').trim(), courts: int(v.courts), open: int(v.open), close: int(v.close), tz: int(v.tz), formats: [...v.formats],
    priceNote: String(v.priceNote || '').trim(), admins: [...new Set(v.admins)], active: !!v.active, exclusive: !!v.exclusive, updatedAt: F.serverTimestamp(),
    ...(v.pending ? { pending: true } : {}), ...(v.requestedBy ? { requestedBy: v.requestedBy } : {}),
    ...(v.courtNames?.some(Boolean) ? { courtNames: cleanCourtNames(v.courtNames, int(v.courts)) } : {}) }
  try {
    await F.setDoc(ref, body)
    // exclusive cities follow the venues: one document per city that has an active exclusive venue
    const all = (await F.getDocs(F.collection(db, 'venues'))).docs.map((x) => parseVenue(x.id, x.data())).filter(Boolean)
    const want = {}
    for (const x of all) if (x.active && x.exclusive && x.city) (want[cityKey(x.city)] ||= []).push(x.id)
    const have = (await F.getDocs(F.collection(db, 'cities'))).docs.map((x) => x.id)
    const w = F.writeBatch(db)
    for (const [k, venues] of Object.entries(want)) w.set(F.doc(db, 'cities', k), { venues: venues.sort(), updatedAt: F.serverTimestamp() })
    for (const k of have) if (!want[k]) w.delete(F.doc(db, 'cities', k))
    await w.commit()
  } catch (e) { throw fail(e) }
  tell('venues', ref.id)
  return ref.id
}

/** Venue admin (or Viborix administrator): the names of the courts, index 0 = court 1. */
export async function saveCourtNames(venue, names) {
  const courtNames = checkCourtNames(names, venue.courts)
  const { F, db } = await sdk()
  try { await F.updateDoc(F.doc(db, 'venues', venue.id), { courtNames, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}

/** "Register your venue": a signed-in owner or staff member sends (id null) or changes a pending request. Returns the id. */
export async function requestVenue(f) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  const body = cleanVenueRequest(f, state.user.uid)
  const ref = f.id ? F.doc(db, 'venues', f.id) : F.doc(F.collection(db, 'venues'))
  try { await F.setDoc(ref, { ...body, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
  tell('venues', ref.id)
  return ref.id
}

/** The requester withdraws a pending request, or a Viborix administrator rejects it (the request is deleted). */
export async function dropVenueRequest(id) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(F.doc(db, 'venues', id)) } catch (e) { throw fail(e) }
}

/** Viborix administrator: approve a pending venue; it becomes an active partner with the requester as venue admin. */
export const approveVenue = (v) => saveVenue({ ...v, pending: false, active: true })

/** App settings (config/app): { latest, notes } or null. Public, no account needed. */
export async function watchAppConfig(cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'config', 'app'), (s) => cb(s.exists() ? { latest: String(s.data().latest || ''), notes: String(s.data().notes || '') } : null), () => cb(null))
}

/** Viborix administrator: tell the Android apps that this version is in the Play Store (they show the update screen). */
export async function announceUpdate(latest, notes = '') {
  const { F, db } = await sdk()
  try { await F.setDoc(F.doc(db, 'config', 'app'), { latest, notes: String(notes).trim().slice(0, 300), updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}

/** Feature switches (config/features): cb({ off: features turned off, on: trials turned on }). Public, no account needed. */
export async function watchFeatures(cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'config', 'features'), (s) => {
    const d = s.exists() ? s.data() : {}
    const list = (v) => (Array.isArray(v) ? v.map(String) : [])
    cb({ off: list(d.off), on: list(d.on) })
  }, () => {})
}

/** Viborix administrator: the features that are off and the trials that are on for everybody (keys in features.js). */
export async function saveFeatures(off, on) {
  const { F, db } = await sdk()
  try { await F.setDoc(F.doc(db, 'config', 'features'), { off, on, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}

/** Announcements (meta/announcements): the saved list, refreshed once per start of a signed-in app. */
export function useAnnouncements() {
  const { user } = useAccount()
  const [items, setItems] = useState(() => readLocal('announcements', []))
  useEffect(() => {
    if (!user) return
    let live = true
    ;(async () => {
      try {
        const { F, db } = await sdk()
        const s = await F.getDoc(F.doc(db, 'meta', 'announcements'))
        const list = cleanAnnouncements(s.exists() ? s.data().items : [])
        writeLocal('announcements', list)
        if (live) setItems(list)
      } catch { /* offline: keep the saved list */ }
    })()
    return () => { live = false }
  }, [user])
  return items
}

/** Viborix administrator: the announcements as stored now (fresh from the server). */
export async function loadAnnouncements() {
  const { F, db } = await sdk()
  try { const s = await F.getDoc(F.doc(db, 'meta', 'announcements')); return cleanAnnouncements(s.exists() ? s.data().items : []) } catch (e) { throw fail(e) }
}

/** Viborix administrator: save the whole list of announcements. */
export async function saveAnnouncements(list) {
  const { F, db } = await sdk()
  const items = cleanAnnouncements(list)
  if (JSON.stringify(items).length > 900_000) throw new Error(_t('Too many pictures: remove one or use smaller pictures'))
  try { await F.setDoc(F.doc(db, 'meta', 'announcements'), { items, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
  writeLocal('announcements', items)
  return items
}

/** A picture for an announcement: wide, at most 900 px, JPEG or WebP small enough for the announcement document. */
export const posterFromFile = (file) => shrinkImage(file, [900, 720, 560, 420], [0.82, 0.7, 0.6], IMAGE_MAX)

/** The picture as a WebP or JPEG data URL of at most max characters: the biggest size (longest side) that fits. */
async function shrinkImage(file, sizes, qualities, max) {
  if (!file || !/^image\//.test(file.type)) throw new Error(_t('Choose an image'))
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(_t('This image cannot be opened'))); i.src = url })
    for (const size of sizes) {
      const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      for (const q of qualities) {
        for (const data of [c.toDataURL('image/webp', q), c.toDataURL('image/jpeg', q)]) if (data.length <= max && /^data:image\/(webp|jpeg)/.test(data)) return data
      }
    }
    throw new Error(_t('This picture is too big'))
  } finally { URL.revokeObjectURL(url) }
}

// ---------------------------------------------------------------- match posters
// posters/{challenge id}: the picture; challenges/{id}.poster: the time of the picture, which every device already syncs.
// So only matches with a poster cost a read, and a picture is downloaded once per device (Cache API) until it is replaced.
const POSTER_MAX = 400_000   // characters, also in firestore.rules
const posterMemory = new Map()
const posterKey = (id, at) => `/match-poster/${id}/${at}`

const posterRefused = (e) => (/permission/i.test(e?.code || e?.message || '')
  ? new Error(_t('The poster could not be saved. Check that the match is still planned and that you are an admin of its venue.')) : fail(e))

/** The poster of a match as a data URL, or null. at: challenge.poster */
export async function loadMatchPoster(id, at) {
  const key = posterKey(id, at)
  if (posterMemory.has(key)) return posterMemory.get(key)
  const store = await globalThis.caches?.open('match-posters').catch(() => null)
  let data = await store?.match(key).then((r) => r?.text(), () => null)
  if (!data) {
    const { F, db } = await sdk()
    try { const s = await F.getDoc(F.doc(db, 'posters', id)); data = s.exists() ? s.data().data : null } catch (e) { throw fail(e) }
    if (data) await store?.put(key, new Response(data)).catch(() => {})
  }
  if (data) posterMemory.set(key, data)
  return data || null
}

/** Forget the saved pictures of matches that no longer show a poster. list: the challenges with a poster now. */
export async function tidyMatchPosters(list) {
  const keep = new Set(list.map((c) => posterKey(c.id, c.poster)))
  try {
    const store = await globalThis.caches?.open('match-posters')
    for (const r of await store?.keys() || []) if (!keep.has(new URL(r.url).pathname)) await store.delete(r)
  } catch { /* no cache on this device */ }
}

/** Viborix or venue administrator: upload (or replace) the finished poster of an upcoming team match. */
export async function saveMatchPoster(c, file) {
  const data = await shrinkImage(file, [1600, 1350, 1100, 900], [0.86, 0.76, 0.66], POSTER_MAX)
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  const b = F.writeBatch(db)
  b.set(F.doc(db, 'posters', c.id), { data, by: state.user.uid, ...ts(F) })
  b.update(chDoc(F, db, c.id), { poster: F.serverTimestamp(), ...ts(F) })
  try { await b.commit() } catch (e) { throw posterRefused(e) }
  await sync()
}

/** Viborix or venue administrator: take the poster of a match away. */
export async function removeMatchPoster(c) {
  const { F, db } = await sdk()
  const b = F.writeBatch(db)
  b.delete(F.doc(db, 'posters', c.id))
  b.update(chDoc(F, db, c.id), { poster: F.deleteField(), ...ts(F) })
  try { await b.commit() } catch (e) { throw posterRefused(e) }
  await sync()
}

/** Live list of city brands ("<name> powered by Viborix"); public, no account needed. cb(brands) */
export async function watchBrands(cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.collection(db, 'brands'), (s) => cb(s.docs.map((x) => parseBrand(x.id, x.data())).filter(Boolean)
    .sort((a, b) => a.name.localeCompare(b.name))), () => cb([]))
}

/** Viborix administrator: save a brand (doc and fees from cleanBrand in brandRules.js). The fees go to the private
 *  brands/{id}/private/billing document, which only administrators read; the public document never holds them. */
export async function saveBrand(id, doc, fees) {
  const { F, db } = await sdk()
  const b = F.writeBatch(db)
  b.set(F.doc(db, 'brands', id), { ...doc, updatedAt: F.serverTimestamp() })
  if (fees) b.set(F.doc(db, 'brands', id, 'private', 'billing'), { ...fees, updatedAt: F.serverTimestamp() })
  try { await b.commit() } catch (e) { throw fail(e) }
  return id
}

export async function deleteBrand(id) {
  const { F, db } = await sdk()
  const b = F.writeBatch(db)
  b.delete(F.doc(db, 'brands', id, 'private', 'billing'))
  b.delete(F.doc(db, 'brands', id))
  try { await b.commit() } catch (e) { throw fail(e) }
}

/** Viborix administrator: the private fees of these brands, { [id]: fees | null (none saved yet) }. */
export async function loadBrandFees(ids) {
  const { F, db } = await sdk()
  const out = {}
  try {
    await Promise.all(ids.map(async (id) => {
      const s = await F.getDoc(F.doc(db, 'brands', id, 'private', 'billing'))
      out[id] = s.exists() ? s.data() : null
    }))
  } catch (e) { throw fail(e) }
  return out
}

/** Administrator, once after 2.29.5: brands saved before keep their venue fees in the public document. Moves them to
 *  brands/{id}/private/billing (a private copy already there wins) and removes them from the public one. Returns how many. */
export async function moveBrandFees(brands, fees = {}) {
  const { F, db } = await sdk()
  const todo = brands.filter((b) => b.feesPublic)
  for (const x of todo) {
    const b = F.writeBatch(db)
    if (!fees[x.id]) b.set(F.doc(db, 'brands', x.id, 'private', 'billing'), { perPlayer: x.billing.perPlayer, exclusiveFee: x.billing.exclusiveFee, updatedAt: F.serverTimestamp() })
    b.update(F.doc(db, 'brands', x.id), { 'billing.perPlayer': F.deleteField(), 'billing.exclusiveFee': F.deleteField(), updatedAt: F.serverTimestamp() })
    try { await b.commit() } catch (e) { throw fail(e) }
  }
  return todo.length
}

/** A logo for a brand: keeps its shape and transparency, at most 256 px, PNG (WebP when PNG is too big). */
export async function logoFromFile(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error(_t('Choose an image'))
  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error(_t('This image cannot be opened'))); i.src = url })
    for (const size of [256, 192, 128]) {
      const k = Math.min(1, size / Math.max(img.naturalWidth, img.naturalHeight))
      const c = document.createElement('canvas')
      c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k))
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      for (const data of [c.toDataURL('image/png'), c.toDataURL('image/webp', 0.9)]) if (data.length <= LOGO_MAX && /^data:image\/(png|webp)/.test(data)) return data
    }
    throw new Error(_t('This logo is too big'))
  } finally { URL.revokeObjectURL(url) }
}

/** Locks on one date of a venue: Set of 'hour_court'. Locks of cancelled, rejected or expired bookings are removed first. */
export async function takenSlots(venue, date) {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.query(F.collection(db, 'slots'), F.where('venue', '==', venue), F.where('date', '==', date)))
    const ids = [...new Set(s.docs.map((x) => x.data().booking).filter(Boolean))]
    const books = Object.fromEntries((await Promise.all(ids.map((id) => F.getDoc(F.doc(db, 'bookings', id)))))
      .map((x) => [x.id, x.exists() ? parseBooking(x.id, x.data()) : null]))
    const now = Date.now()
    const taken = new Set()
    const gone = []
    for (const x of s.docs) {
      const d = x.data()
      const b = d.booking ? books[d.booking] : null
      const dead = b && (['cancelled', 'rejected'].includes(b.status) || (b.status === 'pending' && b.expiresAt <= now))
      if (dead) gone.push(F.deleteDoc(x.ref).catch(() => taken.add(`${d.hour}_${d.court}`)))
      else taken.add(`${d.hour}_${d.court}`)
    }
    await Promise.all(gone)
    return taken
  } catch (e) { throw fail(e) }
}

/** The home captain books: the booking and all its court locks in one write. b from newBooking(). Returns the id. */
export async function createBooking(b) {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  if (!uid) throw new Error(_t('Log in first'))
  const ref = F.doc(F.collection(db, 'bookings'))
  const w = F.writeBatch(db)
  w.set(ref, { ...b, captain: uid, start: F.Timestamp.fromMillis(b.start), expiresAt: F.Timestamp.fromMillis(b.expiresAt),
    decidedBy: '', createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() })
  for (const court of b.courts) {
    for (let hour = b.hour; hour < b.hour + b.hours; hour++) {
      w.set(F.doc(db, 'slots', slotId(b.venue, b.date, hour, court)), { venue: b.venue, date: b.date, hour, court, booking: ref.id, by: uid })
    }
  }
  try { await w.commit() } catch (e) {
    throw /permission/i.test(e?.code || e?.message || '') ? new Error(_t('That time was just taken or is no longer possible. Choose another time.')) : fail(e)
  }
  tell('bookings', ref.id)
  return ref.id
}

/** Change the status of a booking. Cancelling or rejecting also frees its courts. */
export async function setBookingStatus(b, status, reason = '') {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  const w = F.writeBatch(db)
  const ref = F.doc(db, 'bookings', b.id)
  // only the home team (captain or vice-captain) withdraws a pending booking; the venue rejects it instead
  const captain = status === 'cancelled' && b.status === 'pending'
  w.update(ref, captain ? { status, updatedAt: F.serverTimestamp() }
    : { status, reason: String(reason).slice(0, 200), decidedBy: uid, updatedAt: F.serverTimestamp() })
  if (['cancelled', 'rejected'].includes(status)) {
    // only its own locks: after a move during the match the hours before it were never locked on the new court
    const locks = await Promise.all(slotsOf(b).map((id) => F.getDoc(F.doc(db, 'slots', id)))).catch((e) => { throw fail(e) })
    for (const x of locks) if (x.exists() && x.data().booking === b.id) w.delete(x.ref)
  }
  try { await w.commit() } catch (e) { throw fail(e) }
  tell('bookings', b.id)
}

/**
 * Venue admin: move a booking from one of its courts to another (leaking roof, broken light), also while the match is
 * being played. The booking keeps its time, teams, lineups and scores; only the hours that are left need the new court.
 * close: the old court is closed for those hours, so that nobody books it. Free courts: moveTargets().
 */
export async function moveCourt(b, from, to, close = false) {
  const { F, db } = await sdk()
  const uid = state.user?.uid
  const ref = F.doc(db, 'bookings', b.id)
  const taken = () => new Error(_t('That court was just taken. Choose another court.'))
  try {
    await F.runTransaction(db, async (tx) => {
      const s = await tx.get(ref)
      const now = s.exists() ? parseBooking(b.id, s.data()) : null
      if (!now || !canMove(now) || !now.courts.includes(from) || now.courts.includes(to)) throw new Error(_t('This booking was changed meanwhile. Look again.'))
      const left = hoursLeft(now)
      const slot = (hour, court) => F.doc(db, 'slots', slotId(now.venue, now.date, hour, court))
      const next = await Promise.all(left.map((h) => tx.get(slot(h, to))))
      if (next.some((x) => x.exists())) throw taken()
      const old = await Promise.all(Array.from({ length: now.hours }, (_, i) => tx.get(slot(now.hour + i, from))))
      tx.update(ref, { courts: now.courts.map((c) => (c === from ? to : c)), updatedAt: F.serverTimestamp() })
      for (const h of left) tx.set(slot(h, to), { venue: now.venue, date: now.date, hour: h, court: to, booking: b.id, by: uid })
      for (const x of old) {
        if (!x.exists() || x.data().booking !== b.id) continue
        if (close && left.includes(x.data().hour)) tx.update(x.ref, { booking: '', by: uid })
        else tx.delete(x.ref)
      }
    })
  } catch (e) { throw /permission/i.test(e?.code || e?.message || '') ? taken() : fail(e) }
  tell('bookings', b.id)
}

/** The courts of a booking, live: cb([court numbers]). */
export async function watchBookingCourts(id, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'bookings', id), (s) => { if (s.exists()) cb({ venue: s.data().venue, courts: [...(s.data().courts || [])] }) }, () => {})
}

/** Venue admin: close (booking '') or open one court hour. */
export async function setClosed(venue, date, hour, court, closed) {
  const { F, db } = await sdk()
  const ref = F.doc(db, 'slots', slotId(venue, date, hour, court))
  try {
    if (closed) await F.setDoc(ref, { venue, date, hour, court, booking: '', by: state.user.uid })
    else await F.deleteDoc(ref)
  } catch (e) { throw fail(e) }
}

/** Closed hours (by the venue admin) on a date: Set of 'hour_court'. */
export async function closedSlots(venue, date) {
  const { F, db } = await sdk()
  const s = await F.getDocs(F.query(F.collection(db, 'slots'), F.where('venue', '==', venue), F.where('date', '==', date)))
  return new Set(s.docs.filter((x) => !x.data().booking).map((x) => `${x.data().hour}_${x.data().court}`))
}

/** Live bookings of a venue in a month ('YYYY-MM'). */
export async function watchVenueBookings(venue, month, cb) {
  const { F, db } = await sdk()
  const q = F.query(F.collection(db, 'bookings'), F.where('venue', '==', venue), F.where('month', '==', month))
  return F.onSnapshot(q, (s) => cb(s.docs.map((x) => parseBooking(x.id, x.data())).sort((a, b) => a.start - b.start)), () => cb([]))
}

/** All bookings of a venue in some months ['YYYY-MM', …] (pilot metrics). At most 30 months per call. */
export async function loadVenueBookings(venue, months) {
  if (!months.length) return []
  const { F, db } = await sdk()
  const q = F.query(F.collection(db, 'bookings'), F.where('venue', '==', venue), F.where('month', 'in', months.slice(0, 30)))
  try {
    return (await F.getDocs(q)).docs.map((x) => parseBooking(x.id, x.data()))
  } catch (e) { throw fail(e) }
}

/** Live bookings where a team plays (as home team or as opponent). */
export async function watchTeamBookings(team, cb) {
  const { F, db } = await sdk()
  const col = F.collection(db, 'bookings')
  let home = []
  let away = []
  const send = () => cb([...new Map([...home, ...away].map((b) => [b.id, b])).values()].sort((a, b) => b.start - a.start))
  const parse = (s) => s.docs.map((x) => parseBooking(x.id, x.data()))
  const u1 = F.onSnapshot(F.query(col, F.where('team', '==', team), F.limit(100)), (s) => { home = parse(s); send() }, () => {})
  const u2 = F.onSnapshot(F.query(col, F.where('opponent', '==', team), F.limit(100)), (s) => { away = parse(s); send() }, () => {})
  return () => { u1(); u2() }
}

// ---------------------------------------------------------------- co-organisers
export const organiseLink = (id, token) => `${SITE}#/organise/${id}/${token}`

const parseJoin = (d) => ({ tournament: d.data().tournament, uid: d.data().uid, name: d.data().name, at: d.data().createdAt?.toMillis?.() ?? Date.now() })

/** Invitation link (valid 7 days, for any number of people) to ask to run the tournament together. Owner only. */
export async function createInvite(t) {
  const { F, db } = await sdk()
  await flush()
  const b = crypto.getRandomValues(new Uint8Array(16))
  const token = hex(b)
  const expires = Date.now() + 7 * 86400000
  try {
    const old = readLocal(`invite:${t.id}`)
    if (old) await F.deleteDoc(F.doc(db, 'invites', old.token)).catch(() => {})
    await F.setDoc(F.doc(db, 'invites', token), { tournament: t.id, owner: state.user.uid, expires: F.Timestamp.fromMillis(expires) })
  } catch (e) { throw fail(e) }
  const invite = { token, expires }
  writeLocal(`invite:${t.id}`, invite)
  return invite
}

export async function withdrawInvite(t) {
  const { F, db } = await sdk()
  const old = readLocal(`invite:${t.id}`)
  if (old) { try { await F.deleteDoc(F.doc(db, 'invites', old.token)) } catch (e) { throw fail(e) } }
  removeLocal(`invite:${t.id}`)
}

export async function listOrganisers(tid) {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.query(F.collection(db, 'organisers'), F.where('owner', '==', state.user.uid), F.where('tournament', '==', tid)))
    return s.docs.map((d) => ({ uid: d.data().uid, name: d.data().name }))
  } catch (e) { throw fail(e) }
}

/** The owner removes a co-organiser, or a co-organiser stops (uid = own id). */
export async function removeOrganiser(tid, uid) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(F.doc(db, 'organisers', `${tid}_${uid}`)) } catch (e) { throw fail(e) }
  if (uid === state.user.uid) writeLocal('cloud.organising', readLocal('cloud.organising', []).filter((x) => x !== tid))
}

/** Owner: live list of the people who opened the link and wait for approval. cb(list); returns the unsubscribe function. */
export async function watchJoins(tid, cb, onError) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.query(F.collection(db, 'joins'), F.where('owner', '==', state.user.uid), F.where('tournament', '==', tid)), (s) => {
    const list = s.docs.map(parseJoin).sort((a, b) => a.at - b.at)
    writeLocal('cloud.joins', [...readLocal('cloud.joins', []).filter((x) => x.tournament !== tid), ...list])
    cb(list)
  }, (e) => onError?.(fail(e)))
}

/** Owner: approve a request (the person becomes co-organiser) or decline it. */
export async function answerJoin(tid, person, yes) {
  const { F, db } = await sdk()
  const id = `${tid}_${person.uid}`
  const b = F.writeBatch(db)
  if (yes) b.set(F.doc(db, 'organisers', id), { tournament: tid, owner: state.user.uid, uid: person.uid, name: person.name, token: 'approved' })
  b.delete(F.doc(db, 'joins', id))
  try { await b.commit() } catch (e) { throw fail(e) }
}

/** With the invitation link: ask the owner for access. Nothing can be changed until he approves. */
export async function askToJoin(tid, token) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  try {
    const s = await F.getDoc(F.doc(db, 'tournaments', tid))
    if (!s.exists() || s.data().deleted) throw new Error(_t('This tournament does not exist any more'))
    const inv = await F.getDoc(F.doc(db, 'invites', token))
    if (!inv.exists() || inv.data().tournament !== tid || inv.data().expires.toMillis() < Date.now()) throw new Error(_t('This link is not valid any more — ask the organiser for a new one'))
    await F.setDoc(F.doc(db, 'joins', `${tid}_${uid}`), { tournament: tid, owner: s.data().owner, uid, name: state.profile.name, token, createdAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
}

/** Take back the own request. */
export async function withdrawJoin(tid) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(F.doc(db, 'joins', `${tid}_${state.user.uid}`)) } catch (e) { throw fail(e) }
}

/** Where this user stands with a tournament, live. cb({ name, status }) with status 'owner' | 'in' | 'waiting' | 'none'. */
export async function watchMyJoin(tid, cb, onError) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  const s = await F.getDoc(F.doc(db, 'tournaments', tid)).catch((e) => { throw fail(e) })
  if (!s.exists() || s.data().deleted) throw new Error(_t('This tournament does not exist any more'))
  const name = s.data().name
  if (s.data().owner === uid) { cb({ name, status: 'owner' }); return () => {} }
  let joined, waiting
  const send = () => { if (joined !== undefined && waiting !== undefined) cb({ name, status: joined ? 'in' : waiting ? 'waiting' : 'none' }) }
  const mine = (col, set) => F.onSnapshot(F.query(F.collection(db, col), F.where('uid', '==', uid), F.where('tournament', '==', tid)),
    (x) => { set(!x.empty); send() }, (e) => onError?.(fail(e)))
  const stop = [mine('organisers', (v) => { joined = v }), mine('joins', (v) => { waiting = v })]
  return () => stop.forEach((f) => f())
}

/** Download a tournament this user may run (approved co-organiser, or token: the other captain / the venue admin of a team
 *  match joins by himself). Afterwards it is in the list and can be changed. */
export async function joinTournament(tid, token) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  let t
  try {
    const s = await F.getDoc(F.doc(db, 'tournaments', tid))
    t = s.exists() && !s.data().deleted ? parseTournament(tid, s.data()) : null
    if (!t) throw new Error(_t('This tournament does not exist any more'))
    // (somebody who already joined only downloads it again)
    if (t.owner !== uid && !readLocal('cloud.organising', []).includes(tid)) {
      // a team match: the rules check the revealed challenge (token 'challenge:<id>' for the other captain, 'venue:<id>' for
      // the admin of the venue where it is played); without a token the owner already approved this user
      if (token) await F.setDoc(F.doc(db, 'organisers', `${tid}_${uid}`), { tournament: tid, owner: t.owner, uid, name: (state.profile?.name || _t('Organiser')).slice(0, 30), token })
      writeLocal('cloud.organising', [...new Set([...readLocal('cloud.organising', []), tid])])
    }
  } catch (e) { throw fail(e) }
  keepTournament(t)
  return t
}
/** Puts a downloaded tournament in the list of this device. */
function keepTournament(t, extra = {}) {
  writeLocal(`tournament:${t.id}`, t)
  const row = { id: t.id, name: t.name, format: t.format, kind: t.kind, players: t.players.length, createdAt: t.createdAt, owner: t.owner, ...extra }
  const list = readLocal('tournaments', [])
  writeLocal('tournaments', list.some((x) => x.id === t.id) ? list.map((x) => (x.id === t.id ? row : x)) : [row, ...list])
}

// ---------------------------------------------------------------- casual play without an account: organiser link
export const helpLink = (id, token) => `${SITE}#/help/${id}/${token}`

/** Owner: a new organiser link for a casual tournament (7 days); an older one stops working. */
export async function createHelpLink(t) {
  const { F, db } = await sdk()
  await flush()
  const token = hex(crypto.getRandomValues(new Uint8Array(16)))
  const expires = Date.now() + 7 * 86400000
  const owner = state.user.uid
  try {
    const old = await F.getDoc(F.doc(db, 'helpers', t.id)).catch(() => null)   // refused when there is none
    const b = F.writeBatch(db)
    if (old?.exists()) b.delete(F.doc(db, 'helps', old.data().token))
    b.set(F.doc(db, 'helps', token), { tournament: t.id, owner, expires: F.Timestamp.fromMillis(expires), at: F.serverTimestamp() })
    b.set(F.doc(db, 'helpers', t.id), { owner, token })
    await b.commit()
  } catch (e) { throw fail(e) }
  writeLocal(`help:${t.id}`, { token, expires })
  return { token, expires }
}
/** Owner: the link that works now ({ token, expires }), also when it was made on another phone, or null. */
export async function currentHelpLink(tid) {
  const { F, db } = await sdk()
  try {
    const h = await F.getDoc(F.doc(db, 'helpers', tid))
    const s = await F.getDoc(F.doc(db, 'helps', h.data().token))
    const x = { token: s.id, expires: s.data().expires.toMillis() }
    writeLocal(`help:${tid}`, x)
    return x.expires > Date.now() ? x : null
  } catch { return null }
}
/** Owner: nobody can change the tournament with the link any more. */
export async function stopHelpLink(tid) {
  const { F, db } = await sdk()
  const x = readLocal(`help:${tid}`)
  try {
    const b = F.writeBatch(db)
    b.delete(F.doc(db, 'helpers', tid))
    if (x) b.delete(F.doc(db, 'helps', x.token))
    await b.commit()
  } catch (e) { throw fail(e) }
  removeLocal(`help:${tid}`)
}
/** Opened from the organiser link: { name, mine } when it works. mine: this device already runs the tournament. */
export async function checkHelpLink(tid, token) {
  const { F, db } = await sdk()
  try {
    const [h, s] = await Promise.all([F.getDoc(F.doc(db, 'helps', token)), F.getDoc(F.doc(db, 'tournaments', tid))])
    const t = s.exists() && !s.data().deleted ? parseTournament(tid, s.data()) : null
    if (!t) throw new Error(_t('This tournament does not exist any more'))
    const expires = h.exists() && h.data().tournament === tid ? h.data().expires.toMillis() : 0
    if (!organises(t) && expires < Date.now()) throw new Error(_t('This link is not valid any more — ask the organiser for a new one'))
    return { t, expires }
  } catch (e) { throw fail(e) }
}
/** From now on this device runs the tournament together with its owner. */
export function startHelping({ t, expires }, token) {
  if (organises(t)) { keepTournament(t); return }
  writeLocal('helping', { ...readLocal('helping', {}), [t.id]: { token, expires } })
  keepTournament(t, { helper: true })
}
/** This device gives up the organiser link; the tournament stays in the list to watch. */
export function stopHelping(id) {
  for (const key of ['helping', 'cloud.pending']) { const { [id]: _, ...rest } = readLocal(key, {}); writeLocal(key, rest) }   // eslint-disable-line no-unused-vars
}

// ---------------------------------------------------------------- casual play without an account: invitation for players
export const playLink = (id) => `${SITE}#/join/${id}`
const placeDoc = (F, db, id, nr) => F.doc(db, 'plays', id, 'players', String(nr))

/** Opens an invitation; returns its id. */
export async function createPlay({ name, venue, start, max }) {
  const { F, db } = await sdk()
  const id = newId('p')
  try {
    await F.setDoc(F.doc(db, 'plays', id), { owner: state.user.uid, name: name.trim().slice(0, 80), venue: venue.trim().slice(0, 120), start: F.Timestamp.fromMillis(start), max,
      open: true, tournament: '', createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  return id
}
/** Organiser: { open } or { tournament }. */
export async function savePlay(id, patch) {
  const { F, db } = await sdk()
  try { await F.updateDoc(F.doc(db, 'plays', id), { ...patch, updatedAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}
/** Organiser: deletes the invitation with all names in it. */
export async function dropPlay(id) {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.query(F.collection(db, 'plays', id, 'players'), F.limit(64)))
    const names = F.writeBatch(db)
    s.docs.forEach((d) => names.delete(d.ref))
    await names.commit()   // before the invitation: the rules look up its owner
    await F.deleteDoc(F.doc(db, 'plays', id))
  } catch (e) { throw fail(e) }
}
/** The own invitations, soonest first. Old ones are deleted, with the names in them. */
export async function loadPlays() {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.query(F.collection(db, 'plays'), F.where('owner', '==', state.user.uid)))
    const all = s.docs.map((d) => parsePlay(d.id, d.data())).filter(Boolean)
    const old = (p) => p.start < Date.now() - PLAY_KEEP
    all.filter(old).forEach((p) => dropPlay(p.id).catch(() => {}))
    return all.filter((p) => !old(p)).sort((a, b) => a.start - b.start)
  } catch (e) { throw fail(e) }
}
/** Live invitation and its players, without an account. cb({ play, players }); play null = it does not exist. */
export async function watchPlay(id, cb, onError) {
  const { F, db } = await sdk()
  let play, players
  const send = () => { if (play === null || (play && players)) cb({ play, players: players || [] }) }
  const stop = [F.onSnapshot(F.doc(db, 'plays', id), (s) => { play = s.exists() ? parsePlay(id, s.data()) : null; send() }, (e) => onError(fail(e))),
    F.onSnapshot(F.query(F.collection(db, 'plays', id, 'players'), F.limit(64)),
      (s) => { players = parsePlayers(s.docs.map((d) => [d.id, d.data({ serverTimestamps: 'estimate' })])); send() }, (e) => onError(fail(e)))]
  return () => stop.forEach((f) => f())
}
const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
/** Say yes with a name; returns { nr, name, secret }. The secret cancels the place later from this phone ('' when this
 *  browser cannot make one: then only the organiser removes the name). */
export async function takePlace(play, players, name) {
  const { F, db } = await sdk()
  let secret = '', key = ''
  if (globalThis.crypto?.subtle) {
    secret = hex(crypto.getRandomValues(new Uint8Array(16)))
    key = hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret))))
  }
  const clean = cleanPlayer(name)
  // somebody else may take the same place at the same moment: the rules refuse the second one, who gets the next place
  for (const nr of freePlaces(play, players).slice(0, 8)) {
    try {
      await F.setDoc(placeDoc(F, db, play.id, nr), { name: clean, key, at: F.serverTimestamp() })
      return { nr, name: clean, secret }
    } catch (e) { if (e.code !== 'permission-denied') throw fail(e) }
  }
  throw new Error(_t('That did not work: the list is full or closed. Look again in a moment.'))
}
/** The player calls off with the secret of this phone. */
export async function leavePlace(id, { nr, secret }) {
  const { F, db } = await sdk()
  try { await F.setDoc(placeDoc(F, db, id, nr), { name: '', key: secret, at: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}
/** Organiser: takes a name off the list. */
export async function removePlace(id, nr) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(placeDoc(F, db, id, nr)) } catch (e) { throw fail(e) }
}

/** Brings in what other organisers changed, without losing the own changes. Returns the unsubscribe function. */
export function followTournament(id) {
  return watchTournament(id, (remote) => {
    const local = readLocal(`tournament:${id}`)
    if (!remote || !local) return
    const merged = mergeTournament(local, remote)
    if (JSON.stringify(merged) === JSON.stringify(local)) return
    writeLocal(`tournament:${id}`, merged)
    // scores of another organiser: the owner still has to confirm them
    if (merged.rated) writeLocal('matches', recordTournament(readLocal('matches', []), merged, undefined, { autoVote: false }))
  })
}

// ---------------------------------------------------------------- registration for a tournament (signup.js)
export const signupLink = (id) => `${SITE}#/signup/${id}`
const signupBody = (F, s) => ({ name: s.name, date: s.date || '', venue: (s.venue || '').slice(0, 80), address: (s.address || '').slice(0, 200), closes: F.Timestamp.fromMillis(s.closes),
  fee: (s.fee || '').trim().slice(0, 60), pay: (s.pay || '').trim().slice(0, 200), calibrating: !!s.calibrating, rated: !!s.rated, waitlist: !!s.waitlist, approve: !!s.approve,
  cats: s.cats.map(({ name, max, from, to }) => ({ name, max, from, to })), updatedAt: F.serverTimestamp() })

/** Opens a registration; returns its id. setup: the wizard draft (text) for the draw later on. */
export async function createSignup(s) {
  const { F, db } = await sdk()
  const id = newId('r')
  try {
    await F.setDoc(F.doc(db, 'signups', id), { ...signupBody(F, s), owner: state.user.uid, open: true, deleted: false, tournament: '', setup: s.setup, createdAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
  return id
}
/** Organiser: other settings (whole form), or { open, closes, tournament, deleted }. */
export async function saveSignup(id, patch) {
  const { F, db } = await sdk()
  const body = patch.cats ? signupBody(F, patch) : { ...patch, ...(patch.closes ? { closes: F.Timestamp.fromMillis(patch.closes) } : {}), updatedAt: F.serverTimestamp() }
  try { await F.updateDoc(F.doc(db, 'signups', id), body) } catch (e) { throw fail(e) }
}
/** Live registration, also without an account. cb(signup | null). */
export async function watchSignup(id, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'signups', id), (s) => cb(s.exists() ? parseSignup(id, s.data()) : null), () => cb(null))
}
/** All pairs of a registration, live (needs an account). */
export async function watchEntries(id, cb, onError) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.query(F.collection(db, 'entries'), F.where('signup', '==', id)),
    (s) => cb(s.docs.map((d) => parseEntry(d.id, d.data({ serverTimestamps: 'estimate' }))).filter(Boolean)), (e) => onError?.(fail(e)))
}
/** The own registrations as organiser and those that take entries now: { mine, open }. */
export async function loadSignups() {
  const { F, db } = await sdk()
  const col = F.collection(db, 'signups')
  const read = (s) => s.docs.map((d) => parseSignup(d.id, d.data())).filter(Boolean)
  try {
    const [mine, open] = await Promise.all([F.getDocs(F.query(col, F.where('owner', '==', state.user.uid), F.limit(100))),
      F.getDocs(F.query(col, F.where('closes', '>', F.Timestamp.now()), F.orderBy('closes'), F.limit(50)))])
    return { mine: read(mine).filter((s) => !s.tournament), open: read(open).filter((s) => s.open && !s.tournament && s.owner !== state.user.uid) }
  } catch (e) { throw fail(e) }
}
const ownEntry = (e) => writeLocal('cloud.entries', [...readLocal('cloud.entries', []).filter((x) => x.id !== e.id), ...(ACTIVE.includes(e.status) && e.players.includes(state.user.uid) ? [e] : [])])

/** A player registers with a partner (who still has to accept), or the organiser adds a complete pair (organiser = true). */
export async function enterPair(s, cat, players, organiser = false) {
  const { F, db } = await sdk()
  const uid = state.user.uid
  const id = `${s.id}_${cat}_${players[0]}`
  const body = { signup: s.id, owner: s.owner, title: s.name, cat, players, status: organiser ? 'in' : 'invited', approved: organiser, paid: false, by: uid,
    at: organiser ? F.serverTimestamp() : null, createdAt: F.serverTimestamp(), updatedAt: F.serverTimestamp() }
  try { await F.setDoc(F.doc(db, 'entries', id), body) } catch (e) { throw fail(e) }
  ownEntry(parseEntry(id, { ...body, createdAt: null, at: null }))
  tell('entries', id)
}
/** patch: { status: 'in' | 'declined' | 'cancelled' | 'removed' } or, for the organiser, { approved } / { paid }. */
export async function changeEntry(e, patch) {
  const { F, db } = await sdk()
  try {
    await F.updateDoc(F.doc(db, 'entries', e.id), { ...patch, ...(patch.status === 'in' ? { at: F.serverTimestamp() } : {}), by: state.user.uid, updatedAt: F.serverTimestamp() })
  } catch (x) { throw fail(x) }
  if (patch.status) ownEntry({ ...e, ...patch, ...(patch.status === 'in' ? { at: Date.now() } : {}) })
  if (!('paid' in patch)) tell('entries', e.id)
}

// ---------------------------------------------------------------- share links (readable without an account)
export const tournamentLink = (id) => `${SITE}#/view/${id}`
export const matchLink = (id, r, c) => `${SITE}#/view/${id}/${r}/${c}`
export const boardLink = (id) => `${SITE}#/live/${id}`

/** Latest online tournaments of everybody (no account needed). */
/** Viborix administrator: ban an account (it can no longer read or write anything online) or lift the ban. */
export async function banAccount(uid, reason) {
  const { F, db } = await sdk()
  if (uid === state.user?.uid) throw new Error(_t('You cannot ban yourself'))
  try { await F.setDoc(F.doc(db, 'bans', uid), { reason: String(reason || '').trim().slice(0, 200), by: state.user.uid, createdAt: F.serverTimestamp() }) } catch (e) { throw fail(e) }
}
export async function unbanAccount(uid) {
  const { F, db } = await sdk()
  try { await F.deleteDoc(F.doc(db, 'bans', uid)) } catch (e) { throw fail(e) }
}
/** Viborix administrator: all bans, { [uid]: { reason, createdAt } }. */
export async function loadBans() {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.collection(db, 'bans'))
    return Object.fromEntries(s.docs.map((d) => [d.id, { reason: d.data().reason || '', createdAt: d.data().createdAt?.toMillis?.() ?? null }]))
  } catch (e) { throw fail(e) }
}

/** Viborix administrator: cancel a stuck online tournament (or ranked match). It disappears from the list and from the
 *  organisers' devices; rated matches already confirmed stay. */
export async function cancelTournament(id) {
  const { F, db } = await sdk()
  const ref = F.doc(db, 'tournaments', id)
  try {
    const s = await F.getDoc(ref)
    if (!s.exists()) return
    const d = s.data()
    await F.setDoc(ref, { owner: d.owner, name: String(d.name || '').slice(0, 100), members: [...(d.members || [])], deleted: true, shared: false,
      updatedAt: F.serverTimestamp(), json: '{}' })
  } catch (e) { throw fail(e) }
}

export async function publicTournaments() {
  const { F, db } = await sdk()
  try {
    const s = await F.getDocs(F.query(F.collection(db, 'tournaments'), F.orderBy('updatedAt', 'desc'), F.limit(60)))
    return s.docs.filter((d) => !d.data().deleted).map((d) => {
      const t = parseTournament(d.id, d.data())
      return t && { ...t, updated: d.data().updatedAt.toMillis() }
    }).filter(Boolean)
  } catch (e) { throw fail(e) }
}

/** Live copy of a shared tournament. cb(tournament | null) */
export async function watchTournament(id, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'tournaments', id), (s) => cb(s.exists() && !s.data().deleted ? parseTournament(id, s.data()) : null), () => cb(null))
}

export async function saveBoard(id, value) {
  const { F, db } = await sdk()
  await F.setDoc(F.doc(db, 'boards', id), { owner: state.user.uid, updatedAt: F.serverTimestamp(),
    json: JSON.stringify({ match: value.match, theme: value.theme, title: value.title }) })
}

// Remote big screen: the organiser's phone chooses what the TV shows. Stored as a board document whose id holds the
// 6-character code (the TV only reads it, without an account), so no extra security rules are needed.
const screenDoc = (code) => `viborix-screen-${code}`
export async function saveScreen(code, value) {
  const { F, db } = await sdk()
  if (!state.user) throw new Error(_t('Log in first'))
  try {
    await F.setDoc(F.doc(db, 'boards', screenDoc(code)), { owner: state.user.uid, updatedAt: F.serverTimestamp(), json: JSON.stringify({ screen: value }) })
  } catch (e) { throw fail(e) }
}
export async function watchScreen(code, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'boards', screenDoc(code)), (s) => {
    try { cb(s.exists() ? JSON.parse(s.data().json).screen || null : null) } catch { cb(null) }
  }, () => cb(null))
}

export async function watchBoard(id, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'boards', id), (s) => {
    try { cb(s.exists() ? JSON.parse(s.data().json) : null) } catch { cb(null) }
  }, () => cb(null))
}

// ---------------------------------------------------------------- Premium
/** Live plan of the logged-in account. cb({ plan, until } | null) */
export async function watchEntitlement(uid, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'entitlements', uid), (s) => cb(s.exists() ? { plan: s.data().plan, until: s.data().until?.toMillis() || 0 } : null),
    () => cb(null))
}

let fnEmulator = false
/** Sends a Google Play purchase to the server, which checks it with Google and saves the plan. */
export async function verifyPurchase(productId, purchaseToken) {
  await sdk()
  const [{ getApp }, Fn] = await Promise.all([import('firebase/app'), import('firebase/functions')])
  const fns = Fn.getFunctions(getApp(), 'asia-southeast2')
  if (EMULATOR && !fnEmulator) { Fn.connectFunctionsEmulator(fns, '127.0.0.1', 5001); fnEmulator = true }
  try {
    return (await Fn.httpsCallable(fns, 'verifyPurchase')({ productId, purchaseToken })).data
  } catch (e) {
    throw new Error(e.code === 'functions/not-found' || e.code === 'functions/internal' ? _t('Purchases cannot be checked yet. Try again later.') : e.message)
  }
}

export const wallLink = (id) => `${SITE}#/wall/${id}`
export async function saveWall(id, { title, boards, sponsor = '' }) {
  const { F, db } = await sdk()
  try {
    await F.setDoc(F.doc(db, 'walls', id), { owner: state.user.uid, title: title.slice(0, 60), boards: boards.slice(0, 6), sponsor, updatedAt: F.serverTimestamp() })
  } catch (e) { throw fail(e) }
}
export async function watchWall(id, cb) {
  const { F, db } = await sdk()
  return F.onSnapshot(F.doc(db, 'walls', id), (s) => cb(s.exists() ? s.data() : null), () => cb(null))
}

export function autoSync() {
  let last = Date.now()
  const again = () => { if (Date.now() - last > 60000) { last = Date.now(); state.user ? sync() : flush() } }
  window.addEventListener('online', () => (state.user ? sync() : flush()))   // flush: scores entered through an organiser link
  window.addEventListener('focus', again)
  setInterval(() => { if (!document.hidden) again() }, 120000)   // new results to confirm
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else again() })
}

// ---------------------------------------------------------------- administrator
export async function backupOnline(progress) {
  const { F, db } = await sdk()
  const out = { app: 'viborix', date: new Date().toISOString() }
  for (const name of ['users', 'names', 'tournaments', 'matches', 'boards', 'teams', 'challenges', 'posters', 'venues', 'bookings', 'slots', 'reports', 'signups', 'entries', 'plays']) {
    progress(_t('Reading {0}…', [name]))
    out[name] = (await F.getDocs(F.collection(db, name))).docs.map((d) => ({ id: d.id, ...d.data(), updatedAt: d.data().updatedAt?.toMillis() ?? null }))
  }
  return out
}

export async function resetOnline(withPlayers, progress) {
  const { F, db } = await sdk()
  // first the new epoch, so that devices stop uploading old results
  const meta = F.doc(db, 'meta', 'app')
  const old = await F.getDoc(meta)
  await F.setDoc(meta, { epoch: (old.exists() ? old.data().epoch : 0) + 1, at: F.serverTimestamp() })
  for (const name of ['matches', 'boards', 'tournaments', 'teams', 'challenges', 'posters', 'signups', 'entries', 'helps', 'helpers', 'plays', ...(withPlayers ? ['names', 'users'] : [])]) {
    const docs = (await F.getDocs(F.collection(db, name))).docs
    // the names in an invitation for casual play go with it
    if (name === 'plays') for (const p of [...docs]) docs.push(...(await F.getDocs(F.query(F.collection(p.ref, 'players'), F.limit(64)))).docs)
    for (let i = 0; i < docs.length; i += 400) {
      progress(_t('Deleting {0} {1}/{2}…', [name, i, docs.length]))
      const b = F.writeBatch(db)
      docs.slice(i, i + 400).forEach((d) => b.delete(d.ref))
      await b.commit()
    }
  }
  if (withPlayers) removeLocal('account.profile')
  await sync()
}
