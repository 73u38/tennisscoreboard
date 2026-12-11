// Startomic matchmaking screens: challenge a team (search by name) or post an open slot, the "Find an opponent" board,
// and every challenge of the own teams: answer, sealed lineups, "I play", reveal and the team match.
import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { hostMatch, loadChallenge, revealChallenge, saveLineup, sendChallenge, setBookingOpponent, setPick, updateChallenge } from '../lib/cloud.js'
import { STATUS, bookingCode, bookingLegs, hourLabel, liveStatus } from '../lib/booking.js'
import { useBookingFormat } from '../lib/brands.js'
import { formatName, sizeName } from '../lib/brand.js'
import { newTeamMatch, teamPlan } from '../lib/team.js'
import { ANSWER_HOURS, LATE_HOURS, LOCK_HOURS, WARN_GAP, boardSlots, challengeState, clashes, lineupProblem, lockSteps, ratingGap, searchTeams, timeLeft, urgency } from '../lib/challenge.js'
import Icon from '../components/Icon.jsx'
import { readLocal, writeLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'

const lvl = (r) => (r ? r.rating.toFixed(2) : '–')
const when = (ms) => new Date(ms).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const where = (c) => `${when(Date.parse(`${c.date}T${c.time}`))}${c.venue ? ` · ${c.venue}` : ''}`

function Warning({ gap, ra, rb, na, nb }) {
  return (
    <div className="hint warn">⚠ The team ratings differ by <b>{gap.toFixed(2)}</b> ({na} {ra.toFixed(2)} · {nb} {rb.toFixed(2)}). The match is
      allowed: the stronger team gains little when it wins and loses a lot when it loses.</div>
  )
}

/** A captain challenges another team, found by its name, or posts an open slot on the board, for a court his team booked. */
export function NewChallenge({ captainOf, teams, rate, sizeOf = () => 0, byId, bookings, challenges, venues }) {
  const [f, setF] = useState({ booking: '', q: '', opp: '', board: false })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const set = (x) => { setF({ ...f, ...x }); setErr(''); setDone('') }
  // a booking serves one challenge at a time
  const used = new Set(challenges.filter((c) => ['open', 'sent', 'accepted', 'revealed'].includes(challengeState(c, { a: c.locks[0], b: c.locks[1] }).phase)).map((c) => c.booking))
  const free = bookings.filter((b) => !used.has(b.id) && !b.opponent)
  const bk = free.find((b) => b.id === f.booking) || free[0]
  const mine = bk && captainOf.find((t) => t.id === bk.team)
  const fmtOf = useBookingFormat(venues)
  const fi = fmtOf(bk)
  const n = fi ? fi.size : 0
  const venueName = (b) => venues.find((v) => v.id === b.venue)?.name || ''
  const opp = !f.board && mine && teams.find((t) => t.id === f.opp && t.id !== mine.id)
  // a team only meets teams of its own format (teams from before 2.36.0 without one: any)
  const sameFormat = teams.filter((t) => [0, n].includes(sizeOf(t)))
  const found = mine && f.q.trim() ? searchTeams(sameFormat, f.q, [mine.id]).slice(0, 8) : []
  const gap = opp ? ratingGap(rate(mine.id, n), rate(opp.id, n)) : null
  const plan = n ? teamPlan(n, 30, bookingLegs(bk)) : null
  const send = async () => {
    setErr(''); setBusy(true)
    try {
      if (!bk) throw new Error('Book a partner court first')
      if (mine.members.length < n) throw new Error(`${mine.name} needs at least ${n} players for ${fi.label}`)
      if (!f.board && !opp) throw new Error('Search and choose the team you challenge, or post the match on the board')
      if (opp && opp.members.length < n) throw new Error(`${opp.name} has fewer than ${n} players`)
      await sendChallenge({ team: mine, opp: f.board ? null : opp, booking: bk, venueName: venueName(bk) })
      setDone(f.board ? 'Posted on the board. Any team can take it.' : `Challenge sent to ${opp.name}. They have ${ANSWER_HOURS} hours to answer.`)
      setF({ ...f, booking: '', q: '', opp: '' })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>Challenge a team</h2>
      {!bk ? <p className="muted">A challenge is played on a court your team booked. Book a partner court above; every booking without an opponent
        can be used for one challenge.</p> : (
        <>
          <label>Your booking<select value={bk.id} onChange={(e) => set({ booking: e.target.value, opp: '' })}>
            {free.map((b) => <option key={b.id} value={b.id}>{bookingCode(b.id)} · {captainOf.find((t) => t.id === b.team)?.name} · {fmtOf(b)?.label} · {b.date} {hourLabel(b.hour)} · {venueName(b)}{b.status === 'pending' ? ' · waiting for the court' : ''}</option>)}
          </select></label>
          <div className="row">
            <button className={!f.board ? 'primary small' : 'small'} onClick={() => set({ board: false })}>Challenge a team</button>
            <button className={f.board ? 'primary small' : 'small'} onClick={() => set({ board: true, opp: '' })}>Post on Find an opponent</button>
          </div>
          {!f.board && !opp && (
            <>
              <label>Search team name<input value={f.q} placeholder="Type a team name" onChange={(e) => set({ q: e.target.value })} /></label>
              {f.q.trim() && !found.length && <p className="muted">No {sizeName(n)} team with that name.</p>}
              {found.length > 0 && (
                <ul className="plain pick-list">
                  {found.map((t) => {
                    const g = ratingGap(rate(mine.id, n), rate(t.id, n))
                    return (
                      <li key={t.id}>
                        <button className="link" disabled={t.members.length < n} onClick={() => set({ opp: t.id })}><b>{t.name}</b></button>
                        <span className="muted"> · captain {byId[t.owner]?.name || '?'} · {t.members.length} players · {sizeName(n)} {rate(t.id, n).toFixed(2)}
                          {t.members.length < n ? ' · too few players' : g.warn ? ' · ⚠ rating far apart' : ''}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
          {opp && (
            <div className="row">
              <span>Opponent: <b>{opp.name}</b> <span className="muted">· {sizeName(n)} rating {rate(opp.id, n).toFixed(2)}</span></span>
              <button className="link" onClick={() => set({ opp: '' })}>change</button>
            </div>
          )}
          {f.board && <p className="muted">Your booking appears on Find an opponent. Any captain can take it with a team of at least {n} players;
            teams with a similar rating see it first.</p>}
          {gap?.warn && <Warning gap={gap.gap} ra={rate(mine.id, n)} rb={rate(opp.id, n)} na={mine.name} nb={opp.name} />}
          {plan && <p className="muted">{fi.label}: {plan.sets} sets on {plan.courts} court{plan.courts > 1 ? 's' : ''}.
            Each captain picks his own lineup; the other team only sees it once both are locked ({LOCK_HOURS ? `${LOCK_HOURS} hours before the start` : 'before the start'} at the
            latest) and the venue confirmed the booking.</p>}
          {err && <div className="error">{err}</div>}
          <button className="primary" disabled={busy} onClick={send}>{f.board ? 'Post the match' : 'Send challenge'}</button>
        </>
      )}
      {done && <div className="hint">{done}</div>}
    </div>
  )
}

/** Open slots of other teams; a captain takes one with his team. */
export function Board({ challenges, captainOf, rate, sizeOf = () => 0 }) {
  const [team, setTeam] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = captainOf.find((t) => t.id === team) || captainOf[0]
  // only open matches of the format of the team you play with
  const size = mine ? sizeOf(mine) : 0
  const slots = boardSlots(challenges, captainOf.map((t) => t.id), rate, (n) => (mine ? rate(mine.id, n) : NaN)).filter(({ c }) => !size || c.n === size)
  const take = async (c) => {
    setErr(''); setBusy(true)
    try {
      if (mine.members.length < c.n) throw new Error(`${mine.name} needs at least ${c.n} players for ${sizeName(c.n)}`)
      await updateChallenge(c, 'accepted', { team: mine })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>Find an opponent</h2>
      {captainOf.length > 1 && (
        <label className="narrow">Play with<select value={mine.id} onChange={(e) => setTeam(e.target.value)}>
          {captainOf.map((t) => <option key={t.id} value={t.id}>{t.name}{sizeOf(t) ? ` · ${sizeName(sizeOf(t))}` : ''}</option>)}</select></label>
      )}
      {!slots.length && <p className="muted">No open {size ? `${sizeName(size)} ` : ''}matches right now. Post one yourself under Challenge a team.</p>}
      {slots.map(({ c, gap, warn }) => (
        <div key={c.id} className="t-item">
          <b>{c.names[0]}</b>
          <span className="muted">{formatName(c.n)} · {where(c)} · rating {rate(c.a, c.n).toFixed(2)}
            {warn ? ` · ⚠ ${gap.toFixed(2)} apart` : ''}</span>
          {mine && <button className="small" disabled={busy} onClick={() => take(c)}>Play with {mine.name}</button>}
        </div>
      ))}
      {slots.some((x) => x.warn) && <p className="muted">⚠ = team ratings more than {WARN_GAP} apart. You can still play.</p>}
      {err && <div className="error">{err}</div>}
    </div>
  )
}

const PHASE = {
  open: 'On the board, waiting for an opponent', sent: 'Waiting for an answer',
  accepted: 'Accepted · lineups', declined: 'Declined', cancelled: 'Cancelled', revealed: 'Lineups revealed',
  expired: 'Expired without an answer', walkover: 'Walkover',
}

/** All challenges of the own teams (as captain or player), newest match first. */
export function Challenges({ challenges, teams, uid, byId, ratings, rate, bookings, venues }) {
  const mineIds = teams.filter((t) => !t.deleted && t.members.includes(uid)).map((t) => t.id)
  const list = challenges.filter((c) => mineIds.includes(c.a) || mineIds.includes(c.b))
  const now = Date.now()
  const active = (c) => { const st = challengeState(c, { a: c.locks[0], b: c.locks[1] }, now); return ['open', 'sent', 'accepted'].includes(st.phase) || st.late }
  const sorted = [...list].sort((x, y) => (active(y) ? 1 : 0) - (active(x) ? 1 : 0) || `${y.date}${y.time}`.localeCompare(`${x.date}${x.time}`))
  const [all, setAll] = useState(false)
  const shown = all ? sorted : sorted.filter((c, i) => active(c) || i < 3)
  return (
    <div className="panel">
      <h2>Your challenges</h2>
      {!list.length && <p className="muted">None yet.</p>}
      {shown.map((c) => <ChallengeCard key={c.id} c={c} teams={teams} uid={uid} byId={byId} ratings={ratings} rate={rate} all={challenges} booking={bookings.find((b) => b.id === c.booking)} venues={venues} />)}
      {shown.length < sorted.length && <button className="link" onClick={() => setAll(true)}>Show all {sorted.length}</button>}
    </div>
  )
}

function ChallengeCard({ c, teams, uid, byId, ratings, rate, all, booking, venues = [] }) {
  const fi = useBookingFormat(venues)(booking)
  const teamOf = (side) => teams.find((t) => t.id === (side === 'a' ? c.a : c.b))
  const [ta, tb] = [teamOf('a'), teamOf('b')]
  const capSide = ta?.owner === uid ? 'a' : tb?.owner === uid ? 'b' : null
  const memberSides = ['a', 'b'].filter((s) => teamOf(s)?.members.includes(uid))
  const st = challengeState(c, { a: c.locks[0], b: c.locks[1] })
  const [info, setInfo] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const needsInfo = ['accepted', 'revealed'].includes(c.status)
  const reload = async () => {
    try {
      const uids = capSide ? teamOf(capSide).members : []
      setInfo(await loadChallenge(c, uids))
    } catch (e) { setErr(e.message) }
  }
  useEffect(() => { if (needsInfo) reload() }, [c.status, c.locks.join(), c.updatedAt])   // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (fn) => {
    setErr(''); setBusy(true)
    try { await fn(); if (needsInfo) await reload() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const name = (id) => byId[id]?.name || '?'
  const make = (ch, lineups) => {
    const la = lineups.a.players.map(name)
    const lb = lineups.b.players.map(name)
    const profiles = Object.fromEntries([...lineups.a.players, ...lineups.b.players].map((id) => [name(id), id]))
    return newTeamMatch({ teamA: { id: ch.a, name: ch.names[0] }, teamB: { id: ch.b, name: ch.names[1] }, lineupA: la, lineupB: lb, profiles,
      venue: ch.venue, date: ch.date, time: ch.time, legs: fi?.legs, winBy: fi?.winBy, label: fi?.label, brand: fi?.brand })
  }
  const gap = c.b ? ratingGap(rate(c.a, c.n), rate(c.b, c.n)) : null
  const court = booking ? liveStatus(booking) : null
  const confirmed = court === 'confirmed' || court === 'done'
  // lineups can be picked and locked before the start, or afterwards when the match was played on the confirmed court
  const late = st.late && court === 'confirmed'   // the rules reveal only on a confirmed (not yet 'played') booking
  const lineupsOpen = st.phase === 'accepted' || late
  // the home captain names the opponent on his booking once the challenge is accepted
  useEffect(() => {
    if (capSide === 'a' && booking && ['accepted', 'revealed'].includes(c.status) && c.b && booking.opponent !== c.b
      && ['pending', 'confirmed'].includes(booking.status)) setBookingOpponent(booking.id, c.b).catch(() => {})
  }, [c.status, c.b, booking?.opponent, booking?.status])   // eslint-disable-line react-hooks/exhaustive-deps
  const hasMatch = !!readLocal(`tournament:${c.match}`)
  return (
    <div className="challenge">
      <div className="t-item">
        <b>{c.names[0]} vs {c.names[1] || '…'}</b>
        <span className="muted">{fi?.label || formatName(c.n)} · {where(c)}</span>
      </div>
      <div className="muted">{late ? 'Not entered yet' : PHASE[st.phase] || st.phase}
        {st.phase === 'sent' && ` · ${c.names[1]} answers by ${when(st.answerBy)}`}
        {st.phase === 'walkover' && !late && (st.walkover === 'none' ? ' · no lineup was locked in time, the match does not count'
          : ` · ${c.names[st.walkover === 'a' ? 0 : 1]} wins, the other lineup was not locked ${LOCK_HOURS ? `${LOCK_HOURS} hours before the start` : 'before the start'}. Ratings do not change.`)}
      </div>
      {court && <div className="muted">Court booking {bookingCode(c.booking)}: <b>{court === 'expired' ? 'expired, the venue did not confirm in time' : STATUS[court]}</b>
        {court === 'pending' && ' · the lineups are revealed once the venue confirmed'}</div>}
      {gap?.warn && ['sent', 'accepted'].includes(st.phase) && (
        <Warning gap={gap.gap} ra={rate(c.a, c.n)} rb={rate(c.b, c.n)} na={c.names[0]} nb={c.names[1]} />
      )}

      {st.phase === 'sent' && capSide === 'b' && (
        <div className="row">
          <button className="primary small" disabled={busy} onClick={() => run(() => updateChallenge(c, 'accepted'))}>Accept</button>
          <button className="small" disabled={busy} onClick={() => run(() => updateChallenge(c, 'declined'))}>Decline</button>
        </div>
      )}
      {lineupsOpen && <LockPanel c={c} st={st} late={late} info={info} side={capSide || memberSides[0]} captain={!!capSide}
        owner={teamOf(capSide || memberSides[0])?.owner} byId={byId} />}
      {lineupsOpen && info && (
        <div className="versus">
          {['a', 'b'].map((side, i) => (
            <div key={side} className="versus-team">
              <b>{c.names[i]}</b>
              {capSide === side ? (
                <LineupEditor c={c} side={side} team={teamOf(side)} info={info} uid={uid} byId={byId} ratings={ratings} busy={busy} run={run} />
              ) : memberSides.includes(side) && info.lineups[side] ? (
                <ol>{info.lineups[side].players.map((p) => <li key={p}>{byId[p]?.name || '?'}</li>)}</ol>
              ) : (
                <div><LockPill on={c.locks[i]} />{!memberSides.includes(side) && <p className="muted">Their players stay hidden until both lineups are locked.</p>}</div>
              )}
            </div>
          )).flatMap((x, i) => (i ? [<div key="vs" className="versus-vs">VS</div>, x] : [x]))}
        </div>
      )}
      {lineupsOpen && info && <MyPick c={c} capSide={capSide} info={info} uid={uid} all={all} busy={busy} run={run} />}
      {st.phase === 'accepted' && c.locks[0] && c.locks[1] && capSide && !confirmed && booking && (
        <p className="muted">Both lineups are locked. They are revealed once the venue confirmed the court booking.</p>)}
      {lineupsOpen && c.locks[0] && c.locks[1] && capSide && (confirmed || !booking) && (
        <button className="primary" disabled={busy} onClick={() => run(async () => { const t = await revealChallenge(c, make); if (t) go(`/padel/${t.id}`) })}>
          {late ? 'Reveal lineups and enter the scores' : 'Reveal lineups and start the team match'}</button>
      )}

      {c.status === 'revealed' && info?.lineups.a && info?.lineups.b && (
        <div className="versus">
          <div className="versus-team"><b>{c.names[0]}</b><ol>{info.lineups.a.players.map((p) => <li key={p}>{name(p)} <span className="muted">{lvl(ratings[p])}</span></li>)}</ol></div>
          <div className="versus-vs">VS</div>
          <div className="versus-team"><b>{c.names[1]}</b><ol>{info.lineups.b.players.map((p) => <li key={p}>{name(p)} <span className="muted">{lvl(ratings[p])}</span></li>)}</ol></div>
        </div>
      )}
      {c.status === 'revealed' && hasMatch && <a href={`#/padel/${c.match}`}><b>Open the team match →</b></a>}
      {c.status === 'revealed' && !hasMatch && c.host === uid && (
        <button className="primary" disabled={busy} onClick={() => run(async () => { const t = await hostMatch(c, make); go(`/padel/${t.id}`) })}>Create the team match</button>
      )}
      {c.status === 'revealed' && !hasMatch && c.host !== uid && <p className="muted">The team match appears here after the next sync.</p>}

      {['open', 'sent', 'accepted'].includes(st.phase) && capSide && (
        <button className="link danger" disabled={busy} onClick={async () => (await ask('Cancel this match?', { danger: true, ok: 'Yes, cancel', cancel: 'No' })) && run(() => updateChallenge(c, 'cancelled'))}>Cancel match</button>
      )}
      {err && <div className="error">{err}</div>}
    </div>
  )
}

function LockPill({ on, name }) {
  return (
    <span className={`lock-pill ${on ? 'on' : 'off'}`}>
      <Icon name={on ? 'lock' : 'unlock'} size={16} />{name && <b>{name}:</b>} {on ? 'Locked' : 'Not locked yet'}
    </span>
  )
}

const STEP_TEXT = {
  pick: (n, cap) => (cap ? `Pick your ${n} players and tap Save, ask players` : `Your captain picks ${n} players`),
  confirm: (n, cap) => (cap ? 'Every picked player taps “I play” on this page' : 'If you are picked: tap “I play” below'),
  lock: (n, cap, by) => `${cap ? 'Tap' : 'Your captain taps'} Lock lineup before ${by}`,
  reveal: () => 'Both teams locked and the court confirmed: the lineups are revealed and you play',
}

/** The lineup lock made visible: deadline, which team locked, the four steps and how it works (2.38.0). */
function LockPanel({ c, st, late, info, side, captain, owner, byId }) {
  const until = late ? st.lateUntil : st.lockBy
  const level = urgency(until)
  const mine = side === 'a' ? 0 : 1
  const lineup = info?.lineups[side]
  const { steps, waiting } = lockSteps({ n: c.n, players: lineup?.players || [], locked: c.locks[mine], picks: info?.picks || {}, side,
    captain: owner, revealed: c.status === 'revealed' })
  return (
    <section className="lock-panel" aria-label="Lineup lock">
      <div className={`lock-deadline level-${level}`}>
        <Icon name="clock" size={20} />
        <span>{late ? <>Played anyway? Lock both lineups and enter the scores before <b>{when(until)}</b></> : <>Lock lineups before <b>{when(until)}</b></>}</span>
        <span className="lock-left">{timeLeft(until)}</span>
      </div>
      <div className="lock-pills">
        <LockPill on={c.locks[0]} name={c.names[0]} />
        <LockPill on={c.locks[1]} name={c.names[1]} />
      </div>
      {side && (
        <ol className="lock-steps">
          {steps.map(({ key, state }, i) => (
            <li key={key} className={`step-${state}`}>
              <span className="lock-step-no">{state === 'done' ? <Icon name="check" size={16} label="done" /> : i + 1}</span>
              <span>{STEP_TEXT[key](c.n, captain, when(until))}
                {key === 'confirm' && state === 'now' && captain && waiting.length > 0 && <> · waiting for <b>{waiting.map((p) => byId[p]?.name || '?').join(', ')}</b></>}
                {state === 'now' && <em className="lock-now"> now</em>}</span>
            </li>
          ))}
        </ol>
      )}
      <details className="lock-help">
        <summary><Icon name="help" size={18} /> How does the lineup lock work?</summary>
        <ul>
          <li>Each captain picks the players in order: 1-2, 2-3 … are the pairs. Nobody outside the team sees it.</li>
          <li>Every picked player opens this match and taps <b>“I play”</b>. So nobody is put in a match without agreeing, and nobody plays for two teams at the same time.</li>
          <li>When everyone tapped “I play”, the captain taps <b>Lock lineup</b>. A locked lineup cannot be changed unless the captain unlocks it.</li>
          <li>Both lineups stay hidden until both teams locked; then they are revealed together, so nobody can react to the other lineup.</li>
          <li><b>Lock before the start.</b> A team that has not locked at the start time loses by walkover (ratings do not change). Played anyway? Both captains can still lock and enter the scores for {LATE_HOURS} hours.</li>
        </ul>
      </details>
    </section>
  )
}

const pickLabel = (p, side) => (p === side ? '✓ plays' : p ? 'not available' : 'waiting for “I play”')

/** The captain's own lineup: places 1 … N in order (1-2, 2-3 … are the pairs). Sealed until both teams locked. */
function LineupEditor({ c, side, team, info, uid, byId, ratings, busy, run }) {
  const saved = info.lineups[side]
  const [players, setPlayers] = useState(saved?.players || [])
  useEffect(() => { if (saved) setPlayers(saved.players) }, [saved?.players.join()])   // eslint-disable-line react-hooks/exhaustive-deps
  const locked = !!saved?.locked
  const list = Array.from({ length: c.n }, (_, i) => players[i] || '')
  const picks = { ...info.picks, [uid]: info.picks[uid] || side }   // the captain's own "I play" is added when he locks
  const problem = lineupProblem(list, c.n, picks, side)
  const pick = (i, v) => { const x = [...list]; x[i] = v; setPlayers(x) }
  return (
    <div>
      {list.map((p, i) => (
        <label key={i}>{i + 1}
          <select value={p} disabled={locked} onChange={(e) => pick(i, e.target.value)}>
            <option value="">–</option>
            {team.members.filter((id) => id === p || !list.includes(id)).map((id) => (
              <option key={id} value={id} disabled={info.picks[id] && info.picks[id] !== side}>
                {byId[id]?.name || '?'} · {lvl(ratings[id])} · {id === uid ? 'you' : pickLabel(info.picks[id], side)}</option>
            ))}
          </select>
        </label>
      ))}
      <p className="muted">Pairs: {c.n === 2 ? '1-2' : c.n === 4 ? (side === 'b' ? '1-2, 3-4, then 1-4, 2-3' : '1-2, 3-4, then 1-3, 2-4') : `1-2, 2-3 … ${c.n}-1`}. Only your team sees this lineup until both teams locked.</p>
      {locked ? (
        <div className="lock-banner" role="status">
          <Icon name="lock" size={22} />
          <span><b>Lineup locked.</b> These players are fixed. The other team sees them once both lineups are locked.</span>
          <button className="small" disabled={busy} onClick={async () => (await ask('Unlock your lineup? Lock it again before the start, or your team loses by walkover.', { ok: 'Unlock' }))
            && run(() => saveLineup(c, side, list, false))}><Icon name="unlock" size={18} /> Unlock to change</button>
        </div>
      ) : (
        <>
          {problem === 'waiting' && <p className="lock-wait"><Icon name="clock" size={18} /><span>Waiting for “I play” from <b>{list.filter((p) => picks[p] !== side).map((p) => byId[p]?.name || '?').join(', ')}</b>. Tap Save, ask players so they see it.</span></p>}
          <div className="row lock-actions">
            <button className="small" disabled={busy || !['', 'waiting'].includes(problem)}
              onClick={() => run(() => saveLineup(c, side, list, false))}>Save, ask players</button>
            <button className="primary small" disabled={busy || problem !== ''} onClick={() => run(() => saveLineup(c, side, list, true))}><Icon name="lock" size={18} /> Lock lineup</button>
          </div>
          {problem !== '' && <p className="muted">{problem === 'waiting' ? 'Lock lineup works once every player tapped “I play”.' : `${problem}, then tap Save, ask players.`}</p>}
        </>
      )}
    </div>
  )
}

/** A player picked by his captain says "I play" (once per match, for one side only) or takes it back. */
function MyPick({ c, capSide, info, uid, all, busy, run }) {
  const sides = ['a', 'b'].filter((s) => s !== capSide && info.lineups[s]?.players.includes(uid))
  if (!sides.length) return null
  const mine = info.picks[uid]
  const team = (s) => c.names[s === 'a' ? 0 : 1]
  const playing = all.filter((o) => ['accepted', 'revealed'].includes(o.status) && readLocal('challenge.picks', {})[o.id])
  const play = (s) => run(async () => {
    const busyThen = clashes(c, playing)
    if (busyThen.length) throw new Error(`You already play ${busyThen[0].names.join(' vs ')} at that time`)
    await setPick(c, s, true)
    writeLocal('challenge.picks', { ...readLocal('challenge.picks', {}), [c.id]: s })
  })
  const leave = (s) => run(async () => {
    await setPick(c, s, false)
    const p = readLocal('challenge.picks', {}); delete p[c.id]; writeLocal('challenge.picks', p)
  })
  if (mine === 'a' || mine === 'b') {
    return (
      <div className="hint pick-hint"><Icon name="checkCircle" size={20} /> <span>You said “I play” for <b>{team(mine)}</b>.
        {info.lineups[mine]?.locked ? ' Your captain locked the lineup.' : ' Your captain can lock the lineup once every player did the same.'}</span>
        {!info.lineups[mine]?.locked && <button className="small" disabled={busy} onClick={() => leave(mine)}>I can’t play</button>}</div>
    )
  }
  return (
    <div className="hint">{sides.map((s) => (
      <div key={s} className="pick-ask"><span>Your captain picked you for <b>{team(s)}</b>. Tap “I play” to confirm: the lineup can only be locked once every player did.</span>
        <button className="primary" disabled={busy} onClick={() => play(s)}><Icon name="check" size={18} /> I play for {team(s)}</button></div>
    ))}{sides.length > 1 && <span className="muted">You are in both teams: you can only play for one of them.</span>}</div>
  )
}
