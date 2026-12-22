import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { askToJoin, joinTournament, startCloud, useAccount, watchMyJoin, withdrawJoin } from '../lib/cloud.js'
import { removeLocal, writeLocal } from '../lib/store.js'
import { PageState } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

/** Opened from an invitation link: the user asks to become co-organiser; the owner of the tournament approves. */
export default function Organise({ id, token }) {
  const a = useAccount()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [me, setMe] = useState(null)          // { name, status } from watchMyJoin
  const [asked, setAsked] = useState(false)   // was waiting on this page: 'none' afterwards means declined
  const uid = a.user?.uid
  const known = !!(uid && a.profile)
  useEffect(() => { startCloud(true).catch((e) => setErr(e.message)) }, [])
  useEffect(() => { if (!a.user) writeLocal('organise.pending', `/organise/${id}/${token}`) }, [a.user, id, token])
  useEffect(() => {
    if (!known) return
    let stop = null, gone = false
    watchMyJoin(id, (x) => { if (gone) return; setMe(x); if (x.status === 'waiting') { setAsked(true); removeLocal('organise.pending') } }, (e) => setErr(e.message))
      .then((f) => { if (gone) f(); else stop = f }, (e) => { if (!gone) setErr(e.message) })
    return () => { gone = true; stop?.() }
  }, [known, uid, id])
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const open = () => run(async () => {
    if (me.status === 'in') await joinTournament(id)
    removeLocal('organise.pending')
    go(`/padel/${id}`)
  })
  if (!a.ready) return <PageState title={_t('Connecting…')}>{err && <span className="error">{err}</span>}</PageState>
  return (
    <div className="panel account">
      <h2>{me ? _t('Help run “{0}”', [me.name]) : _t('Run a tournament together')}</h2>
      {!known ? (
        <>
          <p>{_t('You were invited as co-organiser. You need a Viborix account, and the owner of the tournament has to approve you first.')}</p>
          <p className="muted">{_t('Log in (or create an account) first, then come back to this page.')}</p>
          <a className="btn primary" href="#/account">{_t('Log in')}</a>
        </>
      ) : !me ? !err && <p className="muted">{_t('Loading…')}</p>
        : me.status === 'waiting' ? (
          <>
            <p role="status"><b>{_t('⏳ Waiting for approval')}</b></p>
            <p>{_t('The owner of the tournament sees your request as “{0}”. Until it is approved you cannot change anything. You may close this page: once approved, the tournament appears in your list.', [a.profile.name])}</p>
            <button disabled={busy} onClick={() => run(async () => { setAsked(false); await withdrawJoin(id) })}>{_t('Cancel request')}</button>
          </>
        ) : me.status === 'in' || me.status === 'owner' ? (
          <>
            <p role="status">{me.status === 'in' ? _t('✅ You are approved: you can enter scores, change the schedule and the settings.') : _t('This is your own tournament.')}</p>
            <button className="primary" disabled={busy} onClick={open}>{_t('Open the tournament')}</button>
          </>
        ) : asked ? <p role="status">{_t('Your request was declined. Ask the owner of the tournament if this is a mistake.')}</p> : (
          <>
            <p>{_t('You were invited as co-organiser. After the owner of the tournament approves you, you can enter scores and change the schedule and the settings.')}</p>
            <button className="primary" disabled={busy} onClick={() => run(() => askToJoin(id, token))}>{busy ? _t('Sending…') : _t('Ask for access as {0}', [a.profile.name])}</button>
          </>
        )}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
