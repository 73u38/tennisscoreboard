// Startomic matchmaking screens: challenge a team (search by name) or post an open slot, the "Find an opponent" board,
// and every challenge of the own teams: answer, sealed lineups, "I play", reveal and the team match.
import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { hostMatch, loadChallenge, revealChallenge, saveLineup, sendChallenge, setBookingOpponent, setPick, updateChallenge } from '../lib/cloud.js'
import { STATUS, bookingCode, courtList, bookingLegs, hourLabel, liveStatus } from '../lib/booking.js'
import { useBookingFormat } from '../lib/brands.js'
import { formatName, sizeName } from '../lib/brand.js'
import { canPlay, newTeamMatch, runsTeam, sideRun, teamLevel, teamPlan, vicesOf } from '../lib/team.js'
import { ANSWER_HOURS, LATE_HOURS, LOCK_HOURS, WARN_GAP, boardSlots, challengeState, clashes, lineupProblem, lockSteps, matchText, ratingGap, searchTeams, timeLeft, upcomingMatches, urgency } from '../lib/challenge.js'
import { shareText } from '../lib/native.js'
import Icon from '../components/Icon.jsx'
import { Level } from '../components/ui.jsx'
import { levelName } from '../lib/rating.js'
import { ProfileNeeded, useOwnGaps } from '../components/Social.jsx'
import { profileGaps, showsRating, showsTeamRating } from '../lib/social.js'
import { useAccount } from '../lib/cloud.js'
import { readLocal, writeLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'

const lvl = (r, shown) => (r ? `${shown ? `${r.rating.toFixed(2)} ` : ''}${levelName(r.rating)}` : '–')   // in a drop-down list: text only
const when = (ms) => new Date(ms).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const where = (c) => `${when(Date.parse(`${c.date}T${c.time}`))}${c.venue ? ` · ${c.venue}` : ''}`

/** numbers false: a team has a private player, so no averages and no difference. */
function Warning({ gap, ra, rb, na, nb, numbers = true }) {
  if (!numbers) return <div className="hint warn">{_t('⚠ The average player levels are far apart. The match is allowed: stronger players gain little when they win and lose a lot when they lose.')}</div>
  return (
    <div className="hint warn">{_t('⚠ The average player levels differ by')} <b>{gap.toFixed(2)}</b> ({na} {ra.toFixed(2)} · {nb} {rb.toFixed(2)}{_t('). The match is allowed: stronger players gain little when they win and lose a lot when they lose.')}</div>
  )
}

/** A captain challenges another team, found by its name, or posts an open slot on the board, for a court his team booked. */
export function NewChallenge({ captainOf, teams, rate, secret, byId, bookings, challenges, venues }) {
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
  // teams have no format (2.47.0): every team can be found; too small rosters are marked
  const found = mine && f.q.trim() ? searchTeams(teams, f.q, [mine.id]).slice(0, 8) : []
  const gap = opp ? ratingGap(rate(mine.id, n), rate(opp.id, n)) : null
  const plan = n ? teamPlan(n, 30, bookingLegs(bk)) : null
  const send = async () => {
    setErr(''); setBusy(true)
    try {
      if (!bk) throw new Error(_t('Book a partner court first'))
      if (mine.members.length < n) throw new Error(_t('{0} needs at least {1} players for {2}', [mine.name, n, fi.label]))
      if (!f.board && !opp) throw new Error(_t('Search and choose the team you challenge, or post the match on the board'))
      if (opp && opp.members.length < n) throw new Error(_t('{0} has fewer than {1} players', [opp.name, n]))
      await sendChallenge({ team: mine, opp: f.board ? null : opp, booking: bk, venueName: venueName(bk) })
      setDone(f.board ? _t('Posted on the board. Any team can take it.') : _t('Challenge sent to {0}. They have {1} hours to answer.', [opp.name, ANSWER_HOURS]))
      setF({ ...f, booking: '', q: '', opp: '' })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{_t('Challenge a team')}</h2>
      {!bk ? <p className="muted">{_t('A challenge is played on a court your team booked. Book a partner court under Booking; every booking without an opponent can be used for one challenge.')}</p> : (
        <>
          <label>{_t('Your booking')}<select value={bk.id} onChange={(e) => set({ booking: e.target.value, opp: '' })}>
            {free.map((b) => <option key={b.id} value={b.id}>{bookingCode(b.id)} · {captainOf.find((t) => t.id === b.team)?.name} · {fmtOf(b)?.label} · {b.date} {hourLabel(b.hour)} · {venueName(b)}{b.status === 'pending' ? _t(' · waiting for the court') : ''}</option>)}
          </select></label>
          <div className="row">
            <button className={!f.board ? 'primary small' : 'small'} onClick={() => set({ board: false })}>{_t('Challenge a team')}</button>
            <button className={f.board ? 'primary small' : 'small'} onClick={() => set({ board: true, opp: '' })}>{_t('Post on Find an opponent')}</button>
          </div>
          {!f.board && !opp && (
            <>
              <label>{_t('Search team name')}<input value={f.q} placeholder={_t('Type a team name')} onChange={(e) => set({ q: e.target.value })} /></label>
              {f.q.trim() && !found.length && <p className="muted">{_t('No team with that name.')}</p>}
              {found.length > 0 && (
                <ul className="plain pick-list">
                  {found.map((t) => {
                    const g = ratingGap(rate(mine.id, n), rate(t.id, n))
                    return (
                      <li key={t.id}>
                        <button className="link" disabled={t.members.length < n} onClick={() => set({ opp: t.id })}><b>{t.name}</b></button> <Level value={rate(t.id, n)} tierOnly={secret(t.id)} />
                        <span className="muted">{_t('captain')} {byId[t.owner]?.name || '?'} · {t.members.length} {_t('players')}
                          {t.members.length < n ? _t(' · too few players') : g.warn ? _t(' · ⚠ levels far apart') : ''}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </>
          )}
          {opp && (
            <div className="row">
              <span>{_t('Opponent:')} <b>{opp.name}</b> <Level value={rate(opp.id, n)} tierOnly={secret(opp.id)} /></span>
              <button className="link" onClick={() => set({ opp: '' })}>{_t('change')}</button>
            </div>
          )}
          {f.board && <p className="muted">{_t('Your booking appears on Find an opponent. Any captain can take it with a team of at least')} {n} {_t('players; teams with a similar average level see it first.')}</p>}
          {gap?.warn && <Warning gap={gap.gap} ra={rate(mine.id, n)} rb={rate(opp.id, n)} na={mine.name} nb={opp.name} numbers={!secret(mine.id) && !secret(opp.id)} />}
          {plan && <p className="muted">{fi.label}: {fi.bestOf ? _t('best of {0} on', [fi.bestOf]) : <>{plan.sets} {_t('sets on')}</>} {plan.courts} {_t('court')}{plan.courts > 1 ? _t('s') : ''}{_t('. Each captain picks his own lineup; the other team only sees it once both are locked (')}{LOCK_HOURS ? _t('{0} hours before the start', [LOCK_HOURS]) : _t('before the start')} {_t('at the latest) and the venue confirmed the booking.')}</p>}
          {err && <div className="error">{err}</div>}
          <button className="primary" disabled={busy} onClick={send}>{f.board ? _t('Post the match') : _t('Send challenge')}</button>
        </>
      )}
      {done && <div className="hint">{done}</div>}
    </div>
  )
}

/** Open slots of other teams; a captain takes one with his team. */
export function Board({ challenges, captainOf, rate, secret }) {
  const [team, setTeam] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const mine = captainOf.find((t) => t.id === team) || captainOf[0]
  // only open matches your team has enough players for
  const slots = boardSlots(challenges, captainOf.map((t) => t.id), rate, (n) => (mine ? rate(mine.id, n) : NaN)).filter(({ c }) => canPlay(mine, c.n))
  const take = async (c) => {
    setErr(''); setBusy(true)
    try {
      if (mine.members.length < c.n) throw new Error(_t('{0} needs at least {1} players for {2}', [mine.name, c.n, sizeName(c.n)]))
      await updateChallenge(c, 'accepted', { team: mine })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{_t('Find an opponent')}</h2>
      {captainOf.length > 1 && (
        <label className="narrow">{_t('Play with')}<select value={mine.id} onChange={(e) => setTeam(e.target.value)}>
          {captainOf.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.members.length} {_t('players')}</option>)}</select></label>
      )}
      {!slots.length && <p className="muted">{_t('No open matches right now. Post one yourself under Challenge a team.')}</p>}
      {slots.map(({ c, gap, warn }) => (
        <div key={c.id} className="t-item">
          <b>{c.names[0]}</b> <Level value={rate(c.a, c.n)} tierOnly={secret(c.a)} />
          <span className="muted">{formatName(c.n)} · {where(c)}
            {!warn ? '' : secret(c.a) || secret(mine?.id) ? _t(' · ⚠ levels far apart') : _t(' · ⚠ {0} apart', [gap.toFixed(2)])}</span>
          {mine && <button className="small" disabled={busy} onClick={() => take(c)}>{_t('Play with')} {mine.name}</button>}
        </div>
      ))}
      {slots.some((x) => x.warn) && <p className="muted">{_t('⚠ = average player levels more than')} {WARN_GAP} {_t('apart. You can still play.')}</p>}
      {err && <div className="error">{err}</div>}
    </div>
  )
}

const PHASE = {
  open: _t('On the board, waiting for an opponent'), sent: _t('Waiting for an answer'),
  accepted: _t('Accepted · lineups'), declined: _t('Declined'), cancelled: _t('Cancelled'), revealed: _t('Lineups revealed'),
  expired: _t('Expired without an answer'), walkover: _t('Walkover'),
}

/** All challenges of the own teams (as captain or player), newest match first. */
export function Challenges({ challenges, teams, uid, byId, ratings, rate, secret, bookings, venues }) {
  const mineIds = teams.filter((t) => !t.deleted && t.members.includes(uid)).map((t) => t.id)
  const list = challenges.filter((c) => mineIds.includes(c.a) || mineIds.includes(c.b))
  const now = Date.now()
  const active = (c) => { const st = challengeState(c, { a: c.locks[0], b: c.locks[1] }, now); return ['open', 'sent', 'accepted'].includes(st.phase) || st.late }
  // running matches first, the soonest on top; finished ones after, the newest first
  const at = (c) => `${c.date}${c.time}`
  const sorted = [...list].sort((x, y) => (active(y) ? 1 : 0) - (active(x) ? 1 : 0) || (active(x) ? at(x).localeCompare(at(y)) : at(y).localeCompare(at(x))))
  const [all, setAll] = useState(false)
  const shown = all ? sorted : sorted.filter((c, i) => active(c) || i < 3)
  // only the first match that waits for this player is open; the others show one line each and open on a tap
  const first = shown.find((c) => needsMe(c, teams, uid, now))?.id
  const waiting = shown.filter((c) => needsMe(c, teams, uid, now)).length
  return (
    <div className="panel" id="rt-challenges">
      <h2>{_t('Your challenges')}{waiting > 0 && <span className="count-badge">{waiting}</span>}</h2>
      {!list.length && <p className="muted">{_t('None yet.')}</p>}
      {shown.map((c) => <ChallengeCard key={c.id} c={c} teams={teams} uid={uid} byId={byId} ratings={ratings} rate={rate} secret={secret} all={challenges}
        booking={bookings.find((b) => b.id === c.booking)} venues={venues} startOpen={c.id === first} />)}
      {shown.length < sorted.length && <button className="link" onClick={() => setAll(true)}>{_t('Show all')} {sorted.length}</button>}
    </div>
  )
}

/** How many matches of this player's teams wait for something from them (the count on the Challenges tile). */
export function challengesWaiting(challenges, teams, uid, now = Date.now()) {
  const mineIds = teams.filter((t) => !t.deleted && t.members.includes(uid)).map((t) => t.id)
  return challenges.filter((c) => (mineIds.includes(c.a) || mineIds.includes(c.b)) && needsMe(c, teams, uid, now)).length
}

/** Does this match wait for something from this player: an answer, "I play", a lock or the reveal? */
function needsMe(c, teams, uid, now = Date.now()) {
  const t = (id) => teams.find((x) => x.id === id)
  const capSide = sideRun(t(c.a), t(c.b), uid)
  const st = challengeState(c, { a: c.locks[0], b: c.locks[1] }, now)
  if (st.phase === 'sent') return runsTeam(t(c.b), uid)
  if (st.phase === 'accepted' || st.late) {
    if (capSide) return !c.locks[capSide === 'a' ? 0 : 1] || (c.locks[0] && c.locks[1])
    return true   // a player: maybe "I play"
  }
  return false
}

/** The one line of a closed match card: what state it is in, in a few words. */
function summaryState(c, st, late, answers) {
  if (st.phase === 'sent') return answers ? [_t('Your answer'), 'now'] : [_t('Waiting for an answer'), 'wait']
  if (st.phase === 'accepted' || late) {
    const k = (c.locks[0] ? 1 : 0) + (c.locks[1] ? 1 : 0)
    if (k === 2) return [_t('Both locked'), 'ok']
    const until = late ? st.lateUntil : st.lockBy
    return [_t('{0}/2 locked · {1}', [k, timeLeft(until)]), urgency(until) === 'ok' ? 'wait' : 'now']
  }
  return [PHASE[st.phase] || st.phase, 'done']
}

/** Average level and tier of both teams of a match, in the order of the names above it. */
function TeamLevels({ c, rate, secret }) {
  return <span className="ch-levels"><Level value={rate(c.a, c.n)} tierOnly={secret(c.a)} />{c.b && <> <span className="muted">{_t('vs')}</span> <Level value={rate(c.b, c.n)} tierOnly={secret(c.b)} /></>}</span>
}

function ChallengeCard({ c, teams, uid, byId, ratings, rate, secret, all, booking, venues = [], startOpen = false }) {
  const fi = useBookingFormat(venues)(booking)
  const teamOf = (side) => teams.find((t) => t.id === (side === 'a' ? c.a : c.b))
  const [ta, tb] = [teamOf('a'), teamOf('b')]
  const capSide = sideRun(ta, tb, uid)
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
    if (runsTeam(ta, uid) && booking && ['accepted', 'revealed'].includes(c.status) && c.b && booking.opponent !== c.b
      && ['pending', 'confirmed'].includes(booking.status)) setBookingOpponent(booking.id, c.b).catch(() => {})
  }, [c.status, c.b, booking?.opponent, booking?.status])   // eslint-disable-line react-hooks/exhaustive-deps
  const hasMatch = !!readLocal(`tournament:${c.match}`)
  const [open, setOpen] = useState(startOpen)
  const [label, tone] = summaryState(c, st, late, runsTeam(tb, uid))
  return (
    <details className="challenge" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="ch-title"><b>{c.names[0]} {_t('vs')} {c.names[1] || '…'}</b>
          <span className="muted">{fi?.label || formatName(c.n)} · {where(c)}</span></span>
        <span className={`ch-state tone-${tone}`}>{label}</span>
        <TeamLevels c={c} rate={rate} secret={secret} />
      </summary>
      {open && <>
      <div className="muted">{late ? _t('Not entered yet') : PHASE[st.phase] || st.phase}
        {st.phase === 'sent' && _t(' · {0} answers by {1}', [c.names[1], when(st.answerBy)])}
        {st.phase === 'walkover' && !late && (st.walkover === 'none' ? _t(' · no lineup was locked in time, the match does not count')
          : _t(' · {0} wins, the other lineup was not locked {1}. Ratings do not change.', [c.names[st.walkover === 'a' ? 0 : 1], LOCK_HOURS ? `${LOCK_HOURS} hours before the start` : 'before the start']))}
      </div>
      {court && <div className="muted">{_t('Court booking')} {bookingCode(c.booking)}: <b>{court === 'expired' ? _t('expired, the venue did not confirm in time') : STATUS[court]}</b> · {courtList(venues.find((v) => v.id === booking.venue), booking.courts)}
        {court === 'pending' && _t(' · the lineups are revealed once the venue confirmed')}</div>}
      {gap?.warn && ['sent', 'accepted'].includes(st.phase) && (
        <Warning gap={gap.gap} ra={rate(c.a, c.n)} rb={rate(c.b, c.n)} na={c.names[0]} nb={c.names[1]} numbers={!secret(c.a) && !secret(c.b)} />
      )}

      {st.phase === 'sent' && runsTeam(tb, uid) && (
        <div className="row">
          <button className="primary small" disabled={busy} onClick={() => run(() => updateChallenge(c, 'accepted'))}>{_t('Accept')}</button>
          <button className="small" disabled={busy} onClick={() => run(() => updateChallenge(c, 'declined'))}>{_t('Decline')}</button>
        </div>
      )}
      {lineupsOpen && <LockPanel c={c} st={st} late={late} info={info} side={capSide || memberSides[0]} captain={!!capSide}
        owner={capSide ? uid : teamOf(memberSides[0])?.owner} byId={byId} />}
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
                <div><LockPill on={c.locks[i]} />{!memberSides.includes(side) && <p className="muted">{_t('Their players stay hidden until both lineups are locked.')}</p>}</div>
              )}
            </div>
          )).flatMap((x, i) => (i ? [<div key="vs" className="versus-vs">{_t('VS')}</div>, x] : [x]))}
        </div>
      )}
      {lineupsOpen && info && <MyPick c={c} alone={capSide && !vicesOf(teamOf(capSide)).length ? capSide : null} info={info} uid={uid} all={all} busy={busy} run={run} />}
      {st.phase === 'accepted' && c.locks[0] && c.locks[1] && capSide && !confirmed && booking && (
        <p className="muted">{_t('Both lineups are locked. They are revealed once the venue confirmed the court booking.')}</p>)}
      {lineupsOpen && c.locks[0] && c.locks[1] && capSide && (confirmed || !booking) && (
        <button className="primary" disabled={busy} onClick={() => run(async () => { const t = await revealChallenge(c, make); if (t) go(`/padel/${t.id}`) })}>
          {late ? _t('Reveal lineups and enter the scores') : _t('Reveal lineups and start the team match')}</button>
      )}

      {c.status === 'revealed' && info?.lineups.a && info?.lineups.b && (
        <div className="versus">
          {['a', 'b'].map((side, i) => <LineupBox key={side} name={c.names[i]} players={info.lineups[side].players} byId={byId} ratings={ratings} />)
            .flatMap((x, i) => (i ? [<div key="vs" className="versus-vs">{_t('VS')}</div>, x] : [x]))}
        </div>
      )}
      {c.status === 'revealed' && hasMatch && <a href={`#/padel/${c.match}`}><b>{_t('Open the team match →')}</b></a>}
      {c.status === 'revealed' && !hasMatch && c.host === uid && (
        <button className="primary" disabled={busy} onClick={() => run(async () => { const t = await hostMatch(c, make); go(`/padel/${t.id}`) })}>{_t('Create the team match')}</button>
      )}
      {c.status === 'revealed' && !hasMatch && c.host !== uid && <p className="muted">{_t('The team match appears here after the next sync.')}</p>}

      {['open', 'sent', 'accepted'].includes(st.phase) && capSide && (
        <button className="link danger" disabled={busy} onClick={async () => (await ask(_t('Cancel this match?'), { danger: true, ok: _t('Yes, cancel'), cancel: _t('No') })) && run(() => updateChallenge(c, 'cancelled'))}>{_t('Cancel match')}</button>
      )}
      {err && <div className="error">{err}</div>}
      </>}
    </details>
  )
}

/** One revealed lineup: team name, the players with their level and the lineup's average level. */
function LineupBox({ name, players, byId, ratings }) {
  const avg = teamLevel(null, ratings, players)
  const viewer = useAccount().user?.uid
  return (
    <div className="versus-team"><b>{name}</b>{Number.isFinite(avg) && <span className="versus-level"><Level value={avg} tierOnly={!showsTeamRating(players, byId, viewer)} /> <span className="muted">{_t('avg. level')}</span></span>}
      <ol>{players.map((p) => <li key={p}>{byId[p]?.name || '?'} <Level value={ratings[p]?.rating} tierOnly={!showsRating(byId[p], viewer)} /></li>)}</ol></div>
  )
}

/** Upcoming team matches of everybody: who plays whom, when and where, and the lineups once revealed. The source for
 *  the match posters (made by hand by a designer, not by the app): every match can be copied as text. */
export function Upcoming({ challenges, teams, byId, ratings, rate, secret, sizeLabel = sizeName, limit = 10 }) {
  const list = upcomingMatches(challenges).filter((c) => teams.some((t) => t.id === c.a) && teams.some((t) => t.id === c.b))
  const [all, setAll] = useState(false)
  const shown = all ? list : list.slice(0, limit)
  return (
    <div className="panel" id="rt-upcoming">
      <h2>{_t('Upcoming matches')} {list.length > 0 && <span className="muted">· {list.length}</span>}</h2>
      {!list.length && <p className="muted">{_t('No upcoming matches yet. A match shows here once the opponent accepted it.')}</p>}
      {shown.map((c) => <UpcomingMatch key={c.id} c={c} byId={byId} ratings={ratings} rate={rate} secret={secret} sizeLabel={sizeLabel} />)}
      {shown.length < list.length && <button className="link" onClick={() => setAll(true)}>{_t('Show all')} {list.length}</button>}
    </div>
  )
}

function UpcomingMatch({ c, byId, ratings, rate, secret, sizeLabel }) {
  const [lineups, setLineups] = useState(null)
  const [note, setNote] = useState('')
  const revealed = c.status === 'revealed'
  useEffect(() => {
    if (!revealed) { setLineups(null); return undefined }
    let alive = true
    loadChallenge(c).then((x) => alive && x.lineups.a && x.lineups.b && setLineups({ a: x.lineups.a.players, b: x.lineups.b.players }), () => {})
    return () => { alive = false }
  }, [c.id, revealed])   // eslint-disable-line react-hooks/exhaustive-deps
  const label = sizeLabel(c.n)
  const format = label.includes(`${c.n}vs${c.n}`) ? label : `${label} ${c.n}vs${c.n}`
  const names = (ids) => ids.map((p) => byId[p]?.name || '?')
  const copy = async () => {
    const text = matchText(c, { format, day: where(c).split(' · ')[0], lineups: lineups && { a: names(lineups.a), b: names(lineups.b) } })
    const how = await shareText(`${c.names[0]} vs ${c.names[1]}`, text)
    setNote(how === 'copied' ? _t('Copied') : how === 'shared' ? _t('Shared') : '')
  }
  return (
    <div className="upcoming">
      <div className="upcoming-head"><span className="muted">{format} · {where(c)}</span>
        <button className="small" onClick={copy}>{note || _t('Copy for poster')}</button></div>
      {lineups ? (
        <div className="versus">
          {['a', 'b'].map((side, i) => <LineupBox key={side} name={c.names[i]} players={lineups[side]} byId={byId} ratings={ratings} />)
            .flatMap((x, i) => (i ? [<div key="vs" className="versus-vs">{_t('VS')}</div>, x] : [x]))}
        </div>
      ) : (
        <div className="upcoming-teams"><b>{c.names[0]}</b> <span className="versus-vs">{_t('VS')}</span> <b>{c.names[1]}</b>
          <div><TeamLevels c={c} rate={rate} secret={secret} /></div>
          <p className="muted">{_t('The lineups are shown once both teams locked them and the match is revealed.')}</p></div>
      )}
    </div>
  )
}

function LockPill({ on, name }) {
  return (
    <span className={`lock-pill ${on ? 'on' : 'off'}`}>
      <Icon name={on ? 'lock' : 'unlock'} size={16} />{name && <b>{name}:</b>} {on ? _t('Locked') : _t('Not locked yet')}
    </span>
  )
}

const STEP_TEXT = {
  pick: (n, cap) => (cap ? _t('Pick your {0} players and tap Save, ask players', [n]) : _t('Your captain picks {0} players', [n])),
  confirm: (n, cap) => (cap ? _t('Every picked player taps “I play” on this page') : _t('If you are picked: tap “I play” below')),
  lock: (n, cap, by) => _t('{0} Lock lineup before {1}', [cap ? _t('Tap') : _t('Your captain taps'), by]),
  reveal: () => _t('Both teams locked and the court confirmed: the lineups are revealed and you play'),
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
    <section className="lock-panel" aria-label={_t('Lineup lock')}>
      <div className={`lock-deadline level-${level}`}>
        <Icon name="clock" size={20} />
        <span>{late ? <>{_t('Played anyway? Lock both lineups and enter the scores before')} <b>{when(until)}</b></> : <>{_t('Lock lineups before')} <b>{when(until)}</b></>}</span>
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
              <span className="lock-step-no">{state === 'done' ? <Icon name="check" size={16} label={_t('done')} /> : i + 1}</span>
              <span>{STEP_TEXT[key](c.n, captain, when(until))}
                {key === 'confirm' && state === 'now' && captain && waiting.length > 0 && <> {_t('· waiting for')} <b>{waiting.map((p) => byId[p]?.name || '?').join(', ')}</b></>}
                {state === 'now' && <em className="lock-now"> {_t('now')}</em>}</span>
            </li>
          ))}
        </ol>
      )}
      <details className="lock-help">
        <summary><Icon name="help" size={18} /> {_t('How does the lineup lock work?')}</summary>
        <ul>
          <li>{_t('Each captain picks the players in order: 1-2, 2-3 … are the pairs. Nobody outside the team sees it.')}</li>
          <li>{_t('Every picked player opens this match and taps')} <b>{_t('“I play”')}</b>{_t('. So nobody is put in a match without agreeing, and nobody plays for two teams at the same time.')}</li>
          <li>{_t('When everyone tapped “I play”, the captain taps')} <b>{_t('Lock lineup')}</b>{_t('. A locked lineup cannot be changed unless the captain unlocks it.')}</li>
          <li>{_t('Both lineups stay hidden until both teams locked; then they are revealed together, so nobody can react to the other lineup.')}</li>
          <li><b>{_t('Lock before the start.')}</b> {_t('A team that has not locked at the start time loses by walkover (ratings do not change). Played anyway? Both captains can still lock and enter the scores for')} {LATE_HOURS} {_t('hours.')}</li>
        </ul>
      </details>
    </section>
  )
}

const pickLabel = (p, side) => (p === side ? _t('✓ plays') : p ? 'not available' : _t('waiting for “I play”'))

/** The lineup of the team this captain or vice-captain runs: places 1 … N in order (1-2, 2-3 … are the pairs). Sealed until both teams locked. */
function LineupEditor({ c, side, team, info, uid, byId, ratings, busy, run }) {
  const saved = info.lineups[side]
  const [players, setPlayers] = useState(saved?.players || [])
  useEffect(() => { if (saved) setPlayers(saved.players) }, [saved?.players.join()])   // eslint-disable-line react-hooks/exhaustive-deps
  const locked = !!saved?.locked
  // locking also says "I play" for this captain: his own profile must be complete, as for every player. Not once the
  // match has started (entering a match that was already played) and not when he already said it.
  const gate = useOwnGaps().length > 0 && players.includes(uid) && !info.picks[uid] && Date.now() < Date.parse(`${c.date}T${c.time}`)
  const list = Array.from({ length: c.n }, (_, i) => players[i] || '')
  const picks = { ...info.picks, [uid]: info.picks[uid] || side }   // the captain's own "I play" is added when he locks
  const problem = lineupProblem(list, c.n, picks, side)
  const pick = (i, v) => { const x = [...list]; x[i] = v; setPlayers(x) }
  return (
    <div>
      {list.map((p, i) => (
        <label key={i}>{c.n === 4 ? `${i + 1} · ${i % 2 ? _t('right') : _t('left')}` : i + 1}
          <select value={p} disabled={locked} onChange={(e) => pick(i, e.target.value)}>
            <option value="">–</option>
            {team.members.filter((id) => id === p || !list.includes(id)).map((id) => (
              <option key={id} value={id} disabled={info.picks[id] && info.picks[id] !== side}>
                {byId[id]?.name || '?'} · {lvl(ratings[id], showsRating(byId[id], uid))} · {id === uid ? _t('you') : pickLabel(info.picks[id], side)}{id !== uid && !info.picks[id] && profileGaps(byId[id]).length > 0 ? ` · ${_t('profile not complete')}` : ''}</option>
            ))}
          </select>
        </label>
      ))}
      <p className="muted">{_t('Pairs:')} {c.n === 2 ? '1-2' : c.n === 4 ? _t('1 and 3 play left, 2 and 4 right; 1-2 and 3-4, then 1-4 and 3-2 (sets 3 and 4 swap the opponents)') : `1-2, 2-3 … ${c.n}-1`}{_t('. Only your team sees this lineup until both teams locked.')}</p>
      {locked ? (
        <div className="lock-banner" role="status">
          <Icon name="lock" size={22} />
          <span><b>{_t('Lineup locked.')}</b> {_t('These players are fixed. The other team sees them once both lineups are locked.')}</span>
          <button className="small" disabled={busy} onClick={async () => (await ask(_t('Unlock your lineup? Lock it again before the start, or your team loses by walkover.'), { ok: _t('Unlock') }))
            && run(() => saveLineup(c, side, list, false))}><Icon name="unlock" size={18} /> {_t('Unlock to change')}</button>
        </div>
      ) : (
        <>
          {problem === 'waiting' && <p className="lock-wait"><Icon name="clock" size={18} /><span>{_t('Waiting for “I play” from')} <b>{list.filter((p) => picks[p] !== side).map((p) => byId[p]?.name || '?').join(', ')}</b>{_t('. Tap Save, ask players so they see it.')}</span></p>}
          {gate && <ProfileNeeded />}
          <div className="row lock-actions">
            <button className="small" disabled={busy || !['', 'waiting'].includes(problem)}
              onClick={() => run(() => saveLineup(c, side, list, false))}>{_t('Save, ask players')}</button>
            <button className="primary small" disabled={busy || gate || problem !== ''} onClick={() => run(() => saveLineup(c, side, list, true))}><Icon name="lock" size={18} /> {_t('Lock lineup')}</button>
          </div>
          {problem !== '' && <p className="muted">{problem === 'waiting' ? _t('Lock lineup works once every player tapped “I play”.') : _t('{0}, then tap Save, ask players.', [problem])}</p>}
        </>
      )}
    </div>
  )
}

/** A player picked by his captain says "I play" (once per match, for one side only) or takes it back.
 *  alone: the side only this captain runs; his own "I play" comes with the lock. With vice-captains somebody else may
 *  lock, so he says it here like everybody. */
function MyPick({ c, alone, info, uid, all, busy, run }) {
  const sides = ['a', 'b'].filter((s) => s !== alone && info.lineups[s]?.players.includes(uid))
  // a complete profile before "I play"; a match that was already played can still be entered
  const gate = useOwnGaps().length > 0 && Date.now() < Date.parse(`${c.date}T${c.time}`)
  if (!sides.length) return null
  const mine = info.picks[uid]
  const team = (s) => c.names[s === 'a' ? 0 : 1]
  const playing = all.filter((o) => ['accepted', 'revealed'].includes(o.status) && readLocal('challenge.picks', {})[o.id])
  const play = (s) => run(async () => {
    const busyThen = clashes(c, playing)
    if (busyThen.length) throw new Error(_t('You already play {0} at that time', [busyThen[0].names.join(' vs ')]))
    await setPick(c, s, true)
    writeLocal('challenge.picks', { ...readLocal('challenge.picks', {}), [c.id]: s })
  })
  const leave = (s) => run(async () => {
    await setPick(c, s, false)
    const p = readLocal('challenge.picks', {}); delete p[c.id]; writeLocal('challenge.picks', p)
  })
  if (mine === 'a' || mine === 'b') {
    return (
      <div className="hint pick-hint"><Icon name="checkCircle" size={20} /> <span>{_t('You said “I play” for')} <b>{team(mine)}</b>.
        {info.lineups[mine]?.locked ? _t(' Your captain locked the lineup.') : _t(' Your captain can lock the lineup once every player did the same.')}</span>
        {!info.lineups[mine]?.locked && <button className="small" disabled={busy} onClick={() => leave(mine)}>{_t('I can’t play')}</button>}</div>
    )
  }
  if (gate) return <><p className="muted">{_t('Your captain picked you. Tap “I play” once your profile is complete.')}</p><ProfileNeeded /></>
  return (
    <div className="hint">{sides.map((s) => (
      <div key={s} className="pick-ask"><span>{_t('Your captain picked you for')} <b>{team(s)}</b>{_t('. Tap “I play” to confirm: the lineup can only be locked once every player did.')}</span>
        <button className="primary" disabled={busy} onClick={() => play(s)}><Icon name="check" size={18} /> {_t('I play for')} {team(s)}</button></div>
    ))}{sides.length > 1 && <span className="muted">{_t('You are in both teams: you can only play for one of them.')}</span>}</div>
  )
}
