import { useEffect, useState } from 'react'
import { moveCourt, takenSlots } from '../lib/cloud.js'
import { canMove, courtName, moveTargets } from '../lib/booking.js'
import { toast } from '../lib/toast.js'
import { _t } from '../lib/i18n.js'

/** Venue admin: move a booking to another court, also while the match is being played (leaking roof, broken light). Time,
 *  teams, lineups and scores stay. onMoved: called after the move. */
export default function MoveCourt({ venue, booking: b, onMoved }) {
  const [open, setOpen] = useState(false)
  const [from, setFrom] = useState(b.courts[0])
  const [to, setTo] = useState(null)
  const [close, setClose] = useState(true)
  const [taken, setTaken] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const courts = b.courts.join()
  useEffect(() => {
    setFrom(b.courts[0]); setTo(null); setTaken(null)
    if (!open) return undefined
    let live = true
    takenSlots(venue.id, b.date).then((x) => { if (live) setTaken(x) }, (e) => { if (live) setErr(e.message) })
    return () => { live = false }
  }, [open, courts, venue.id, b.date])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!canMove(b)) return null
  if (!open) return <button onClick={() => { setErr(''); setOpen(true) }}>{_t('Move court')}</button>
  const free = taken ? moveTargets(venue, b, taken) : []
  const move = async () => {
    setErr(''); setBusy(true)
    try {
      await moveCourt(b, from, to, close)
      toast(_t('Moved from {0} to {1}', [courtName(venue, from), courtName(venue, to)]))
      setOpen(false)
      onMoved?.()
    } catch (e) {
      setErr(e.message); setTo(null)
      takenSlots(venue.id, b.date).then(setTaken, () => {})
    } finally { setBusy(false) }
  }
  return (
    <div className="move-court" role="group" aria-label={_t('Move court')}>
      {b.courts.length > 1 && (
        <div><b>{_t('Which court cannot be used?')}</b>
          <div className="chips">{b.courts.map((c) => <button key={c} className={c === from ? 'active' : ''} aria-pressed={c === from} onClick={() => setFrom(c)}>{courtName(venue, c)}</button>)}</div>
        </div>
      )}
      <div><b>{_t('Move from {0} to', [courtName(venue, from)])}</b>
        {!taken && !err && <p className="muted">{_t('Looking for free courts…')}</p>}
        {taken && !free.length && <p className="muted">{_t('No other court is free for the rest of this booking. Hours you closed yourself can be opened under Court hours.')}</p>}
        {free.length > 0 && <div className="chips">{free.map((c) => <button key={c} className={c === to ? 'active' : ''} aria-pressed={c === to} onClick={() => setTo(c)}>{courtName(venue, c)}</button>)}</div>}
      </div>
      <label className="check"><input type="checkbox" checked={close} onChange={(e) => setClose(e.target.checked)} /> {_t('Close {0} for the rest of this booking, so nobody books it', [courtName(venue, from)])}</label>
      <p className="muted">{_t('Time, lineups and scores stay as they are.')}</p>
      {err && <div className="error" role="alert">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy || !to} onClick={move}>{busy ? _t('Moving…') : to ? _t('Move to {0}', [courtName(venue, to)]) : _t('Choose a court')}</button>
        <button className="link" disabled={busy} onClick={() => setOpen(false)}>{_t('Back')}</button>
      </div>
    </div>
  )
}
