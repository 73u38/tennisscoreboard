import { useState } from 'react'
import { approveVenue, dropVenueRequest, saveVenue } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, safeLink } from '../lib/booking.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import { ask } from '../lib/dialog.js'
import { _t } from '../lib/i18n.js'

const EMPTY = { id: null, name: '', city: '', address: '', maps: '', whatsapp: '', courts: 2, open: 7, close: 23, tz: 7,
  formats: [...FORMAT_IDS], priceNote: '', admins: [], active: true, exclusive: false }

/** Viborix administrators: add and change partner venues (Startomic) and choose their venue admins. */
export default function VenueAdmin() {
  const venues = useVenues()
  const [accounts] = useShared('players', [])
  const [f, setF] = useState(null)
  const [adminName, setAdminName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
  const requests = venues.filter((v) => v.pending)
  const decide = (v, ok) => async () => {
    if (!ok && !(await ask(_t('Reject and delete the registration of {0}?', [v.name]), { danger: true, ok: _t('Reject') }))) return
    setErr(''); setBusy(true)
    try { await (ok ? approveVenue(v) : dropVenueRequest(v.id)) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  const addAdmin = () => {
    const a = accounts.find((x) => !x.deleted && x.name.toLowerCase() === adminName.trim().toLowerCase())
    if (!a) { setErr(_t('No account named {0}', [adminName])); return }
    setErr(''); setAdminName('')
    setF({ ...f, admins: [...new Set([...f.admins, a.id])] })
  }
  const save = async () => {
    setErr(''); setBusy(true)
    try {
      if (f.name.trim().length < 2) throw new Error(_t('Name of the venue'))
      if (!f.formats.length) throw new Error(_t('Choose at least one format'))
      if (f.exclusive && !f.city.trim()) throw new Error(_t('An exclusive venue needs a city'))
      if (Number(f.open) >= Number(f.close)) throw new Error(_t('Opening hours: open before close'))
      await saveVenue(f)
      setF(null)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{_t('Partner venues (Ranked Team)')}</h2>
      <p className="muted">{_t('Ranked Team matches are only played at these venues. In a city with an exclusive venue only that venue can be booked; in other cities every partner venue can. Venue admins confirm bookings in the Venue panel.')}</p>
      {!f && requests.length > 0 && (
        <div className="venue-requests">
          <h3>{_t('Registrations waiting for approval (')}{requests.length})</h3>
          {requests.map((v) => (
            <div key={v.id} className="t-item">
              <b>{v.name}</b><span className="muted">{v.city} · {v.courts} {_t('courts ·')} {v.open}:00-{v.close}{_t(':00 · WhatsApp')} {v.whatsapp}
                {v.address && ` · ${v.address}`} {_t('· by')} {byId[v.requestedBy]?.name || '?'}</span>
              <span className="row">
                {safeLink(v.maps) && <a href={safeLink(v.maps)} target="_blank" rel="noreferrer">{_t('Maps')}</a>}
                <button className="primary" disabled={busy} onClick={decide(v, true)}>{_t('Approve')}</button>
                <button className="link danger" disabled={busy} onClick={decide(v, false)}>{_t('Reject')}</button>
                <button className="link" onClick={() => setF({ ...EMPTY, ...v })}>{_t('edit')}</button>
              </span>
            </div>
          ))}
          <p className="muted">{_t('Call or WhatsApp the venue first. Approve makes it an active partner venue with the registering account as its venue admin.')}</p>
        </div>
      )}
      {!f && (
        <>
          {venues.filter((v) => !v.pending).map((v) => (
            <div key={v.id} className="t-item">
              <b>{v.name}</b><span className="muted">{v.city} · {v.courts} {_t('courts ·')} {v.open}:00-{v.close}{_t(':00 · admins:')} {v.admins.map((id) => byId[id]?.name || '?').join(', ') || 'none'}
                {v.exclusive && _t(' · exclusive in {0}', [v.city])}{!v.active && _t(' · inactive')}</span>
              <span className="row"><a className="btn small" href={`#/partner?venue=${v.id}`}>{_t('venue panel')}</a><button className="link" onClick={() => setF({ ...EMPTY, ...v })}>{_t('edit')}</button></span>
            </div>
          ))}
          <button onClick={() => setF({ ...EMPTY })}>{_t('+ Partner venue')}</button>
        </>
      )}
      {f && (
        <div className="venue-form">
          <label>{_t('Name')}<input value={f.name} maxLength={60} onChange={set('name')} /></label>
          <div className="row">
            <label>{_t('City')}<input value={f.city} maxLength={40} onChange={set('city')} /></label>
            <label>{_t('WhatsApp of the venue admin')}<input value={f.whatsapp} maxLength={20} placeholder="0812…" onChange={set('whatsapp')} /></label>
          </div>
          <label>{_t('Address')}<input value={f.address} maxLength={200} onChange={set('address')} /></label>
          <label>{_t('Google Maps link')}<input value={f.maps} maxLength={300} onChange={set('maps')} /></label>
          <div className="row">
            <label className="narrow">{_t('Courts')}<input type="number" min={1} max={20} value={f.courts} onChange={set('courts')} /></label>
            <label className="narrow">{_t('Opens (hour)')}<input type="number" min={0} max={23} value={f.open} onChange={set('open')} /></label>
            <label className="narrow">{_t('Closes (hour)')}<input type="number" min={1} max={24} value={f.close} onChange={set('close')} /></label>
            <label className="narrow">{_t('Time zone')}<select value={f.tz} onChange={set('tz')}>
              <option value={7}>{_t('WIB')}</option><option value={8}>{_t('WITA')}</option><option value={9}>{_t('WIT')}</option></select></label>
          </div>
          <div className="chips">
            {FORMAT_IDS.map((k) => (
              <button key={k} className={f.formats.includes(k) ? 'active' : ''}
                onClick={() => setF({ ...f, formats: f.formats.includes(k) ? f.formats.filter((x) => x !== k) : [...f.formats, k] })}>
                {FORMATS[k].label}</button>
            ))}
          </div>
          <label>{_t('Price note (shown to captains, payment stays at the venue)')}<input value={f.priceNote} maxLength={300} onChange={set('priceNote')} /></label>
          <div><b>{_t('Venue admins')}</b> {f.admins.map((id) => (
            <span key={id} className="tag">{byId[id]?.name || id} <button className="link" onClick={() => setF({ ...f, admins: f.admins.filter((x) => x !== id) })}>×</button></span>
          ))}</div>
          <div className="row">
            <input list="venue-admins" value={adminName} placeholder={_t('Viborix account')} onChange={(e) => setAdminName(e.target.value)} />
            <button onClick={addAdmin}>{_t('Add admin')}</button>
            <datalist id="venue-admins">{accounts.filter((a) => !a.deleted).map((a) => <option key={a.id} value={a.name} />)}</datalist>
          </div>
          <label className="check"><input type="checkbox" checked={f.exclusive} onChange={(e) => setF({ ...f, exclusive: e.target.checked })} /> {_t('Exclusive in')} {f.city.trim() || _t('its city')}{_t(': Ranked Team in this city can only be booked at exclusive venues (other partner venues there are not offered)')}</label>
          <label className="check"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> {_t('Active partner (can be booked)')}</label>
          {err && <div className="error">{err}</div>}
          <div className="row"><button className="primary" disabled={busy} onClick={save}>{_t('Save venue')}</button><button className="link" onClick={() => setF(null)}>{_t('Cancel')}</button></div>
        </div>
      )}
      {!f && err && <div className="error">{err}</div>}
    </div>
  )
}
