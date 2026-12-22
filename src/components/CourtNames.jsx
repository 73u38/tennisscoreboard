import { useState } from 'react'
import { saveCourtNames } from '../lib/cloud.js'
import { COURT_NAME } from '../lib/booking.js'
import { toast } from '../lib/toast.js'
import { _t } from '../lib/i18n.js'

/** Venue panel → Venue: the venue's own names of its courts. An empty field keeps 'Court 1', 'Court 2' … */
export default function CourtNames({ venue }) {
  const [names, setNames] = useState(venue.courtNames || [])
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    setErr(''); setBusy(true)
    try { await saveCourtNames(venue, names); toast(_t('Court names saved')) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <form className="panel" onSubmit={save}>
      <h2>{_t('Court names')}</h2>
      <p className="muted">{_t('Players see these names in their bookings, on the score page and on the TV. Leave a field empty to keep the number.')}</p>
      <div className="court-names">
        {Array.from({ length: venue.courts }, (_, i) => (
          <label key={i}>{_t('Court {0}', [i + 1])}<input value={names[i] || ''} maxLength={COURT_NAME} placeholder={_t('e.g. Center Court')}
            onChange={(e) => setNames(Array.from({ length: venue.courts }, (_, k) => (k === i ? e.target.value : names[k] || '')))} /></label>
        ))}
      </div>
      {err && <div className="error" role="alert">{err}</div>}
      <button className="primary" disabled={busy}>{_t('Save court names')}</button>
    </form>
  )
}
