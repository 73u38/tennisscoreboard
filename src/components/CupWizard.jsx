import { useEffect, useMemo, useRef, useState } from 'react'
import DrawShow from './DrawShow.jsx'
import Icon from './Icon.jsx'
import StageRules from './StageRules.jsx'
import { Bracket, CourtBoard, PlanStats, dayText } from './CupParts.jsx'
import { useAccount } from '../lib/cloud.js'
import { catOf, drawGroups, drawOrder, drawPairs, newCup, phaseName, phasesOf, parsePairs, parsePlayers, resolve, suggestGroups, swapPairs, teamName } from '../lib/cup.js'
import SignupForm from './SignupForm.jsx'
import { createSignup } from '../lib/cloud.js'
import { blankReg, closesAt, readLimits, regProblem } from '../lib/signup.js'
import { ask } from '../lib/dialog.js'
import { PRESETS } from '../lib/scoring.js'
import { useShared } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

const SAMPLE = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hadi', 'Indra', 'Joko', 'Karin', 'Lina', 'Maya', 'Nina', 'Oscar', 'Putri']
const newSeed = () => Math.floor(Math.random() * 1e9)
/** Today on this device (not in UTC: before 7 in the morning that is still yesterday in Indonesia). */
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

const SUGGESTED = ['Men Rookie', 'Men Beginner', 'Men Bronze Open', 'Men Silver Open', 'Men Gold Open', 'Women Beginner', 'Women Open', 'Mixed Open']

// show: pairs drawn so far in the draw show (after the seeded ones); split: the draw once it was changed or shown
// max, from, to: limits of the registration through Viborix; pairs: registered accounts [[name, name], …] instead of text
export const blankCat = (name = '') => ({ name, max: '16', from: '', to: '', entry: 'pairs', text: '', pairDraw: 'random', pairSeed: newSeed(),
  groups: 'auto', advance: 2, third: true, draw: 'random', top: 0, seed: newSeed(), split: null, show: [] })
const blank = () => ({ step: 1, name: '', date: today(), venue: '', address: '', online: true, rules: { ...PRESETS.padel }, stageRules: {}, stageMinutes: {}, cur: 0, cats: [blankCat()],
  start: '09:00', until: '21:00', minutes: 60, courts: 2, rest: 30 })

/** Drafts from 2.50 had the pairs and draw of their only category at the top. */
const fromDraft = (d) => (d && !d.cats && d.entry
  ? { ...d, cats: [{ ...blankCat(), ...Object.fromEntries(Object.keys(blankCat()).filter((k) => k !== 'name' && d[k] !== undefined).map((k) => [k, d[k]])) }] } : d)

/** Pairs, groups and draw of one category as newCup needs them; problem: what is wrong with the names. */
function readCat(c) {
  const teams = c.pairs ? c.pairs : c.entry === 'pairs' ? parsePairs(c.text) : drawPairs(parsePlayers(c.text), c.pairDraw, c.pairSeed)
  const groups = c.groups === 'auto' ? suggestGroups(teams.length) : Math.min(Number(c.groups), Math.floor(teams.length / 2))
  const top = c.draw === 'random' ? Math.min(c.top || 0, teams.length) : 0
  const split = c.split || drawGroups(drawOrder(teams.length, { top, random: c.draw === 'random', seed: c.seed }), groups)
  return { name: c.name.trim(), teams, groups, top, split, pending: !c.split && c.show.length > 0, advance: c.advance, third: c.third, problem: (!c.pairs && namesProblem(c, teams)) || (teams.length < 2 ? _t('At least 2 pairs are needed') : null) }
}

/** What is wrong with the names, or null. */
function namesProblem(f, teams) {
  if (f.entry === 'players' && parsePlayers(f.text).length % 2) return _t('An even number of players is needed to make pairs')
  const wrong = f.entry === 'pairs' && teams.find((p) => p.length !== 2)
  if (wrong) return _t('“{0}” is not a pair: write two names, e.g. Andi & Budi', [wrong.join(' & ')])
  const seen = new Set()
  for (const p of teams.flat()) {
    if (seen.has(p.toLowerCase())) return _t('{0} is entered twice', [p])
    seen.add(p.toLowerCase())
  }
  return null
}

/** New tournament in four steps: create, pairs, draw, schedule. The draft stays on this device until it is created. */
export default function CupWizard({ onCreate, onClose, onSignup }) {
  const me = useAccount()
  const [draft, setDraft] = useShared('cup.draft', null)
  const [first] = useState(blank)
  const f = { ...first, ...fromDraft(draft) }
  const put = (x) => setDraft({ ...f, ...x })
  const cur = Math.min(f.cur, f.cats.length - 1)
  const c = f.cats[cur]
  const putCat = (x) => put({ cats: f.cats.map((y, i) => (i === cur ? { ...y, ...x } : y)) })
  // whatever changes the pairs or the groups makes the drawn groups invalid
  const redraw = (x) => putCat({ ...x, split: null, show: [] })
  const set = (k) => (e) => put({ [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const [err, setErr] = useState('')
  const top = useRef(null)
  const shownStep = useRef(f.step)
  useEffect(() => {
    if (shownStep.current === f.step) return
    shownStep.current = f.step
    top.current?.scrollIntoView({ block: 'start' })
    top.current?.focus({ preventScroll: true })
  }, [f.step])

  const many = f.cats.length > 1 || !!f.cats[0].name.trim()
  const catsKey = JSON.stringify(f.cats)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const cats = useMemo(() => f.cats.map(readCat), [catsKey])
  const { teams, groups, split, top: seeded } = cats[cur]
  const label = (x, text) => (many && x.name ? `${x.name}: ${text}` : text)
  const lower = cats.map((x) => x.name.toLowerCase())
  const catsProblem = f.cats.length > 1 && lower.some((x) => !x) ? _t('Every category needs a name')
    : new Set(lower).size !== lower.length ? _t('Two categories have the same name') : null
  const bad = cats.find((x) => x.problem)
  const undrawn = cats.find((x) => x.pending)
  const input = JSON.stringify([catsKey, f.date, f.start, f.until, f.minutes, f.stageMinutes, f.stageRules, f.rules, f.courts, f.rest])
  const plan = useMemo(() => {
    if (bad || catsProblem) return {}
    try {
      const drawn = newCup({ ...f, categories: cats, start: '09:00', until: '', minutes: 60, stageMinutes: null, courts: 30, rest: 0 })
      try { return { drawn, t: newCup({ ...f, categories: cats }) } } catch (e) { return { drawn, timeError: e.message } }
    } catch (e) { return { drawError: e.message } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input])

  // the players register themselves instead of names typed by the organiser (signup.js); needs an account
  const reg = !f.signup && me.user && f.reg?.on ? f.reg : null
  const limits = reg && f.cats.map(readLimits)
  const [busy, setBusy] = useState(false)
  const openSignup = async () => {
    setBusy(true); setErr('')
    try {
      // the settings of the tournament wait in the registration until the draw
      const setup = { ...f, reg: undefined, step: 1, cats: f.cats.map((x) => ({ groups: x.groups, advance: x.advance, third: x.third })) }
      const id = await createSignup({ ...reg, name: f.name.trim(), date: f.date, venue: f.venue.trim(), address: f.address.trim(), closes: closesAt(reg), cats: limits, setup: JSON.stringify(setup) })
      setDraft(null)
      onSignup(id)
    } catch (e) { setErr(e.message); setBusy(false) }
  }
  const steps = [
    { title: _t('Create the tournament'), text: _t('Name, date and place, so the players know when and where to come.'), ok: !!f.name.trim() && !!f.date && !catsProblem, why: catsProblem || _t('Fill in the name and date first.') },
    reg ? { title: _t('Open the registration'), text: _t('The players register in Viborix with their partner. After it closes you draw the groups with the registered pairs.'), ok: false, why: regProblem(reg, limits) }
      : { title: _t('Add the pairs'), text: f.signup ? _t('These pairs registered in Viborix. The first ones are the seeds if you choose seeded pairs in the draw.') : _t('Type a pair and tap Add, or paste a whole list.'), ok: !bad, why: bad && label(bad, bad.problem) },
    { title: _t('Draw the groups'), text: _t('Draw live in front of everybody or let the app draw at once. Tap two pairs to swap them.'), ok: !!plan.drawn && !undrawn, why: undrawn ? label(undrawn, _t('The live draw is not finished: continue it or use Quick draw.')) : plan.drawError },
    { title: _t('Make the schedule'), text: _t('Opening hours, courts and rest time: the app plans every match.'), ok: !!plan.t, why: plan.timeError },
  ]
  const reachable = (n) => steps.slice(0, n - 1).every((s) => s.ok)
  const step = [4, 3, 2, 1].find((n) => n <= f.step && reachable(n))
  const now = steps[step - 1]
  const create = () => {
    try {
      const t = newCup({ ...f, name: f.name.trim(), categories: cats, seed: newSeed() })
      if (me.user && f.online) t.owner = me.user.uid
      setDraft(null)
      onCreate(t)
    } catch (e) { setErr(e.message) }
  }
  return (
    <section className="panel cup-wizard" ref={top} tabIndex={-1} aria-label={_t('New tournament')}>
      <ol className="wz-steps">
        {steps.map((s, i) => {
          const n = i + 1
          const done = s.ok && n < step
          return (
            <li key={n} className={n === step ? 'now' : done ? 'done' : ''}>
              <button type="button" disabled={!reachable(n)} aria-current={n === step ? 'step' : undefined} aria-label={`${n}. ${s.title}`} onClick={() => put({ step: n })}>
                <span className="wz-no">{done ? <Icon name="check" size={16} /> : n}</span><span className="wz-name">{s.title}</span>
              </button>
            </li>
          )
        })}
      </ol>
      <h2>{now.title}</h2>
      <p className="muted">{now.text}</p>

      {f.signup && <div className="hint su-draft"><span>{_t('Draw of the registered pairs')}</span>
        <button type="button" className="link" onClick={async () => { if (await ask(_t('Stop this draw? The registration and its pairs stay.'), { ok: _t('Stop') })) { setDraft(null); onSignup(f.signup) } }}>{_t('Back to the registration')}</button></div>}
      {step === 1 && <Details f={f} set={set} put={put} account={!!me.user} />}
      {step === 2 && me.user && !f.signup && (
        <div className="chips" role="group" aria-label={_t('How the pairs come in')}>
          <button type="button" className={reg ? '' : 'active'} aria-pressed={!reg} onClick={() => put({ reg: { ...blankReg(), ...f.reg, on: false } })}>{_t('Type the names')}</button>
          <button type="button" className={reg ? 'active' : ''} aria-pressed={!!reg} onClick={() => put({ reg: { ...blankReg(), ...f.reg, on: true } })}>{_t('Register in Viborix')}</button>
        </div>
      )}
      {step === 2 && reg && <SignupForm value={reg} onChange={(x) => put({ reg: x })} cats={f.cats} onCats={(x) => put({ cats: x })} />}
      {many && ((step === 2 && !reg) || step === 3) && (
        <div className="chips wz-cats" role="group" aria-label={_t('Categories')}>{cats.map((x, i) => (
          <button key={i} type="button" className={i === cur ? 'active' : ''} aria-pressed={i === cur} onClick={() => put({ cur: i })}>
            {step === 2 ? !x.problem && <Icon name="check" size={16} /> : f.cats[i].split && <Icon name="check" size={16} />}{x.name} <small>{x.teams.length}</small></button>
        ))}</div>
      )}
      {step === 2 && f.signup && <Registered list={teams} onChange={(pairs) => redraw({ pairs })} />}
      {step === 2 && !reg && !f.signup && <Names key={cur} f={c} teams={teams} redraw={redraw} problem={cats[cur].problem} many={many} />}
      {step === 3 && <Draw key={cur} f={c} pending={cats[cur].pending} cat={cur} title={f.name} teams={teams} groups={groups} seeded={seeded} split={split} drawn={plan.drawn} put={putCat} redraw={redraw} />}
      {step === 4 && <Plan f={f} set={set} t={plan.t} phases={plan.drawn && phasesOf(plan.drawn)} />}

      {!now.ok && now.why && (step > 1 || f.name || catsProblem) && <div className={step === 2 && (reg || f.signup || !namesProblem(f.cats[cats.indexOf(bad)], bad.teams)) ? 'hint' : 'error'} role="status">{now.why}</div>}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="wz-foot">
        {step > 1 ? <button type="button" onClick={() => put({ step: step - 1 })}>{_t('Back')}</button> : onClose && <button type="button" onClick={onClose}>{_t('Close')}</button>}
        {step === 2 && reg ? <button type="button" className="primary" disabled={busy || !!now.why} onClick={openSignup}>{busy ? _t('Sending…') : _t('Open registration')}</button>
          : step < 4 ? <button type="button" className="primary" disabled={!now.ok} onClick={() => put({ step: step + 1 })}>{_t('Next: {0}', [steps[step].title])}</button>
          : <button type="button" className="primary" disabled={!now.ok} onClick={create}>{_t('Create tournament')}</button>}
      </div>
    </section>
  )
}

function Details({ f, set, put, account }) {
  return (
    <>
      <div className="row">
        <label>{_t('Name')}<input value={f.name} maxLength={80} placeholder={_t('e.g. Friday Padel Cup')} onChange={set('name')} /></label>
        <label className="narrow">{_t('Date')}<input type="date" value={f.date} onChange={set('date')} /></label>
      </div>
      <div className="row">
        <label>{_t('Venue')}<input value={f.venue} placeholder={_t('e.g. Viborix Padel Club')} onChange={set('venue')} /></label>
        <label>{_t('Address')}<input value={f.address} placeholder={_t('Street, city (opens in Google Maps)')} onChange={set('address')} /></label>
      </div>
      {account && !f.signup && <label className="check"><input type="checkbox" checked={f.online} onChange={set('online')} />
        {_t('Online — everybody can follow the schedule, scores and bracket, also without an account')}</label>}
      {!f.signup && <Categories f={f} put={put} />}
      <details className="wz-more">
        <summary>{_t('Match rules')}</summary>
        <StageRules value={f} onChange={put} onExample={put} />
      </details>
    </>
  )
}

/** Categories of the tournament, names typed by the organiser. One without a name = a tournament without categories. */
function Categories({ f, put }) {
  const [name, setName] = useState('')
  const plain = f.cats.length === 1 && !f.cats[0].name.trim()
  const has = (x) => f.cats.some((c) => c.name.trim().toLowerCase() === x.toLowerCase())
  const add = (x) => {
    const text = x.trim()
    if (!text || has(text)) return
    // the first category takes over the pairs that were already entered
    put({ cats: plain ? [{ ...f.cats[0], name: text }] : [...f.cats, blankCat(text)] })
    setName('')
  }
  const remove = async (i) => {
    if (f.cats[i].text.trim() && f.cats.length > 1 && !(await ask(_t('Remove {0} and its pairs?', [f.cats[i].name]), { danger: true, ok: _t('Remove') }))) return
    put({ cur: 0, cats: f.cats.length === 1 ? [{ ...f.cats[0], name: '' }] : f.cats.filter((_, k) => k !== i) })
  }
  return (
    <fieldset className="wz-categories">
      <legend>{_t('Categories (optional)')}</legend>
      <p className="muted">{_t('One tournament with several categories, each with its own pairs, draw and champion. They share the courts and the schedule.')}</p>
      {!plain && <ol className="wz-list">{f.cats.map((c, i) => (
        <li key={i}><span className="wz-seed">{i + 1}</span>
          <input value={c.name} maxLength={40} aria-label={_t('Name of category {0}', [i + 1])} onChange={(e) => put({ cats: f.cats.map((y, k) => (k === i ? { ...y, name: e.target.value } : y)) })} />
          <button type="button" className="wz-icon danger" aria-label={_t('Remove {0}', [c.name])} onClick={() => remove(i)}><Icon name="close" size={18} /></button></li>
      ))}</ol>}
      <form className="wz-add" onSubmit={(e) => { e.preventDefault(); add(name) }}>
        <label>{_t('New category')}<input value={name} maxLength={40} placeholder={_t('e.g. Men Bronze Open')} onChange={(e) => setName(e.target.value)} /></label>
        <button className="primary" disabled={!name.trim() || has(name.trim())}><Icon name="plus" size={18} />{_t('Add')}</button>
      </form>
      <div className="chips wz-suggest">{SUGGESTED.filter((x) => !has(x)).map((x) => <button key={x} type="button" onClick={() => add(x)}><Icon name="plus" size={16} />{x}</button>)}</div>
    </fieldset>
  )
}

/** Registered pairs in the draw: only their order (seeds first) changes here. */
function Registered({ list, onChange }) {
  const move = (i, d) => { const l = [...list]; [l[i], l[i + d]] = [l[i + d], l[i]]; onChange(l) }
  return (
    <ol className="wz-list">{list.map((p, i) => (
      <li key={p.join()}><span className="wz-seed">{i + 1}</span><span className="wz-line">{teamName(p)}</span>
        <button type="button" className="wz-icon" disabled={i === 0} aria-label={_t('Move {0} up', [teamName(p)])} onClick={() => move(i, -1)}><Icon name="up" size={18} /></button>
        <button type="button" className="wz-icon" disabled={i === list.length - 1} aria-label={_t('Move {0} down', [teamName(p)])} onClick={() => move(i, 1)}><Icon name="down" size={18} /></button></li>
    ))}</ol>
  )
}

function Names({ f, teams, redraw, problem, many }) {
  const [name, setName] = useState('')
  const [bad, setBad] = useState('')
  const box = useRef(null)
  const single = f.entry === 'players'
  const lines = single ? parsePlayers(f.text) : f.text.split('\n').map((l) => l.trim()).filter(Boolean)
  const save = (list) => redraw({ text: list.join('\n') })
  const add = (e) => {
    e.preventDefault()
    const next = single ? parsePlayers(name) : parsePairs(name)[0] || []
    if (single ? !next.length : next.length !== 2) { setBad(single ? _t('Type a name first') : _t('Type two names, e.g. Andi & Budi')); return }
    const there = new Set((single ? lines : teams.flat()).map((x) => x.toLowerCase()))
    const twice = next.find((x) => there.has(x.toLowerCase()))
    if (twice) { setBad(_t('{0} is entered twice', [twice])); return }
    save([...lines, ...(single ? next : [teamName(next)])])
    setName('')
    setBad('')
    box.current?.focus()
  }
  const move = (i, d) => { const l = [...lines]; [l[i], l[i + d]] = [l[i + d], l[i]]; save(l) }
  const change = (entry) => {
    if (entry === f.entry) return
    // the names already typed stay: pairs become players and the other way round
    const names = single ? lines : teams.flat()
    redraw({ entry, text: entry === 'players' ? names.join('\n') : drawPairs(names, 'order').map(teamName).concat(names.length % 2 ? names.at(-1) : []).join('\n') })
  }
  const sample = () => redraw({ text: (single ? SAMPLE : drawPairs(SAMPLE, 'order').map(teamName)).join('\n') })
  return (
    <>
      <div className="chips">
        <button type="button" className={single ? '' : 'active'} aria-pressed={!single} onClick={() => change('pairs')}>{_t('Fixed pairs')}</button>
        <button type="button" className={single ? 'active' : ''} aria-pressed={single} onClick={() => change('players')}>{_t('Single players')}</button>
      </div>
      <form className="wz-add" onSubmit={add}>
        <label>{single ? _t('Player') : _t('Pair')}
          <input ref={box} value={name} placeholder={single ? _t('Player name') : _t('Player 1 & Player 2')} aria-invalid={!!bad} onChange={(e) => { setName(e.target.value); setBad('') }} /></label>
        <button className="primary"><Icon name="plus" size={18} />{_t('Add')}</button>
      </form>
      {bad && <div className="error" role="alert">{bad}</div>}
      <div className="names-head"><b>{single ? _t('{0} players, {1} pairs', [lines.length, teams.length]) : _t('{0} pairs', [teams.length])}</b>
        {!lines.length && <button type="button" className="link" onClick={sample}>{_t('Sample names')}</button>}</div>
      {many && <p className="muted">{_t('A player may enter several categories: write the name the same way, then the schedule never puts them on two courts at once.')}</p>}
      <ol className="wz-list">
        {lines.map((l, i) => (
          <li key={`${l}${i}`}>
            <span className="wz-seed">{i + 1}</span><span className="wz-line">{l}</span>
            <button type="button" className="wz-icon" disabled={i === 0} aria-label={_t('Move {0} up', [l])} onClick={() => move(i, -1)}><Icon name="up" size={18} /></button>
            <button type="button" className="wz-icon" disabled={i === lines.length - 1} aria-label={_t('Move {0} down', [l])} onClick={() => move(i, 1)}><Icon name="down" size={18} /></button>
            <button type="button" className="wz-icon danger" aria-label={_t('Remove {0}', [l])} onClick={() => save(lines.filter((_, k) => k !== i))}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ol>
      {single && teams.length > 0 && !problem && (
        <div className="court-advice">
          <b>{_t('Pairs')}</b>
          <ul className="wz-pairs">{teams.map((p) => <li key={p.join()}>{teamName(p)}</li>)}</ul>
          <button type="button" onClick={() => redraw({ pairDraw: 'random', pairSeed: newSeed() })}><Icon name="shuffle" size={18} />{_t('Draw the pairs again')}</button>
          {f.pairDraw === 'random' && <button type="button" onClick={() => redraw({ pairDraw: 'order' })}>{_t('Use the order of the list')}</button>}
        </div>
      )}
      <details className="wz-more">
        <summary>{_t('Paste a whole list')}</summary>
        <label>{single ? _t('Players — one per line') : _t('Pairs — one per line, e.g. “Andi & Budi”')}
          <textarea rows={8} value={f.text} placeholder={single ? _t('Andi\nBudi\nCitra\n…') : _t('Andi & Budi\nCitra & Dewi\n…')} onChange={(e) => redraw({ text: e.target.value })} /></label>
      </details>
    </>
  )
}

function Draw({ f, pending, cat, title, teams, groups, seeded, split, drawn, put, redraw }) {
  const [show, setShow] = useState(false)
  const [pick, setPick] = useState(null)
  const max = Math.max(1, Math.floor(teams.length / 2))
  const auto = suggestGroups(teams.length)
  const tap = (i) => {
    if (pick === null) { setPick(i); return }
    if (pick !== i) put({ split: swapPairs(split, pick, i), show: [] })
    setPick(null)
  }
  const mode = (x) => { setPick(null); redraw(x) }
  return (
    <>
      <div className="row">
        <label>{_t('How it is played')}
          <select value={f.groups} onChange={(e) => mode({ groups: e.target.value })}>
            <option value="auto">{auto ? _t('Automatic: groups of about 4 pairs, then knockout') : _t('Automatic: knockout only')}</option>
            <option value="0">{_t('No groups — knockout only')}</option>
            {Array.from({ length: max }, (_, i) => String(i + 1)).map((g) => <option key={g} value={g}>{_t('Groups: {0} (about {1} pairs each), then knockout', [g, Math.ceil(teams.length / g)])}</option>)}
          </select></label>
        {groups > 0 && <label className="narrow">{_t('Through per group')}
          <select value={f.advance} onChange={(e) => put({ advance: Number(e.target.value) })}>{[1, 2, 3, 4].map((k) => <option key={k} value={k}>{k}</option>)}</select></label>}
        {f.draw === 'random' && <label>{_t('Seeded pairs (top of the list)')}
          <select value={seeded} onChange={(e) => mode({ top: Number(e.target.value) })}>
            {[...new Set([0, ...(groups ? [groups] : [2, 4, 8]), seeded])].filter((n) => n < teams.length || n === seeded).sort((x, y) => x - y)
              .map((n) => <option key={n} value={n}>{!n ? _t('None: everybody is drawn') : groups ? _t('Top {0}: one in each group', [n]) : _t('Top {0}: kept apart in the bracket', [n])}</option>)}
          </select></label>}
        <label className="check"><input type="checkbox" checked={f.third} onChange={(e) => put({ third: e.target.checked })} />{_t('Match for 3rd place')}</label>
      </div>
      <div className="wz-actions">
        <button type="button" className="primary" onClick={() => { setPick(null); if (f.draw === 'order') redraw({ draw: 'random' }); setShow(true) }}><Icon name="monitor" size={18} />{pending ? _t('Continue the live draw') : _t('Live draw for the technical meeting')}</button>
        <button type="button" onClick={() => mode({ draw: 'random', seed: newSeed() })}><Icon name="shuffle" size={18} />{_t('Quick draw')}</button>
        <button type="button" aria-pressed={f.draw === 'order'} onClick={() => mode({ draw: 'order' })}>{_t('No draw: order of the list, best first')}</button>
      </div>
      <p className="muted">{_t('Live draw: the names roll on the big screen and every pair takes its place in front of everybody.')}</p>
      {show && <DrawShow title={title} category={f.name} teams={teams} groups={groups} top={seeded} order={[...Array(seeded).keys(), ...f.show]}
        onOrder={(order) => put({ show: order.slice(seeded), split: order.length === teams.length ? drawGroups(order, groups) : null })} onClose={() => setShow(false)} />}
      {pick !== null && <div className="hint" role="status">{_t('Now tap the pair that swaps places with {0}.', [teamName(teams[pick])])}</div>}
      {!pending && <div className="wz-groups">
        {split.map((g, gi) => (
          <div key={gi} className="group">
            <div className="group-title">{groups ? `${_t('Group')} ${String.fromCharCode(65 + gi)}` : _t('Order in the bracket')}</div>
            {g.map((i, pos) => teams[i] && (
              <button key={i} type="button" className={`wz-pair ${pick === i ? 'picked' : ''}`} aria-pressed={pick === i} onClick={() => tap(i)}>
                <span className="wz-seed">{pos + 1}</span>{teamName(teams[i])}</button>
            ))}
          </div>
        ))}
      </div>}
      {!pending && drawn && drawn.rounds.some((r) => r.stage !== 'group' && catOf(r) === cat) && (
        <details className="wz-more" open={!groups}>
          <summary>{_t('Bracket')}: {drawn.rounds.filter((r) => r.stage !== 'group' && catOf(r) === cat).map((r) => r.name).join(' → ')}</summary>
          <div className="scroll wz-bracket"><Bracket t={resolve(drawn)} cat={cat} /></div>
        </details>
      )}
    </>
  )
}

/** Hours, courts, match length and rest: used for a new tournament and to plan an existing one again. */
export function PlanFields({ f, set, phases = [] }) {
  const perRound = Object.keys({ ...f.stageRules, ...f.stageMinutes }).length > 0
  return (
    <>
    <div className="wz-plan">
      <label>{_t('First match')}<input type="time" value={f.start} onChange={set('start')} /></label>
      <label>{_t('Last match ends by')}<input type="time" value={f.until} onChange={set('until')} /></label>
      <label>{_t('Courts')}<input type="number" inputMode="numeric" min={1} max={30} value={f.courts} onChange={set('courts')} /></label>
      <label>{_t('Minutes per match')}<input type="number" inputMode="numeric" min={10} step={5} value={f.minutes} onChange={set('minutes')} /></label>
      <label>{_t('Rest between matches of a pair (minutes)')}<input type="number" inputMode="numeric" min={0} step={5} value={f.rest} onChange={set('rest')} /></label>
    </div>
    {perRound && phases.length > 1 && (
      <fieldset className="wz-minutes">
        <legend>{_t('Minutes per match in each round')}</legend>
        <p className="muted">{_t('Empty: the minutes per match above.')}</p>
        <div className="wz-plan">{phases.map((p) => (
          <label key={p}>{phaseName(p)}<input type="number" inputMode="numeric" min={10} step={5} value={f.stageMinutes?.[p] || ''} placeholder={f.minutes}
            onChange={(e) => set('stageMinutes')({ target: { value: { ...f.stageMinutes, [p]: e.target.value } } })} /></label>
        ))}</div>
      </fieldset>
    )}
    </>
  )
}

function Plan({ f, set, t, phases }) {
  return (
    <>
      <PlanFields f={f} set={set} phases={phases} />
      {t && (
        <>
          <PlanStats t={t} />
          <p className="muted">{t.rounds.flatMap((r) => r.matches).some((m) => m.day && m.day !== f.date)
            ? _t('Not everything fits on {0}: the rest goes on the next day. More courts or shorter matches make it fit.', [dayText(f.date)])
            : _t('Everything fits in one day.')} {_t('Times and courts can be changed per match later.')}</p>
          <CourtBoard t={resolve(t)} />
        </>
      )}
    </>
  )
}
