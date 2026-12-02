import { useEffect, useState } from 'react'
import { createProfile, deleteAccount, facebookEnabled, googleEnabled, logIn, logInWith, logOut, register, resetPassword, startCloud, sync, useAccount } from '../lib/cloud.js'
import AdminPanel from '../components/AdminPanel.jsx'
import { LevelSelect } from './Players.jsx'
import { readLocal } from '../lib/store.js'

export default function Account({ initialTab = 'login' }) {
  const a = useAccount()
  const [tab, setTab] = useState(initialTab)
  const [f, setF] = useState({ email: '', password: '', name: '', start: 2.5 })
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [del, setDel] = useState(null)
  useEffect(() => { startCloud(true).catch((e) => setErr(e.message)) }, [])
  const run = (fn, done = '') => async (e) => {
    e?.preventDefault()
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); setMsg(done); setF((x) => ({ ...x, password: '' })) } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  const field = (k, props) => <input {...props} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
  const notes = <>{err && <div className="error">{err}</div>}{msg && <div className="hint">{msg}</div>}</>

  if (!a.ready) return <div className="panel">Connecting…{err && <div className="error">{err}</div>}</div>
  if (a.user && !a.profile) {
    return (
      <form className="panel account" onSubmit={run(() => createProfile(f.name, f.start))}>
        <h2>Player profile</h2>
        <label>Player name{field('name', { required: true, maxLength: 30 })}</label>
        <label>Starting level<LevelSelect value={f.start} onChange={(start) => setF({ ...f, start })} /></label>
        <p className="muted">The name is visible to other players. The starting level cannot be changed later.</p>
        {notes}<div className="row"><button className="primary" disabled={busy}>Save profile</button><button type="button" onClick={run(logOut)}>Log out</button></div>
      </form>
    )
  }
  if (a.user) {
    return (
      <div className="panel account">
        <h2>{a.profile.name}</h2>
        {readLocal('organise.pending') && <div className="hint">You opened an invitation to run a tournament. <a href={`#${readLocal('organise.pending')}`}>Continue</a></div>}
        <p className="muted">{a.user.email} · {a.syncing ? 'syncing…' : a.error ? `not synced: ${a.error}` : 'synced'}</p>
        <div className="row"><a className="btn" href={`#/players/${a.user.uid}`}>My rating</a><a className="btn" href="#/confirm">Confirm results</a>
          <button disabled={a.syncing} onClick={run(sync)}>Sync now</button><button onClick={run(logOut)}>Log out</button></div>
        {notes}
        {a.admin && <AdminPanel />}
        <details open={!!del}><summary className="danger">Delete account</summary>
          <p className="muted">Your e-mail, login and player name are removed. Results of matches you played stay, without your name, so that the
            ratings of the other players stay correct.</p>
          {a.user.password && <label>Password<input type="password" autoComplete="current-password" value={del || ''} onChange={(e) => setDel(e.target.value)} /></label>}
          <button className="danger" disabled={busy} onClick={(e) => window.confirm('Delete your account permanently?') && run(() => deleteAccount(del))(e)}>Delete my account</button>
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
          <p className="muted">Other players see your name, rating and rated matches, never your e-mail. <a href="https://github.com/73u38/tennisscoreboard/blob/main/PRIVACY.md" target="_blank" rel="noreferrer">Privacy policy</a></p>
          {notes}<button className="primary" disabled={busy}>Create account</button>
        </form>
      )}
      {googleEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('google'))}>Continue with Google</button>}
      {facebookEnabled && <button className="google" disabled={busy} onClick={run(() => logInWith('facebook'))}>Continue with Facebook</button>}
    </div>
  )
}
