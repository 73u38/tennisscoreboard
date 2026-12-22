import { useMemo, useState } from 'react'
import { go } from '../App.jsx'
import GettingReady from '../components/GettingReady.jsx'
import RulesForm from '../components/RulesForm.jsx'
import { isMine, queueTournament, useAccount } from '../lib/cloud.js'
import { drawPairs, newCup, suggestGroups } from '../lib/cup.js'
import { cupGuide } from '../lib/guide.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'

const SAMPLE = [_t('Andi'), _t('Budi'), _t('Citra'), _t('Dewi'), _t('Eka'), _t('Fajar'), _t('Gita'), _t('Hadi'), _t('Indra'), _t('Joko'), _t('Karin'), _t('Lina'), _t('Maya'), _t('Nina'), _t('Oscar'), _t('Putri'),
  _t('Rina'), _t('Sari'), _t('Tono'), _t('Umar'), _t('Vina'), _t('Wati'), _t('Yogi'), _t('Zaki'), _t('Agus'), _t('Bayu'), _t('Cahya'), _t('Dimas'), _t('Elsa'), _t('Fani'), _t('Galih'), _t('Hana')]
const today = () => new Date().toISOString().slice(0, 10)

/** "Andi & Budi", "Andi / Budi", "Andi, Budi" or "Andi - Budi" on one line = one pair. */
export function parsePairs(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\s*(?:&|\/|,|\+|\s-\s|\t)\s*/).filter(Boolean))
}
const parsePlayers = (text) => text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)

/** Tournament (cup): list and new tournament form. */
export default function Cups() {
  const [list, setList] = useShared('tournaments', [])
  const me = useAccount()
  const [f, setF] = useState({ name: _t('Padel Cup'), entry: 'pairs', text: '', draw: 'order', groups: 'auto', advance: 2, third: true,
    rules: { ...PRESETS.padelSuper }, venue: '', address: '', date: today(), start: '09:00', minutes: 60, courts: 2, online: true })
  const [err, setErr] = useState('')
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const teams = useMemo(() => (f.entry === 'pairs' ? parsePairs(f.text) : drawPairs(parsePlayers(f.text), f.draw === 'random' ? 'random' : 'order', 11)), [f.text, f.entry, f.draw])
  const groups = f.groups === 'auto' ? suggestGroups(teams.length) : Number(f.groups)
  const preview = useMemo(() => {
    try {
      if (teams.length < 2) return null
      const t = newCup({ teams, groups, advance: f.advance, third: f.third, draw: f.entry === 'pairs' ? f.draw : 'order', courts: f.courts, minutes: f.minutes, start: f.start })
      const last = t.rounds.flatMap((r) => r.matches).filter((m) => !m.bye && m.time).map((m) => m.time).sort().at(-1)
      return { t, matches: t.rounds.flatMap((r) => r.matches).filter((m) => !m.bye).length, last }
    } catch (e) { return { error: e.message } }
  }, [teams, groups, f.advance, f.third, f.draw, f.courts, f.minutes, f.start, f.entry])
  const sample = () => {
    const n = f.entry === 'pairs' ? 8 : 16
    setF({ ...f, text: f.entry === 'pairs' ? Array.from({ length: n }, (_, i) => `${SAMPLE[2 * i]} & ${SAMPLE[2 * i + 1]}`).join('\n') : SAMPLE.slice(0, n).join('\n') })
  }
  const create = () => {
    try {
      if (f.entry === 'players' && parsePlayers(f.text).length % 2) throw new Error(_t('An even number of players is needed to make pairs'))
      const t = newCup({ ...f, teams, groups, draw: f.entry === 'pairs' ? f.draw : 'order', seed: Date.now() % 1e9 })
      if (me.user && f.online) t.owner = me.user.uid
      writeLocal(`tournament:${t.id}`, t)
      setList([{ id: t.id, name: t.name, format: 'cup', kind: 'cup', players: t.players.length, createdAt: t.createdAt, owner: t.owner }, ...list])
      queueTournament(t)
      go(`/padel/${t.id}`)
      window.scrollTo(0, 0)   // the next steps are at the top
    } catch (e) { setErr(e.message) }
  }
  const remove = async (id) => {
    if (!(await ask(_t('Delete this tournament?'), { danger: true, ok: _t('Delete') }))) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const cups = list.filter((x) => x.kind === 'cup')
  // the guide's button jumps to the field of the next step
  const jump = (field) => { const el = document.getElementById(field); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }) } }
  const steps = cupGuide({ form: f, pairs: teams.length, loggedIn: !!me.user })
  const guideAction = (s) => ({ details: { label: _t('Fill in'), onClick: () => jump(!f.name.trim() ? 'cup-name' : !f.date ? 'cup-date' : 'cup-venue') },
    pairs: { label: _t('Enter the pairs'), onClick: () => jump('cup-pairs') },
    create: { label: _t('Go to Create tournament'), onClick: () => jump('cup-create') } }[s.key])
  const maxGroups = Math.max(1, Math.floor(teams.length / 2))
  return (
    <div className="cups">
      <section className="mode-hero cup-hero">
        <h1>{_t('Tournament')}</h1>
        <p>{_t('A real tournament: group stage, then knockout — round of 32 / 16, quarter-finals, semi-finals and final — with a schedule (times and courts), venue and a big-screen bracket.')}</p>
      </section>
      <GettingReady id="cup" title={_t('Getting the tournament ready')} guide={steps} action={guideAction} startOpen={!cups.length} />
      <div className="panel">
        <h2>{_t('New tournament')}</h2>
        <div className="row">
          <label>{_t('Name')}<input id="cup-name" value={f.name} onChange={set('name')} /></label>
          <label className="narrow">{_t('Date')}<input id="cup-date" type="date" value={f.date} onChange={set('date')} /></label>
        </div>
        <div className="row">
          <label>{_t('Venue')}<input id="cup-venue" value={f.venue} placeholder={_t('e.g. Viborix Padel Club')} onChange={set('venue')} /></label>
          <label>{_t('Address')}<input value={f.address} placeholder={_t('Street, city (opens in Google Maps)')} onChange={set('address')} /></label>
        </div>
        <div className="row">
          <label>{_t('Entries')}
            <select value={f.entry} onChange={set('entry')}>
              <option value="pairs">{_t('Pairs (fixed teams of two)')}</option>
              <option value="players">{_t('Single players — the app makes the pairs')}</option>
            </select>
          </label>
          <label>{f.entry === 'pairs' ? _t('Seeding') : _t('Pairs')}
            <select value={f.draw} onChange={set('draw')}>
              {f.entry === 'pairs' ? <><option value="order">{_t('Seeded in the order below (best first)')}</option><option value="random">{_t('Random draw')}</option></>
                : <><option value="random">{_t('Random draw')}</option><option value="order">{_t('In the order below (1+2, 3+4 …)')}</option></>}
            </select>
          </label>
        </div>
        <div className="names-head">
          <span>{f.entry === 'pairs' ? _t('Pairs — one per line, e.g. “Andi & Budi”') : _t('Players — one per line')} <span className="muted">({teams.length} {_t('pair')}{teams.length === 1 ? '' : _t('s')})</span></span>
          <button className="link" onClick={sample}>{_t('Sample names')}</button>
        </div>
        <textarea id="cup-pairs" rows={8} value={f.text} placeholder={f.entry === 'pairs' ? _t('Andi & Budi\nCitra & Dewi\n…') : _t('Andi\nBudi\nCitra\n…')} onChange={set('text')} />
        {f.entry === 'players' && teams.length > 0 && <p className="muted">{_t('Pairs:')} {teams.map((p) => p.join(' & ')).join(' · ')}{f.draw === 'random' ? _t(' (drawn again when you create the tournament)') : ''}</p>}
        <div className="row">
          <label>{_t('Group stage')}
            <select value={f.groups} onChange={set('groups')}>
              <option value="auto">{_t('Automatic (')}{suggestGroups(teams.length) || 'no'} {_t('group')}{suggestGroups(teams.length) === 1 ? '' : _t('s')})</option>
              <option value="0">{_t('No groups — knockout only')}</option>
              {Array.from({ length: maxGroups }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g} {_t('group')}{g > 1 ? _t('s') : ''} (~{Math.ceil(teams.length / g)} {_t('pairs each)')}</option>)}
            </select>
          </label>
          {groups > 0 && <label className="narrow">{_t('Through per group')}
            <select value={f.advance} onChange={(e) => setF({ ...f, advance: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>}
          <label className="check"><input type="checkbox" checked={f.third} onChange={set('third')} />{_t('Match for 3rd place')}</label>
        </div>
        <div className="row">
          <label className="narrow">{_t('First match')}<input type="time" value={f.start} onChange={set('start')} /></label>
          <label className="narrow">{_t('Minutes per match')}<input type="number" min={10} step={5} value={f.minutes} onChange={set('minutes')} /></label>
          <label className="narrow">{_t('Courts')}<input type="number" min={1} max={30} value={f.courts} onChange={set('courts')} /></label>
        </div>
        {preview && (preview.error ? <div className="error">{preview.error}</div> : (
          <div className="court-advice">
            <b>{teams.length} {_t('pairs')}</b>{groups > 0 ? _t(' · {0} group{1} · {2} through', [groups, groups > 1 ? _t('s') : '', groups * f.advance]) : _t(' · knockout only')}
            {' → '}{preview.t.rounds.filter((r) => r.stage !== 'group').map((r) => r.name).join(' → ')}
            <div className="muted">{preview.matches} {_t('matches on')} {f.courts} {_t('court')}{f.courts > 1 ? _t('s') : ''}{_t(', about')} {f.start} – {preview.last ? _t('{0} (+{1} min)', [preview.last, f.minutes]) : ''}{_t('. Times and courts can be changed per match later.')}</div>
          </div>
        ))}
        <h3>{_t('Match rules')}</h3>
        <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />
        {me.user && <label className="check"><input type="checkbox" checked={f.online} onChange={set('online')} />
          {_t('Online — everybody can follow the schedule, scores and bracket, also without an account')}</label>}
        {err && <div className="error">{err}</div>}
        <button id="cup-create" className="primary" onClick={create} disabled={teams.length < 2}>{_t('Create tournament')}</button>
      </div>
      <div className="panel">
        <h2>{_t('Tournaments')}</h2>
        {!cups.length && <p className="muted">{_t('None yet.')}</p>}
        {cups.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{t ? _t('{0} pairs', [t.teams.length]) : ''}{t?.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString(locale())}` : ''}{t?.venue ? ` · ${t.venue}` : ''}{t?.finished ? _t(' · 🏁 finished') : ''}{x.owner ? (isMine(x) ? _t(' · online') : _t(' · organised by another player')) : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>{_t('delete')}</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}