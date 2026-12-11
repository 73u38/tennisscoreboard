import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { joinTournament, startCloud, useAccount } from '../lib/cloud.js'
import { removeLocal, writeLocal } from '../lib/store.js'
import { PageState } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

/** Opened from an invitation link: the user becomes co-organiser of the tournament. */
export default function Organise({ id, token }) {
  const a = useAccount()
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => { startCloud(true).catch((e) => setErr(e.message)) }, [])
  useEffect(() => { if (!a.user) writeLocal('organise.pending', `/organise/${id}/${token}`) }, [a.user, id, token])
  const join = async () => {
    setBusy(true); setErr('')
    try {
      await joinTournament(id, token)
      removeLocal('organise.pending')
      go(`/padel/${id}`)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  if (!a.ready) return <PageState title={_t('Connecting…')}>{err && <span className="error">{err}</span>}</PageState>
  return (
    <div className="panel account">
      <h2>{_t('Run a tournament together')}</h2>
      <p>{_t('You were invited as co-organiser: you can enter scores, add rounds and change the settings, just like the organiser.')}</p>
      {!a.user || !a.profile ? (
        <>
          <p className="muted">{_t('Log in (or create an account) first, then come back to this page.')}</p>
          <a className="btn primary" href="#/account">{_t('Log in')}</a>
        </>
      ) : <button className="primary" disabled={busy} onClick={join}>{busy ? _t('Joining…') : _t('Join as {0}', [a.profile.name])}</button>}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
