import { useState } from 'react'
import { activePlayers, editTournament, maxCourts, roundStarted } from '../lib/padel.js'
import { useBackButton } from '../lib/native.js'
import { PRESETS } from '../lib/scoring.js'
import { useShared } from '../lib/store.js'
import RulesForm from './RulesForm.jsx'
import { useCan, usePremiumVisible } from '../lib/premium.js'
import { useAccount } from '../lib/cloud.js'
import { useBrands } from '../lib/brands.js'
import PlayerPicker from './PlayerPicker.jsx'
import { gapText } from './Social.jsx'
import { accountNamed, profileGaps } from '../lib/social.js'
import { _t } from '../lib/i18n.js'

/** Edit a tournament, before or while it is played. */
export default function TournamentSettings({ t, onSave, onClose }) {
  useBackButton(onClose)
  const started = t.rounds.some(roundStarted)
  const played = new Set(t.rounds.filter(roundStarted).flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]))
  const [f, setF] = useState(() => ({
    name: t.name, format: t.format, courts: t.courts, rounds: t.plannedRounds, scoring: t.scoring,
    rules: t.rules || { ...PRESETS.race6 }, pointsPerMatch: t.pointsPerMatch || 24, compensation: t.compensation || 'none',
    players: t.players.map((p, i) => ({ id: i, old: p, name: p, active: activePlayers(t).includes(p) })),
  }))
  const [err, setErr] = useState('')
  const [sponsor, setSponsor] = useState(() => ({ name: t.sponsor?.name || '', logo: t.sponsor?.logo || '' }))
  const club = useCan('sponsor')
  const me = useAccount()
  const brands = useBrands().filter((b) => b.tournaments && b.status !== 'draft')
  const [brand, setBrand] = useState(t.brand || '')
  const premium = usePremiumVisible()
  const [accounts] = useShared('players', [])
  const pool = accounts.filter((a) => !a.deleted && (t.owner ? a.online : !a.online))
  const account = (name) => accountNamed(pool, name)
  // renamed players keep their profile; only newly added names must be registered
  const missing = t.rated ? f.players.filter((p) => !p.old && p.name.trim() && !account(p.name)).map((p) => p.name.trim()) : []
  const n = f.players.filter((p) => p.active).length
  const top = Math.max(1, maxCourts(n))
  const courts = Math.min(Number(f.courts) || 1, top)
  const setPlayer = (id, patch) => setF({ ...f, players: f.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) })
  const remove = (p) => {
    if (p.old && played.has(p.old)) setPlayer(p.id, { active: false })   // keeps the results
    else setF({ ...f, players: f.players.filter((x) => x.id !== p.id) })
  }
  const save = () => {
    const profiles = Object.fromEntries(f.players.filter((p) => !p.old && account(p.name)).map((p) => [p.name.trim(), account(p.name).id]))
    try {
      // a player added to a rated tournament needs a complete profile, like in Ranked
      const gaps = t.rated && t.owner ? f.players.filter((p) => !p.old && account(p.name)).map((p) => account(p.name))
        .map((p) => ({ p, gaps: p.id === me.user?.uid ? profileGaps(me.profile, true) : profileGaps(p) })).filter((x) => x.gaps.length) : []
      if (gaps.length) throw new Error(_t('These players must complete their profile first: {0}', [gaps.map((x) => `${x.p.name} (${gapText(x.gaps)})`).join('; ')]))
      const next = editTournament(t, { ...f, courts, profiles })
      // sponsor on the big screen (Viborix Club)
      if (club) {
        if (sponsor.logo && !/^https:\/\//.test(sponsor.logo.trim())) throw new Error(_t('The sponsor logo needs an https:// link'))
        if (sponsor.name.trim() || sponsor.logo.trim()) next.sponsor = { name: sponsor.name.trim().slice(0, 40), logo: sponsor.logo.trim().slice(0, 300) }
        else delete next.sponsor
      }
      // city brand on the big screen: chosen by Viborix administrators only
      if (me.admin) { if (brand) next.brand = brand; else delete next.brand }
      onSave(next); onClose()
    } catch (e) { setErr(e.message) }
  }
  return (
    <div className="ovl">
      <div className="modal wide">
        <div className="modal-head"><b>{_t('Tournament settings')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        {started && <div className="hint">{_t('Rounds that already have a score stay as they are. New rules apply to matches that have not started; rounds without scores are planned again if you change players, courts or format.')}</div>}
        <div className="row">
          <label>{_t('Name')}<input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>{_t('Format')}
            <select value={f.format} onChange={(e) => setF({ ...f, format: e.target.value })}>
              <option value="americano">{_t('Americano — rotating partners')}</option>
              <option value="mexicano">{_t('Mexicano — pairs by ranking each round')}</option>
            </select>
          </label>
          <label className="narrow">{_t('Courts')}
            <select value={courts} onChange={(e) => setF({ ...f, courts: Number(e.target.value) })}>
              {Array.from({ length: top }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
            </select>
          </label>
          <label className="narrow">{_t('Rounds')}<input type="number" min={1} max={60} value={f.rounds} onChange={(e) => setF({ ...f, rounds: e.target.value })} /></label>
          <label>{_t('Fewer matches')}
            <select value={f.compensation} onChange={(e) => setF({ ...f, compensation: e.target.value })}>
              <option value="average">{_t('Compensate: own average per missing match')}</option>
              <option value="none">{_t('No compensation')}</option>
            </select>
          </label>
        </div>
        <div className="names-head"><span>{_t('Players (')}{n} {_t('active)')}</span>
          <button className="link" onClick={() => setF({ ...f, players: [...f.players, { id: Math.random(), old: null, name: '', active: true }] })}>{_t('+ Add player')}</button>
        </div>
        <div className="names">
          {f.players.map((p) => (
            <span key={p.id} className={`name-edit ${p.active ? '' : 'left'}`}>
              {t.rated && !p.old
                ? <PlayerPicker value={p.name} label={_t('Player name')} pool={pool.filter((a) => !Object.values(t.profiles).includes(a.id))}
                    taken={f.players.filter((x) => x.id !== p.id).map((x) => x.name)} onChange={(v) => setPlayer(p.id, { name: v })} />
                : <input value={p.name} placeholder={_t('Name')} aria-label={_t('Player name')} onChange={(e) => setPlayer(p.id, { name: e.target.value })} />}
              {p.active ? <button className="link danger" title={_t('Remove')} aria-label={_t('Remove {0}', [p.name])} onClick={() => remove(p)}>✕</button>
                : <button className="link" onClick={() => setPlayer(p.id, { active: true })}>{_t('Return')}</button>}
            </span>
          ))}
        </div>
        {missing.length > 0 && <div className="hint">{_t('No account with this name:')} {missing.join(', ')}</div>}
        <div className="row">
          <label>{_t('Match scoring')}{started ? _t(' (fixed after the first score)') : ''}
            <select value={f.scoring} disabled={started} onChange={(e) => setF({ ...f, scoring: e.target.value })}>
              <option value="games">{_t('Games & sets (scoreboard rules)')}</option>
              <option value="points">{_t('Total points per match (classic Americano)')}</option>
            </select>
          </label>
          {f.scoring === 'points' && <label>{_t('Points per match')}<input type="number" value={f.pointsPerMatch} onChange={(e) => setF({ ...f, pointsPerMatch: e.target.value })} /></label>}
        </div>
        {f.scoring === 'games' && <RulesForm value={f.rules} onChange={(rules) => setF({ ...f, rules })} />}
        {club ? (
          <div className="row">
            <label>{_t('Sponsor name')}<input value={sponsor.name} maxLength={40} onChange={(e) => setSponsor({ ...sponsor, name: e.target.value })} /></label>
            <label>{_t('Sponsor logo (https link)')}<input value={sponsor.logo} onChange={(e) => setSponsor({ ...sponsor, logo: e.target.value })} /></label>
          </div>
        ) : premium && <p className="muted">{_t('Sponsor logo on the big screen:')} <a href="#/premium">{_t('Viborix Club')}</a></p>}
        {me.admin && (
          <label>{_t('City brand on the big screen (Viborix administrators)')}
            <select value={brand} onChange={(e) => setBrand(e.target.value)}>
              <option value="">{_t('None: Viborix')}</option>
              {brands.map((b) => <option key={b.id} value={b.id}>{b.name}{b.status === 'beta' ? _t(' (beta)') : ''}</option>)}
            </select></label>
        )}
        {err && <div className="error">{err}</div>}
        <div className="row"><button className="primary" onClick={save}>{_t('Save settings')}</button><button onClick={onClose}>{_t('Cancel')}</button></div>
      </div>
    </div>
  )
}
