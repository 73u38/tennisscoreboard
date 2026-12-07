import { useMemo, useState } from 'react'
import { go } from '../App.jsx'
import RulesForm from '../components/RulesForm.jsx'
import { isMine, queueTournament, useAccount } from '../lib/cloud.js'
import { drawPairs, newCup, suggestGroups } from '../lib/cup.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'

const SAMPLE = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eka', 'Fajar', 'Gita', 'Hadi', 'Indra', 'Joko', 'Karin', 'Lina', 'Maya', 'Nina', 'Oscar', 'Putri',
  'Rina', 'Sari', 'Tono', 'Umar', 'Vina', 'Wati', 'Yogi', 'Zaki', 'Agus', 'Bayu', 'Cahya', 'Dimas', 'Elsa', 'Fani', 'Galih', 'Hana']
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
  const [f, setF] = useState({ name: 'Padel Cup', entry: 'pairs', text: '', draw: 'order', groups: 'auto', advance: 2, third: true,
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
      if (f.entry === 'players' && parsePlayers(f.text).length % 2) throw new Error('An even number of players is needed to make pairs')
      const t = newCup({ ...f, teams, groups, draw: f.entry === 'pairs' ? f.draw : 'order', seed: Date.now() % 1e9 })
      if (me.user && f.online) t.owner = me.user.uid
      writeLocal(`tournament:${t.id}`, t)
      setList([{ id: t.id, name: t.name, format: 'cup', kind: 'cup', players: t.players.length, createdAt: t.createdAt, owner: t.owner }, ...list])
      queueTournament(t)
      go(`/padel/${t.id}`)
    } catch (e) { setErr(e.message) }
  }
  const remove = async (id) => {
    if (!(await ask('Delete this tournament?', { danger: true, ok: 'Delete' }))) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const cups = list.filter((x) => x.kind === 'cup')
  const maxGroups = Math.max(1, Math.floor(teams.length / 2))
  return (
    <div className="cups">
      <section className="mode-hero cup-hero">
        <h1>Tournament</h1>
        <p>A real tournament: group stage, then knockout — round of 32 / 16, quarter-finals, semi-finals and final — with a
          schedule (times and courts), venue and a big-screen bracket.</p>
      </section>
      <div className="panel">
        <h2>New tournament</h2>
        <div className="row">
          <label>Name<input value={f.name} onChange={set('name')} /></label>
          <label className="narrow">Date<input type="date" value={f.date} onChange={set('date')} /></label>
        </div>
        <div className="row">
          <label>Venue<input value={f.venue} placeholder="e.g. Viborix Padel Club" onChange={set('venue')} /></label>
          <label>Address<input value={f.address} placeholder="Street, city (opens in Google Maps)" onChange={set('address')} /></label>
        </div>
        <div className="row">
          <label>Entries
            <select value={f.entry} onChange={set('entry')}>
              <option value="pairs">Pairs (fixed teams of two)</option>
              <option value="players">Single players — the app makes the pairs</option>
            </select>
          </label>
          <label>{f.entry === 'pairs' ? 'Seeding' : 'Pairs'}
            <select value={f.draw} onChange={set('draw')}>
              {f.entry === 'pairs' ? <><option value="order">Seeded in the order below (best first)</option><option value="random">Random draw</option></>
                : <><option value="random">Random draw</option><option value="order">In the order below (1+2, 3+4 …)</option></>}
            </select>
          </label>
        </div>
        <div className="names-head">
          <span>{f.entry === 'pairs' ? 'Pairs — one per line, e.g. “Andi & Budi”' : 'Players — one per line'} <span className="muted">({teams.length} pair{teams.length === 1 ? '' : 's'})</span></span>
          <button className="link" onClick={sample}>Sample names</button>
        </div>
        <textarea rows={8} value={f.text} placeholder={f.entry === 'pairs' ? 'Andi & Budi\nCitra & Dewi\n…' : 'Andi\nBudi\nCitra\n…'} onChange={set('text')} />
        {f.entry === 'players' && teams.length > 0 && <p className="muted">Pairs: {teams.map((p) => p.join(' & ')).join(' · ')}{f.draw === 'random' ? ' (drawn again when you create the tournament)' : ''}</p>}
        <div className="row">
          <label>Group stage
            <select value={f.groups} onChange={set('groups')}>
              <option value="auto">Automatic ({suggestGroups(teams.length) || 'no'} group{suggestGroups(teams.length) === 1 ? '' : 's'})</option>
              <option value="0">No groups — knockout only</option>
              {Array.from({ length: maxGroups }, (_, i) => i + 1).map((g) => <option key={g} value={g}>{g} group{g > 1 ? 's' : ''} (~{Math.ceil(teams.length / g)} pairs each)</option>)}
            </select>
          </label>
          {groups > 0 && <label className="narrow">Through per group
            <select value={f.advance} onChange={(e) => setF({ ...f, advance: Number(e.target.value) })}>
              {[1, 2, 3, 4].map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>}
          <label className="check"><input type="checkbox" checked={f.third} onChange={set('third')} />Match for 3rd place</label>
        </div>
        <div className="row">
          <label className="narrow">First match<input type="time" value={f.start} onChange={set('start')} /></label>
          <label className="narrow">Minutes per match<input type="number" min={10} step={5} value={f.minutes} onChange={set('minutes')} /></label>
          <label className="narrow">Courts<input type="number" min={1} max={30} value={f.courts} onChange={set('courts')} /></label>
        </div>
        {preview && (preview.error ? <div className="error">{preview.error}</div> : (
          <div className="court-advice">
            <b>{teams.length} pairs</b>{groups > 0 ? ` · ${groups} group${groups > 1 ? 's' : ''} · ${groups * f.advance} through` : ' · knockout only'}
            {' → '}{preview.t.rounds.filter((r) => r.stage !== 'group').map((r) => r.name).join(' → ')}
            <div className="muted">{preview.matches} matches on {f.courts} court{f.courts > 1 ? 's' : ''}, about {f.start} – {preview.last ? `${preview.last} (+${f.minutes} min)` : ''}. Times and courts can be changed per match later.</div>
          </div>
        ))}
        <h3>Match rules</h3>
        <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />
        {me.user && <label className="check"><input type="checkbox" checked={f.online} onChange={set('online')} />
          Online — everybody can follow the schedule, scores and bracket, also without an account</label>}
        {err && <div className="error">{err}</div>}
        <button className="primary" onClick={create} disabled={teams.length < 2}>Create tournament</button>
      </div>
      <div className="panel">
        <h2>Tournaments</h2>
        {!cups.length && <p className="muted">None yet.</p>}
        {cups.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{t ? `${t.teams.length} pairs` : ''}{t?.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString()}` : ''}{t?.venue ? ` · ${t.venue}` : ''}{t?.finished ? ' · 🏁 finished' : ''}{x.owner ? (isMine(x) ? ' · online' : ' · organised by another player') : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>delete</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}