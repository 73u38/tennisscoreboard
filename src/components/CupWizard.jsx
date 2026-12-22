import { useEffect, useMemo, useRef, useState } from 'react'
import Icon from './Icon.jsx'
import RulesForm from './RulesForm.jsx'
import { Bracket, CourtBoard, PlanStats, dayText } from './CupParts.jsx'
import { useAccount } from '../lib/cloud.js'
import { drawGroups, drawPairs, newCup, parsePairs, parsePlayers, resolve, suggestGroups, swapPairs, teamName } from '../lib/cup.js'
import { PRESETS } from '../lib/scoring.js'
import { useShared } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

const SAMPLE = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hadi', 'Indra', 'Joko', 'Karin', 'Lina', 'Maya', 'Nina', 'Oscar', 'Putri']
const newSeed = () => Math.floor(Math.random() * 1e9)
/** Today on this device (not in UTC: before 7 in the morning that is still yesterday in Indonesia). */
export const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

const blank = () => ({ step: 1, name: '', date: today(), venue: '', address: '', online: true, rules: { ...PRESETS.padelSuper },
  entry: 'pairs', text: '', pairDraw: 'random', pairSeed: newSeed(),
  groups: 'auto', advance: 2, third: true, draw: 'random', seed: newSeed(), split: null,
  start: '09:00', until: '21:00', minutes: 60, courts: 2, rest: 30 })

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
export default function CupWizard({ onCreate, onClose }) {
  const me = useAccount()
  const [draft, setDraft] = useShared('cup.draft', null)
  const [first] = useState(blank)
  const f = { ...first, ...draft }
  const put = (x) => setDraft({ ...f, ...x })
  // whatever changes the pairs or the groups makes the drawn groups invalid
  const redraw = (x) => put({ ...x, split: null })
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

  const teams = useMemo(() => (f.entry === 'pairs' ? parsePairs(f.text) : drawPairs(parsePlayers(f.text), f.pairDraw, f.pairSeed)), [f.text, f.entry, f.pairDraw, f.pairSeed])
  const problem = namesProblem(f, teams)
  const groups = f.groups === 'auto' ? suggestGroups(teams.length) : Math.min(Number(f.groups), Math.floor(teams.length / 2))
  const split = f.split || drawGroups(teams.length, groups, { random: f.draw === 'random', seed: f.seed })
  const input = JSON.stringify([teams, split, groups, f.advance, f.third, f.date, f.start, f.until, f.minutes, f.courts, f.rest])
  const plan = useMemo(() => {
    if (teams.length < 2 || problem) return {}
    const cup = (x) => newCup({ ...f, teams, groups, split, ...x })
    try {
      const drawn = cup({ start: '09:00', until: '', minutes: 60 })
      try { return { drawn, t: cup() } } catch (e) { return { drawn, timeError: e.message } }
    } catch (e) { return { drawError: e.message } }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input, problem])

  const steps = [
    { title: _t('Create the tournament'), text: _t('Name, date and place, so the players know when and where to come.'), ok: !!f.name.trim() && !!f.date, why: _t('Fill in the name and date first.') },
    { title: _t('Add the pairs'), text: _t('Type a pair and tap Add, or paste a whole list.'), ok: teams.length >= 2 && !problem, why: problem || _t('At least 2 pairs are needed') },
    { title: _t('Draw the groups'), text: _t('The app draws the groups. Draw again as often as you like, or tap two pairs to swap them.'), ok: !!plan.drawn, why: plan.drawError },
    { title: _t('Make the schedule'), text: _t('Opening hours, courts and rest time: the app plans every match.'), ok: !!plan.t, why: plan.timeError },
  ]
  const reachable = (n) => steps.slice(0, n - 1).every((s) => s.ok)
  const step = [4, 3, 2, 1].find((n) => n <= f.step && reachable(n))
  const now = steps[step - 1]
  const create = () => {
    try {
      const t = newCup({ ...f, name: f.name.trim(), teams, groups, split, seed: f.seed })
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

      {step === 1 && <Details f={f} set={set} put={put} account={!!me.user} />}
      {step === 2 && <Names f={f} teams={teams} redraw={redraw} problem={problem} />}
      {step === 3 && <Draw f={f} teams={teams} groups={groups} split={split} drawn={plan.drawn} put={put} redraw={redraw} />}
      {step === 4 && <Plan f={f} set={set} t={plan.t} />}

      {!now.ok && now.why && (step > 1 || f.name) && <div className={step === 2 && !problem ? 'hint' : 'error'} role="status">{now.why}</div>}
      {err && <div className="error" role="alert">{err}</div>}
      <div className="wz-foot">
        {step > 1 ? <button type="button" onClick={() => put({ step: step - 1 })}>{_t('Back')}</button> : onClose && <button type="button" onClick={onClose}>{_t('Close')}</button>}
        {step < 4 ? <button type="button" className="primary" disabled={!now.ok} onClick={() => put({ step: step + 1 })}>{_t('Next: {0}', [steps[step].title])}</button>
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
      {account && <label className="check"><input type="checkbox" checked={f.online} onChange={set('online')} />
        {_t('Online — everybody can follow the schedule, scores and bracket, also without an account')}</label>}
      <details className="wz-more">
        <summary>{_t('Match rules')}</summary>
        <RulesForm value={f.rules} onChange={(rules) => put({ rules })} />
      </details>
    </>
  )
}

function Names({ f, teams, redraw, problem }) {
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

function Draw({ f, teams, groups, split, drawn, put, redraw }) {
  const [pick, setPick] = useState(null)
  const max = Math.max(1, Math.floor(teams.length / 2))
  const auto = suggestGroups(teams.length)
  const tap = (i) => {
    if (pick === null) { setPick(i); return }
    if (pick !== i) put({ split: swapPairs(split, pick, i) })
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
        <label className="check"><input type="checkbox" checked={f.third} onChange={(e) => put({ third: e.target.checked })} />{_t('Match for 3rd place')}</label>
      </div>
      <div className="wz-actions">
        <button type="button" className="primary" onClick={() => mode({ draw: 'random', seed: newSeed() })}><Icon name="shuffle" size={18} />{_t('Draw again')}</button>
        <button type="button" aria-pressed={f.draw === 'order'} onClick={() => mode({ draw: 'order' })}>{_t('Seeded: order of the list, best first')}</button>
      </div>
      {pick !== null && <div className="hint" role="status">{_t('Now tap the pair that swaps places with {0}.', [teamName(teams[pick])])}</div>}
      <div className="wz-groups">
        {split.map((g, gi) => (
          <div key={gi} className="group">
            <div className="group-title">{groups ? `${_t('Group')} ${String.fromCharCode(65 + gi)}` : _t('Order in the bracket')}</div>
            {g.map((i, pos) => teams[i] && (
              <button key={i} type="button" className={`wz-pair ${pick === i ? 'picked' : ''}`} aria-pressed={pick === i} onClick={() => tap(i)}>
                <span className="wz-seed">{pos + 1}</span>{teamName(teams[i])}</button>
            ))}
          </div>
        ))}
      </div>
      {drawn && drawn.rounds.some((r) => r.stage !== 'group') && (
        <details className="wz-more" open={!groups}>
          <summary>{_t('Bracket')}: {drawn.rounds.filter((r) => r.stage !== 'group').map((r) => r.name).join(' → ')}</summary>
          <div className="scroll wz-bracket"><Bracket t={resolve(drawn)} /></div>
        </details>
      )}
    </>
  )
}

/** Hours, courts, match length and rest: used for a new tournament and to plan an existing one again. */
export function PlanFields({ f, set }) {
  return (
    <div className="wz-plan">
      <label>{_t('First match')}<input type="time" value={f.start} onChange={set('start')} /></label>
      <label>{_t('Last match ends by')}<input type="time" value={f.until} onChange={set('until')} /></label>
      <label>{_t('Courts')}<input type="number" inputMode="numeric" min={1} max={30} value={f.courts} onChange={set('courts')} /></label>
      <label>{_t('Minutes per match')}<input type="number" inputMode="numeric" min={10} step={5} value={f.minutes} onChange={set('minutes')} /></label>
      <label>{_t('Rest between matches of a pair (minutes)')}<input type="number" inputMode="numeric" min={0} step={5} value={f.rest} onChange={set('rest')} /></label>
    </div>
  )
}

function Plan({ f, set, t }) {
  return (
    <>
      <PlanFields f={f} set={set} />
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
