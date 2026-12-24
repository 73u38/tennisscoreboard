import { useEffect, useState } from 'react'
import { usePremiumVisible } from '../lib/premium.js'
import { PRIVACY_URL, TERMS_URL, saveProfile, checkVerified, createProfile, deleteAccount, facebookEnabled, googleEnabled, logIn, logInWith, logOut, register, resetPassword, sendVerification, startCloud, sync, useAccount, wantedProfile } from '../lib/cloud.js'
import { useVenues } from '../lib/venues.js'
import { LevelSelect, StartHint } from './Players.jsx'
import { readLocal } from '../lib/store.js'
import { BIO_MAX, CITY_MAX, SOCIAL, profileGaps } from '../lib/social.js'
import { Avatar } from './Profile.jsx'
import { cityOptions } from '../lib/cities.js'
import { useBrands } from '../lib/brands.js'
import { PhotoEdit, gapText, useOwnPhoto } from '../components/Social.jsx'
import { ask } from '../lib/dialog.js'
import { PageState, Tabs } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

export default function Account({ initialTab = 'login' }) {
  const a = useAccount()
  const premium = usePremiumVisible()
  const ownPhoto = useOwnPhoto()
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

  if (!a.ready) return <PageState title={_t('Connecting…')}>{err && <span className="error">{err}</span>}</PageState>
  if (a.unverified) {
    return (
      <div className="panel account">
        <h2>{_t('Confirm your e-mail')}</h2>
        <p>{_t('We sent a link to')} <b>{a.unverified.email}</b>{_t('. Open it to confirm the address, then come back here.')}</p>
        <p className="muted">{_t('No e-mail? Look in the spam folder, or send it again. Until the address is confirmed you cannot play ranked, sync tournaments or confirm results.')}</p>
        {notes}
        <div className="row">
          <button className="primary" disabled={busy} onClick={run(async () => { if (!(await checkVerified())) throw new Error(_t('Not confirmed yet — open the link in the e-mail first')) })}>{_t('I confirmed it')}</button>
          <button disabled={busy} onClick={run(sendVerification, _t('E-mail sent again to {0}.', [a.unverified.email]))}>{_t('Send e-mail again')}</button>
          <button type="button" onClick={run(logOut)}>{_t('Log out')}</button>
        </div>
      </div>
    )
  }
  if (a.user && !a.profile) {
    return (
      <form className="panel account" onSubmit={run(() => createProfile(f.name, f.start))}>
        <h2>{_t('Player profile')}</h2>
        <label>{_t('Player name')}{field('name', { required: true, maxLength: 30 })}</label>
        <label>{_t('Starting level')}<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
        <StartHint value={f.start} />
        <p className="muted">{_t('The name is visible to other players. The starting level cannot be changed later.')}</p>
        {!err && a.error && <div className="error">{a.error}</div>}{notes}<div className="row"><button className="primary" disabled={busy}>{_t('Save profile')}</button><button type="button" onClick={run(logOut)}>{_t('Log out')}</button></div>
      </form>
    )
  }
  if (a.user) {
    return (
      <div className="panel account">
        <div className="account-head">
          {SOCIAL.photos ? <PhotoEdit has={!!a.profile.photo}><Avatar name={a.profile.name} size="mid" photo={ownPhoto} /></PhotoEdit> : null}
          <h2>{a.profile.name}</h2>
        </div>
        {readLocal('signup.pending') && <div className="hint">{_t('You were entering a tournament.')} <a href={`#/signup/${readLocal('signup.pending')}`}>{_t('Continue')}</a></div>}
        {readLocal('organise.pending') && <div className="hint">{_t('You opened an invitation to run a tournament.')} <a href={`#${readLocal('organise.pending')}`}>{_t('Continue')}</a></div>}
        <p className="muted">{a.user.email} · {a.syncing ? _t('syncing…') : a.error ? _t('not synced: {0}', [a.error]) : 'synced'}</p>
        <div className="row"><a className="btn" href="#/me">{_t('My level')}</a><a className="btn" href="#/confirm">{_t('Confirm results')}</a>{premium && <a className="btn" href="#/premium">{_t('💎 Premium')}</a>}
          <button disabled={a.syncing} onClick={run(sync)}>{_t('Sync now')}</button><button onClick={run(logOut)}>{_t('Log out')}</button></div>
        {notes}
        <PublicProfile a={a} />
        <AdminLinks a={a} />
        <details open={!!del}><summary className="danger">{_t('Delete account')}</summary>
          <p className="muted">{_t('Your e-mail, login and player name are removed. Results of matches you played stay, without your name, so that the ratings of the other players stay correct.')}{premium && _t(' A Premium subscription is not cancelled with the account: cancel it in Google Play first.')}</p>
          {a.user.password && <label>{_t('Password')}<input type="password" autoComplete="current-password" value={del || ''} onChange={(e) => setDel(e.target.value)} /></label>}
          <button className="danger" disabled={busy} onClick={async (e) => { e.preventDefault(); if (await ask(_t('Delete your account permanently?'), { danger: true, ok: _t('Delete my account') })) run(() => deleteAccount(del))() }}>{_t('Delete my account')}</button>
        </details>
      </div>
    )
  }
  return (
    <div className="panel account">
      <Tabs label={_t('Account')} value={tab} onChange={setTab} items={[['login', _t('Log in')], ['register', _t('Create account')]]} />
      {tab === 'login' ? (
        <form onSubmit={run(() => logIn(f.email, f.password))}>
          <label>{_t('E-mail')}{field('email', { type: 'email', required: true, autoComplete: 'email' })}</label>
          <label>{_t('Password')}{field('password', { type: 'password', required: true, autoComplete: 'current-password' })}</label>
          {notes}<div className="row"><button className="primary" disabled={busy}>{_t('Log in')}</button>
            <button type="button" className="link" onClick={run(() => { if (!f.email) throw new Error(_t('Enter your e-mail first')); return resetPassword(f.email) }, _t('If this e-mail has an account, a reset link is on its way.'))}>{_t('Forgot password')}</button></div>
        </form>
      ) : (
        <form onSubmit={run(() => register(f))}>
          <label>{_t('Player name')}{field('name', { required: true, minLength: 2, maxLength: 30, autoComplete: 'nickname' })}</label>
          <label>{_t('E-mail')}{field('email', { type: 'email', required: true, autoComplete: 'email' })}</label>
          <label>{_t('Password (at least 8 characters)')}{field('password', { type: 'password', required: true, minLength: 8, autoComplete: 'new-password' })}</label>
          <label>{_t('Starting level (self-assessment)')}<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
          <StartHint value={f.start} />
          <p className="muted">{_t('Other players see your name, rating and rated matches, never your e-mail. By creating an account you agree to the')} <a href={TERMS_URL} target="_blank" rel="noreferrer">{_t('terms of service')}</a> {_t('and the')} <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{_t('privacy policy')}</a>.</p>
          {notes}<button className="primary" disabled={busy}>{_t('Create account')}</button>
        </form>
      )}
      {googleEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('google'))}>{_t('Continue with Google')}</button>}
      {googleEnabled && <p className="muted small">{_t('With a new Google account you agree to the')} <a href={TERMS_URL} target="_blank" rel="noreferrer">{_t('terms of service')}</a> {_t('and the')} <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{_t('privacy policy')}</a>.</p>}
      {facebookEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('facebook'))}>{_t('Continue with Facebook')}</button>}
    </div>
  )
}

/** Shortcuts to the two control panels: Admin (Viborix administrators) and Venue panel (court admins), or to register a venue. */
function AdminLinks({ a }) {
  const venues = useVenues()
  const court = venues.some((v) => v.admins.includes(a.user.uid))
  return (
    <div className="row admin-links">
      {a.admin && <a className="btn" href="#/admin">{_t('🛠️ Admin panel')}</a>}
      {court && <a className="btn" href="#/partner">{_t('🏟️ Venue panel')}</a>}
      {!court && <a className="btn" href="#/partner?tab=register">{_t('🏟️ Register your venue')}</a>}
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
      <label>{_t('City')}<select value={other ? 'other' : known || ''} onChange={(e) => {
        if (e.target.value === 'other') { setOther(true); onChange('') } else { setOther(false); onChange(e.target.value) }
      }}>
        <option value="">{_t('No city')}</option>
        {options.map((c) => <option key={c} value={c}>{c}</option>)}
        <option value="other">{_t('Other city…')}</option>
      </select></label>
      {other && <label>{_t('Your city')}<input value={value} maxLength={CITY_MAX} placeholder={_t('e.g. Cirebon')} onChange={(e) => onChange(e.target.value)} /></label>}
    </div>
  )
}

/** The public part of the own profile: photo, city, short bio and private / public. */
function PublicProfile({ a }) {
  const [f, setF] = useState(() => ({ city: a.profile.city || '', bio: a.profile.bio || '', visibility: a.profile.visibility || 'public' }))
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const run = async (fn, done) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); setMsg(done) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const gaps = profileGaps(a.profile, true)
  const save = async () => {
    // others cannot see whether a private profile is complete, so it is only saved when it is
    if (f.visibility === 'private' && !(f.city.trim() && f.bio.trim())) throw new Error(_t('Fill in your city and About you first, then make the profile private'))
    await saveProfile(f)
  }
  const changed = f.city !== (a.profile.city || '') || f.bio !== (a.profile.bio || '') || f.visibility !== (a.profile.visibility || 'public')
  return (
    <section className="public-profile" aria-labelledby="public-profile">
      <h3 id="public-profile">{_t('Public profile')}</h3>
      {gaps.length > 0 && <div className="hint">{_t('Needed before a ranked or team match. Still missing:')} <b>{gapText(gaps)}</b>. {_t('Casual play works without it.')}</div>}
      <p className="muted">{_t('What other players see on')} <a href={`#/players/${a.user.uid}`}>{_t('your profile')}</a>{_t('. Never your e-mail address.')}</p>
      <CityField value={f.city} onChange={(city) => setF({ ...f, city })} />
      <label>{_t('About you (')}{f.bio.length}/{BIO_MAX})<textarea rows={2} maxLength={BIO_MAX} value={f.bio} placeholder={_t('Left or right side, favourite club, when you play')}
        onChange={(e) => setF({ ...f, bio: e.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={f.visibility === 'private'} onChange={(e) => setF({ ...f, visibility: e.target.checked ? 'private' : 'public' })} />
        {_t('Private profile: other players still see my name and photo, but not my rating, city and text; I do not appear in search and the ratings list')}</label>
      {err && <div className="error">{err}</div>}{msg && <div className="hint">{msg}</div>}
      <button className="primary" disabled={busy || !changed} onClick={() => run(save, _t('Profile saved.'))}>{_t('Save profile')}</button>
      <p className="muted">{_t('Names, photos and texts must follow the')} <a href={TERMS_URL} target="_blank" rel="noreferrer">{_t('terms of service')}</a>{_t(': no insults, advertising or photos of other people. Anybody can report a profile.')}</p>
    </section>
  )
}
