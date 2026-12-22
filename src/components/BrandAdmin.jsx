import { useEffect, useState } from 'react'
import { deleteBrand, loadBrandFees, logoFromFile, moveBrandFees, saveBrand, saveVenue } from '../lib/cloud.js'
import { FORMATS, FORMAT_IDS, cityKey } from '../lib/booking.js'
import { BILLING, BRAND_STATUS, EMPTY_BRAND, SEASONS, WIN_BY, brandInvoice, brandTitle, cleanBrand, formatInfo, withFees } from '../lib/brandRules.js'
import { FORMAT_NAMES } from '../lib/brand.js'
import { setBrandPreview, useBrandPreview, useBrands } from '../lib/brands.js'
import { useVenues } from '../lib/venues.js'
import { ask } from '../lib/dialog.js'
import { _t } from '../lib/i18n.js'
import { PALETTES, paletteOf } from '../lib/palettes.js'

const rp = (n) => _t('Rp{0}', [Number(n).toLocaleString('id-ID')])
const LATER = <span className="tag">{_t('saved, used in a later version')}</span>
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
      if (!fees) throw new Error(_t('The fees are still loading. Try again in a moment.'))
      const { id, doc, fees: own } = cleanBrand(f, brands)
      if (!f.id && brands.some((b) => b.id === id)) throw new Error(_t('A brand with the id {0} exists already', [id]))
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
    try { const n = await moveBrandFees(leaking, fees); setMsg(_t('Fees of {0} brand{1} are private now.', [n, n === 1 ? '' : _t('s')])); setReload((x) => x + 1) }
    catch (e) { setMsg(''); setErr(e.message) } finally { setBusy(false) }
  }
  const remove = async () => {
    if (!(await ask(_t('Delete the brand {0}? Players of its cities see Viborix again. Venues stay as they are.', [f.name]), { danger: true, ok: _t('Delete') }))) return
    setBusy(true)
    try { await deleteBrand(f.id); if (preview === f.id) setBrandPreview(''); setF(null) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }

  if (!f) {
    return (
      <div className="panel">
        <h2>{_t('City brands')}</h2>
        <p className="muted">{_t('A brand ("Startomic", "Malang Padel League powered by Viborix") gives the players of its cities its own logo, colours and name, its formats and rules, and can make a venue exclusive there. Ratings stay one number for everybody.')} <b>{_t('Draft')}</b>{_t(': only here.')}
          <b> {_t('Beta')}</b>{_t(': only Viborix administrators see it in the app.')} <b>{_t('Live')}</b>{_t(': every player whose profile city is one of its cities.')}</p>
        {preview && <div className="hint">{_t('Preview on this device:')} <b>{brands.find((b) => b.id === preview)?.name || preview}</b>.
          <button className="link" onClick={() => setBrandPreview('')}>{_t('Stop preview')}</button></div>}
        {msg && <div className="hint">{msg}</div>}
        {err && <div className="error">{err}</div>}
        {feeErr && <div className="error">{_t('Fees not loaded: {0}', [feeErr])} <button className="link" onClick={() => setReload((n) => n + 1)}>{_t('Try again')}</button></div>}
        {leaking.length > 0 && fees && (
          <div className="hint">{_t('The venue fees of {0} are still in the public brand document, where anybody can read them.', [leaking.map((b) => b.name).join(', ')])}
            <button disabled={busy} onClick={moveFees}>{_t('Make the fees private')}</button></div>
        )}
        {brands.map((b) => (
          <div key={b.id} className="t-item brand-item">
            <span className="brand-chip" style={{ background: b.colors.nav }}>{b.logo ? <img src={b.logo} alt="" /> : '🛡️'}</span>
            <b>{brandTitle(b)} <span className={`tag status-${b.status}`}>{BRAND_STATUS.find(([k]) => k === b.status)[1]}</span></b>
            <span className="muted">{b.cities.join(', ') || _t('no city')} · {b.formats.map((k) => formatInfo(k, b).label).join(', ')}
              {inCities(b).some((v) => v.exclusive) && _t(' · exclusive: {0}', [inCities(b).filter((v) => v.exclusive).map((v) => v.name).join(', ')])}
              {' · '}{b.billing.type === 'venue' ? !fees ? _t('venue pays (fees loading)') : _t('venue pays {0}/player{1}', [rp(b.billing.perPlayer), b.billing.exclusiveFee ? ` + ${rp(b.billing.exclusiveFee)}/month` : '']) : _t('players pay (Premium)')}
              {b.tournaments && _t(' · on tournaments')}</span>
            <span className="row">
              <button className="link" onClick={() => setBrandPreview(preview === b.id ? '' : b.id)}>{preview === b.id ? _t('stop preview') : _t('preview here')}</button>
              <button className="link" onClick={() => open(b)}>{_t('edit')}</button>
            </span>
          </div>
        ))}
        {!brands.length && <p className="muted">{_t('No brands yet: the whole app shows Viborix and Ranked Team.')}</p>}
        <button onClick={() => open(null)}>{_t('+ City brand')}</button>
      </div>
    )
  }

  const here = venues.filter((v) => f.cities.includes(cityKey(v.city)))
  const look = paletteOf(f)?.colors || f.colors
  return (
    <div className="panel venue-form brand-form">
      <h2>{f.id ? _t('Edit {0}', [f.name]) : _t('New city brand')}</h2>
      <div className="brand-preview" style={{ background: look.nav }}>
        {f.logo ? <img src={f.logo} alt="" /> : <span>🛡️</span>}
        <span><b>{f.name || _t('Brand name')}</b>{f.poweredBy && <small>{_t('powered by Viborix')}</small>}</span>
        <i style={{ background: look.accent }}>{_t('Menu')}</i><i style={{ background: look.primary, color: '#fff' }}>{_t('Button')}</i>
      </div>

      <h3>{_t('Identity')}</h3>
      <div className="row">
        <label>{_t('Name')}<input value={f.name} maxLength={40} placeholder={_t('Malang Padel League')} onChange={set('name')} /></label>
        <label>{_t('Status')}<select value={f.status} onChange={set('status')}>{BRAND_STATUS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <label>{_t('Tagline (optional)')}<input value={f.tagline} maxLength={80} placeholder={_t('Liga padel tim kota Malang')} onChange={set('tagline')} /></label>
      <label className="check"><input type="checkbox" checked={f.poweredBy} onChange={set('poweredBy')} /> {_t('Show "powered by Viborix" under the name')}</label>
      <div className="row">
        <label>{_t('Logo (PNG with transparency is best, made smaller automatically)')}<input type="file" accept="image/*" onChange={pickLogo} /></label>
        {f.logo && <button className="link danger" onClick={() => setF({ ...f, logo: '' })}>{_t('remove logo')}</button>}
      </div>
      <label>{_t('Colour palette')}<select value={f.colors.palette || ''} onChange={sub('colors', 'palette')}>
        <option value="">{_t('Own colours (below)')}</option>
        {Object.entries(PALETTES).map(([k, p]) => <option key={k} value={k}>{_t(p.label)}</option>)}
      </select></label>
      {f.colors.palette ? <p className="muted">{_t('The whole app, the big screen, the result card and the poster of this brand use the palette.')}</p> : (
      <div className="row">
        <label className="narrow">{_t('Main colour')}<input type="color" value={f.colors.primary} onChange={sub('colors', 'primary')} /></label>
        <label className="narrow">{_t('Highlight')}<input type="color" value={f.colors.accent} onChange={sub('colors', 'accent')} /></label>
        <label className="narrow">{_t('Top bar')}<input type="color" value={f.colors.nav} onChange={sub('colors', 'nav')} /></label>
      </div>)}

      <h3>{_t('Cities and exclusive venues')}</h3>
      <p className="muted">{_t('Players whose profile city is one of these see this brand (no GPS). A city belongs to one brand only.')}</p>
      <div>{f.cities.map((c) => <span key={c} className="tag">{c} <button className="link" onClick={() => setF({ ...f, cities: f.cities.filter((x) => x !== c) })}>×</button></span>)}</div>
      <div className="row">
        <input list="brand-cities" value={city} placeholder={_t('City, e.g. Surabaya')} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCity()} />
        <button onClick={addCity}>{_t('Add city')}</button>
        <datalist id="brand-cities">{cityNames.map((c) => <option key={c} value={c} />)}</datalist>
      </div>
      {here.length > 0 && (
        <>
          <p className="muted">{_t('Exclusive: in a city with an exclusive venue only that venue takes')} {f.name || 'brand'} {_t('bookings.')}</p>
          {here.map((v) => (
            <label key={v.id} className="check"><input type="checkbox" checked={!!excl[v.id]} onChange={(e) => setExcl({ ...excl, [v.id]: e.target.checked })} />
              {v.name} ({v.city}{_t(') exclusive')}{!v.active && _t(' · inactive venue')}</label>
          ))}
        </>
      )}
      {f.cities.length > 0 && !here.length && <p className="muted">{_t('No partner venue in these cities yet: add one under Venues.')}</p>}
      <label className="check"><input type="checkbox" checked={f.tournaments} onChange={set('tournaments')} /> {_t('Can be put on tournaments (logo and name on the big screen, chosen in the tournament settings)')}</label>

      <h3>{_t('Formats and league')}</h3>
      <p className="muted">{_t('Tick the formats this brand plays and give them its own name and rules (as agreed with the venue). Pairs always rotate 1-2, 2-3 … last-1 with official FIP sets; ratings stay per number of players a side. A venue must also offer the format (Venues).')}</p>
      <table className="standings brand-formats">
        <thead><tr><th /><th>{_t('Players')}</th><th>{_t('Name in the app')}</th><th>{_t('Rounds')}</th><th>{_t('Winner')}</th><th>{_t('Courts · hours')}</th></tr></thead>
        <tbody>{FORMAT_IDS.map((k) => {
          const on = f.formats.includes(k)
          const r = f.formatRules?.[k] || {}
          const rule = (patch) => setF({ ...f, formatRules: { ...f.formatRules, [k]: { ...r, ...patch } } })
          const info = formatInfo(k, { ...f, name: f.name || _t('Brand') })
          return (
            <tr key={k} className={on ? '' : 'off'}>
              <td><input type="checkbox" checked={on} aria-label={short(k)}
                onChange={() => setF({ ...f, formats: on ? f.formats.filter((x) => x !== k) : [...f.formats, k] })} /></td>
              <td>{short(k)}{FORMAT_NAMES[FORMATS[k].size] ? _t(' · {0} vs {1}', [FORMATS[k].size, FORMATS[k].size]) : ''}</td>
              <td><input value={r.name || ''} maxLength={30} disabled={!on} placeholder={info.label} onChange={(e) => rule({ name: e.target.value })} /></td>
              <td><select value={r.legs === 1 ? 1 : 2} disabled={!on} onChange={(e) => rule({ legs: Number(e.target.value) })}>
                <option value={2}>{FORMATS[k].size === 2 ? _t('Best of 3') : _t('2 rounds (4 sets each)')}</option><option value={1}>{FORMATS[k].size === 2 ? _t('2 sets') : _t('1 round (2 sets each)')}</option></select></td>
              <td><select value={info.winBy} disabled={!on || FORMATS[k].size === 2} onChange={(e) => rule({ winBy: e.target.value })}>
                {WIN_BY.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></td>
              <td>{info.courts} · {info.hours}h</td>
            </tr>
          )
        })}</tbody>
      </table>
      <div className="row">
        <label className="narrow">{_t('Points for a win')}<input type="number" min={0} max={10} value={f.league.pointsWin} onChange={sub('league', 'pointsWin', true)} /></label>
        <label className="narrow">{_t('Points for a loss')}<input type="number" min={0} max={10} value={f.league.pointsLoss} onChange={sub('league', 'pointsLoss', true)} /></label>
        <label className="narrow">{_t('Season')}<select value={f.league.season} onChange={sub('league', 'season')}>{SEASONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <p className="muted">{_t('The league table per season appears on the Ranked Team page of this brand\'s players (team matches at its venues).')}</p>

      <h3>{_t('Matches')}</h3>
      <label className="check"><input type="checkbox" checked={f.bookingRequired} onChange={set('bookingRequired')} /> {_t('Booking through the app required, the venue admin confirms (as in Surabaya today)')}</label>
      {!f.bookingRequired && <p className="muted">{_t('Without booking: captains pick a venue and both captains confirm the score')} {LATER}</p>}
      <label className="narrow">{_t('Counted matches against the same team per month (0 = no limit)')}
        <input type="number" min={0} max={10} value={f.maxVsSameTeam} onChange={(e) => setF({ ...f, maxVsSameTeam: Number(e.target.value) })} /></label>
      {f.maxVsSameTeam > 0 && <p className="muted">{_t('In the league table only the first')} {f.maxVsSameTeam} {_t('match')}{f.maxVsSameTeam === 1 ? '' : 'es'} {_t('between the same two teams in a month count (team ratings count every match).')}</p>}

      <h3>{_t('Who pays Viborix')}</h3>
      <p className="muted">{_t('The fees are private: only Viborix administrators can read them.')}</p>
      <label>{_t('Model')}<select value={f.billing.type} onChange={sub('billing', 'type')}>{BILLING.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {f.billing.type === 'venue' ? (
        <>
          <div className="row">
            <label className="narrow">{_t('Fee per player (Rp)')}<input type="number" min={0} step={500} value={f.billing.perPlayer} onChange={sub('billing', 'perPlayer', true)} /></label>
            <label className="narrow">{_t('Exclusive fee per month (Rp)')}<input type="number" min={0} step={100000} value={f.billing.exclusiveFee} onChange={sub('billing', 'exclusiveFee', true)} /></label>
          </div>
          <p className="muted">{_t('Example: a month with 60 Duo matches (240 players) =')} {rp(brandInvoice(f, 240))}.</p>
        </>
      ) : (
        <>
          <div className="row">
            <label className="narrow">{_t('Free ranked matches per month')}<input type="number" min={0} max={100} value={f.billing.freeRankedPerMonth} onChange={sub('billing', 'freeRankedPerMonth', true)} /></label>
            <label className="check"><input type="checkbox" checked={f.billing.captainPremium} onChange={sub('billing', 'captainPremium')} /> {_t('Captains need Premium')}</label>
          </div>
          <p className="muted">{_t('Premium limits')} {LATER}</p>
        </>
      )}

      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy || !fees} onClick={save}>{_t('Save brand')}</button>
        <button className="link" onClick={() => setF(null)}>{_t('Cancel')}</button>
        {f.id && <button className="link danger" disabled={busy} onClick={remove}>{_t('Delete brand')}</button>}
      </div>
    </div>
  )
}
