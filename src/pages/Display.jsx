import { LeagueScreen, TeamScreen } from '../components/TeamBoard.jsx'
import { useEffect, useState } from 'react'
import { roundComplete, num, standings } from '../lib/padel.js'
import { pointLabels } from '../lib/scoring.js'
import { isNative, useKeepAwake } from '../lib/native.js'
import { useShared } from '../lib/store.js'
import { followTournament, tournamentLink, useAccount } from '../lib/cloud.js'
import { useFlip } from '../lib/motion.js'
import { rulesSummary } from './Tournament.jsx'
import { catOf, catsOf, matchLabel, playable, podium, resolve, teamName, timeline } from '../lib/cup.js'
import { Bracket, GroupTables } from '../components/CupParts.jsx'
import { useScreen } from '../components/ScreenRemote.jsx'
import { useBrands } from '../lib/brands.js'
import { brandTitle } from '../lib/brandRules.js'
import { _t, locale } from '../lib/i18n.js'

/** Viborix Club: the organiser's sponsor in the footer of the big screen. */
function Sponsor({ t }) {
  if (!t.sponsor?.name && !t.sponsor?.logo) return null
  return <span className="dx-sponsor">{_t('Supported by')} {t.sponsor.logo && <img src={t.sponsor.logo} alt="" />}{t.sponsor.name && <b>{t.sponsor.name}</b>}</span>
}

/** City brand of the tournament ("<name> powered by Viborix"), chosen by a Viborix administrator. */
function BrandMark({ t }) {
  const b = useBrands().find((x) => x.id === t.brand && x.tournaments && x.status !== 'draft')
  if (!b) return null
  return <span className="dx-sponsor">{b.logo && <img src={b.logo} alt="" />}<b>{brandTitle(b)}</b></span>
}

const sign = (x) => (x > 0 ? `+${num(x)}` : num(x))
const pad = (n) => String(n).padStart(2, '0')

/** What one side of a court shows: finished sets, current games, points, serve, winner. */
export function side(m, p) {
  const l = m.live
  if (l && l.winner === null) {
    return { sets: l.sets.map((s) => s.games[p]), setWon: l.sets.map((s) => s.games[p] > s.games[1 - p]),
      cur: l.superTb ? null : l.games[p], pts: pointLabels(l)[p], serve: l.server === p, live: true }
  }
  if (m.sets) return { sets: m.sets.map((s) => s[p]), setWon: m.sets.map((s) => +s[p] > +s[1 - p]), win: m.result === p }
  if (m.score) return { sets: [m.score[p]], setWon: [m.score[p] > m.score[1 - p]], win: m.result === p, big: true }
  return { sets: [] }
}

export function Court({ m, label: title }) {
  const state = m.live && m.live.winner === null ? 'live' : m.score ? 'done' : 'next'
  const label = { live: _t('Live'), done: _t('Final'), next: _t('Up next') }[state]
  return (
    <div className={`dx-court ${state}`}>
      <div className="dx-court-head"><span>{title || _t('Court {0}', [m.court])}</span><span className="dx-state">{state === 'live' && <i />}{label}</span></div>
      {[0, 1].map((p) => {
        const s = side(m, p)
        const players = p === 0 ? m.a : m.b
        return (
          <div key={p} className={`dx-team ${s.win ? 'win' : ''}`}>
            <span className={`dx-serve ${s.serve ? 'on' : ''}`} />
            <span className="dx-names">{players.map((n) => <span key={n}>{n}</span>)}</span>
            <span className="dx-score">
              {s.sets.map((g, i) => <b key={i} className={`dx-set ${s.big ? 'big' : ''} ${s.setWon[i] ? 'won' : ''}`}>{g}</b>)}
              {s.live && s.cur !== null && <b className="dx-set cur"><span key={s.cur}>{s.cur}</span></b>}
              {s.live && <b className="dx-pts"><span key={`${s.sets.length}.${s.cur}.${s.pts}`}>{s.pts}</span></b>}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function Podium({ rows, sub }) {
  const top = rows.slice(0, 3)
  const order = [top[1], top[0], top[2]].filter(Boolean)
  return (
    <div className="dx-podium">
      <div className="dx-confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ '--i': i }} />)}</div>
      <h2>{_t('Champions')}</h2>
      <div className="dx-steps">
        {order.map((s) => (
          <div key={s.player} className={`dx-step r${s.rank}`}>
            <div className="dx-medal">{['\u{1F947}', '\u{1F948}', '\u{1F949}'][s.rank - 1] || s.rank}</div>
            <div className="dx-step-name">{s.player}</div>
            <div className="dx-step-pts">{sub(s)}</div>
            <div className="dx-block">{s.rank}</div>
          </div>
        ))}
      </div>
    </div>
  )
}

function Board({ t, rows }) {
  const games = t.scoring === 'games'
  const [ref, moved] = useFlip(rows.map((s) => s.player))
  return (
    <section className="dx-board" style={{ '--rows': Math.max(rows.length, 6) }}>
      <div className="dx-board-head"><span>#</span><span>{_t('Player')}</span><span>P</span><span>W</span><span>{games ? _t('Games') : _t('Pts')}</span><span>+/-</span></div>
      <div className="dx-rows" ref={ref}>
        {rows.map((s) => {
          const mv = moved.get(s.player) || 0
          return (
            <div key={s.player} data-k={s.player} className={`dx-row ${s.rank <= 3 ? `top r${s.rank}` : ''}`}>
              <span className="dx-rank">{s.rank}</span>
              <span className="dx-pname">{s.player}{mv !== 0 && <em className={mv > 0 ? 'up' : 'down'}>{mv > 0 ? `\u25B2${mv}` : `\u25BC${-mv}`}</em>}</span>
              <span>{s.played}</span>
              <span>{s.won}{games && s.compWon > 0 ? <small>+{num(s.compWon)}</small> : null}</span>
              <span className="dx-total">{s.points}{s.comp ? <small>+{num(s.comp)}</small> : null}</span>
              <span>{sign(s.diff)}</span>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export function useClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i) }, [])
  return <div className="dx-clock">{pad(now.getHours())}<span>:</span>{pad(now.getMinutes())}</div>
}

/** Online tournaments: changes from the other organisers' phones appear at once. */
export function useFollow(id, t) {
  const me = useAccount()
  const online = !!(t?.owner && me.user)
  useEffect(() => {
    if (!online) return undefined
    let stop = null
    let gone = false
    followTournament(id).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [id, online])
}

// Big-screen view for the club TV / projector: courts of the current round with live points, leaderboard, final podium.
export default function Display({ id, code }) {
  const [t] = useShared(`tournament:${id}`, null)
  // what to show: chosen from the organiser's phone (Remote screen), otherwise automatic
  const screen = useScreen(id, code)
  const view = screen.view
  const clock = useClock()
  useKeepAwake()
  useFollow(id, t)
  if (!t) return <div className="dx"><div className="dx-empty">{_t('Tournament not found')}</div></div>
  if (t.kind === 'cup') return <CupDisplay t={t} id={id} clock={clock} view={view} />
  if (t.kind === 'team' && view === 'league' && screen.league) return <LeagueScreen league={screen.league} />
  if (t.kind === 'team' && t.team) return <TeamScreen t={t} link={t.owner ? tournamentLink(id).replace(/^https?:\/\//, '') : ''} back={isNative ? <a className="btn small tb-exit" href={`#/padel/${id}`}>{'\u2039'}</a> : null} />
  const cur = t.rounds.findIndex((r) => !roundComplete(r))
  const ri = cur === -1 ? t.rounds.length - 1 : cur
  const round = t.rounds[ri]
  const st = standings(t)
  const games = t.scoring === 'games'
  const live = round.matches.some((m) => m.live && m.live.winner === null)
  const n = round.matches.length
  const cols = n <= 2 ? 1 : n <= 6 ? 2 : 3
  const total = Math.max(t.plannedRounds || 0, t.rounds.length)
  return (
    <div className={`dx ${t.finished ? 'final' : ''}`}>
      <header className="dx-top">
        {isNative && <a className="dx-back" href={`#/padel/${id}`}>{'\u2039'}</a>}
        <img className="dx-logo" src="./icon-light-192.png" alt="" />
        <div className="dx-title"><h1>{t.name}</h1><span>{rulesSummary(t)}</span></div>
        <div className="dx-status">
          {t.finished ? <b className="dx-pill final">{_t('Final standings')}</b> : live ? <b className="dx-pill live"><i />{_t('Live')}</b> : null}
          {!t.finished && <b className="dx-pill">{_t('Round')} {ri + 1}{total ? ` / ${total}` : ''}</b>}
        </div>
        {clock}
      </header>
      <div className="dx-progress">
        {Array.from({ length: total }, (_, i) => {
          const r = t.rounds[i]
          const f = r ? r.matches.filter((m) => m.score).length / Math.max(1, r.matches.length) : 0
          return <span key={i} className={i === ri && !t.finished ? 'now' : ''}><i style={{ width: `${f * 100}%` }} /></span>
        })}
      </div>
      <main className={`dx-main ${view !== 'auto' ? 'solo' : ''}`} key={view}>
        {view === 'standings' ? null : t.finished || view === 'podium' ? <Podium rows={st} sub={(s) => (games ? `${num(s.won)} W \u00B7 ${sign(s.diff)}` : _t('{0} pts', [num(s.points)]))} />
          : (
            <section className="dx-courts" style={{ '--cols': view === 'courts' ? Math.min(n, n <= 2 ? n : 3) : cols }} key={ri}>
              {round.matches.map((m) => <Court key={m.court} m={m} />)}
            </section>
          )}
        {(view === 'auto' || view === 'standings') && <Board t={t} rows={st} />}
      </main>
      <footer className="dx-foot">
        <span>{!t.finished && round.byes.length > 0 ? <>{_t('Sitting out:')} <b>{round.byes.join(', ')}</b></> : t.finished ? _t('Thanks for playing!') : ''}</span>
        <BrandMark t={t} />
        <Sponsor t={t} />
        <span>{t.owner ? <>{_t('Follow live:')} <b>{tournamentLink(id).replace(/^https?:\/\//, '')}</b></> : _t('Viborix')}</span>
      </footer>
    </div>
  )
}
const BOARD_SECONDS = 15

/** Big screen of a tournament with groups and bracket: courts now and next, group tables / bracket (alternating), schedule. */
function CupDisplay({ t, id, clock, view: pick = 'auto' }) {
  const rt = resolve(t)
  const tl = timeline(t)
  const cats = catsOf(t)
  // the boards to show: group tables and bracket of every category
  const boards = cats.flatMap((c, ci) => ['groups', 'bracket'].filter((v) => rt.rounds.some((r) => catOf(r) === ci && (r.stage === 'group') === (v === 'groups'))).map((v) => ({ v, ci })))
  const koKnown = rt.rounds.some((r) => r.stage !== 'group' && r.matches.some((m) => playable(m)))
  const [tick, setTick] = useState(0)
  useEffect(() => { const i = setInterval(() => setTick((x) => x + 1), BOARD_SECONDS * 1000); return () => clearInterval(i) }, [])
  // one category: groups first; once the knockout pairs are known the bracket is shown more often. Several: one after the other
  const picked = boards.filter((b) => b.v === pick)
  const auto = cats.length === 1 && boards.length === 2 ? (koKnown ? [boards[0], boards[1], boards[1]] : [boards[0], boards[0], boards[1]]) : boards
  const turn = picked.length ? picked : auto
  const board = turn[tick % turn.length]
  const live = tl.filter((x) => x.m.live && x.m.live.winner === null)
  const next = tl.filter((x) => !x.m.score && !(x.m.live && x.m.live.winner === null) && playable(x.m))
  const courts = [...live, ...next].slice(0, Math.max(2, Math.min(6, t.courts || 2)))
  const upcoming = tl.filter((x) => !x.m.score).slice(courts.length, courts.length + 8)
  const done = tl.filter((x) => x.m.score).length
  const stage = (rt.rounds.find((r) => r.matches.some((m) => !m.bye && !m.score)) || rt.rounds.at(-1))?.name
  const podiums = cats.map((c, ci) => ({ c, top: podium(t, ci) })).filter((x) => x.top.length)
  const { c: winners, top = [] } = podiums[tick % podiums.length] || {}
  const cols = courts.length <= 2 ? 1 : 2
  return (
    <div className={`dx dx-cup ${t.cats ? 'has-cats' : ''} ${t.finished ? 'final' : ''}`}>
      <header className="dx-top">
        {isNative && <a className="dx-back" href={`#/padel/${id}`}>{'\u2039'}</a>}
        <img className="dx-logo" src="./icon-light-192.png" alt="" />
        <div className="dx-title"><h1>{t.name}</h1><span>{[t.venue, t.date && new Date(`${t.date}T00:00`).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })].filter(Boolean).join(' \u00B7 ') || rulesSummary(t)}</span></div>
        <div className="dx-status">
          {t.finished ? <b className="dx-pill final">{_t('Final results')}</b> : live.length ? <b className="dx-pill live"><i />{_t('Live')}</b> : null}
          {!t.finished && stage && <b className="dx-pill">{stage}</b>}
        </div>
        {clock}
      </header>
      <div className="dx-progress one"><span><i style={{ width: `${tl.length ? (done / tl.length) * 100 : 0}%` }} /></span></div>
      <main className={`dx-main ${pick !== 'auto' ? 'solo' : ''}`} key={pick}>
        {pick === 'schedule' ? <Schedule t={t} rows={tl.filter((x) => !x.m.score).slice(0, 14)} />
          : pick === 'groups' || pick === 'bracket' ? null
          : pick === 'podium' && !top.length ? <div className="dx-court next"><div className="dx-court-head"><span>{_t('The podium appears when the final is played')}</span></div></div>
          : t.finished || pick === 'podium' || (top.length && !courts.length) ? <Podium rows={top.map((x) => ({ player: x.name, rank: x.rank }))} sub={(s) => [winners?.name, s.rank === 1 ? _t('Champions') : s.rank === 2 ? _t('Runner-up') : _t('Third place')].filter(Boolean).join(' · ')} />
          : (
            <section className="dx-courts" style={{ '--cols': cols }}>
              {courts.map(({ m }) => <Court key={m.id} m={m} label={[m.court && _t('Court {0}', [m.court]), m.time && !(m.live && m.live.winner === null) && m.time, matchLabel(t, m)].filter(Boolean).join(' \u00B7 ')} />)}
              {!courts.length && <div className="dx-court next"><div className="dx-court-head"><span>{_t('Waiting for the next pairs')}</span></div></div>}
            </section>
          )}
        {(pick === 'auto' || pick === 'groups' || pick === 'bracket') && board && <section className="dx-board dx-cupboard" key={`${board.ci}${board.v}`}>
          <div className="dx-tabs">{cats[board.ci].name && <b>{cats[board.ci].name}</b>}{boards.filter((b) => b.ci === board.ci).map(({ v }) => <span key={v} className={v === board.v ? 'on' : ''}>{v === 'groups' ? _t('Groups') : _t('Bracket')}</span>)}</div>
          {board.v === 'groups' ? <GroupTables t={rt} cat={board.ci} compact={pick === 'auto'} /> : <Bracket t={rt} cat={board.ci} />}
        </section>}
      </main>
      <footer className="dx-foot dx-ticker">
        <span>{upcoming.length ? <>{_t('Next:')} {upcoming.slice(0, 4).map(({ m }) => <b key={m.id}>{m.time || ''} {matchLabel(t, m)}{m.a && m.b ? `: ${teamName(m.a)} vs ${teamName(m.b)}` : ''}</b>)}</> : t.address ? <>{'\uD83D\uDCCD'} <b>{t.venue} {t.address}</b></> : ''}</span>
        <BrandMark t={t} />
        <Sponsor t={t} />
        <span>{t.owner ? <>{_t('Follow live:')} <b>{tournamentLink(id).replace(/^https?:\/\//, '')}</b></> : _t('Viborix')}</span>
      </footer>
    </div>
  )
}
/** Full-screen schedule of the next matches (Remote screen → Schedule). */
function Schedule({ t, rows }) {
  return (
    <section className="dx-board dx-schedule">
      <div className="dx-tabs"><span className="on">{_t('Schedule')}</span></div>
      {rows.length ? rows.map(({ m }) => (
        <div key={m.id} className={`dx-sched-row ${m.live && m.live.winner === null ? 'live' : ''}`}>
          <b>{m.time || '–'}</b><span>{m.court ? _t('Court {0}', [m.court]) : ''}</span><span>{matchLabel(t, m)}</span>
          <span>{m.a && m.b ? `${teamName(m.a)} vs ${teamName(m.b)}` : _t('to be decided')}</span>
        </div>
      )) : <div className="dx-sched-row"><span>{_t('All matches are played')}</span></div>}
    </section>
  )
}
