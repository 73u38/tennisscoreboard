import { useEffect, useState } from 'react'
import { TERMS_URL, saveWall, useAccount, wallLink } from '../lib/cloud.js'
import { LAUNCHED, buy, canBuy, manage, prices, restore, usePlan, usePremiumVisible } from '../lib/premium.js'
import { readLocal, writeLocal } from '../lib/store.js'

const OFFERS = [
  { key: 'plus', name: 'Viborix Plus', who: 'For players', features: [
    ['No ads', 'The whole app without ads, on every device you log in to'],
    ['Advanced statistics', 'Trend over 30 and 90 days, streaks, results against stronger pairs, your best partners'],
    ['Plus badge', 'Next to your name in the ratings and on your profile'],
  ] },
  { key: 'club', name: 'Viborix Club', who: 'For venues and organisers', features: [
    ['Everything in Plus', 'For the account that subscribes'],
    ['Sponsor on the big screen', 'Logo and name of your sponsor on the TV of your tournaments'],
    ['Score wall', 'Up to 6 courts with live scores on one TV'],
    ['Pro tournament tools', 'Coming during the subscription'],
  ] },
]
const day = (ms) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })

/** Small "Plus" / "Club" badge next to a name. */
export function PlanBadge({ plan }) {
  return plan === 'plus' || plan === 'club' ? <span className={`plan-badge ${plan}`}>{plan === 'club' ? 'Club' : 'Plus'}</span> : null
}

/** In place of a premium feature: what it is and where to get it (nothing when Premium is not shown yet). */
export function Locked({ plan = 'plus', children }) {
  const visible = usePremiumVisible()
  if (!visible) return null
  return (
    <div className="panel locked">
      <span className={`plan-badge ${plan}`}>{plan === 'club' ? 'Club' : 'Plus'}</span>
      <div>{children}</div>
      <a className="btn primary" href="#/premium">See {plan === 'club' ? 'Viborix Club' : 'Viborix Plus'}</a>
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
    return <div className="panel"><h2>Viborix Premium</h2><p className="muted">Coming soon. Everything in Viborix today stays free.</p></div>
  }
  const run = (f, done) => async () => {
    setBusy(true); setErr(''); setMsg('')
    try { const r = await f(); setMsg(typeof done === 'function' ? done(r) : done || '') } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="premium">
      <h1>Viborix Premium</h1>
      {!LAUNCHED && <div className="hint">Preview for administrators: Premium is not public yet. Purchases work only for Play license testers.</div>}
      {plan !== 'free' ? (
        <div className="panel pm-now">
          <div><b>Your plan: {plan === 'club' ? 'Viborix Club' : 'Viborix Plus'}</b><div className="muted">Paid until {day(until)}</div></div>
          <button disabled={busy} onClick={run(manage)}>Manage subscription</button>
        </div>
      ) : !me.user && <div className="panel">The plan belongs to your Viborix account. <a href="#/account">Log in or create an account</a> first.</div>}
      <div className="chips pm-period">
        {[['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([k, label]) => (
          <button key={k} className={period === k ? 'active' : ''} onClick={() => setPeriod(k)}>{label}</button>
        ))}
      </div>
      <div className="pm-plans">
        {OFFERS.map((o) => {
          const mine = plan === o.key || (o.key === 'plus' && plan === 'club')
          return (
            <section key={o.key} className={`panel pm-plan ${o.key}`}>
              <div className="pm-head"><span className={`plan-badge ${o.key}`}>{o.key === 'club' ? 'Club' : 'Plus'}</span><h2>{o.name}</h2><span className="muted">{o.who}</span></div>
              <ul>{o.features.map(([t, d]) => <li key={t}><b>{t}</b><span className="muted">{d}</span></li>)}</ul>
              <div className="pm-price">{price?.[o.key]?.[period] ? <><b>{price[o.key][period]}</b> / {period === 'yearly' ? 'year' : 'month'}</> : <span className="muted">Price shown by Google Play</span>}</div>
              {mine ? <button disabled>Your plan</button>
                : canBuy ? <button className="primary" disabled={busy || !me.user} onClick={run(() => buy(o.key, period), `Welcome to ${o.name}!`)}>Subscribe</button>
                  : <p className="muted">Subscribe in the Viborix app for Android; the plan then works here too.</p>}
            </section>
          )
        })}
      </div>
      {err && <div className="error">{err}</div>}
      {msg && <div className="hint">{msg}</div>}
      {canBuy && me.user && <button className="link" disabled={busy} onClick={run(restore, (r) => (r.found ? 'Purchases restored.' : 'No Viborix subscription found on this Google account.'))}>Restore purchases</button>}
      <p className="muted small">Subscriptions renew automatically until you cancel them in Google Play → Payments &amp; subscriptions. Cancelling
        keeps the plan until the end of the paid period. Deleting your Viborix account does not cancel the subscription.{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">Terms</a></p>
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
    if (!boards.length) return setErr('Paste at least one live score link (Match control → Share)')
    if (boards.length > 6) return setErr('At most 6 courts on one wall')
    if (f.sponsor && !/^https:\/\//.test(f.sponsor)) return setErr('The sponsor logo needs an https:// link')
    try {
      await saveWall(f.id, { title: f.title.trim() || 'Live scores', boards, sponsor: f.sponsor.trim() })
      writeLocal('premium.wall', f)
      setLink(wallLink(f.id))
    } catch (e) { setErr(e.message) }
    return null
  }
  return (
    <section className="panel">
      <h2>Score wall</h2>
      <p className="muted">One TV, up to 6 courts. Share the score of every court from Match control, paste the links here (one per line), then open the wall link on the TV.</p>
      <label>Title<input value={f.title} maxLength={60} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Center courts" /></label>
      <label>Live score links<textarea rows={4} value={f.links} onChange={(e) => setF({ ...f, links: e.target.value })} /></label>
      <label>Sponsor logo (https link, optional)<input value={f.sponsor} onChange={(e) => setF({ ...f, sponsor: e.target.value })} /></label>
      {err && <div className="error">{err}</div>}
      <div className="row"><button className="primary" onClick={save}>Save wall</button>{link && <a className="btn" href={link.slice(link.indexOf('#'))}>Open</a>}</div>
      {link && <p className="muted">TV link: <b>{link}</b></p>}
    </section>
  )
}
