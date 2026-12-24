import { useEffect, useState } from 'react'
import { loadPhoto, photoFromFile, report, savePhoto, useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { toast } from '../lib/toast.js'
import { NOTE_MAX, REPORT_REASONS, SOCIAL, profileGaps } from '../lib/social.js'
import { useBackButton } from '../lib/native.js'
import { _t } from '../lib/i18n.js'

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
  const run = async (fn, done) => {
    setBusy(true); setErr('')
    try { await fn(); toast(done, { kind: 'ok' }) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run(async () => savePhoto(await photoFromFile(file)), _t('Photo saved.'))
  }
  const remove = async () => {
    if (await ask(_t('Remove your profile photo?'), { danger: true, ok: _t('Remove') })) run(() => savePhoto(null), _t('Photo removed.'))
  }
  return (
    <div className={`photo-edit ${compact ? 'compact' : ''}`}>
      <label className={`photo-pick ${busy ? 'busy' : ''}`} title={has ? _t('Change photo') : _t('Add photo')}>
        {children}
        <span className="photo-cam" aria-hidden="true">{busy ? '…' : '📷'}</span>
        <input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} aria-label={has ? _t('Change photo') : _t('Add photo')} />
      </label>
      {!compact && (
        <div className="photo-actions">
          <label className="btn small file">{has ? _t('Change photo') : _t('Add photo')}<input type="file" accept="image/*" className="sr-only" disabled={busy} onChange={pick} /></label>
          {has && <button className="link danger" disabled={busy} onClick={remove}>{_t('Remove')}</button>}
        </div>
      )}
      {err && <div className="error">{err}</div>}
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
      <form className="modal" role="dialog" aria-label={_t('Report {0}', [name])} onSubmit={send}>
        <div className="modal-head"><h2>{_t('Report')} {kind === 'team' ? 'team' : 'player'}</h2><button type="button" className="link" onClick={onClose}>{_t('Close')}</button></div>
        {sent ? (
          <>
            <p>{_t('Thank you. The Viborix team looks at every report, usually within 24 hours, and removes what breaks the rules.')}
              {kind === 'player' ? _t(' You can also block this player.') : ''}</p>
            <button type="button" className="primary" onClick={onClose}>{_t('Done')}</button>
          </>
        ) : (
          <>
            <p className="muted">{_t('What is wrong with')} <b>{name}</b>{_t('? The player or team does not see who reported them.')}</p>
            <div className="report-reasons">
              {REPORT_REASONS.map(([k, label]) => (
                <label key={k} className="check"><input type="radio" name="reason" checked={reason === k} onChange={() => setReason(k)} /> {label}</label>
              ))}
            </div>
            <label>{_t('Details (optional)')}<textarea rows={3} maxLength={NOTE_MAX} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            {err && <div className="error">{err}</div>}
            <div className="row"><button className="primary" disabled={busy || !reason}>{_t('Send report')}</button><button type="button" onClick={onClose}>{_t('Cancel')}</button></div>
          </>
        )}
      </form>
    </div>
  )
}

/** The missing parts of a profile in words: "photo, city, About you". */
export const gapText = (gaps) => gaps.map((k) => ({ photo: _t('profile photo'), city: _t('city'), bio: _t('About you') })[k]).join(', ')

/** What the logged-in player still has to fill in before a match that changes ratings ([] = complete or not logged in). */
export function useOwnGaps() {
  const { user, profile } = useAccount()
  return user ? profileGaps(profile, true) : []
}

/** "Complete your profile first", with what is missing and a button to the account page; nothing when it is complete. */
export function ProfileNeeded() {
  const gaps = useOwnGaps()
  if (!gaps.length) return null
  return (
    <div className="hint profile-needed"><span><b>{_t('Complete your profile before you play.')}</b> {_t('Still missing:')} {gapText(gaps)}.</span>
      <a className="btn small" href="#/account">{_t('Complete profile')}</a></div>
  )
}
