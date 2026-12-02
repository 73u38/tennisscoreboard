import { useEffect, useState } from 'react'
import { roundComplete, num, standings } from '../lib/padel.js'
import { pointLabels } from '../lib/scoring.js'
import { isNative, useKeepAwake } from '../lib/native.js'
import { useShared } from '../lib/store.js'
import { followTournament, tournamentLink, useAccount } from '../lib/cloud.js'
import { useFlip } from '../lib/motion.js'
import { rulesSummary } from './Tournament.jsx'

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
  const label = { live: 'Live', done: 'Final', next: 'Up next' }[state]
  return (
    <div className={`dx-court ${state}`}>
      <div className="dx-court-head"><span>{title || `Court ${m.court}`}</span><span className="dx-state">{state === 'live' && <i />}{label}</span></div>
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
      <h2>Champions</h2>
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
      <div className="dx-board-head"><span>#</span><span>Player</span><span>P</span><span>W</span><span>{games ? 'Games' : 'Pts'}</span><span>+/-</span></div>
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
export default function Display({ id }) {
  const [t] = useShared(`tournament:${id}`, null)
  const clock = useClock()
  useKeepAwake()
  useFollow(id, t)
  if (!t) return <div className="dx"><div className="dx-empty">Tournament not found</div></div>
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
        <img className="dx-logo" src="./favicon.svg" alt="" />
        <div className="dx-title"><h1>{t.name}</h1><span>{rulesSummary(t)}</span></div>
        <div className="dx-status">
          {t.finished ? <b className="dx-pill final">Final standings</b> : live ? <b className="dx-pill live"><i />Live</b> : null}
          {!t.finished && <b className="dx-pill">Round {ri + 1}{total ? ` / ${total}` : ''}</b>}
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
      <main className="dx-main">
        {t.finished ? <Podium rows={st} sub={(s) => (games ? `${num(s.won)} W \u00B7 ${sign(s.diff)}` : `${num(s.points)} pts`)} />
          : (
            <section className="dx-courts" style={{ '--cols': cols }} key={ri}>
              {round.matches.map((m) => <Court key={m.court} m={m} />)}
            </section>
          )}
        <Board t={t} rows={st} />
      </main>
      <footer className="dx-foot">
        <span>{!t.finished && round.byes.length > 0 ? <>Sitting out: <b>{round.byes.join(', ')}</b></> : t.finished ? 'Thanks for playing!' : ''}</span>
        <span>{t.owner ? <>Follow live: <b>{tournamentLink(id).replace(/^https?:\/\//, '')}</b></> : 'Viborix'}</span>
      </footer>
    </div>
  )
}