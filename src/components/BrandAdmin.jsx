import { useEffect, useState } from 'react'
import { deleteBrand, loadBrandFees, logoFromFile, moveBrandFees, saveBrand, saveVenue } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, cityKey } from '../lib/booking.js'
import { BILLING, BRAND_STATUS, EMPTY_BRAND, SEASONS, WIN_BY, brandInvoice, brandTitle, cleanBrand, formatInfo, withFees } from '../lib/brandRules.js'
import { FORMAT_NAMES } from '../lib/brand.js'
import { setBrandPreview, useBrandPreview, useBrands } from '../lib/brands.js'
import { useVenues } from '../lib/venues.js'
import { ask } from '../lib/dialog.js'

const rp = (n) => `Rp${Number(n).toLocaleString('id-ID')}`
const LATER = <span className="tag">saved, used in a later version</span>
const short = (k) => FORMAT_NAMES[FORMATS[k].size] || `${FORMATS[k].size} vs ${FORMATS[k].size}`

/**
 * Viborix administrators: city brands ("<name> powered by Viborix"). A brand gives the players of its cities its own logo,
 * colours and name of the team mode, its formats and its rules; it can make a venue exclusive in its city and can be put
 * on tournaments. Ratings stay one number for every brand.
 */
export default function BrandAdmin() {
  const shown = useBrands()
  // the venue fees are private (brands/{id}/private/billing): undefined while loading, then { [id]: fees | null }
  const [fees, setFees] = useState(undefined)
  const [feeErr, setFeeErr] = useState('')
  const [reload, setReload] = useState(0)
  const ids = shown.map((b) => b.id).join(',')
  useEffect(() => {
    let alive = true
    setFees(undefined); setFeeErr('')
    loadBrandFees(ids ? ids.split(',') : []).then((x) => alive && setFees(x), (e) => alive && setFeeErr(e.message))
    return () => { alive = false }
  }, [ids, reload])
  const brands = shown.map((b) => withFees(b, fees?.[b.id]))
  const leaking = shown.filter((b) => b.feesPublic)
  const venues = useVenues()
  const preview = useBrandPreview()
  const [f, setF] = useState(null)
  const [excl, setExcl] = useState({})
  const [city, setCity] = useState('')
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const sub = (k, key, num = false) => (e) => setF({ ...f, [k]: { ...f[k], [key]: e.target.type === 'checkbox' ? e.target.checked : num ? Number(e.target.value) : e.target.value } })
  const cityNames = [...new Set(venues.map((v) => v.city).filter(Boolean))].sort()
  const inCities = (b) => venues.filter((v) => b.cities.includes(cityKey(v.city)))
  const open = (b) => {
    setErr(''); setMsg(''); setCity('')
    const base = b ? structuredClone(b) : structuredClone(EMPTY_BRAND)
    setF(base)
    setExcl(Object.fromEntries(venues.map((v) => [v.id, v.exclusive])))
  }
  const addCity = () => {
    const k = cityKey(city)
    if (!k) return
    setF({ ...f, cities: [...new Set([...f.cities, k])] }); setCity('')
  }
  const pickLogo = async (e) => {
    setErr('')
    try { const logo = await logoFromFile(e.target.files?.[0]); setF((x) => ({ ...x, logo })) } catch (x) { setErr(x.message) }
    e.target.value = ''
  }
  const save = async () => {
    setErr(''); setMsg(''); setBusy(true)
    try {
      if (!fees) throw new Error('The fees are still loading. Try again in a moment.')
      const { id, doc, fees: own } = cleanBrand(f, brands)
      if (!f.id && brands.some((b) => b.id === id)) throw new Error(`A brand with the id ${id} exists already`)
      await saveBrand(id, doc, own)
      // exclusive venues of the brand's cities: the existing exclusive-city rule (cities/{city}) follows the venues
      for (const v of venues.filter((x) => doc.cities.includes(cityKey(x.city)))) {
        if (!!excl[v.id] !== v.exclusive) await saveVenue({ ...v, exclusive: !!excl[v.id] })
      }
      setMsg(`${doc.name} saved.`)
      setF(null); setReload((n) => n + 1)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const moveFees = async () => {
    setErr(''); setMsg(''); setBusy(true)
    try { const n = await moveBrandFees(leaking, fees); setMsg(`Fees of ${n} brand${n === 1 ? '' : 's'} are private now.`); setReload((x) => x + 1) }
    catch (e) { setMsg(''); setErr(e.message) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!(await ask(`Delete the brand ${f.name}? Players of its cities see Viborix again. Venues stay as they are.`, { danger: true, ok: 'Delete' }))) return
    setBusy(true)
    try { await deleteBrand(f.id); if (preview === f.id) setBrandPreview(''); setF(null) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (!f) {
    return (
      <div className="panel">
        <h2>City brands</h2>
        <p className="muted">A brand ("Startomic", "Malang Padel League powered by Viborix") gives the players of its cities its own logo, colours and name,
          its formats and rules, and can make a venue exclusive there. Ratings stay one number for everybody. <b>Draft</b>: only here.
          <b> Beta</b>: only Viborix administrators see it in the app. <b>Live</b>: every player whose profile city is one of its cities.</p>
        {preview && <div className="hint">Preview on this device: <b>{brands.find((b) => b.id === preview)?.name || preview}</b>.
          <button className="link" onClick={() => setBrandPreview('')}>Stop preview</button></div>}
        {msg && <div className="hint">{msg}</div>}
        {err && <div className="error">{err}</div>}
        {feeErr && <div className="error">Fees not loaded: {feeErr} <button className="link" onClick={() => setReload((n) => n + 1)}>try again</button></div>}
        {leaking.length > 0 && fees && (
          <div className="hint">The venue fees of {leaking.map((b) => b.name).join(', ')} are still in the public brand document, where anybody can read them.
            <button disabled={busy} onClick={moveFees}>Make the fees private</button></div>
        )}
        {brands.map((b) => (
          <div key={b.id} className="t-item brand-item">
            <span className="brand-chip" style={{ background: b.colors.nav }}>{b.logo ? <img src={b.logo} alt="" /> : '🛡️'}</span>
            <b>{brandTitle(b)} <span className={`tag status-${b.status}`}>{BRAND_STATUS.find(([k]) => k === b.status)[1]}</span></b>
            <span className="muted">{b.cities.join(', ') || 'no city'} · {b.formats.map((k) => formatInfo(k, b).label).join(', ')}
              {inCities(b).some((v) => v.exclusive) && ` · exclusive: ${inCities(b).filter((v) => v.exclusive).map((v) => v.name).join(', ')}`}
              {' · '}{b.billing.type === 'venue' ? !fees ? 'venue pays (fees loading)' : `venue pays ${rp(b.billing.perPlayer)}/player${b.billing.exclusiveFee ? ` + ${rp(b.billing.exclusiveFee)}/month` : ''}` : 'players pay (Premium)'}
              {b.tournaments && ' · on tournaments'}</span>
            <span className="row">
              <button className="link" onClick={() => setBrandPreview(preview === b.id ? '' : b.id)}>{preview === b.id ? 'stop preview' : 'preview here'}</button>
              <button className="link" onClick={() => open(b)}>edit</button>
            </span>
          </div>
        ))}
        {!brands.length && <p className="muted">No brands yet: the whole app shows Viborix and Ranked Team.</p>}
        <button onClick={() => open(null)}>+ City brand</button>
      </div>
    )
  }

  const here = venues.filter((v) => f.cities.includes(cityKey(v.city)))
  return (
    <div className="panel venue-form brand-form">
      <h2>{f.id ? `Edit ${f.name}` : 'New city brand'}</h2>
      <div className="brand-preview" style={{ background: f.colors.nav }}>
        {f.logo ? <img src={f.logo} alt="" /> : <span>🛡️</span>}
        <span><b>{f.name || 'Brand name'}</b>{f.poweredBy && <small>powered by Viborix</small>}</span>
        <i style={{ background: f.colors.accent }}>Menu</i><i style={{ background: f.colors.primary, color: '#fff' }}>Button</i>
      </div>

      <h3>Identity</h3>
      <div className="row">
        <label>Name<input value={f.name} maxLength={40} placeholder="Malang Padel League" onChange={set('name')} /></label>
        <label>Status<select value={f.status} onChange={set('status')}>{BRAND_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <label>Tagline (optional)<input value={f.tagline} maxLength={80} placeholder="Liga padel tim kota Malang" onChange={set('tagline')} /></label>
      <label className="check"><input type="checkbox" checked={f.poweredBy} onChange={set('poweredBy')} /> Show "powered by Viborix" under the name</label>
      <div className="row">
        <label>Logo (PNG with transparency is best, made smaller automatically)<input type="file" accept="image/*" onChange={pickLogo} /></label>
        {f.logo && <button className="link danger" onClick={() => setF({ ...f, logo: '' })}>remove logo</button>}
      </div>
      <div className="row">
        <label className="narrow">Main colour<input type="color" value={f.colors.primary} onChange={sub('colors', 'primary')} /></label>
        <label className="narrow">Highlight<input type="color" value={f.colors.accent} onChange={sub('colors', 'accent')} /></label>
        <label className="narrow">Top bar<input type="color" value={f.colors.nav} onChange={sub('colors', 'nav')} /></label>
      </div>

      <h3>Cities and exclusive venues</h3>
      <p className="muted">Players whose profile city is one of these see this brand (no GPS). A city belongs to one brand only.</p>
      <div>{f.cities.map((c) => <span key={c} className="tag">{c} <button className="link" onClick={() => setF({ ...f, cities: f.cities.filter((x) => x !== c) })}>×</button></span>)}</div>
      <div className="row">
        <input list="brand-cities" value={city} placeholder="City, e.g. Surabaya" onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCity()} />
        <button onClick={addCity}>Add city</button>
        <datalist id="brand-cities">{cityNames.map((c) => <option key={c} value={c} />)}</datalist>
      </div>
      {here.length > 0 && (
        <>
          <p className="muted">Exclusive: in a city with an exclusive venue only that venue takes {f.name || 'brand'} bookings.</p>
          {here.map((v) => (
            <label key={v.id} className="check"><input type="checkbox" checked={!!excl[v.id]} onChange={(e) => setExcl({ ...excl, [v.id]: e.target.checked })} />
              {v.name} ({v.city}) exclusive{!v.active && ' · inactive venue'}</label>
          ))}
        </>
      )}
      {f.cities.length > 0 && !here.length && <p className="muted">No partner venue in these cities yet: add one under Venues.</p>}
      <label className="check"><input type="checkbox" checked={f.tournaments} onChange={set('tournaments')} /> Can be put on tournaments (logo and name on the big screen, chosen in the tournament settings)</label>

      <h3>Formats and league</h3>
      <p className="muted">Tick the formats this brand plays and give them its own name and rules (as agreed with the venue). Pairs always rotate
        1-2, 2-3 … last-1 with official FIP sets; ratings stay per number of players a side. A venue must also offer the format (Venues).</p>
      <table className="standings brand-formats">
        <thead><tr><th /><th>Players</th><th>Name in the app</th><th>Rounds</th><th>Winner</th><th>Courts · hours</th></tr></thead>
        <tbody>{FORMAT_IDS.map((k) => {
          const on = f.formats.includes(k)
          const r = f.formatRules?.[k] || {}
          const rule = (patch) => setF({ ...f, formatRules: { ...f.formatRules, [k]: { ...r, ...patch } } })
          const info = formatInfo(k, { ...f, name: f.name || 'Brand' })
          return (
            <tr key={k} className={on ? '' : 'off'}>
              <td><input type="checkbox" checked={on} aria-label={short(k)}
                onChange={() => setF({ ...f, formats: on ? f.formats.filter((x) => x !== k) : [...f.formats, k] })} /></td>
              <td>{short(k)}{FORMAT_NAMES[FORMATS[k].size] ? ` · ${FORMATS[k].size} vs ${FORMATS[k].size}` : ''}</td>
              <td><input value={r.name || ''} maxLength={30} disabled={!on} placeholder={info.label} onChange={(e) => rule({ name: e.target.value })} /></td>
              <td><select value={r.legs === 1 ? 1 : 2} disabled={!on} onChange={(e) => rule({ legs: Number(e.target.value) })}>
                <option value={2}>2 rounds (4 sets each)</option><option value={1}>1 round (2 sets each)</option></select></td>
              <td><select value={r.winBy || 'games'} disabled={!on} onChange={(e) => rule({ winBy: e.target.value })}>
                {WIN_BY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
              <td>{info.courts} · {info.hours}h</td>
            </tr>
          )
        })}</tbody>
      </table>
      <div className="row">
        <label className="narrow">Points for a win<input type="number" min={0} max={10} value={f.league.pointsWin} onChange={sub('league', 'pointsWin', true)} /></label>
        <label className="narrow">Points for a loss<input type="number" min={0} max={10} value={f.league.pointsLoss} onChange={sub('league', 'pointsLoss', true)} /></label>
        <label className="narrow">Season<select value={f.league.season} onChange={sub('league', 'season')}>{SEASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <p className="muted">The league table per season appears on the Ranked Team page of this brand's players (team matches at its venues).</p>

      <h3>Matches</h3>
      <label className="check"><input type="checkbox" checked={f.bookingRequired} onChange={set('bookingRequired')} /> Booking through the app required, the venue admin confirms (as in Surabaya today)</label>
      {!f.bookingRequired && <p className="muted">Without booking: captains pick a venue and both captains confirm the score {LATER}</p>}
      <label className="narrow">Counted matches against the same team per month (0 = no limit)
        <input type="number" min={0} max={10} value={f.maxVsSameTeam} onChange={(e) => setF({ ...f, maxVsSameTeam: Number(e.target.value) })} /></label>
      {f.maxVsSameTeam > 0 && <p className="muted">In the league table only the first {f.maxVsSameTeam} match{f.maxVsSameTeam === 1 ? '' : 'es'} between the same two teams in a month count (team ratings count every match).</p>}
      <label className="narrow">Most players in one team (2 to 10; without a brand: 10)
        <input type="number" min={2} max={10} value={f.rosterMax} onChange={(e) => setF({ ...f, rosterMax: Number(e.target.value) })} /></label>

      <h3>Who pays Viborix</h3>
      <p className="muted">The fees are private: only Viborix administrators can read them.</p>
      <label>Model<select value={f.billing.type} onChange={sub('billing', 'type')}>{BILLING.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {f.billing.type === 'venue' ? (
        <>
          <div className="row">
            <label className="narrow">Fee per player (Rp)<input type="number" min={0} step={500} value={f.billing.perPlayer} onChange={sub('billing', 'perPlayer', true)} /></label>
            <label className="narrow">Exclusive fee per month (Rp)<input type="number" min={0} step={100000} value={f.billing.exclusiveFee} onChange={sub('billing', 'exclusiveFee', true)} /></label>
          </div>
          <p className="muted">Example: a month with 60 Duo matches (240 players) = {rp(brandInvoice(f, 240))}.</p>
        </>
      ) : (
        <>
          <div className="row">
            <label className="narrow">Free ranked matches per month<input type="number" min={0} max={100} value={f.billing.freeRankedPerMonth} onChange={sub('billing', 'freeRankedPerMonth', true)} /></label>
            <label className="check"><input type="checkbox" checked={f.billing.captainPremium} onChange={sub('billing', 'captainPremium')} /> Captains need Premium</label>
          </div>
          <p className="muted">Premium limits {LATER}</p>
        </>
      )}

      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy || !fees} onClick={save}>Save brand</button>
        <button className="link" onClick={() => setF(null)}>Cancel</button>
        {f.id && <button className="link danger" disabled={busy} onClick={remove}>Delete brand</button>}
      </div>
    </div>
  )
}
