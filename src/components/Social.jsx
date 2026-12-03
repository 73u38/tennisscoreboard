import { useEffect, useState } from 'react'
import { loadPhoto, report } from '../lib/cloud.js'
import { NOTE_MAX, REPORT_REASONS, SOCIAL } from '../lib/social.js'
import { useBackButton } from '../lib/native.js'

/** The profile photo of an account (null while loading, when there is none or when the profile is private). */
export function usePhoto(player) {
  const has = SOCIAL.photos && !!player?.photo
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    setData(null)
    if (has) loadPhoto(player.id, player.photoAt || 0).then((d) => alive && setData(d), () => {})
    return () => { alive = false }
  }, [has, player?.id, player?.photoAt])
  return data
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
