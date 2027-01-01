import { useEffect, useRef, useState } from 'react'
import GuestNote from '../components/GuestNote.jsx'
import { rulesText } from '../components/RulesForm.jsx'
import TournamentSettings from '../components/TournamentSettings.jsx'
import ScoreBug from '../components/ScoreBug.jsx'
import ResultCard from '../components/ResultCard.jsx'
import { matchCard, matchResult, resultCard } from '../lib/card.js'
import { Votes } from './Confirm.jsx'
import ShareLink from '../components/ShareLink.jsx'
import Standings from '../components/Standings.jsx'
import Organisers from '../components/Organisers.jsx'
import ScreenRemote from '../components/ScreenRemote.jsx'
import { SITE, flush, followTournament, isHelper, isMine, isOwner, matchLink, queueTournament, removeOrganiser, stopHelping, tournamentLink, useAccount, watchBookingCourts } from '../lib/cloud.js'
import { activePlayers, addRounds, finishTournament, nextRounds, num, reopenTournament, roundComplete, setLive, setScore, setSets, standings } from '../lib/padel.js'
import { isNative, shareText, tap, useBackButton, useKeepAwake } from '../lib/native.js'
import { rulesOf } from '../lib/cup.js'
import { decisivePoint, newMatch, point } from '../lib/scoring.js'
import { matchStatus, recordTournament } from '../lib/rating.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'
import { addDecider, matchCourt, matchCourts, matchRounds, roundLabel, setCourts, spareRound, teamResultText, teamStatus } from '../lib/team.js'
import TeamBoard from '../components/TeamBoard.jsx'
import TeamPoster from '../components/TeamPoster.jsx'
import { useVenues } from '../lib/venues.js'
import { toast } from '../lib/toast.js'
import { formatName } from '../lib/brand.js'
import { ask } from '../lib/dialog.js'
import { Tabs } from '../components/ui.jsx'
import { _t, locale } from '../lib/i18n.js'

export function rulesSummary(t) {
  if (t.scoring === 'points') return _t('{0} points per match', [t.pointsPerMatch])
  if (Object.keys(t.stageRules || {}).length) return _t('Rules per round')
  return rulesText(t.rules)
}

const team = (p) => p.join(' & ')
export const resultText = (m) => (!m.score ? '' : m.sets ? m.sets.map((s) => s.join('-')).join(', ') : m.score.join(' - '))

export function LiveScorer({ t, r, c, onSave, onClose, title }) {
  useBackButton(onClose)
  useKeepAwake()
  const m = t.rounds[r].matches[c]
  const rules = rulesOf(t, m)
  const [hist, setHist] = useState([])
  const live = (m.live?.pointsPlayed ? m.live : null) || newMatch(rules, [team(m.a), team(m.b)])
  const save = (next) => onSave(setLive(t, r, c, next))
  const score = (p) => { if (live.winner !== null) return; tap(); setHist([...hist, live]); save(point(live, p)) }
  const undo = () => { if (!hist.length) return; save(hist[hist.length - 1]); setHist(hist.slice(0, -1)) }
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{title || _t('Round {0} · Court {1}', [r + 1, m.court])}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        {t.kind === 'cup' && <p className="muted">{rulesText(live.config)}</p>}
        <ScoreBug match={live} theme="padel" />
        {decisivePoint(live) && <div className="hint">{_t('Decisive point — the receiving pair chooses the side to receive.')}</div>}
        {live.changeEnds && <div className="hint">{_t('Change ends.')}</div>}
        <div className="big-buttons">
          {[0, 1].map((p) => (
            <button key={p} className="point" disabled={live.winner !== null} onClick={() => score(p)}>
              <small>{_t('Point')}</small>{p === 0 ? team(m.a) : team(m.b)}
            </button>
          ))}
        </div>
        <div className="row">
          <button onClick={undo} disabled={!hist.length}>{_t('↶ Undo')}</button>
          <button className="link danger" onClick={async () => { if (await ask(_t('Clear this match score?'), { danger: true, ok: _t('Clear') })) { onSave(setSets(t, r, c, [])); setHist([]) } }}>{_t('Reset')}</button>
          {live.winner !== null && <button className="primary" onClick={onClose}>{_t('Done')}</button>}
        </div>
      </div>
    </div>
  )
}

export function SetInputs({ t, r, c, onSave }) {
  const m = t.rounds[r].matches[c]
  const rules = rulesOf(t, m)
  const n = Math.max(1, rules.bestOf === 2 ? 2 : rules.bestOf === 1 ? 1 : (m.sets?.length || 2))
  const fresh = () => Array.from({ length: Math.max(n, m.sets?.length || 0) }, (_, i) => m.sets?.[i] || ['', ''])
  const [sets, setSetsState] = useState(fresh)
  // a score entered by another organiser replaces the boxes; the own (maybe half typed) entry does not
  const mine = useRef(JSON.stringify(m.sets || null))
  useEffect(() => {
    const now = JSON.stringify(m.sets || null)
    if (now !== mine.current) { mine.current = now; setSetsState(fresh()) }
  }, [JSON.stringify(m.sets || null)])
  const commit = (next) => {
    setSetsState(next)
    const saved = setSets(t, r, c, next.filter((s) => String(s[0]).trim() !== '' && String(s[1]).trim() !== ''))
    mine.current = JSON.stringify(saved.rounds[r].matches[c].sets || null)
    onSave(saved)
  }
  return (
    <div className="sets">
      {sets.map((s, i) => (
        <span key={i} className="set-in">
          <input inputMode="numeric" value={s[0]} onChange={(e) => { const x = sets.map((y) => [...y]); x[i][0] = e.target.value; commit(x) }} />
          <span>-</span>
          <input inputMode="numeric" value={s[1]} onChange={(e) => { const x = sets.map((y) => [...y]); x[i][1] = e.target.value; commit(x) }} />
        </span>
      ))}
      {rules.bestOf > 2 || (rules.bestOf === 2 && rules.finalSet === 'super')
        ? <button className="link" onClick={() => setSetsState([...sets, ['', '']])}>{_t('+ set')}</button> : null}
    </div>
  )
}

/** Who confirmed the score; a WhatsApp message reminds the others. */
function ConfirmState({ rec, names }) {
  if (!rec) return null
  const s = matchStatus(rec)
  const ask = _t('Please confirm the result {0}, round {1}: {2}\n{3}#/confirm', [rec.event, rec.round, (rec.sets || [rec.score]).map((x) => x.join('-')).join(', '), SITE])
  return (
    <div className="votes"><Votes s={s} names={names} />
      {s.state !== 'confirmed' && <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(ask)}`} target="_blank" rel="noreferrer">{_t('💬 Ask to confirm')}</a>}</div>
  )
}

export default function Tournament({ id }) {
  const [t, saveT] = useShared(`tournament:${id}`, null)
  // every change of a rated tournament is also written to the match list the ratings are calculated from
  const setT = (next) => {
    saveT(next)
    queueTournament(next)
    if (next.rated) writeLocal('matches', recordTournament(readLocal('matches', []), next))
  }
  const [tab, setTab] = useState('rounds')
  const [sel, setSel] = useState(() => {
    if (!t) return 0
    const c = t.rounds.findIndex((x, i) => !roundComplete(x) && !spareRound(t, i))
    return c === -1 ? t.rounds.map((_, i) => i).filter((i) => !spareRound(t, i)).pop() : c
  })
  const [live, setLiveOpen] = useState(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [settings, setSettings] = useState(false)
  const [link, setLink] = useState(null)
  const [card, setCard] = useState(null)
  const [remote, setRemote] = useState(false)
  const [results] = useShared('matches', [])
  const [accounts] = useShared('players', [])
  const me = useAccount()
  const [team2, setTeam2] = useState(false)
  const asking = useShared('cloud.joins', [])[0].filter((x) => x.tournament === id).length   // people waiting for approval
  // scores entered by the other organisers appear here at once
  const helper = !!t && isHelper(t)   // runs it through the organiser link, maybe without an account
  const online = !!(t?.owner && (me.user || helper))
  useEffect(() => {
    if (!online) return undefined
    let stop = null
    let gone = false
    followTournament(id).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [id, online])
  // team match on a booked court: whoever enters the scores also passes the courts on to the TV and the spectators, again
  // when the venue moves the match or names its courts
  const venues = useVenues()
  const [booked, setBooked] = useState(null)
  const bookingId = online && t.kind === 'team' && !t.finished && isMine(t) ? t.booking || '' : ''
  useEffect(() => {
    setBooked(null)
    if (!bookingId) return undefined
    let stop = null
    let gone = false
    watchBookingCourts(bookingId, setBooked).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [bookingId])
  const bookedVenue = booked && venues.find((v) => v.id === booked.venue)
  const placed = bookingId && bookedVenue ? setCourts(t, booked.courts, bookedVenue.courtNames) : t
  useEffect(() => { if (placed !== t) setT(placed) }, [placed !== t])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return <div className="panel">{_t('Tournament not found on this device.')} <a href="#/padel">{_t('Back')}</a></div>
  let r = Math.min(sel, t.rounds.length - 1)
  // best of 3: the third set disappears when a corrected score ends the match 2-0
  while (live === null && r > 0 && spareRound(t, r)) r--
  const round = t.rounds[r]
  const st = standings(t)
  const games = t.scoring === 'games'
  const more = nextRounds(t)
  const next = (count) => {
    try { const n = addRounds(t, count); setT(n); setSel(t.rounds.length); setErr('') } catch (e) { setErr(e.message) }
  }
  const saveSettings = (next) => {
    setT(next)
    setErr('')
    writeLocal('tournaments', readLocal('tournaments', []).map((x) => (x.id === next.id
      ? { ...x, name: next.name, format: next.format, players: activePlayers(next).length } : x)))
  }
  const mine = isMine(t)
  const ranked = t.kind === 'ranked'
  const teamMode = t.kind === 'team' && !!t.team
  // a finished tournament is locked: nobody enters scores any more (the owner can open it again)
  const edit = mine && !t.finished
  const finish = async () => {
    const open = matchRounds(t).flatMap((x) => x.matches).filter((m) => !m.score).length
    if (!(await ask(_t('Finish “{0}”? Scores, rounds and settings are locked afterwards.{1}', [t.name, open ? `
${open} match(es) without a score stay without a score.` : '']), { ok: _t('Finish') }))) return
    setT(finishTournament(t)); setLiveOpen(null); setTab('standings')
  }
  const reopen = async () => { if (await ask(_t('Open the tournament again? Scores can be changed again.'))) setT(reopenTournament(t)) }
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]))
  // a link needs an online tournament
  const openLink = async (title, url) => {
    if (mine) {
      if (!me.user && !helper) { setErr(_t('Log in to share a link')); return }
      if (!t.owner) {
        if (t.rated) { setErr(_t('This rated tournament uses players of this device only and cannot go online')); return }
        if (!(await ask(_t('Put this tournament online? Everybody can see the player names and scores.')))) return
        setT({ ...t, owner: me.user.uid })
        writeLocal('tournaments', readLocal('tournaments', []).map((x) => (x.id === t.id ? { ...x, owner: me.user.uid } : x)))
      }
      setNote(_t('Publishing…'))
      await flush()
      setNote('')
    }
    setLink({ title, url })
  }
  // a set is a part of a team match: its card is the one of the whole match, with every set
  const cardOf = (m, c) => (teamMode ? { data: resultCard(t, st), url: t.owner ? tournamentLink(t.id) : null }
    : { data: matchCard({ title: t.name, subtitle: _t('Round {0} · Court {1}', [r + 1, m.court]), ...m, result: matchResult(m) }), url: t.owner ? matchLink(t.id, r, c) : null })
  const share = async () => {
    const lines = st.map((s) => `${s.rank}. ${s.player} — ${s.won}W ${s.drawn}D ${s.lost}L, ${s.points} ${games ? 'games' : 'pts'} (${s.diff > 0 ? '+' : ''}${s.diff})${s.missing ? _t(' + comp. {0}{1}', [games ? `${num(s.compWon)}W ` : '', num(s.comp)]) : ''}`)
    const res = await shareText(t.name, `${t.name} — standings\n${lines.join('\n')}`)
    if (res === 'copied') { setNote(_t('Standings copied')); setTimeout(() => setNote(''), 1800) }
  }
  return (
    <div className={`tournament ${ranked ? 'is-ranked' : ''} ${teamMode ? 'is-team' : ''}`}>
      <div className="t-head">
        <div>
          <h1>{t.name}</h1>
          <div className="muted">{teamMode ? <>{t.team.label || formatName(t.team.n)} · {t.team.n} {_t('vs')} {t.team.n}{t.team.legs === 1 ? _t(' · 1 round') : ''}{t.team.bestOf ? _t(' · best of {0}', [t.team.bestOf]) : t.team.winBy === 'sets' ? _t(' · most sets wins') : ''}{t.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString(locale())}` : ''}{t.time ? ` ${t.time}` : ''}{t.venue ? ` · ${t.venue}` : ''}{matchCourts(t) && ` · ${matchCourts(t)}`} {_t('· 1 set each: race to 6, tiebreak 6-6, Star Point')}</>
            : ranked ? <>{_t('Ranked match')}{t.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString(locale())}` : ''}{t.time ? ` ${t.time}` : ''}{t.venue ? ` · ${t.venue}` : ''} · {rulesSummary(t)}</>
            : <>{t.format === 'americano' ? _t('Americano') : _t('Mexicano')} · {activePlayers(t).length} {_t('players ·')} {t.courts} {_t('court(s) ·')} {rulesSummary(t)}{t.rated ? _t(' · rated') : ''}</>}</div>
        </div>
        <div className="row">
          <a className="btn" href={`#/padel/${t.id}/display`} {...(isNative ? {} : { target: '_blank', rel: 'noreferrer' })}>{_t('📺 Big screen')}</a>
          {mine && (me.user || !helper) && <button onClick={() => setRemote(true)}>{_t('🎮 Remote screen')}</button>}
          {edit && !ranked && !teamMode && <button onClick={() => setSettings(true)}>{_t('⚙ Settings')}</button>}
          {edit && <button onClick={finish}>🏁 {ranked || teamMode ? _t('Finish match') : _t('Finish tournament')}</button>}
          {mine && isOwner(t) && t.owner && <button onClick={() => setTeam2(true)}>{_t('👥 Organisers')}{asking > 0 && <span className="count-badge" aria-label={_t('{0} waiting for approval', [asking])}>{asking}</span>}</button>}
          <button onClick={() => openLink(t.name, tournamentLink(t.id))}>{_t('🔗 Share link')}</button>
          <button onClick={() => setCard({ data: resultCard(t, st), url: t.owner ? tournamentLink(t.id) : null })}>{_t('🖼 Result card')}</button>
          {!ranked && !teamMode && <button onClick={share}>{note || _t('↗ Share standings')}</button>}
        </div>
      </div>
      {t.finished && <GuestNote id={t.id} />}
      {t.finished && <div className="hint finished">{_t('🏁 Finished on')} {new Date(t.finished).toLocaleString(locale())} {_t('— scores are locked.')}
        {mine && isOwner(t) && <> <button className="link" onClick={reopen}>{_t('Open again')}</button></>}</div>}
      {!mine && !t.finished && <div className="hint">{_t('Read only: another player organises this tournament.')}</div>}
      {helper && <div className="hint">{_t('You help to run this tournament. Everybody sees your changes at once.')} <button className="link danger"
        onClick={async () => (await ask(_t('Stop organising this tournament?'), { danger: true, ok: _t('Stop') })) && flush().then(() => { stopHelping(t.id); setNote('') })}>{_t('Stop organising')}</button></div>}
      {helper && me.error && <div className="error" role="alert">{_t('Not uploaded yet: {0}', [me.error])}</div>}
      {mine && !helper && !isOwner(t) && <div className="hint">{_t('You are co-organiser of this tournament.')} <button className="link danger"
        onClick={async () => (await ask(_t('Stop organising this tournament?'), { danger: true, ok: _t('Stop') })) && removeOrganiser(t.id, me.user.uid).then(() => setNote(''), (e) => setErr(e.message))}>{_t('Stop organising')}</button></div>}
      {err && <div className="error">{err}</div>}
      <Tabs label={_t('Tournament')} value={tab} onChange={setTab} items={[['rounds', _t('Rounds')], ['standings', _t('Standings')]]} />
      {teamMode && <TeamPanel t={t} edit={edit} onSave={(n) => { setT(n); setSel(n.rounds.length - 1) }} />}
      {tab === 'rounds' && (
        <>
          <div className="chips">
            {t.rounds.map((x, i) => !spareRound(t, i) && (
              <button key={i} className={`${i === r ? 'active' : ''} ${roundComplete(x) ? 'done' : ''}`} onClick={() => setSel(i)}>{teamMode ? (x.decider ? _t('Super tie-break') : t.team.n === 2 ? roundLabel(x, i, 2) : `R${x.leg} · W${x.wave}`) : `R${i + 1}`}{roundComplete(x) ? ' ✓' : ''}</button>
            ))}
            {edit && !teamMode && (t.format === 'mexicano' ? <button onClick={() => next(1)}>{_t('+ Next round from standings')}</button> : <>
              {more > 1 && <button onClick={() => next(more)}>{_t('+ Next {0} rounds', [more])}</button>}
              <button onClick={() => next(1)}>{_t('+ Extra round')}</button>
            </>)}
          </div>
          <div className="courts">
            {round.matches.map((m, c) => (
              <div key={c} className={`court ${m.score ? 'scored' : ''}`}>
                <div className="court-head">{ranked ? _t('Ranked match') : teamMode ? `${roundLabel(round, r, t.team.n)} · ${matchCourt(t, m.court)}` : _t('Court {0}', [m.court])}{m.live && m.live.winner === null ? <span className="live">{_t('LIVE')}</span> : null}</div>
                <div className={`team ${m.result === 0 ? 'win' : ''}`}>{team(m.a)}</div>
                <div className="vs">{_t('vs')}</div>
                <div className={`team ${m.result === 1 ? 'win' : ''}`}>{team(m.b)}</div>
                {!edit ? <div>{resultText(m)}</div> : games ? (
                  <>
                    <SetInputs key={`${r}:${team(m.a)}:${team(m.b)}:${t.rules.bestOf}:${m.live ? m.live.pointsPlayed : 'manual'}`} t={t} r={r} c={c} onSave={setT} />
                    {!round.decider && <button className="primary small" onClick={() => setLiveOpen(c)}>{m.live ? _t('Continue live scoring') : _t('Score live')}</button>}
                    {round.decider && <div className="muted">{_t('Super tie-break to')} {10}{_t(': enter the points, e.g. 10-8')}</div>}
                    {m.result === 'draw' && <div className="muted">{_t('Draw')}</div>}
                  </>
                ) : (
                  <div className="sets">
                    <span className="set-in">
                      <input inputMode="numeric" value={m.score ? m.score[0] : ''} onChange={(e) => setT(setScore(t, r, c, 0, e.target.value))} />
                      <span>-</span>
                      <input inputMode="numeric" value={m.score ? m.score[1] : ''} onChange={(e) => setT(setScore(t, r, c, 1, e.target.value))} />
                    </span>
                  </div>
                )}
                {m.score && <button className="link" onClick={() => setCard(cardOf(m, c))}>{_t('🖼 Result card')}</button>}
                <button className="link" onClick={() => openLink(`${t.name}: ${team(m.a)} vs ${team(m.b)}`, matchLink(t.id, r, c))}>{_t('🔗 Share match')}</button>
                {t.rated && t.owner && m.score && <ConfirmState rec={results.find((x) => x.id === `${t.id}:${r}:${c}`)} names={names} />}
              </div>
            ))}
          </div>
          {round.byes.length > 0 && <p className="muted">{_t('Sitting out this round:')} {round.byes.join(', ')}</p>}
        </>
      )}
      {tab === 'standings' && (
        <div className="t-standings">
          <h2>{_t('Standings')}</h2>
          <Standings t={t} rows={st} />
        </div>
      )}
      {team2 && <Organisers t={t} onClose={() => setTeam2(false)} />}
      {remote && <ScreenRemote t={t} onClose={() => setRemote(false)} />}
      {settings && <TournamentSettings t={t} onSave={saveSettings} onClose={() => setSettings(false)} />}
      {card && <ResultCard {...card} onClose={() => setCard(null)} />}
      {link && <ShareLink {...link} onClose={() => setLink(null)} />}
      {live !== null && edit && <LiveScorer t={t} r={r} c={live} onSave={setT} onClose={() => setLiveOpen(null)} title={teamMode ? `${roundLabel(round, r, t.team.n)} · ${matchCourt(t, round.matches[live].court)}` : undefined} />}
    </div>
  )
}

/** Startomic: total games of both teams, the winner, and the super tie-break when games and sets are equal. */
function TeamPanel({ t, edit, onSave }) {
  const s = teamStatus(t)
  const [pa, setPa] = useState(t.team.lineups[0].slice(0, 2))
  const [pb, setPb] = useState(t.team.lineups[1].slice(0, 2))
  const [err, setErr] = useState('')
  const [poster, setPoster] = useState(false)
  const [na, nb] = t.team.names
  const copy = async () => {
    const how = await shareText(t.name, teamResultText(t))
    if (how === 'copied') toast(_t('Results copied'))
  }
  const pairPick = (side, pair, set) => [0, 1].map((k) => (
    <select key={k} value={pair[k]} onChange={(e) => { const x = [...pair]; x[k] = e.target.value; set(x) }}>
      {t.team.lineups[side].map((p) => <option key={p} value={p}>{p}</option>)}
    </select>
  ))
  const status = s.winner !== null ? _t({ games: '{0} wins on games', sets: '{0} wins on sets', decider: '{0} wins the super tie-break' }[s.by], [s.winner === 0 ? na : nb])
    : s.needsDecider ? _t('Games and sets are equal: a super tie-break to 10 decides') : t.team.bestOf ? _t('Best of {0}: the first with {1} sets wins. Sets: {2}-{3}', [t.team.bestOf, 2, ...s.won]) : _t('{0} of {1} sets played', [s.played, s.total])
  return (
    <div className="panel team-score">
      <div className={s.winner !== null ? 'up' : 'muted'}>{status}</div>
      <TeamBoard t={t} />
      <div className="tb-actions">
        {s.winner !== null && <button className="primary small" onClick={() => setPoster(true)}>{_t('⬇ Download poster')}</button>}
        {s.played > 0 && <button className="small" onClick={copy}>{_t('Share results text')}</button>}
        <a className="btn small" href={`#/padel/${t.id}/display`} {...(isNative ? {} : { target: '_blank', rel: 'noreferrer' })}>{_t('📺 Big screen')}</a>
      </div>
      {poster && <TeamPoster t={t} onClose={() => setPoster(false)} />}
      {edit && s.needsDecider && !s.decider && (
        <div className="hint">
          <p>{_t('Each captain chooses a pair for the super tie-break.')}</p>
          <div className="row">{na}: {pairPick(0, pa, setPa)} · {nb}: {pairPick(1, pb, setPb)}
            <button className="primary small" onClick={() => { try { onSave(addDecider(t, pa, pb)); setErr('') } catch (e) { setErr(e.message) } }}>{_t('Add super tie-break')}</button></div>
          {err && <div className="error">{err}</div>}
        </div>
      )}
    </div>
  )
}
