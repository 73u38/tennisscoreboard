import { useState } from 'react'
import { dropVenueRequest, requestVenue } from '../lib/cloud.js'
import { ALL_FORMATS, FORMATS, STANDARD_FORMATS } from '../lib/booking.js'
import { cityOptions } from '../lib/cities.js'
import { ask } from '../lib/dialog.js'
import { _t } from '../lib/i18n.js'

const EMPTY = { id: null, name: '', city: '', address: '', maps: '', whatsapp: '', courts: 2, open: 7, close: 23, tz: 7,
  formats: [...STANDARD_FORMATS], priceNote: '' }

/**
 * "Register your venue": the owner or staff of a padel venue fills in its details and becomes its venue admin. The venue
 * stays pending (not bookable) until a Viborix administrator approves it. venue: an own pending request to change.
 */
export default function VenueRequest({ venue = null, onDone = () => {} }) {
  const [f, setF] = useState(() => ({ ...EMPTY, ...(venue || {}) }))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const send = async (e) => {
    e.preventDefault()
    setErr(''); setBusy(true)
    try { const id = await requestVenue(f); onDone(id) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const withdraw = async () => {
    if (!(await ask(_t('Withdraw the registration of {0}?', [venue.name]), { danger: true, ok: _t('Withdraw') }))) return
    setErr(''); setBusy(true)
    try { await dropVenueRequest(venue.id); onDone('') } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  return (
    <form className="panel venue-form" onSubmit={send}>
      <h2>{venue ? _t('Your registration') : _t('Register your venue')}</h2>
      {!venue && <p className="muted">{_t('Own or run a padel venue? Register it as a Ranked Team partner venue. You become its venue admin: you confirm bookings (payment stays at your venue) and close court hours in the Venue panel. Viborix checks every registration and contacts you on WhatsApp; captains can book your courts after approval.')}</p>}
      <label>{_t('Name of the venue')}<input value={f.name} maxLength={60} required onChange={set('name')} /></label>
      <div className="row">
        <label>{_t('City')}<input value={f.city} maxLength={40} required list="venue-cities" placeholder={_t('Bandung')} onChange={set('city')} /></label>
        <datalist id="venue-cities">{cityOptions().map((c) => <option key={c} value={c} />)}</datalist>
        <label>{_t('WhatsApp of the venue')}<input value={f.whatsapp} maxLength={20} required inputMode="tel" placeholder="0812…" onChange={set('whatsapp')} /></label>
      </div>
      <label>{_t('Address')}<input value={f.address} maxLength={200} onChange={set('address')} /></label>
      <label>{_t('Google Maps link (optional)')}<input value={f.maps} maxLength={300} placeholder={_t('https://maps.app.goo.gl/…')} onChange={set('maps')} /></label>
      <div className="row">
        <label className="narrow">{_t('Courts')}<input type="number" min={1} max={20} value={f.courts} onChange={set('courts')} /></label>
        <label className="narrow">{_t('Opens (hour)')}<input type="number" min={0} max={23} value={f.open} onChange={set('open')} /></label>
        <label className="narrow">{_t('Closes (hour)')}<input type="number" min={1} max={24} value={f.close} onChange={set('close')} /></label>
        <label className="narrow">{_t('Time zone')}<select value={f.tz} onChange={set('tz')}>
          <option value={7}>{_t('WIB')}</option><option value={8}>{_t('WITA')}</option><option value={9}>{_t('WIT')}</option></select></label>
      </div>
      <div><b>{_t('Ranked Team formats you can host')}</b></div>
      <div className="chips">
        {ALL_FORMATS.map((k) => (
          <button type="button" key={k} className={f.formats.includes(k) ? 'active' : ''}
            onClick={() => setF({ ...f, formats: f.formats.includes(k) ? f.formats.filter((x) => x !== k) : [...f.formats, k] })}>
            {FORMATS[k].label}</button>
        ))}
      </div>
      <label>{_t('Price note (shown to captains, e.g. court price per hour)')}<input value={f.priceNote} maxLength={300} onChange={set('priceNote')} /></label>
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy}>{venue ? _t('Save changes') : _t('Send registration')}</button>
        {venue && <button type="button" className="link danger" disabled={busy} onClick={withdraw}>{_t('Withdraw registration')}</button>}
      </div>
    </form>
  )
}
