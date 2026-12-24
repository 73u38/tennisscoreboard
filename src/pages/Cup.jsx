import { useState } from 'react'
import GuestNote from '../components/GuestNote.jsx'
import { Bracket, CategoryChips, CourtBoard, GroupTables, PerCategory, PlanStats } from '../components/CupParts.jsx'
import { PlanFields } from '../components/CupWizard.jsx'
import StageRules, { RulesPerRound } from '../components/StageRules.jsx'
import GettingReady from '../components/GettingReady.jsx'
import Icon from '../components/Icon.jsx'
import Organisers from '../components/Organisers.jsx'
import ScreenRemote from '../components/ScreenRemote.jsx'
import ShareLink from '../components/ShareLink.jsx'
import { flush, isMine, isOwner, queueTournament, removeOrganiser, tournamentLink, useAccount } from '../lib/cloud.js'
import { catOf, catsOf, cupChecks, editCup, findTeams, matchLabel, nowAndNext, phasesOf, playable, podium, replaceable, replacePair, resolve, rulesOf, schedule, setCupRules, setMatchPlan, sourceLabel, teamName, timeline } from '../lib/cup.js'
import { recordTournament } from '../lib/rating.js'
import { accountNamed } from '../lib/social.js'
import PlayerPicker from '../components/PlayerPicker.jsx'
import { cupGuide } from '../lib/guide.js'
import { isNative } from '../lib/native.js'
import { finishTournament, reopenTournament } from '../lib/padel.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'
import { useFollow } from './Display.jsx'
import { LiveScorer, SetInputs, resultText, rulesSummary } from './Tournament.jsx'
import { ask } from '../lib/dialog.js'
import { Tabs } from '../components/ui.jsx'
import { _t, locale } from '../lib/i18n.js'

export const mapsLink = (q) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
export const dateText = (d) => (d ? new Date(`${d}T00:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '')

/** Venue, address (Google Maps) and date. */
export function VenueLine({ t }) {
  if (!t.venue && !t.address && !t.date) return null
  return (
    <div className="venue">
      {t.date && <span>📅 {dateText(t.date)}</span>}
      {(t.venue || t.address) && <span>📍 {t.venue}{t.venue && t.address ? ', ' : ''}{t.address && <a href={mapsLink(`${t.venue} ${t.address}`)} target="_blank" rel="noreferrer">{t.address}</a>}</span>}
    </div>
  )
}

function Pair({ t, m, p }) {
  const players = p === 0 ? m.a : m.b
  const win = m.score && m.result === p
  return <div className={`team ${win ? 'win' : ''} ${players ? '' : 'tbd'}`}>{players ? teamName(players) : sourceLabel(t, m.src?.[p])}</div>
}

const hasStage = (t, group) => (ci) => t.rounds.some((r) => catOf(r) === ci && (r.stage === 'group') === group)

/** Champions so far, per category. */
function Medals({ t, cat = null }) {
  return catsOf(t).map((c, i) => {
    const top = cat === null || cat === i ? podium(t, i) : []
    return top.length > 0 && <div key={i} className="podium-line">{c.name && <b>{c.name}</b>}
      {top.map((x) => <span key={`${x.rank}${x.team}`} className={`medal r${x.rank}`}>{['🥇', '🥈', '🥉'][x.rank - 1]} {x.name}</span>)}</div>
  })
}

export default function Cup({ id }) {
  const [t, saveT] = useShared(`tournament:${id}`, null)
  // registered pairs: the results also go to the match list the ratings are calculated from
  const setT = (next) => {
    saveT(next)
    queueTournament(next)
    if (next.rated) writeLocal('matches', recordTournament(readLocal('matches', []), next))
  }
  const me = useAccount()
  useFollow(id, t)
  const [tab, setTab] = useState('schedule')
  const [live, setLive] = useState(null)
  const [info, setInfo] = useState(false)
  const [plan, setPlan] = useState(false)
  const [rules, setRules] = useState(false)
  const [swap, setSwap] = useState(false)
  const [team2, setTeam2] = useState(false)
  const asking = useShared('cloud.joins', [])[0].filter((x) => x.tournament === id).length   // people waiting for approval
  const [link, setLink] = useState(null)
  const [err, setErr] = useState('')
  const [onlyOpen, setOnlyOpen] = useState(false)
  const [remote, setRemote] = useState(false)
  const [asPlayer, setAsPlayer] = useState(false)
  const [cat, setCat] = useState(null)
  if (!t) return <div className="panel">{_t('Tournament not found on this device.')} <a href="#/cup">{_t('Back')}</a></div>
  const rt = resolve(t)
  const mine = isMine(t)
  const edit = mine && !t.finished
  const hasGroups = t.groups.length > 0
  const hasKo = t.rounds.some((r) => r.stage !== 'group')
  const tl = timeline(t)
  const done = tl.filter((x) => x.m.score).length
  const save = (fn) => { try { setT(fn()); setErr('') } catch (e) { setErr(e.message) } }
  const openLink = async () => {
    if (mine) {
      if (!me.user) { setErr(_t('Log in to share a link')); return }
      if (!t.owner) {
        if (!(await ask(_t('Put this tournament online? Everybody can see the names, schedule and scores.')))) return
        setT({ ...t, owner: me.user.uid })
        writeLocal('tournaments', readLocal('tournaments', []).map((x) => (x.id === t.id ? { ...x, owner: me.user.uid } : x)))
      }
      await flush()
    }
    setLink({ title: t.name, url: tournamentLink(t.id) })
  }
  const finish = async () => {
    const open = tl.filter((x) => !x.m.score).length
    if (await ask(_t('Finish “{0}”? Scores, schedule and settings are locked afterwards.{1}', [t.name, open ? `\n${open} match(es) without a score stay without a score.` : '']), { ok: _t('Finish') })) save(() => finishTournament(t))
  }
  const openScore = (ri, ci) => { if (edit && playable(rt.rounds[ri].matches[ci])) setLive([ri, ci]) }
  const bigScreen = <a className="btn" href={`#/padel/${t.id}/display`} {...(isNative ? {} : { target: '_blank', rel: 'noreferrer' })}>{_t('📺 Big screen')}</a>
  // players and guests only get the schedule and results; the tools below are for the organisers
  if (!mine || asPlayer) {
    return (
      <>
        {asPlayer && <div className="hint player-preview"><span>{_t('This is what players and guests see.')}</span> <button className="link" onClick={() => setAsPlayer(false)}>{_t('Back to organiser view')}</button></div>}
        {err && <div className="error">{err}</div>}
        <CupView t={t}>{!asPlayer && <>{bigScreen}<button onClick={openLink}>{_t('🔗 Share link')}</button></>}</CupView>
        {link && <ShareLink {...link} onClose={() => setLink(null)} />}
      </>
    )
  }
  const checks = edit ? cupChecks(t) : []
  const steps = cupGuide({ t, loggedIn: !!me.user })
  const guideAction = (s) => ({ details: { label: _t('✏️ Venue & date'), onClick: () => setInfo(true) },
    schedule: { label: _t('🕘 Schedule'), onClick: () => setPlan(true) },
    online: me.user ? { label: _t('🔗 Share link'), onClick: openLink } : { label: _t('Log in'), href: '#/account' },
    play: { label: _t('Open the schedule'), onClick: () => { setTab('schedule'); setTimeout(() => document.querySelector('.schedule')?.scrollIntoView({ block: 'start' })) } } }[s.key])
  const rows = tl.filter(({ m }) => (!onlyOpen || !m.score) && (cat === null || catOf(m) === cat))
  return (
    <div className="tournament cup">
      <div className="t-head">
        <div>
          <h1>{t.name}</h1>
          <div className="muted">{t.teams.length} {_t('pairs')}{t.cats ? ` · ${t.cats.map((c) => c.name).join(', ')}` : hasGroups ? _t(' · {0} group{1}, {2} through', [t.groups.length, t.groups.length > 1 ? _t('s') : '', t.advance]) : _t(' · knockout')} · {rulesSummary(t)}</div>
          <VenueLine t={t} />
        </div>
        <div className="row">
          {bigScreen}
          <button onClick={() => setRemote(true)}>{_t('🎮 Remote screen')}</button>
          <button onClick={() => setAsPlayer(true)}><Icon name="eye" size={18} />{_t('Player view')}</button>
          {edit && <button onClick={() => setInfo(!info)}>{_t('✏️ Venue & date')}</button>}
          {edit && <button onClick={() => setPlan(!plan)}>{_t('🕘 Schedule')}</button>}
          {edit && <button aria-expanded={rules} onClick={() => setRules(!rules)}>{_t('Match rules')}</button>}
          {edit && t.profiles && <button aria-expanded={swap} onClick={() => setSwap(!swap)}>{_t('Replace a pair')}</button>}
          {edit && <button onClick={finish}>{_t('🏁 Finish tournament')}</button>}
          {isOwner(t) && t.owner && <button onClick={() => setTeam2(true)}>{_t('👥 Organisers')}{asking > 0 && <span className="count-badge" aria-label={_t('{0} waiting for approval', [asking])}>{asking}</span>}</button>}
          <button onClick={openLink}>{_t('🔗 Share link')}</button>
        </div>
      </div>
      {t.finished && <GuestNote id={t.id} />}
      {t.finished && <div className="hint finished">{_t('🏁 Finished on')} {new Date(t.finished).toLocaleString(locale())} {_t('— scores are locked.')}
        {isOwner(t) && <> <button className="link" onClick={async () => (await ask(_t('Open the tournament again?'), { ok: _t('Open again') })) && save(() => reopenTournament(t))}>{_t('Open again')}</button></>}</div>}
      {!isOwner(t) && <div className="hint">{_t('You are co-organiser of this tournament.')} <button className="link danger"
        onClick={async () => (await ask(_t('Stop organising this tournament?'), { danger: true, ok: _t('Stop') })) && removeOrganiser(t.id, me.user.uid).catch((e) => setErr(e.message))}>{_t('Stop organising')}</button></div>}
      {err && <div className="error">{err}</div>}
      <Medals t={t} />
      {edit && !steps.ready && <GettingReady id="cup" title={_t('Getting the tournament ready')} guide={steps} action={guideAction} />}
      {info && edit && <InfoForm t={t} onSave={(c) => { save(() => editCup(t, c)); setInfo(false) }} onClose={() => setInfo(false)} />}
      {rules && edit ? <RulesPanel t={t} onSave={(x) => { save(() => setCupRules(t, x)); setRules(false) }} onClose={() => setRules(false)} /> : <RulesPerRound t={t} />}
      {swap && edit && <ReplacePair t={t} onSave={(ti, pair) => { save(() => replacePair(t, ti, pair)); setSwap(false) }} onClose={() => setSwap(false)} />}
      {plan && edit && <PlanForm t={t} onSave={(o) => { save(() => schedule(t, o)); setPlan(false) }} onClose={() => setPlan(false)} />}
      <div className="progress-line"><span style={{ width: `${tl.length ? (done / tl.length) * 100 : 0}%` }} /><b>{done} / {tl.length} {_t('matches played')}</b></div>
      {checks.length > 0 && <div className="hint warn"><b>{_t('Check the schedule')}</b><ul>{checks.slice(0, 6).map((c) => <li key={c}>{c}</li>)}</ul>{checks.length > 6 && _t('and {0} more', [checks.length - 6])}</div>}
      <Tabs label={_t('Tournament')} value={tab} onChange={setTab} items={[['schedule', _t('Schedule')], ['courts', _t('Courts')], hasGroups && ['groups', _t('Groups')], hasKo && ['bracket', _t('Bracket')]]} />
      <CategoryChips t={t} value={cat} onChange={setCat} />
      {tab === 'schedule' && (
        <>
          <label className="check"><input type="checkbox" checked={onlyOpen} onChange={(e) => setOnlyOpen(e.target.checked)} />{_t('Only matches without a score')}</label>
          <div className="schedule">
            {rows.map(({ m, ri, ci, round }, i) => {
              const ok = playable(m)
              const isLive = m.live && m.live.winner === null
              const newDay = (m.day || '') !== (rows[i - 1]?.m.day || '') && m.day
              return (
                <div key={m.id} className="sched-wrap">
                  {newDay && <div className="sched-day">{dateText(m.day)}</div>}
                  <div className={`sched-row ${m.score ? 'done' : ''} ${isLive ? 'is-live' : ''}`}>
                    <div className="sched-when">
                      {edit ? (
                        <>
                          <input type="time" value={m.time || ''} aria-label={_t('Time')} onChange={(e) => save(() => setMatchPlan(t, ri, ci, { time: e.target.value }))} />
                          <input className="court-no" inputMode="numeric" value={m.court ?? ''} aria-label={_t('Court')} placeholder={_t('Court')} onChange={(e) => save(() => setMatchPlan(t, ri, ci, { court: e.target.value }))} />
                        </>
                      ) : <><b>{m.time || '–'}</b><span>{m.court ? _t('Court {0}', [m.court]) : ''}</span></>}
                    </div>
                    <div className="sched-what">
                      <small>{matchLabel(t, m)} · {round.name}{isLive && <span className="live">{_t('LIVE')}</span>}</small>
                      <Pair t={t} m={m} p={0} />
                      <Pair t={t} m={m} p={1} />
                    </div>
                    <div className="sched-score">
                      {edit && ok ? (
                        <>
                          <SetInputs key={`${m.id}:${rulesOf(t, m).bestOf}:${m.live ? m.live.pointsPlayed : 'manual'}`} t={t} r={ri} c={ci} onSave={setT} />
                          <button className="primary small" onClick={() => setLive([ri, ci])}>{m.live ? _t('Continue live') : _t('Score live')}</button>
                          {m.result === 'draw' && m.stage && <div className="error">{_t('A knockout match needs a winner')}</div>}
                        </>
                      ) : <b>{resultText(m) || (ok ? '' : _t('waiting for pairs'))}</b>}
                    </div>
                  </div>
                </div>
              )
            })}
            {!rows.length && <p className="muted">{_t('Every match has a score.')}</p>}
          </div>
        </>
      )}
      {tab === 'courts' && (
        <>
          {edit && !checks.length && <p className="muted">{_t('No overlaps found. Tap a match to score it; change times in the Schedule tab.')}</p>}
          <CourtBoard t={rt} onOpen={edit ? openScore : undefined} cat={cat} />
        </>
      )}
      {tab === 'groups' && <PerCategory t={t} value={cat} has={hasStage(t, true)}>{(ci) => <GroupTables t={rt} cat={ci} />}</PerCategory>}
      {tab === 'bracket' && <PerCategory t={t} value={cat} has={hasStage(t, false)}>{(ci) => <div className="scroll"><Bracket t={rt} cat={ci} onOpen={edit ? openScore : undefined} /></div>}</PerCategory>}
      {live && edit && <LiveScorer t={rt} r={live[0]} c={live[1]} title={matchLabel(t, rt.rounds[live[0]].matches[live[1]])} onSave={setT} onClose={() => setLive(null)} />}
      {team2 && <Organisers t={t} onClose={() => setTeam2(false)} />}
      {remote && <ScreenRemote t={t} onClose={() => setRemote(false)} />}
      {link && <ShareLink {...link} onClose={() => setLink(null)} />}
    </div>
  )
}

/** Somebody of a registered pair cannot come: another pair of accounts takes the place, until its first score. */
function ReplacePair({ t, onSave, onClose }) {
  const [accounts] = useShared('players', [])
  const free = t.teams.map((x, i) => ({ ...x, i })).filter((x) => replaceable(t, x.i))
  const [ti, setTi] = useState(free[0]?.i ?? -1)
  const [names, setNames] = useState(free[0]?.players || ['', ''])
  const pool = accounts.filter((a) => !a.deleted && a.online)
  const pair = names.map((x) => accountNamed(pool, x))
  if (!free.length) return <div className="panel"><p>{_t('Every pair has already played.')}</p><button onClick={onClose}>{_t('Close')}</button></div>
  return (
    <div className="panel">
      <h2>{_t('Replace a pair')}</h2>
      <p className="muted">{_t('Only pairs without a score. Change one player or both; the schedule stays the same.')}</p>
      <label>{_t('Pair')}<select value={ti} onChange={(e) => { const i = Number(e.target.value); setTi(i); setNames(t.teams[i].players) }}>
        {free.map((x) => <option key={x.i} value={x.i}>{[catsOf(t)[catOf(x)]?.name, x.name].filter(Boolean).join(' · ')}</option>)}</select></label>
      {[0, 1].map((i) => <div key={i} className="field">{_t('Player {0}', [i + 1])}
        <PlayerPicker value={names[i]} label={_t('Player {0}', [i + 1])} pool={pool} taken={[names[1 - i]]} onChange={(v) => setNames(names.map((x, j) => (j === i ? v : x)))} /></div>)}
      <div className="row"><button className="primary" disabled={!pair[0] || !pair[1]} onClick={() => onSave(ti, pair)}>{_t('Save')}</button><button onClick={onClose}>{_t('Cancel')}</button></div>
    </div>
  )
}

function InfoForm({ t, onSave, onClose }) {
  const [f, setF] = useState({ name: t.name, venue: t.venue || '', address: t.address || '', date: t.date || '' })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="panel">
      <div className="row">
        <label>{_t('Name')}<input value={f.name} onChange={set('name')} /></label>
        <label className="narrow">{_t('Date')}<input type="date" value={f.date} onChange={set('date')} /></label>
      </div>
      <div className="row">
        <label>{_t('Venue')}<input value={f.venue} onChange={set('venue')} /></label>
        <label>{_t('Address')}<input value={f.address} onChange={set('address')} /></label>
      </div>
      <div className="row"><button className="primary" onClick={() => onSave(f)}>{_t('Save')}</button><button onClick={onClose}>{_t('Cancel')}</button></div>
    </div>
  )
}

function RulesPanel({ t, onSave, onClose }) {
  const [f, setF] = useState({ rules: t.rules, stageRules: t.stageRules || {} })
  const change = ({ rules, stageRules }) => setF({ rules, stageRules })
  return (
    <div className="panel">
      <h2>{_t('Match rules')}</h2>
      <p className="muted">{_t('New rules apply to matches that have not started. If matches become longer or shorter, plan the times again under Schedule.')}</p>
      <StageRules value={f} onChange={change} phases={phasesOf(t)} />
      <div className="row"><button className="primary" onClick={() => onSave(f)}>{_t('Save')}</button><button onClick={onClose}>{_t('Cancel')}</button></div>
    </div>
  )
}

function PlanForm({ t, onSave, onClose }) {
  const [f, setF] = useState({ date: t.date || '', start: t.start || '09:00', until: t.until || '', minutes: t.minutes || 60, stageRules: t.stageRules, stageMinutes: t.stageMinutes || {}, courts: t.courts || 2, rest: t.rest || 0, all: false })
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  let next = null
  let error = ''
  try { next = schedule(t, f) } catch (e) { error = e.message }
  return (
    <div className="panel">
      <h2>{_t('Make the schedule')}</h2>
      <p className="muted">{_t('Plan all times again: every pair gets its rest, each knockout round comes after the previous one. Times typed by hand stay unless you tick the box.')}</p>
      <div className="row"><label className="narrow">{_t('Day')}<input type="date" value={f.date} onChange={set('date')} /></label></div>
      <PlanFields f={f} set={set} phases={phasesOf(t)} />
      <label className="check"><input type="checkbox" checked={f.all} onChange={set('all')} />{_t('Also change the matches whose time I typed by hand')}</label>
      {error ? <div className="error">{error}</div> : <PlanStats t={next} />}
      <div className="row"><button className="primary" disabled={!next} onClick={() => onSave(f)}>{_t('Plan times')}</button><button onClick={onClose}>{_t('Cancel')}</button></div>
    </div>
  )
}

/** A match being played or coming up, for players and guests. */
function MatchCard({ t, m, live }) {
  return (
    <div className={`now-card ${live ? 'is-live' : ''}`}>
      <small>{[m.time, m.court && _t('Court {0}', [m.court]), matchLabel(t, m)].filter(Boolean).join(' · ')}{live && <span className="live">{_t('LIVE')}</span>}</small>
      <Pair t={t} m={m} p={0} /><Pair t={t} m={m} p={1} />
      {live && <b>{liveText(m)}</b>}
    </div>
  )
}
const liveText = (m) => m.live.sets.map((s) => s.games.join('-')).concat(m.live.games.join('-')).join(', ')

/** Players and guests: the schedule, results and their own matches; no organiser tools. children: extra buttons. */
export function CupView({ t, children }) {
  const [tab, setTab] = useState('schedule')
  const [who, setWho] = useShared(`cup.who.${t.id}`, '')
  const [cat, setCat] = useState(null)
  const rt = resolve(t)
  const inCat = ({ m }) => cat === null || catOf(m) === cat
  const teams = findTeams(t, who)
  const tl = timeline(t).filter((x) => inCat(x) && (!who.trim() || teams.includes(x.m.ta) || teams.includes(x.m.tb)))
  const all = nowAndNext(t)
  const live = all.live.filter(inCat)
  const next = all.next.filter(inCat)
  return (
    <div className="tournament cup">
      <div className="t-head"><div><h1>{t.name}</h1><div className="muted">{t.teams.length} {_t('pairs ·')} {rulesSummary(t)}</div><VenueLine t={t} /></div>{children && <div className="row">{children}</div>}</div>
      {t.finished && <div className="hint finished">{_t('🏁 Final results')}</div>}
      <RulesPerRound t={t} />
      <Medals t={t} cat={cat} />
      <CategoryChips t={t} value={cat} onChange={setCat} />
      <label className="cup-find">{_t('Find your matches')}<input type="search" value={who} placeholder={_t('Type your name')} onChange={(e) => setWho(e.target.value)} /></label>
      {who.trim() && !teams.length && <p className="muted" role="status">{_t('No player with this name.')}</p>}
      {!who.trim() && !t.finished && live.length > 0 && <section><h3>{_t('Playing now')}</h3><div className="now-cards">{live.map(({ m }) => <MatchCard key={m.id} t={t} m={m} live />)}</div></section>}
      {!who.trim() && !t.finished && next.length > 0 && <section><h3>{_t('Up next')}</h3><div className="now-cards">{next.map(({ m }) => <MatchCard key={m.id} t={t} m={m} />)}</div></section>}
      <Tabs label={_t('Tournament')} value={tab} onChange={setTab} items={[['schedule', _t('Schedule')], ['courts', _t('Courts')], t.groups.length > 0 && ['groups', _t('Groups')], t.rounds.some((r) => r.stage !== 'group') && ['bracket', _t('Bracket')]]} />
      {tab === 'schedule' && (
        <div className="schedule">
          {tl.map(({ m, round }, i) => {
            const isLive = m.live && m.live.winner === null
            const newDay = (m.day || '') !== (tl[i - 1]?.m.day || '') && m.day
            return (
              <div key={m.id} className="sched-wrap">
                {newDay && <div className="sched-day">{dateText(m.day)}</div>}
                <div className={`sched-row ${m.score ? 'done' : ''} ${isLive ? 'is-live' : ''}`}>
                  <div className="sched-when"><b>{m.time || '–'}</b><span>{m.court ? _t('Court {0}', [m.court]) : ''}</span></div>
                  <div className="sched-what"><small>{matchLabel(t, m)} · {round.name}{isLive && <span className="live">{_t('LIVE')}</span>}</small><Pair t={t} m={m} p={0} /><Pair t={t} m={m} p={1} /></div>
                  <div className="sched-score"><b>{isLive ? liveText(m) : resultText(m)}</b></div>
                </div>
              </div>
            )
          })}
        </div>
      )}
      {tab === 'courts' && <CourtBoard t={rt} teams={teams} cat={cat} />}
      {tab === 'groups' && <PerCategory t={t} value={cat} has={hasStage(t, true)}>{(ci) => <GroupTables t={rt} cat={ci} />}</PerCategory>}
      {tab === 'bracket' && <PerCategory t={t} value={cat} has={hasStage(t, false)}>{(ci) => <div className="scroll"><Bracket t={rt} cat={ci} /></div>}</PerCategory>}
    </div>
  )
}