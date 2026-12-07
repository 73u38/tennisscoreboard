import { useEffect, useRef, useState } from 'react'
import { setType } from '../components/RulesForm.jsx'
import TournamentSettings from '../components/TournamentSettings.jsx'
import ScoreBug from '../components/ScoreBug.jsx'
import ResultCard from '../components/ResultCard.jsx'
import { matchCard, tournamentCard } from '../lib/card.js'
import { Votes } from './Confirm.jsx'
import ShareLink from '../components/ShareLink.jsx'
import Standings from '../components/Standings.jsx'
import Organisers from '../components/Organisers.jsx'
import ScreenRemote from '../components/ScreenRemote.jsx'
import { SITE, flush, followTournament, isMine, isOwner, matchLink, queueTournament, removeOrganiser, tournamentLink, useAccount } from '../lib/cloud.js'
import { activePlayers, addRound, finishTournament, num, reopenTournament, roundComplete, setLive, setScore, setSets, standings } from '../lib/padel.js'
import { isNative, shareText, tap, useBackButton, useKeepAwake } from '../lib/native.js'
import { decisivePoint, newMatch, point } from '../lib/scoring.js'
import { matchStatus, recordTournament } from '../lib/rating.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'
import { addDecider, roundLabel, teamStatus } from '../lib/team.js'
import { formatName } from '../lib/brand.js'
import { ask } from '../lib/dialog.js'

export function rulesSummary(t) {
  if (t.scoring === 'points') return `${t.pointsPerMatch} points per match`
  const r = t.rules
  const type = setType(r)
  const set = type === 'total' ? `total ${r.totalGames} games` : type === 'race'
    ? `race to ${r.setGames}, tiebreak ${r.tiebreakAt}-${r.tiebreakAt}` : `${r.setGames}-game sets, tiebreak ${r.tiebreakAt}-${r.tiebreakAt}`
  const deuce = { 0: 'advantage', 1: 'golden point', 2: '1× deuce then golden point', 3: 'Star Point' }[r.starPointAfter] || ''
  const sets = r.bestOf === 1 ? '1 set' : r.bestOf === 2 ? (r.finalSet === 'super' ? `2 sets + super tiebreak to ${r.superTo || 10}` : '2 sets (draw possible)')
    : `best of ${r.bestOf}${r.finalSet === 'super' ? `, super tiebreak to ${r.superTo || 10}` : ''}`
  return `${sets} · ${set} · ${deuce}`
}

const team = (p) => p.join(' & ')
export const resultText = (m) => (!m.score ? '' : m.sets ? m.sets.map((s) => s.join('-')).join(', ') : m.score.join(' - '))

export function LiveScorer({ t, r, c, onSave, onClose, title }) {
  useBackButton(onClose)
  useKeepAwake()
  const m = t.rounds[r].matches[c]
  const [hist, setHist] = useState([])
  const live = m.live || newMatch(t.rules, [team(m.a), team(m.b)])
  const save = (next) => onSave(setLive(t, r, c, next))
  const score = (p) => { if (live.winner !== null) return; tap(); setHist([...hist, live]); save(point(live, p)) }
  const undo = () => { if (!hist.length) return; save(hist[hist.length - 1]); setHist(hist.slice(0, -1)) }
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{title || `Round ${r + 1} · Court ${m.court}`}</b><button className="link" onClick={onClose}>Close</button></div>
        <ScoreBug match={live} theme="padel" />
        {decisivePoint(live) && <div className="hint">Decisive point — the receiving pair chooses the side to receive.</div>}
        {live.changeEnds && <div className="hint">Change ends.</div>}
        <div className="big-buttons">
          {[0, 1].map((p) => (
            <button key={p} className="point" disabled={live.winner !== null} onClick={() => score(p)}>
              <small>Point</small>{p === 0 ? team(m.a) : team(m.b)}
            </button>
          ))}
        </div>
        <div className="row">
          <button onClick={undo} disabled={!hist.length}>↶ Undo</button>
          <button className="link danger" onClick={async () => { if (await ask('Clear this match score?', { danger: true, ok: 'Clear' })) { onSave(setSets(t, r, c, [])); setHist([]) } }}>Reset</button>
          {live.winner !== null && <button className="primary" onClick={onClose}>Done</button>}
        </div>
      </div>
    </div>
  )
}

export function SetInputs({ t, r, c, onSave }) {
  const m = t.rounds[r].matches[c]
  const n = Math.max(1, t.rules.bestOf === 2 ? 2 : t.rules.bestOf === 1 ? 1 : (m.sets?.length || 2))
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
      {t.rules.bestOf > 2 || (t.rules.bestOf === 2 && t.rules.finalSet === 'super')
        ? <button className="link" onClick={() => setSetsState([...sets, ['', '']])}>+ set</button> : null}
    </div>
  )
}

/** Who confirmed the score; a WhatsApp message reminds the others. */
function ConfirmState({ rec, names }) {
  if (!rec) return null
  const s = matchStatus(rec)
  const ask = `Please confirm the result ${rec.event}, round ${rec.round}: ${(rec.sets || [rec.score]).map((x) => x.join('-')).join(', ')}\n${SITE}#/confirm`
  return (
    <div className="votes"><Votes s={s} names={names} />
      {s.state !== 'confirmed' && <a className="link" href={`https://wa.me/?text=${encodeURIComponent(ask)}`} target="_blank" rel="noreferrer">💬 Ask to confirm</a>}</div>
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
    const c = t.rounds.findIndex((x) => !roundComplete(x))
    return c === -1 ? t.rounds.length - 1 : c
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
  // scores entered by the other organisers appear here at once
  const online = !!(t?.owner && me.user)
  useEffect(() => {
    if (!online) return undefined
    let stop = null
    let gone = false
    followTournament(id).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [id, online])
  if (!t) return <div className="panel">Tournament not found on this device. <a href="#/padel">Back</a></div>
  const r = Math.min(sel, t.rounds.length - 1)
  const round = t.rounds[r]
  const st = standings(t)
  const games = t.scoring === 'games'
  const next = () => {
    try { const n = addRound(t); setT(n); setSel(n.rounds.length - 1); setErr('') } catch (e) { setErr(e.message) }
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
    const open = t.rounds.flatMap((x) => x.matches).filter((m) => !m.score).length
    if (!(await ask(`Finish “${t.name}”? Scores, rounds and settings are locked afterwards.${open ? `
${open} match(es) without a score stay without a score.` : ''}`, { ok: 'Finish' }))) return
    setT(finishTournament(t)); setLiveOpen(null); setTab('standings')
  }
  const reopen = async () => { if (await ask('Open the tournament again? Scores can be changed again.')) setT(reopenTournament(t)) }
  const names = Object.fromEntries(accounts.map((a) => [a.id, a.name]))
  // a link needs an online tournament
  const openLink = async (title, url) => {
    if (mine) {
      if (!me.user) { setErr('Log in to share a link'); return }
      if (!t.owner) {
        if (t.rated) { setErr('This rated tournament uses players of this device only and cannot go online'); return }
        if (!(await ask('Put this tournament online? Everybody can see the player names and scores.'))) return
        setT({ ...t, owner: me.user.uid })
        writeLocal('tournaments', readLocal('tournaments', []).map((x) => (x.id === t.id ? { ...x, owner: me.user.uid } : x)))
      }
      setNote('Publishing…')
      await flush()
      setNote('')
    }
    setLink({ title, url })
  }
  const share = async () => {
    const lines = st.map((s) => `${s.rank}. ${s.player} — ${s.won}W ${s.drawn}D ${s.lost}L, ${s.points} ${games ? 'games' : 'pts'} (${s.diff > 0 ? '+' : ''}${s.diff})${s.missing ? ` + comp. ${games ? `${num(s.compWon)}W ` : ''}${num(s.comp)}` : ''}`)
    const res = await shareText(t.name, `${t.name} — standings\n${lines.join('\n')}`)
    if (res === 'copied') { setNote('Standings copied'); setTimeout(() => setNote(''), 1800) }
  }
  return (
    <div className={`tournament ${ranked ? 'is-ranked' : ''} ${teamMode ? 'is-team' : ''}`}>
      <div className="t-head">
        <div>
          <h1>{t.name}</h1>
          <div className="muted">{teamMode ? <>{t.team.label || formatName(t.team.n)} · {t.team.n} vs {t.team.n}{t.team.legs === 1 ? ' · 1 round' : ''}{t.team.winBy === 'sets' ? ' · most sets wins' : ''}{t.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString()}` : ''}{t.time ? ` ${t.time}` : ''}{t.venue ? ` · ${t.venue}` : ''} · 1 set each: race to 6, tiebreak 6-6, Star Point</>
            : ranked ? <>Ranked match{t.date ? ` · ${new Date(`${t.date}T00:00`).toLocaleDateString()}` : ''}{t.time ? ` ${t.time}` : ''}{t.venue ? ` · ${t.venue}` : ''} · {rulesSummary(t)}</>
            : <>{t.format === 'americano' ? 'Americano' : 'Mexicano'} · {activePlayers(t).length} players · {t.courts} court(s) · {rulesSummary(t)}{t.rated ? ' · rated' : ''}</>}</div>
        </div>
        <div className="row">
          <a className="btn" href={`#/padel/${t.id}/display`} {...(isNative ? {} : { target: '_blank', rel: 'noreferrer' })}>📺 Big screen</a>
          {mine && <button onClick={() => setRemote(true)}>🎮 Remote screen</button>}
          {edit && !ranked && !teamMode && <button onClick={() => setSettings(true)}>⚙ Settings</button>}
          {edit && <button onClick={finish}>🏁 {ranked || teamMode ? 'Finish match' : 'Finish tournament'}</button>}
          {mine && isOwner(t) && t.owner && <button onClick={() => setTeam2(true)}>👥 Organisers</button>}
          <button onClick={() => openLink(t.name, tournamentLink(t.id))}>🔗 Share link</button>
          <button onClick={() => setCard({ data: tournamentCard(t, st), url: t.owner ? tournamentLink(t.id) : null })}>🖼 Result card</button>
          {!ranked && !teamMode && <button onClick={share}>{note || '↗ Share standings'}</button>}
          {!isNative && <button onClick={() => window.print()}>🖨 Print</button>}
        </div>
      </div>
      {t.finished && <div className="hint finished">🏁 Finished on {new Date(t.finished).toLocaleString()} — scores are locked.
        {mine && isOwner(t) && <> <button className="link" onClick={reopen}>Open again</button></>}</div>}
      {!mine && !t.finished && <div className="hint">Read only: another player organises this tournament.</div>}
      {mine && !isOwner(t) && <div className="hint">You are co-organiser of this tournament. <button className="link danger"
        onClick={async () => (await ask('Stop organising this tournament?', { danger: true, ok: 'Stop' })) && removeOrganiser(t.id, me.user.uid).then(() => setNote(''), (e) => setErr(e.message))}>Stop organising</button></div>}
      {err && <div className="error">{err}</div>}
      <div className="tabs">
        <button className={tab === 'rounds' ? 'active' : ''} onClick={() => setTab('rounds')}>Rounds</button>
        <button className={tab === 'standings' ? 'active' : ''} onClick={() => setTab('standings')}>Standings</button>
      </div>
      {teamMode && <TeamPanel t={t} edit={edit} onSave={(n) => { setT(n); setSel(n.rounds.length - 1) }} />}
      {tab === 'rounds' && (
        <>
          <div className="chips">
            {t.rounds.map((x, i) => (
              <button key={i} className={`${i === r ? 'active' : ''} ${roundComplete(x) ? 'done' : ''}`} onClick={() => setSel(i)}>{teamMode ? (x.decider ? 'Super tie-break' : `R${x.leg} · W${x.wave}`) : `R${i + 1}`}{roundComplete(x) ? ' ✓' : ''}</button>
            ))}
            {edit && !teamMode && <button onClick={next}>{t.format === 'mexicano' ? '+ Next round from standings' : '+ Extra round'}</button>}
          </div>
          <div className="courts">
            {round.matches.map((m, c) => (
              <div key={c} className={`court ${m.score ? 'scored' : ''}`}>
                <div className="court-head">{ranked ? 'Ranked match' : teamMode ? `${roundLabel(round, r)} · Court ${m.court}` : `Court ${m.court}`}{m.live && m.live.winner === null ? <span className="live">LIVE</span> : null}</div>
                <div className={`team ${m.result === 0 ? 'win' : ''}`}>{team(m.a)}</div>
                <div className="vs">vs</div>
                <div className={`team ${m.result === 1 ? 'win' : ''}`}>{team(m.b)}</div>
                {!edit ? <div>{resultText(m)}</div> : games ? (
                  <>
                    <SetInputs key={`${r}:${team(m.a)}:${team(m.b)}:${t.rules.bestOf}:${m.live ? m.live.pointsPlayed : 'manual'}`} t={t} r={r} c={c} onSave={setT} />
                    {!round.decider && <button className="primary small" onClick={() => setLiveOpen(c)}>{m.live ? 'Continue live scoring' : 'Score live'}</button>}
                    {round.decider && <div className="muted">Super tie-break to {10}: enter the points, e.g. 10-8</div>}
                    {m.result === 'draw' && <div className="muted">Draw</div>}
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
                {m.score && <button className="link" onClick={() => setCard({ data: matchCard({ title: t.name, subtitle: `Round ${r + 1} · Court ${m.court}`, ...m, result: m.result ?? (m.score[0] === m.score[1] ? 'draw' : m.score[0] > m.score[1] ? 0 : 1) }), url: t.owner ? matchLink(t.id, r, c) : null })}>🖼 Result card</button>}
                <button className="link" onClick={() => openLink(`${t.name}: ${team(m.a)} vs ${team(m.b)}`, matchLink(t.id, r, c))}>🔗 Share match</button>
                {t.rated && t.owner && m.score && <ConfirmState rec={results.find((x) => x.id === `${t.id}:${r}:${c}`)} names={names} />}
              </div>
            ))}
          </div>
          {round.byes.length > 0 && <p className="muted">Sitting out this round: {round.byes.join(', ')}</p>}
        </>
      )}
      {(tab === 'standings' || true) && (
        <div className={`t-standings ${tab === 'standings' ? '' : 'print-only'}`}>
          <h2>Standings</h2>
          <Standings t={t} rows={st} />
        </div>
      )}
      {team2 && <Organisers t={t} onClose={() => setTeam2(false)} />}
      {remote && <ScreenRemote t={t} onClose={() => setRemote(false)} />}
      {settings && <TournamentSettings t={t} onSave={saveSettings} onClose={() => setSettings(false)} />}
      {card && <ResultCard {...card} onClose={() => setCard(null)} />}
      {link && <ShareLink {...link} onClose={() => setLink(null)} />}
      {live !== null && edit && <LiveScorer t={t} r={r} c={live} onSave={setT} onClose={() => setLiveOpen(null)} title={teamMode ? `${roundLabel(round, r)} · Court ${round.matches[live].court}` : undefined} />}
    </div>
  )
}

/** Startomic: total games of both teams, the winner, and the super tie-break when games and sets are equal. */
function TeamPanel({ t, edit, onSave }) {
  const s = teamStatus(t)
  const [pa, setPa] = useState(t.team.lineups[0].slice(0, 2))
  const [pb, setPb] = useState(t.team.lineups[1].slice(0, 2))
  const [err, setErr] = useState('')
  const [na, nb] = t.team.names
  const pairPick = (side, pair, set) => [0, 1].map((k) => (
    <select key={k} value={pair[k]} onChange={(e) => { const x = [...pair]; x[k] = e.target.value; set(x) }}>
      {t.team.lineups[side].map((p) => <option key={p} value={p}>{p}</option>)}
    </select>
  ))
  const status = s.winner !== null ? `${s.winner === 0 ? na : nb} wins${s.by === 'games' ? ' on games' : s.by === 'sets' ? ' on sets (games equal)' : ' the super tie-break'}`
    : s.needsDecider ? 'Games and sets are equal: a super tie-break to 10 decides' : `${s.played} of ${s.total} sets played`
  return (
    <div className="panel team-score">
      <div className="team-board">
        <div className={s.winner === 0 ? 'win' : ''}><span>{na}</span><b>{s.games[0]}</b><small>{s.won[0]} sets</small></div>
        <div className="team-vs">games</div>
        <div className={s.winner === 1 ? 'win' : ''}><span>{nb}</span><b>{s.games[1]}</b><small>{s.won[1]} sets</small></div>
      </div>
      <div className={s.winner !== null ? 'up' : 'muted'}>{status}</div>
      {edit && s.needsDecider && !s.decider && (
        <div className="hint">
          <p>Each captain chooses a pair for the super tie-break.</p>
          <div className="row">{na}: {pairPick(0, pa, setPa)} · {nb}: {pairPick(1, pb, setPb)}
            <button className="primary small" onClick={() => { try { onSave(addDecider(t, pa, pb)); setErr('') } catch (e) { setErr(e.message) } }}>Add super tie-break</button></div>
          {err && <div className="error">{err}</div>}
        </div>
      )}
    </div>
  )
}
