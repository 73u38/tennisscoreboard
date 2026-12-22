// Push notifications (2.52.0): PushHost keeps the phone registered while somebody is logged in, PushPanel is the switch
// (Notifications page) and the question on Home. See lib/push.js; without push in this app nothing is shown.
import { useEffect, useState } from 'react'
import { dropDevice, saveDevice, sync, useAccount } from '../lib/cloud.js'
import { listenPush, pushReady, pushState, startPush, turnOnPush } from '../lib/push.js'
import { readLocal, writeLocal } from '../lib/store.js'
import Icon from './Icon.jsx'
import { _t } from '../lib/i18n.js'

/** Mounted once in main.jsx. */
export function PushHost() {
  const { user, profile } = useAccount()
  const uid = pushReady && user && profile ? user.uid : ''
  useEffect(() => {
    listenPush({ onToken: (t) => saveDevice(t).catch(() => {}), onMessage: () => sync(), onOpen: (href) => { window.location.hash = href; sync() } }).catch(() => {})
  }, [])
  useEffect(() => { if (uid) startPush().catch(() => {}) }, [uid])
  return null
}

const TEXT = {
  ask: _t('Get a message on this phone for new matches, team invitations, court bookings and results to confirm.'),
  off: _t('Notifications are off on this phone.'),
  on: _t('Notifications are on. Choose sounds or switch off a kind in the phone settings: Apps, Viborix, Notifications.'),
  denied: _t('Android blocks notifications of Viborix. Allow them in the phone settings: Apps, Viborix, Notifications.'),
}

export function PushView({ state, busy = false, onOn, onOff, onLater }) {
  if (!TEXT[state]) return null
  return (
    <section className="panel push-panel" aria-labelledby="push-title">
      <h2 id="push-title"><Icon name="bell" /> {_t('Notifications on this phone')}</h2>
      <p>{TEXT[state]}</p>
      {state !== 'denied' && <div className="row">
        {state === 'on' ? <button disabled={busy} onClick={onOff}>{_t('Turn off')}</button> : <button className="primary" disabled={busy} onClick={onOn}>{_t('Turn on')}</button>}
        {onLater && <button className="link" onClick={onLater}>{_t('Not now')}</button>}
      </div>}
    </section>
  )
}

/** home: only the question, until it is answered or put off. */
export function PushPanel({ home = false }) {
  const { user, profile } = useAccount()
  const [state, setState] = useState('none')
  const [busy, setBusy] = useState(false)
  const [later, setLater] = useState(() => !!readLocal('push.later'))
  useEffect(() => {
    if (!pushReady) return undefined
    const look = () => { if (!document.hidden) pushState().then((s) => { setState(s); if (s === 'on') return startPush() }).catch(() => {}) }
    look()
    // back from the phone settings
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])
  if (!user || !profile || (home && (state !== 'ask' || later))) return null
  const run = (fn) => async () => { setBusy(true); try { setState(await fn()) } catch { setState(await pushState().catch(() => 'none')) } finally { setBusy(false) } }
  return <PushView state={state} busy={busy} onOn={run(turnOnPush)} onOff={run(async () => { writeLocal('push.on', false); await dropDevice(); return pushState() })}
    onLater={home ? () => { writeLocal('push.later', true); setLater(true) } : null} />
}
