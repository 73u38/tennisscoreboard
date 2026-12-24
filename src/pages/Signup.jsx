import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { blankCat } from '../components/CupWizard.jsx'
import Icon from '../components/Icon.jsx'
import PlayerPicker from '../components/PlayerPicker.jsx'
import ShareLink from '../components/ShareLink.jsx'
import SignupForm from '../components/SignupForm.jsx'
import { ProfileNeeded, gapText, useOwnGaps } from '../components/Social.jsx'
import { PageState } from '../components/ui.jsx'
import { changeEntry, enterPair, saveSignup, signupLink, startCloud, useAccount, watchEntries, watchSignup } from '../lib/cloud.js'
import { ask } from '../lib/dialog.js'
import { cachedRatings } from '../lib/rating.js'
import { ACTIVE, catFull, closesAt, drawDraft, entryOf, levelProblem, limitText, placeOf, places, readLimits, regProblem, signupState } from '../lib/signup.js'
import { accountNamed, profileGaps, showsRating } from '../lib/social.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { toast } from '../lib/toast.js'
import { VenueLine } from './Cup.jsx'
import { _t, locale } from '../lib/i18n.js'

const moment = (ms) => new Date(ms).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
const pad = (n) => String(n).padStart(2, '0')
/** A stored registration as the fields of SignupForm. */
const asForm = (s) => {
  const d = new Date(s.closes)
  return { closeDate: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, closeTime: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
    fee: s.fee, pay: s.pay, calibrating: s.calibrating, rated: s.rated, waitlist: s.waitlist, approve: s.approve }
}

/** Registration for a tournament, opened from the list or from its link: players enter with a partner, the organiser runs it. */
export default function Signup({ id }) {
  const me = useAccount()
  const uid = me.profile ? me.user?.uid : null
  const [s, setS] = useState(undefined)
  const [entries, setEntries] = useState(null)
  const [err, setErr] = useState('')
  const [now, setNow] = useState(Date.now())
  const [accounts] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [link, setLink] = useState(false)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let stop = null, gone = false
    startCloud(true).then(() => watchSignup(id, (x) => !gone && setS(x))).then((f) => { if (gone) f(); else stop = f }, (e) => !gone && setErr(e.message))
    return () => { gone = true; stop?.() }
  }, [id])
  useEffect(() => {
    if (!uid) return undefined
    removeLocal('signup.pending')
    let stop = null, gone = false
    watchEntries(id, (x) => !gone && setEntries(x), (e) => !gone && setErr(e.message)).then((f) => { if (gone) f(); else stop = f }, (e) => !gone && setErr(e.message))
    return () => { gone = true; stop?.() }
  }, [id, uid])
  if (s === undefined) return <PageState>{err && <span className="error">{err}</span>}</PageState>
  if (!s) return <PageState kind="empty" title={_t('This registration does not exist any more')} action={<a className="btn" href="#/live">{_t('Live tournaments')}</a>} />
  const byId = Object.fromEntries(accounts.map((p) => [p.id, p]))
  const state = signupState(s, now)
  const ctx = { s, state, entries: entries || [], uid, byId, accounts, ratings: cachedRatings(accounts, matches), owner: !!uid && s.owner === uid }
  return (
    <div className="signup">
      <section className="mode-hero cup-hero"><h1>{s.name}</h1><VenueLine t={s} /></section>
      <section className="panel su-info">
        <p><Icon name="clock" size={18} /><span>{state === 'open' ? <>{_t('Registration closes on')} <b>{moment(s.closes)}</b></>
          : state === 'drawn' ? _t('The draw is done.') : <b>{_t('Registration is closed.')}</b>}</span></p>
        {s.fee && <p><Icon name="info" size={18} /><span>{_t('Fee {0} per pair, paid to the organiser.', [s.fee])} {s.pay}</span></p>}
        <p><Icon name="chart" size={18} /><span>{s.rated ? _t('Results count for the rating.') : _t('Results do not count for the rating.')}</span></p>
        {!s.calibrating && <p><Icon name="lock" size={18} /><span>{_t('Only for players with a settled level: 3 to 10 rated matches.')}</span></p>}
        <div className="row"><button onClick={() => setLink(true)}>{_t('🔗 Share link')}</button>
          {state === 'drawn' && <a className="btn primary" href={`#/${ctx.owner && readLocal(`tournament:${s.tournament}`) ? 'padel' : 'view'}/${s.tournament}`}>{_t('Open the tournament')}</a>}</div>
      </section>
      {err && <div className="error" role="alert">{err}</div>}
      {uid && !entries && !err ? <PageState /> : (
        <>
          {uid && <MyEntries {...ctx} />}
          <Overview {...ctx} />
          {!uid ? state === 'open' && (
            <section className="panel"><h2>{_t('Enter this tournament')}</h2><p>{_t('Every player needs their own Viborix account. Log in or create one, then come back to this page.')}</p>
              <div className="row"><a className="btn primary" href="#/account" onClick={() => writeLocal('signup.pending', id)}>{_t('Log in')}</a>
                <a className="btn" href="#/account?tab=register" onClick={() => writeLocal('signup.pending', id)}>{_t('Create account')}</a></div></section>
          ) : state === 'open' && <Enter {...ctx} />}
          {ctx.owner && state !== 'drawn' && <Manage {...ctx} />}
        </>
      )}
      {link && <ShareLink title={s.name} url={signupLink(id)} onClose={() => setLink(false)}
        note={_t('Everybody with this link sees the tournament. Entering needs a Viborix account.')} />}
    </div>
  )
}

function Overview({ s, entries, uid }) {
  return (
    <section className="panel"><h2>{_t('Places')}</h2>
      {s.cats.map((c, i) => {
        const p = places(s, entries, i)
        return (
          <div key={i} className="su-row">
            <div className="su-grow"><b>{c.name || _t('All pairs')}</b><small className="muted">{limitText(c)}</small>
              {uid && <span className="su-bar" aria-hidden="true"><i style={{ width: `${(p.placed.length / c.max) * 100}%` }} /></span>}</div>
            <div className="su-slot"><b>{uid ? `${p.placed.length}/${c.max}` : c.max}</b><small className="muted">{p.waiting.length ? _t('waiting list {0}', [p.waiting.length]) : _t('pairs')}</small></div>
          </div>
        )
      })}
    </section>
  )
}

/** Runs one action at a time and shows what went wrong. */
function useRun() {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn(); return true } catch (e) { setErr(e.message); return false } finally { setBusy(false) }
  }
  return { busy, err, run, setErr }
}
const nameOf = (byId, id) => byId[id]?.name || '?'
const pairName = (byId, e) => e.players.map((p) => nameOf(byId, p)).join(' & ')

/** What the player still has to do or wait for: invitations to answer and the own pairs. */
function MyEntries({ s, state, entries, uid, byId, ratings }) {
  const { busy, err, run } = useRun()
  const gaps = useOwnGaps()
  const mine = entries.filter((e) => e.players.includes(uid) && ACTIVE.includes(e.status))
  if (!mine.length) return null
  const answer = (e, status) => run(() => changeEntry(e, { status }))
  const leave = async (e) => { if (await ask(_t('Cancel the registration of {0}?', [pairName(byId, e)]), { danger: true, ok: _t('Cancel registration'), cancel: _t('Back') })) answer(e, 'cancelled') }
  return mine.map((e) => {
    const cat = s.cats[e.cat]
    const place = placeOf(s, entries, e)
    if (e.status === 'invited' && e.players[1] === uid) {
      const taken = entries.find((x) => x.cat === e.cat && x.status === 'in' && x.players.includes(uid))
      const why = state !== 'open' ? _t('Registration is closed.') : taken ? _t('You are already registered in this category.')
        : s.rated && gaps.length ? _t('Complete your profile first: {0}', [gapText(gaps)])
          : levelProblem(s, e.cat, ratings[uid]) || (catFull(s, entries, e.cat) ? _t('This category is full.') : null)
      return (
        <section key={e.id} className="panel su-invite"><span className="tag">{_t('Partner invitation')}</span>
          <h2>{_t('{0} asks you to play together', [nameOf(byId, e.players[0])])}</h2>
          {cat?.name && <p className="muted">{cat.name}</p>}
          {why && <div className="error">{why} {s.rated && gaps.length > 0 && <a href="#/account">{_t('Complete profile')}</a>}</div>}
          <div className="su-two"><button disabled={busy} onClick={() => answer(e, 'declined')}>{_t('Decline')}</button>
            <button className="primary" disabled={busy || !!why} onClick={() => answer(e, 'in')}>{_t('Yes, I play')}</button></div>
          {err && <div className="error" role="alert">{err}</div>}
        </section>
      )
    }
    const steps = [
      [e.status === 'in', e.status === 'in' ? _t('Pair complete') : _t('Waiting for the answer of {0}', [nameOf(byId, e.players[1])])],
      [place?.in === 'placed', place?.in === 'placed' ? _t('You have place {0} of {1}', [place.nr, cat.max]) : place?.in === 'waiting' ? _t('Number {0} on the waiting list', [place.nr])
        : place?.in === 'twice' ? _t('One of you is already registered with another partner') : place?.in === 'asking' ? _t('The organiser still has to accept you') : _t('Place')],
      ...(s.fee ? [[e.paid, e.paid ? _t('Paid') : _t('Payment: the organiser marks it when it arrived')]] : []),
    ]
    return (
      <section key={e.id} className="panel"><h2>{pairName(byId, e)}</h2>{cat?.name && <p className="muted">{cat.name}</p>}
        <ol className="su-steps">{steps.map(([ok, text], i) => <li key={i} className={ok ? 'done' : ''}><span className="wz-no">{ok ? <Icon name="check" size={16} label={_t('done')} /> : i + 1}</span>{text}</li>)}</ol>
        {(state === 'open' || e.status === 'invited') ? <button className="link danger" disabled={busy} onClick={() => leave(e)}>{_t('Cancel registration')}</button>
          : state === 'closed' && <p className="muted">{_t('Can you not come? Tell the organiser.')}</p>}
        {err && <div className="error" role="alert">{err}</div>}
      </section>
    )
  })
}

/** Category options with what is left. */
const catOption = (s, entries, i) => {
  const p = places(s, entries, i)
  const left = s.cats[i].max - p.placed.length
  return [s.cats[i].name || _t('All pairs'), limitText(s.cats[i]), left > 0 ? _t('{0} places left', [left]) : s.waitlist ? _t('waiting list') : _t('full')].join(' · ')
}

/** Why this account may not play in the category, or null. */
function useCheck({ s, entries, uid, byId, ratings }) {
  const { profile } = useAccount()
  return (p, cat) => {
    if (entryOf(entries, p, cat)) return _t('Already registered in this category')
    const gaps = s.rated ? (p === uid ? profileGaps(profile, true) : profileGaps(byId[p])) : []
    if (gaps.length) return _t('Profile not complete: {0}', [gapText(gaps)])
    return levelProblem(s, cat, ratings[p], { shown: showsRating(byId[p], uid) })
  }
}
const Check = ({ why, extra }) => <span className={`su-check ${why ? 'bad' : ''}`}><Icon name={why ? 'alert' : 'check'} size={14} />{why || extra || _t('May enter')}</span>

function Enter(ctx) {
  const { s, entries, uid, byId, accounts, ratings } = ctx
  const [cat, setCat] = useState(0)
  const [partner, setPartner] = useState('')
  const [blocked] = useShared('blocks', [])
  const { busy, err, run } = useRun()
  const check = useCheck(ctx)
  const pool = accounts.filter((a) => !a.deleted && a.online && !blocked.includes(a.id))
  const mate = accountNamed(pool, partner)
  const full = catFull(s, entries, cat)
  const own = check(uid, cat)
  const other = mate && (mate.id === uid ? _t('Choose somebody else as partner') : check(mate.id, cat))
  const removed = entries.some((e) => e.id === `${s.id}_${cat}_${uid}` && e.status === 'removed')
  // private: that the partner is still calibrating is not shown
  const note = (p) => (ratings[p]?.calibrating && showsRating(byId[p], uid) ? _t('Calibrating, may enter') : null)
  const send = async () => {
    if (await run(() => enterPair(s, cat, [uid, mate.id]))) { toast(_t('Sent. {0} still has to say yes.', [mate.name])); setPartner('') }
  }
  // a pair or an open invitation in every category: nothing left to enter
  if (s.cats.every((c, i) => entries.some((e) => e.cat === i && e.players.includes(uid) && ACTIVE.includes(e.status)))) return null
  return (
    <section className="panel"><h2>{_t('Enter with a partner')}</h2>
      {s.rated && <ProfileNeeded />}
      {s.cats.length > 1 && <label>{_t('Category')}<select value={cat} onChange={(e) => setCat(Number(e.target.value))}>{s.cats.map((_, i) => <option key={i} value={i}>{catOption(s, entries, i)}</option>)}</select></label>}
      <div className="field">{_t('You')}<span className="su-player"><b>{nameOf(byId, uid)}</b><Check why={own} extra={note(uid)} /></span></div>
      <div className="field">{_t('Partner')}<PlayerPicker value={partner} label={_t('Partner')} pool={pool} ratings={ratings} taken={[nameOf(byId, uid)]} onChange={setPartner} />
        {mate && <Check why={other} extra={note(mate.id)} />}</div>
      {full && <div className="hint">{_t('This category is full.')}</div>}
      {removed && <div className="hint">{_t('The organiser removed your registration here. Contact the organiser to enter again.')}</div>}
      <p className="muted">{_t('Your partner gets a notification and has to say yes. Your place counts from that moment.')}</p>
      {err && <div className="error" role="alert">{err}</div>}
      <button className="primary su-wide" disabled={busy || full || removed || !!own || !mate || !!other} onClick={send}>{busy ? _t('Sending…') : _t('Send registration')}</button>
    </section>
  )
}

/** Organiser: the pairs per category, payment, closing and the draw. */
function Manage(ctx) {
  const { s, state, entries, byId, accounts, ratings } = ctx
  const [cat, setCat] = useState(0)
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState(null)
  const { busy, err, run } = useRun()
  const all = s.cats.map((_, i) => places(s, entries, i))
  const p = all[cat]
  const unpaid = s.fee ? all.flatMap((x) => x.placed).filter((e) => !e.paid) : []
  const remove = async (e) => { if (await ask(_t('Remove {0} from this tournament?', [pairName(byId, e)]), { danger: true, ok: _t('Remove') })) run(() => changeEntry(e, { status: 'removed' })) }
  const row = (e, action) => {
    const fresh = e.players.filter((x) => ratings[x]?.calibrating).length
    return (
      <li key={e.id} className="su-row"><div className="su-grow"><b>{pairName(byId, e)}</b>{fresh > 0 && <small className="muted">{_t('{0} calibrating', [fresh])}</small>}</div>
        {action}<button className="wz-icon danger" disabled={busy} aria-label={_t('Remove {0}', [pairName(byId, e)])} onClick={() => remove(e)}><Icon name="close" size={18} /></button></li>
    )
  }
  const paid = (e) => (s.fee ? <button className={`small ${e.paid ? 'su-paid' : ''}`} aria-pressed={e.paid} disabled={busy} onClick={() => run(() => changeEntry(e, { paid: !e.paid }))}>{e.paid && <Icon name="check" size={14} />}{e.paid ? _t('Paid') : _t('Mark as paid')}</button> : null)
  const close = async () => { if (await ask(_t('Close the registration now? Nobody can enter or cancel afterwards; you can open it again.'), { ok: _t('Close registration') })) run(() => saveSignup(s.id, { open: false })) }
  const draw = async () => {
    const draft = drawDraft(s, entries, byId, blankCat)
    const left = s.cats.filter((c, i) => all[i].placed.length < 2).map((c) => c.name || _t('All pairs'))
    if (left.length && !(await ask(_t('Without a draw because there are fewer than 2 pairs: {0}. Go on?', [left.join(', ')]), { ok: _t('Go on') }))) return
    const old = readLocal('cup.draft')
    if (old && old.signup !== s.id && !(await ask(_t('The unfinished draft “{0}” on this device is replaced. Go on?', [old.name || _t('New tournament')]), { ok: _t('Go on') }))) return
    if (state === 'open' && !(await run(() => saveSignup(s.id, { open: false })))) return
    writeLocal('cup.draft', draft)
    go('/cup')
  }
  const drop = async () => { if (await ask(_t('Delete this registration? All pairs lose their place.'), { danger: true, ok: _t('Delete') }) && await run(() => saveSignup(s.id, { deleted: true, open: false }))) go('/cup') }
  const edit = () => setForm({ reg: asForm(s), cats: s.cats.map((c) => ({ name: c.name, max: String(c.max), from: c.from ?? '', to: c.to ?? '' })) })
  if (form) return <Edit s={s} form={form} setForm={setForm} reopen={state !== 'open'} />
  const block = (title, list, action) => list.length > 0 && <><h3>{title} ({list.length})</h3><ul className="plain su-list">{list.map((e) => row(e, action?.(e)))}</ul></>
  return (
    <section className="panel"><h2>{_t('Manage the registration')}</h2>
      {s.cats.length > 1 && <div className="chips" role="group" aria-label={_t('Categories')}>{s.cats.map((c, i) => <button key={i} className={i === cat ? 'active' : ''} aria-pressed={i === cat} onClick={() => setCat(i)}>{c.name} <small>{all[i].placed.length}</small></button>)}</div>}
      {block(_t('Waiting for your approval'), p.asking, (e) => <button className="primary small" disabled={busy} onClick={() => run(() => changeEntry(e, { approved: true }))}>{_t('Accept')}</button>)}
      {block(_t('Have a place'), p.placed, paid)}
      {block(_t('Waiting list'), p.waiting)}
      {block(_t('Partner has not answered yet'), p.invited)}
      {block(_t('A player is registered twice'), p.twice)}
      {!Object.values(p).some((x) => x.length) && <p className="muted">{_t('No pairs yet. Share the link.')}</p>}
      {adding ? <AddPair {...ctx} cat={cat} pool={accounts.filter((a) => !a.deleted && a.online)} onClose={() => setAdding(false)} />
        : <button className="su-wide" onClick={() => setAdding(true)}><Icon name="plus" size={18} />{_t('Add a pair')}</button>}
      {unpaid.length > 0 && <div className="hint warn">{_t('Not paid yet: {0}', [unpaid.map((e) => pairName(byId, e)).join(', ')])}</div>}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="su-two">
        <button disabled={busy} onClick={edit}>{state === 'open' ? _t('Change settings') : _t('Open again')}</button>
        {state === 'open' ? <button className="primary" disabled={busy} onClick={close}>{_t('Close registration')}</button>
          : <button className="primary" disabled={busy || !all.some((x) => x.placed.length >= 2)} onClick={draw}>{_t('Go to the draw')}</button>}
      </div>
      <button className="link danger" disabled={busy} onClick={drop}>{_t('Delete registration')}</button>
    </section>
  )
}

function Edit({ s, form, setForm, reopen }) {
  const { busy, err, run } = useRun()
  const cats = form.cats.map(readLimits)
  const problem = regProblem(form.reg, cats)
  const save = async () => {
    if (await run(async () => {
      await saveSignup(s.id, { ...s, ...form.reg, cats, closes: closesAt(form.reg) })
      if (reopen) await saveSignup(s.id, { open: true })
    })) setForm(null)
  }
  return (
    <section className="panel"><h2>{reopen ? _t('Open the registration again') : _t('Change settings')}</h2>
      <SignupForm value={form.reg} onChange={(reg) => setForm({ ...form, reg })} cats={form.cats} onCats={(x) => setForm({ ...form, cats: x })} />
      <p className="muted">{_t('Pairs that are already registered stay, also when the level limits change.')}</p>
      {(problem || err) && <div className="error" role="alert">{problem || err}</div>}
      <div className="su-two"><button onClick={() => setForm(null)}>{_t('Cancel')}</button><button className="primary" disabled={busy || !!problem} onClick={save}>{reopen ? _t('Open again') : _t('Save')}</button></div>
    </section>
  )
}

function AddPair({ s, entries, uid, byId, ratings, cat, pool, onClose }) {
  const [names, setNames] = useState(['', ''])
  const { busy, err, run } = useRun()
  const check = useCheck({ s, entries, uid, byId, ratings })
  const pair = names.map((x) => accountNamed(pool, x))
  const why = pair.map((p) => p && check(p.id, cat))
  const add = async () => { if (await run(() => enterPair(s, cat, pair.map((p) => p.id), true))) onClose() }
  return (
    <div className="court-advice">
      {[0, 1].map((i) => <div key={i} className="field">{_t('Player {0}', [i + 1])}
        <PlayerPicker value={names[i]} label={_t('Player {0}', [i + 1])} pool={pool} ratings={ratings} taken={[names[1 - i]]} onChange={(v) => setNames(names.map((x, j) => (j === i ? v : x)))} />
        {pair[i] && <Check why={why[i]} />}</div>)}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="su-two"><button onClick={onClose}>{_t('Cancel')}</button>
        <button className="primary" disabled={busy || !pair[0] || !pair[1] || pair[0].id === pair[1].id || why.some(Boolean)} onClick={add}>{_t('Add')}</button></div>
    </div>
  )
}
