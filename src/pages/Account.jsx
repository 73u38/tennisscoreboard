import { useEffect, useState } from 'react'
import { usePremiumVisible } from '../lib/premium.js'
import { PRIVACY_URL, TERMS_URL, photoFromFile, savePhoto, saveProfile, checkVerified, createProfile, deleteAccount, facebookEnabled, googleEnabled, logIn, logInWith, logOut, register, resetPassword, sendVerification, startCloud, sync, useAccount, wantedProfile } from '../lib/cloud.js'
import { useVenues } from '../lib/venues.js'
import { LevelSelect } from './Players.jsx'
import { readLocal, useShared } from '../lib/store.js'
import { BIO_MAX, CITY_MAX, SOCIAL } from '../lib/social.js'
import { Avatar } from './Profile.jsx'
import { cityOptions } from '../lib/cities.js'
import { useBrands } from '../lib/brands.js'
import { usePhoto } from '../components/Social.jsx'
import { ask } from '../lib/dialog.js'

export default function Account({ initialTab = 'login' }) {
  const a = useAccount()
  const premium = usePremiumVisible()
  const [tab, setTab] = useState(initialTab)
  const [f, setF] = useState(() => ({ email: '', password: '', name: wantedProfile()?.name || '', start: wantedProfile()?.start || 2.5 }))
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(null)
  useEffect(() => { startCloud(true).catch((e) => setErr(e.message)) }, [])
  // back from the e-mail app or browser tab: check whether the link was opened
  useEffect(() => {
    if (!a.unverified) return undefined
    const check = () => { if (document.visibilityState === 'visible') checkVerified().catch(() => {}) }
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => { document.removeEventListener('visibilitychange', check); window.removeEventListener('focus', check) }
  }, [a.unverified])
  const run = (fn, done = '') => async (e) => {
    e?.preventDefault()
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); setMsg(done); setF((x) => ({ ...x, password: '' })) } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  const field = (k, props) => <input {...props} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  const notes = <>{err && <div className="error">{err}</div>}{msg && <div className="hint">{msg}</div>}</>

  if (!a.ready) return <div className="panel">Connecting…{err && <div className="error">{err}</div>}</div>
  if (a.unverified) {
    return (
      <div className="panel account">
        <h2>Confirm your e-mail</h2>
        <p>We sent a link to <b>{a.unverified.email}</b>. Open it to confirm the address, then come back here.</p>
        <p className="muted">No e-mail? Look in the spam folder, or send it again. Until the address is confirmed you cannot play ranked,
          sync tournaments or confirm results.</p>
        {notes}
        <div className="row">
          <button className="primary" disabled={busy} onClick={run(async () => { if (!(await checkVerified())) throw new Error('Not confirmed yet — open the link in the e-mail first') })}>I confirmed it</button>
          <button disabled={busy} onClick={run(sendVerification, `E-mail sent again to ${a.unverified.email}.`)}>Send e-mail again</button>
          <button type="button" onClick={run(logOut)}>Log out</button>
        </div>
      </div>
    )
  }
  if (a.user && !a.profile) {
    return (
      <form className="panel account" onSubmit={run(() => createProfile(f.name, f.start))}>
        <h2>Player profile</h2>
        <label>Player name{field('name', { required: true, maxLength: 30 })}</label>
        <label>Starting level<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
        <p className="muted">The name is visible to other players. The starting level cannot be changed later.</p>
        {!err && a.error && <div className="error">{a.error}</div>}{notes}<div className="row"><button className="primary" disabled={busy}>Save profile</button><button type="button" onClick={run(logOut)}>Log out</button></div>
      </form>
    )
  }
  if (a.user) {
    return (
      <div className="panel account">
        <h2>{a.profile.name}</h2>
        {readLocal('organise.pending') && <div className="hint">You opened an invitation to run a tournament. <a href={`#${readLocal('organise.pending')}`}>Continue</a></div>}
        <p className="muted">{a.user.email} · {a.syncing ? 'syncing…' : a.error ? `not synced: ${a.error}` : 'synced'}</p>
        <div className="row"><a className="btn" href="#/me">My level</a><a className="btn" href="#/confirm">Confirm results</a>{premium && <a className="btn" href="#/premium">💎 Premium</a>}
          <button disabled={a.syncing} onClick={run(sync)}>Sync now</button><button onClick={run(logOut)}>Log out</button></div>
        {notes}
        <PublicProfile a={a} />
        <AdminLinks a={a} />
        <details open={!!del}><summary className="danger">Delete account</summary>
          <p className="muted">Your e-mail, login and player name are removed. Results of matches you played stay, without your name, so that the
            ratings of the other players stay correct.{premium && ' A Premium subscription is not cancelled with the account: cancel it in Google Play first.'}</p>
          {a.user.password && <label>Password<input type="password" autoComplete="current-password" value={del || ''} onChange={(e) => setDel(e.target.value)} /></label>}
          <button className="danger" disabled={busy} onClick={async (e) => { e.preventDefault(); if (await ask('Delete your account permanently?', { danger: true, ok: 'Delete my account' })) run(() => deleteAccount(del))() }}>Delete my account</button>
        </details>
      </div>
    )
  }
  return (
    <div className="panel account">
      <div className="tabs"><button className={tab === 'login' ? 'active' : ''} onClick={() => setTab('login')}>Log in</button>
        <button className={tab === 'register' ? 'active' : ''} onClick={() => setTab('register')}>Create account</button></div>
      {tab === 'login' ? (
        <form onSubmit={run(() => logIn(f.email, f.password))}>
          <label>E-mail{field('email', { type: 'email', required: true, autoComplete: 'email' })}</label>
          <label>Password{field('password', { type: 'password', required: true, autoComplete: 'current-password' })}</label>
          {notes}<div className="row"><button className="primary" disabled={busy}>Log in</button>
            <button type="button" className="link" onClick={run(() => { if (!f.email) throw new Error('Enter your e-mail first'); return resetPassword(f.email) }, 'If this e-mail has an account, a reset link is on its way.')}>Forgot password</button></div>
        </form>
      ) : (
        <form onSubmit={run(() => register(f))}>
          <label>Player name{field('name', { required: true, minLength: 2, maxLength: 30, autoComplete: 'nickname' })}</label>
          <label>E-mail{field('email', { type: 'email', required: true, autoComplete: 'email' })}</label>
          <label>Password (at least 8 characters){field('password', { type: 'password', required: true, minLength: 8, autoComplete: 'new-password' })}</label>
          <label>Starting level (self-assessment)<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
          <p className="muted">Other players see your name, rating and rated matches, never your e-mail. By creating an account you agree to
            the <a href={TERMS_URL} target="_blank" rel="noreferrer">terms of service</a> and the <a href={PRIVACY_URL} target="_blank" rel="noreferrer">privacy policy</a>.</p>
          {notes}<button className="primary" disabled={busy}>Create account</button>
        </form>
      )}
      {googleEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('google'))}>Continue with Google</button>}
      {googleEnabled && <p className="muted small">With a new Google account you agree to the <a href={TERMS_URL} target="_blank" rel="noreferrer">terms of service</a> and
        the <a href={PRIVACY_URL} target="_blank" rel="noreferrer">privacy policy</a>.</p>}
      {facebookEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('facebook'))}>Continue with Facebook</button>}
    </div>
  )
}

/** Shortcuts to the two control panels: Admin (Viborix administrators) and Venue panel (court admins), or to register a venue. */
function AdminLinks({ a }) {
  const venues = useVenues()
  const court = venues.some((v) => v.admins.includes(a.user.uid))
  return (
    <div className="row admin-links">
      {a.admin && <a className="btn" href="#/admin">🛠️ Admin panel</a>}
      {court && <a className="btn" href="#/partner">🏟️ Venue panel</a>}
      {!court && <a className="btn" href="#/partner?tab=register">🏟️ Register your venue</a>}
    </div>
  )
}

/** City of the profile: a dropdown of known cities (it also picks the city brand), or another city typed by hand. */
function CityField({ value, onChange }) {
  const venues = useVenues()
  const brands = useBrands()
  const options = cityOptions(venues.map((v) => v.city), brands.flatMap((b) => b.cities))
  const known = options.find((c) => c.toLowerCase() === value.trim().toLowerCase())
  const [other, setOther] = useState(!!value.trim() && !known)
  return (
    <div className="row">
      <label>City<select value={other ? 'other' : known || ''} onChange={(e) => {
        if (e.target.value === 'other') { setOther(true); onChange('') } else { setOther(false); onChange(e.target.value) }
      }}>
        <option value="">No city</option>
        {options.map((c) => <option key={c} value={c}>{c}</option>)}
        <option value="other">Other city…</option>
      </select></label>
      {other && <label>Your city<input value={value} maxLength={CITY_MAX} placeholder="e.g. Cirebon" onChange={(e) => onChange(e.target.value)} /></label>}
    </div>
  )
}

/** The public part of the own profile: photo, city, short bio and private / public. */
function PublicProfile({ a }) {
  const [players] = useShared('players', [])
  const self = players.find((p) => p.id === a.user.uid) || { id: a.user.uid, photo: a.profile.photo }
  const photo = usePhoto({ ...self, photo: a.profile.photo })
  const [f, setF] = useState(() => ({ city: a.profile.city || '', bio: a.profile.bio || '', visibility: a.profile.visibility || 'public' }))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const run = async (fn, done) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); setMsg(done) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run(async () => savePhoto(await photoFromFile(file)), 'Photo saved.')
  }
  const changed = f.city !== (a.profile.city || '') || f.bio !== (a.profile.bio || '') || f.visibility !== (a.profile.visibility || 'public')
  return (
    <details className="public-profile">
      <summary>Public profile</summary>
      <p className="muted">What other players see on <a href={`#/players/${a.user.uid}`}>your profile</a>. Never your e-mail address.</p>
      {SOCIAL.photos && (
        <div className="row pp-photo">
          <Avatar name={a.profile.name} size="mid" photo={photo} />
          <label className="btn file">{a.profile.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" disabled={busy} onChange={pick} /></label>
          {a.profile.photo && <button disabled={busy} onClick={() => run(() => savePhoto(null), 'Photo removed.')}>Remove photo</button>}
        </div>
      )}
      <CityField value={f.city} onChange={(city) => setF({ ...f, city })} />
      <label>About you ({f.bio.length}/{BIO_MAX})<textarea rows={2} maxLength={BIO_MAX} value={f.bio} placeholder="Left or right side, favourite club, when you play"
        onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={f.visibility === 'private'} onChange={(e) => setF({ ...f, visibility: e.target.checked ? 'private' : 'public' })} />
        Private profile: other players only see my name and level; I do not appear in search and the ratings list</label>
      {err && <div className="error">{err}</div>}{msg && <div className="hint">{msg}</div>}
      <button className="primary" disabled={busy || !changed} onClick={() => run(() => saveProfile(f), 'Profile saved.')}>Save profile</button>
      <p className="muted">Names, photos and texts must follow the <a href={TERMS_URL} target="_blank" rel="noreferrer">terms of service</a>: no insults, advertising or photos of other people.
        Anybody can report a profile.</p>
    </details>
  )
}
