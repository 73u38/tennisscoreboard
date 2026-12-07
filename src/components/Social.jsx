import { useEffect, useState } from 'react'
import { loadPhoto, photoFromFile, report, savePhoto, useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { NOTE_MAX, REPORT_REASONS, SOCIAL } from '../lib/social.js'
import { useBackButton } from '../lib/native.js'

/** The profile photo of an account (null while loading, when there is none or when the profile is private). */
export function usePhoto(player) {
  const has = SOCIAL.photos && !!player?.photo
  const [data, setData] = useState(null)
  const [changed, setChanged] = useState(0)
  useEffect(() => {
    // a new photo saved on this device shows at once
    const on = (e) => e.detail === player?.id && setChanged((n) => n + 1)
    window.addEventListener('viborix:photo', on)
    return () => window.removeEventListener('viborix:photo', on)
  }, [player?.id])
  useEffect(() => {
    let alive = true
    if (!changed) setData(null)
    if (has || changed) loadPhoto(player.id, player.photoAt || 0).then((d) => alive && setData(d), () => {})
    return () => { alive = false }
  }, [has, player?.id, player?.photoAt, changed])
  return data
}

/** The photo of the logged-in player (null without one). */
export function useOwnPhoto() {
  const { user, profile } = useAccount()
  const [players] = useShared('players', [])
  const self = user ? players.find((p) => p.id === user.uid) : null
  return usePhoto(user && profile ? { id: user.uid, photo: !!profile.photo, photoAt: self?.photoAt || 0 } : null)
}

/**
 * The own avatar with a camera button: tap it to add or change the profile photo (square, made small on the device).
 * children = the avatar to show (Avatar from Profile.jsx).
 */
export function PhotoEdit({ has, children, compact = false }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const run = async (fn, done) => {
    setBusy(true); setErr(''); setMsg('')
    try { await fn(); setMsg(done) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run(async () => savePhoto(await photoFromFile(file)), 'Photo saved.')
  }
  const remove = async () => {
    if (await ask('Remove your profile photo?', { danger: true, ok: 'Remove' })) run(() => savePhoto(null), 'Photo removed.')
  }
  return (
    <div className={`photo-edit ${compact ? 'compact' : ''}`}>
      <label className={`photo-pick ${busy ? 'busy' : ''}`} title={has ? 'Change photo' : 'Add photo'}>
        {children}
        <span className="photo-cam" aria-hidden="true">{busy ? '…' : '📷'}</span>
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} aria-label={has ? 'Change photo' : 'Add photo'} />
      </label>
      {!compact && (
        <div className="photo-actions">
          <label className="btn small file">{has ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} /></label>
          {has && <button className="link danger" disabled={busy} onClick={remove}>Remove</button>}
        </div>
      )}
      {err && <div className="error">{err}</div>}{msg && !compact && <div className="muted">{msg}</div>}
    </div>
  )
}

/** Report a player or a team to the Viborix administrators. */
export function ReportDialog({ kind, target, name, onClose }) {
  useBackButton(onClose)
  const [reason, setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [sent, setSent] = useState(false)
  const send = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    try { await report({ kind, target, name, reason, note }); setSent(true) } catch (ex) { setErr(ex.message) } finally { setBusy(false) }
  }
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-label={`Report ${name}`} onSubmit={send}>
        <div className="modal-head"><h2>Report {kind === 'team' ? 'team' : 'player'}</h2><button type="button" className="link" onClick={onClose}>Close</button></div>
        {sent ? (
          <>
            <p>Thank you. The Viborix team looks at every report, usually within 24 hours, and removes what breaks the rules.
              {kind === 'player' ? ' You can also block this player.' : ''}</p>
            <button type="button" className="primary" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <p className="muted">What is wrong with <b>{name}</b>? The player or team does not see who reported them.</p>
            <div className="report-reasons">
              {REPORT_REASONS.map(([k, label]) => (
                <label key={k} className="check"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /> {label}</label>
              ))}
            </div>
            <label>Details (optional)<textarea rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            {err && <div className="error">{err}</div>}
            <div className="row"><button className="primary" disabled={busy || !reason}>Send report</button><button type="button" onClick={onClose}>Cancel</button></div>
          </>
        )}
      </form>
    </div>
  )
}
