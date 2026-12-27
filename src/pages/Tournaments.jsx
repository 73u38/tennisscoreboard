import { useState } from 'react'
import { go } from '../App.jsx'
import RulesForm from '../components/RulesForm.jsx'
import { isHelper, isMine, queueTournament, savePlay, stopHelping, useAccount } from '../lib/cloud.js'
import { defaultRounds, idealCourts, maxCourts, newTournament } from '../lib/padel.js'
import { cachedRatings } from '../lib/rating.js'
import { PRESETS } from '../lib/scoring.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import GuestNote, { replaceGuest } from '../components/GuestNote.jsx'
import PlayInvites from '../components/PlayInvites.jsx'
import { toast } from '../lib/toast.js'
import PlayerPicker from '../components/PlayerPicker.jsx'
import { accountNamed } from '../lib/social.js'
import { _t, locale } from '../lib/i18n.js'

const SAMPLE = [_t('Andi'), _t('Budi'), _t('Citra'), _t('Dewi'), _t('Eka'), _t('Fajar'), _t('Gita'), _t('Hadi'), _t('Indra'), _t('Joko'), _t('Karin'), _t('Lina'), _t('Maya'),
  _t('Nina'), _t('Oscar'), _t('Putri'), _t('Rina'), _t('Sari'), _t('Tono'), _t('Umar'), _t('Vina'), _t('Wati'), _t('Yogi'), _t('Zaki')]

export default function Tournaments() {
  const [list, setList] = useShared('tournaments', [])
  const [accounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const me = useAccount()
  // the players who said yes to an invitation (pages/Join.jsx)
  const [draft, setDraft] = useState(() => readLocal('casual.draft'))
  const first = draft?.names || Array(8).fill('')
  const [f, setF] = useState({ name: draft?.name || _t('Weekly Americano'), format: 'americano', count: first.length, names: first,
    courts: idealCourts(first.length), courtsAuto: true, rounds: '', scoring: 'games', rules: { ...PRESETS.race6, superTo: 10 },
    pointsPerMatch: 24, rated: false, online: true, compensation: 'average' })
  const [paste, setPaste] = useState(null)
  const [err, setErr] = useState('')
  const n = f.count
  const players = f.names.slice(0, n).map((x, i) => x.trim() || _t('Player {0}', [i + 1]))
  // logged in: rated tournaments are played by players with their own online account
  const pool = accounts.filter((a) => !a.deleted && a.online)
  const account = (name) => accountNamed(pool, name)
  const missing = f.rated ? [...new Set(f.names.slice(0, n).map((x) => x.trim()).filter((x) => x && !account(x)))] : []
  const ratings = cachedRatings(accounts, history)
  const ideal = idealCourts(n)
  const courts = Math.max(1, Math.min(Number(f.courts) || 1, maxCourts(n) || 1))
  const setCount = (v) => {
    const c = Math.max(0, Math.min(64, Math.round(Number(v) || 0)))
    const names = [...f.names]
    while (names.length < c) names.push('')
    setF({ ...f, count: c, names, courts: f.courtsAuto ? Math.max(1, idealCourts(c)) : f.courts })
  }
  const applyPaste = () => {
    const list2 = paste.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)
    if (list2.length) setF({ ...f, count: list2.length, names: list2, courts: f.courtsAuto ? Math.max(1, idealCourts(list2.length)) : f.courts })
    setPaste(null)
  }
  const create = async () => {
    try {
      if (f.rated && f.names.slice(0, n).some((x) => !x.trim())) throw new Error(_t('A rated tournament needs the name of every player'))
      if (missing.length) throw new Error(_t('Register first: {0}', [missing.join(', ')]))
      const entry = f.rated ? players.map((x) => account(x).name) : players
      const t = newTournament({ ...f, players: entry, courts, rounds: f.rounds || null,
        profiles: f.rated ? Object.fromEntries(entry.map((x) => [x, account(x).id])) : null })
      if (!me.user && !(await replaceGuest('casual'))) return
      if (me.user && (f.rated || f.online)) t.owner = me.user.uid
      writeLocal(`tournament:${t.id}`, t)
      setList((all) => [{ id: t.id, name: t.name, format: t.format, kind: 'casual', players: t.players.length, createdAt: t.createdAt, owner: t.owner, ...(me.user ? {} : { guest: true }) }, ...all])
      queueTournament(t)
      if (draft) removeLocal('casual.draft')
      // the players see the matches behind the link of the invitation
      if (draft && t.owner) savePlay(draft.play, { tournament: t.id, open: false }).catch((e) => toast(_t('The invitation does not link to the matches yet: {0}', [e.message])))
      go(`/padel/${t.id}`)
    } catch (e) { setErr(e.message) }
  }
  const remove = async (id) => {
    if (!(await ask(_t('Delete this tournament?'), { danger: true, ok: _t('Delete') }))) return
    const t = readLocal(`tournament:${id}`)
    if (t && isHelper(t)) stopHelping(id)   // somebody else's tournament: it only leaves this device
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  return (
    <div className="tournaments">
      {!draft && <PlayInvites />}
      <div className="panel">
        <h2>{_t('New casual tournament')}</h2>
        <p className="muted">{_t('Americano / Mexicano for any number of players: rotating partners, fair sit-outs, live leaderboard. Casual play does not change ratings — use')} <a href="#/ranked">{_t('Ranked play')}</a> {_t('for that.')}</p>
        <GuestNote />
        {draft && <div className="hint">{_t('{0} players from the invitation “{1}”.', [draft.names.length, draft.name])}{' '}
          <button className="link" onClick={() => { removeLocal('casual.draft'); setDraft(null); setF({ ...f, names: Array(8).fill(''), count: 8, courts: idealCourts(8), courtsAuto: true }) }}>{_t('Start with an empty list')}</button></div>}
        <div className="row">
          <label>{_t('Name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>{_t('Format')}
            <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
              <option value="americano">{_t('Americano — rotating partners')}</option>
              <option value="mexicano">{_t('Mexicano — pairs by ranking each round')}</option>
            </select>
          </label>
          <label>{_t('Number of players')}<input type="number" min={4} max={64} value={n || ''} onChange={(e) => setCount(e.target.value)} /></label>
        </div>
        {n >= 4 ? (
          <div className="court-advice">
            <b>{_t('Book')} {ideal} {_t('court')}{ideal > 1 ? _t('s') : ''}</b> {_t('for')} {n} {_t('players —')} {ideal * 4} {_t('play each round')}
            {n - ideal * 4 > 0 ? _t(', {0} rest and rotate in', [n - ideal * 4]) : _t(', nobody rests')}.
            {maxCourts(n) > ideal && <span className="muted"> {_t('With')} {maxCourts(n)} {_t('courts everyone plays every round')}
              {n - maxCourts(n) * 4 > 0 ? _t(' ({0} rest)', [n - maxCourts(n) * 4]) : ''}.</span>}
          </div>
        ) : <div className="error">{_t('At least 4 players are needed (one court).')}</div>}
        <div className="row">
          <label>{_t('Courts')}
            <select value={courts} onChange={(e) => setF({ ...f, courts: Number(e.target.value), courtsAuto: false })}>
              {Array.from({ length: Math.max(1, maxCourts(n)) }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>{c} {_t('court')}{c > 1 ? _t('s') : ''}{c === ideal ? _t(' (ideal)') : ''} — {Math.max(0, n - c * 4)} {_t('rest per round')}</option>
              ))}
            </select>
          </label>
          <label>{_t('Rounds')}<input type="number" min={1} placeholder={n >= 4 ? _t('auto: {0}', [defaultRounds(n, courts, f.format, f.scoring)]) : 'auto'}
                              value={f.rounds} onChange={(e) => setF({ ...f, rounds: e.target.value })} /></label>
          <label>{_t('Fewer matches')}
            <select value={f.compensation} onChange={(e) => setF({ ...f, compensation: e.target.value })}>
              <option value="average">{_t('Compensate: own average per missing match')}</option>
              <option value="none">{_t('No compensation')}</option>
            </select>
          </label>
        </div>
        {me.user && <label className="check"><input type="checkbox" checked={f.rated || f.online} disabled={f.rated} onChange={(e) => setF({ ...f, online: e.target.checked })} />
          {_t('Online — everybody can watch names and scores in the app, also without an account')}{f.rated ? _t(' (rated tournaments are always online)') : ''}</label>}
        <div className="names-head">
          <span>{_t('Player names')} <span className="muted">{f.rated ? _t('(choose registered players)') : _t('(empty = “Player 1”, “Player 2”, …)')}</span></span>
          <span>
            <button className="link" onClick={() => setF({ ...f, names: f.names.map((x, i) => x || SAMPLE[i] || '') })}>{_t('Sample names')}</button>
            <button className="link" onClick={() => setPaste(f.names.slice(0, n).filter(Boolean).join('\n'))}>{_t('Paste a list')}</button>
          </span>
        </div>
        {paste !== null && (
          <div className="paste">
            <textarea rows={6} value={paste} autoFocus placeholder={_t('One name per line (or separated by commas)')} onChange={(e) => setPaste(e.target.value)} />
            <div className="row"><button className="primary small" onClick={applyPaste}>{_t('Use these names')}</button><button className="small" onClick={() => setPaste(null)}>{_t('Cancel')}</button></div>
          </div>
        )}
        <div className="names">
          {Array.from({ length: n }, (_, i) => {
            const set = (v) => { const names = [...f.names]; names[i] = v; setF({ ...f, names }) }
            return f.rated
              ? <PlayerPicker key={i} value={f.names[i] || ''} label={_t('Player {0}', [i + 1])} placeholder={_t('Player {0}: search a registered player', [i + 1])}
                  pool={pool} ratings={ratings} taken={f.names.slice(0, n).filter((_, j) => j !== i)} onChange={set} />
              : <input key={i} value={f.names[i] || ''} placeholder={_t('Player {0}', [i + 1])} onChange={(e) => set(e.target.value)} />
          })}
        </div>
        {missing.length > 0 && <div className="hint">{_t('No account with this name:')} {missing.join(', ')}{_t('. Ask them to create an account in Viborix (Log in → Create account), then press Sync now on your account page.')}</div>}
        <div className="row">
          <label>{_t('Match scoring')}
            <select value={f.scoring} onChange={(e) => setF({ ...f, scoring: e.target.value })}>
              <option value="games">{_t('Games & sets (scoreboard rules)')}</option>
              <option value="points">{_t('Total points per match (classic Americano)')}</option>
            </select>
          </label>
          {f.scoring === 'points' && <label>{_t('Points per match')}<input type="number" value={f.pointsPerMatch} onChange={(e) => setF({ ...f, pointsPerMatch: e.target.value })} /></label>}
        </div>
        {f.scoring === 'games' && <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />}
        {err && <div className="error">{err}</div>}
        <button className="primary" onClick={create}>{_t('Create tournament')}</button>
      </div>
      <div className="panel">
        <h2>{_t('Casual tournaments')}</h2>
        {!list.some((t) => !t.kind || t.kind === 'casual') && <p className="muted">{_t('None yet.')}</p>}
        {list.filter((t) => !t.kind || t.kind === 'casual').map((t) => {
          const full = readLocal(`tournament:${t.id}`)
          return (
            <div key={t.id} className="t-item">
              <a href={`#/padel/${t.id}`}><b>{t.name}</b></a>
              <span className="muted">{t.format} · {t.players} {_t('players ·')} {full ? _t('{0} rounds', [full.rounds.length]) : ''}{full?.finished ? _t(' · 🏁 finished') : ''} · {new Date(t.createdAt).toLocaleDateString(locale())}{t.owner ? (isMine(t) ? _t(' · online') : _t(' · organised by another player')) : ''}</span>
              {isMine(t) && <button className="link danger" onClick={() => remove(t.id)}>{_t('delete')}</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
