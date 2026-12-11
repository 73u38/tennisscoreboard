import { useEffect, useState } from 'react'
import { TERMS_URL, saveWall, useAccount, wallLink } from '../lib/cloud.js'
import { LAUNCHED, buy, canBuy, manage, prices, restore, usePlan, usePremiumVisible } from '../lib/premium.js'
import { readLocal, writeLocal } from '../lib/store.js'
import { _t, locale } from '../lib/i18n.js'

const OFFERS = [
  { key: 'plus', name: _t('Viborix Plus'), who: _t('For players'), features: [
    [_t('No ads'), _t('The whole app without ads, on every device you log in to')],
    [_t('Advanced statistics'), _t('Trend over 30 and 90 days, streaks, results against stronger pairs, your best partners')],
    [_t('Plus badge'), _t('Next to your name in the ratings and on your profile')],
  ] },
  { key: 'club', name: _t('Viborix Club'), who: _t('For venues and organisers'), features: [
    [_t('Everything in Plus'), _t('For the account that subscribes')],
    [_t('Sponsor on the big screen'), _t('Logo and name of your sponsor on the TV of your tournaments')],
    [_t('Score wall'), _t('Up to 6 courts with live scores on one TV')],
    [_t('Pro tournament tools'), _t('Coming during the subscription')],
  ] },
]
const day = (ms) => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })

/** Small "Plus" / "Club" badge next to a name. */
export function PlanBadge({ plan }) {
  return plan === 'plus' || plan === 'club' ? <span className={`plan-badge ${plan}`}>{plan === 'club' ? _t('Club') : _t('Plus')}</span> : null
}

/** In place of a premium feature: what it is and where to get it (nothing when Premium is not shown yet). */
export function Locked({ plan = 'plus', children }) {
  const visible = usePremiumVisible()
  if (!visible) return null
  return (
    <div className="panel locked">
      <span className={`plan-badge ${plan}`}>{plan === 'club' ? _t('Club') : _t('Plus')}</span>
      <div>{children}</div>
      <a className="btn primary" href="#/premium">{_t('See')} {plan === 'club' ? _t('Viborix Club') : _t('Viborix Plus')}</a>
    </div>
  )
}

/** #/premium: the plans, the current plan, buy / restore / manage. */
export default function Premium() {
  const me = useAccount()
  const visible = usePremiumVisible()
  const { plan, until } = usePlan()
  const [period, setPeriod] = useState('yearly')
  const [price, setPrice] = useState(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { if (visible) prices().then(setPrice, () => {}) }, [visible])
  if (!visible) {
    return <div className="panel"><h2>{_t('Viborix Premium')}</h2><p className="muted">{_t('Coming soon. Everything in Viborix today stays free.')}</p></div>
  }
  const run = (f, done) => async () => {
    setBusy(true); setErr(''); setMsg('')
    try { const r = await f(); setMsg(typeof done === 'function' ? done(r) : done || '') } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="premium">
      <h1>{_t('Viborix Premium')}</h1>
      {!LAUNCHED && <div className="hint">{_t('Preview for administrators: Premium is not public yet. Purchases work only for Play license testers.')}</div>}
      {plan !== 'free' ? (
        <div className="panel pm-now">
          <div><b>{_t('Your plan:')} {plan === 'club' ? _t('Viborix Club') : _t('Viborix Plus')}</b><div className="muted">{_t('Paid until')} {day(until)}</div></div>
          <button disabled={busy} onClick={run(manage)}>{_t('Manage subscription')}</button>
        </div>
      ) : !me.user && <div className="panel">{_t('The plan belongs to your Viborix account.')} <a href="#/account">{_t('Log in or create an account')}</a> {_t('first.')}</div>}
      <div className="chips pm-period">
        {[['monthly', _t('Monthly')], ['yearly', _t('Yearly')]].map(([k, label]) => (
          <button key={k} className={period === k ? 'active' : ''} onClick={() => setPeriod(k)}>{label}</button>
        ))}
      </div>
      <div className="pm-plans">
        {OFFERS.map((o) => {
          const mine = plan === o.key || (o.key === 'plus' && plan === 'club')
          return (
            <section key={o.key} className={`panel pm-plan ${o.key}`}>
              <div className="pm-head"><span className={`plan-badge ${o.key}`}>{o.key === 'club' ? _t('Club') : _t('Plus')}</span><h2>{o.name}</h2><span className="muted">{o.who}</span></div>
              <ul>{o.features.map(([t, d]) => <li key={t}><b>{t}</b><span className="muted">{d}</span></li>)}</ul>
              <div className="pm-price">{price?.[o.key]?.[period] ? <><b>{price[o.key][period]}</b> / {period === 'yearly' ? 'year' : 'month'}</> : <span className="muted">{_t('Price shown by Google Play')}</span>}</div>
              {mine ? <button disabled>{_t('Your plan')}</button>
                : canBuy ? <button className="primary" disabled={busy || !me.user} onClick={run(() => buy(o.key, period), _t('Welcome to {0}!', [o.name]))}>{_t('Subscribe')}</button>
                  : <p className="muted">{_t('Subscribe in the Viborix app for Android; the plan then works here too.')}</p>}
            </section>
          )
        })}
      </div>
      {err && <div className="error">{err}</div>}
      {msg && <div className="hint">{msg}</div>}
      {canBuy && me.user && <button className="link" disabled={busy} onClick={run(restore, (r) => (r.found ? _t('Purchases restored.') : _t('No Viborix subscription found on this Google account.')))}>{_t('Restore purchases')}</button>}
      <p className="muted small">{_t('Subscriptions renew automatically until you cancel them in Google Play → Payments & subscriptions. Cancelling keeps the plan until the end of the paid period. Deleting your Viborix account does not cancel the subscription.')}{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">{_t('Terms')}</a></p>
      {plan === 'club' && <WallBuilder />}
    </div>
  )
}

const boardId = (s) => s.trim().match(/(?:#\/live\/)?([A-Za-z0-9]{16,})\s*$/)?.[1]
const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('')

/** Club: a score wall (several shared scores from Match control on one TV). */
function WallBuilder() {
  const saved = readLocal('premium.wall')
  const [f, setF] = useState(() => saved || { id: newId(), title: '', links: '', sponsor: '' })
  const [err, setErr] = useState('')
  const [link, setLink] = useState(saved ? wallLink(saved.id) : '')
  const save = async () => {
    setErr('')
    const boards = f.links.split(/[\n,]+/).map(boardId).filter(Boolean)
    if (!boards.length) return setErr(_t('Paste at least one live score link (Match control → Share)'))
    if (boards.length > 6) return setErr(_t('At most 6 courts on one wall'))
    if (f.sponsor && !/^https:\/\//.test(f.sponsor)) return setErr(_t('The sponsor logo needs an https:// link'))
    try {
      await saveWall(f.id, { title: f.title.trim() || _t('Live scores'), boards, sponsor: f.sponsor.trim() })
      writeLocal('premium.wall', f)
      setLink(wallLink(f.id))
    } catch (e) { setErr(e.message) }
    return null
  }
  return (
    <section className="panel">
      <h2>{_t('Score wall')}</h2>
      <p className="muted">{_t('One TV, up to 6 courts. Share the score of every court from Match control, paste the links here (one per line), then open the wall link on the TV.')}</p>
      <label>{_t('Title')}<input value={f.title} maxLength={60} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={_t('Center courts')} /></label>
      <label>{_t('Live score links')}<textarea rows={4} value={f.links} onChange={(e) => setF({ ...f, links: e.target.value })} /></label>
      <label>{_t('Sponsor logo (https link, optional)')}<input value={f.sponsor} onChange={(e) => setF({ ...f, sponsor: e.target.value })} /></label>
      {err && <div className="error">{err}</div>}
      <div className="row"><button className="primary" onClick={save}>{_t('Save wall')}</button>{link && <a className="btn" href={link.slice(link.indexOf('#'))}>{_t('Open')}</a>}</div>
      {link && <p className="muted">{_t('TV link:')} <b>{link}</b></p>}
    </section>
  )
}
