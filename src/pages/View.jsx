import { useEffect, useState } from 'react'
import ResultCard from '../components/ResultCard.jsx'
import { tournamentCard } from '../lib/card.js'
import ScoreBug from '../components/ScoreBug.jsx'
import { tournamentLink, watchBoard, watchTournament } from '../lib/cloud.js'
import { activePlayers, roundComplete, standings } from '../lib/padel.js'
import { resultText, rulesSummary } from './Tournament.jsx'

function useWatch(watch, id) {
  const [value, setValue] = useState(undefined)
  useEffect(() => {
    let stop = null
    let dead = false
    watch(id, (v) => !dead && setValue(v)).then((f) => { if (dead) f(); else stop = f }).catch(() => !dead && setValue(null))
    return () => { dead = true; if (stop) stop() }
  }, [watch, id])
  return value
}

const Missing = ({ value }) => <div className="panel">{value === undefined ? 'Loading…' : 'This link is not available. Ask the organiser to share it again.'}</div>
const team = (x) => x.join(' & ')

function Match({ m, title }) {
  return (
    <div className={`court ${m.score ? 'scored' : ''}`}>
      <div className="court-head">{title}{m.live && m.live.winner === null && m.live.pointsPlayed > 0 ? <span className="live">LIVE</span> : null}</div>
      {m.live && m.live.winner === null && m.live.pointsPlayed > 0 ? <ScoreBug match={m.live} theme="padel" /> : (
        <><div className={`team ${m.result === 0 ? 'win' : ''}`}>{team(m.a)}</div><div className="vs">{resultText(m) || 'vs'}</div>
          <div className={`team ${m.result === 1 ? 'win' : ''}`}>{team(m.b)}</div>{m.result === 'draw' && <div className="muted">Draw</div>}</>
      )}
    </div>
  )
}

/** Read-only live page behind a tournament / match link. */
export function ViewTournament({ id, r, c }) {
  const t = useWatch(watchTournament, id)
  const [sel, setSel] = useState(null)
  const [card, setCard] = useState(null)
  if (!t) return <Missing value={t} />
  if (r !== undefined) {
    const m = t.rounds[r]?.matches[c]
    if (!m) return <Missing value={null} />
    return (
      <div className="viewer"><h1>{t.name}</h1><div className="muted">Round {Number(r) + 1} · {rulesSummary(t)}</div>
        <Match m={m} title={`Court ${m.court}`} /><a className="btn" href={`#/view/${id}`}>Whole tournament</a></div>
    )
  }
  const cur = t.rounds.findIndex((x) => !roundComplete(x))
  const i = Math.min(sel ?? (cur === -1 ? t.rounds.length - 1 : cur), t.rounds.length - 1)
  const games = t.scoring === 'games'
  return (
    <div>
      <div className="t-head"><div><h1>{t.name}</h1><div className="muted">{t.format === 'americano' ? 'Americano' : 'Mexicano'} · {activePlayers(t).length} players · {rulesSummary(t)}</div></div>
        <div className="row"><button onClick={() => setCard(tournamentCard(t, standings(t)))}>🖼 Result card</button></div></div>
      {card && <ResultCard data={card} url={tournamentLink(id)} onClose={() => setCard(null)} />}
      <div className="chips">{t.rounds.map((x, k) => <button key={k} className={`${k === i ? 'active' : ''} ${roundComplete(x) ? 'done' : ''}`} onClick={() => setSel(k)}>R{k + 1}</button>)}</div>
      <div className="courts">{t.rounds[i].matches.map((m, k) => <Match key={k} m={m} title={`Court ${m.court}`} />)}</div>
      {t.rounds[i].byes.length > 0 && <p className="muted">Sitting out: {t.rounds[i].byes.join(', ')}</p>}
      <h2>Standings</h2>
      <div className="scroll"><table className="standings"><thead><tr><th>#</th><th>Player</th><th>P</th><th>W</th><th>D</th><th>L</th><th>{games ? 'Games' : 'Points'}</th><th>+/-</th></tr></thead>
        <tbody>{standings(t).map((s) => <tr key={s.player}><td>{s.rank}</td><td>{s.player}</td><td>{s.played}</td><td>{s.won}</td><td>{s.drawn}</td><td>{s.lost}</td><td><b>{s.points}</b></td><td>{s.diff > 0 ? `+${s.diff}` : s.diff}</td></tr>)}</tbody></table></div>
    </div>
  )
}

export function ViewBoard({ id }) {
  const b = useWatch(watchBoard, id)
  if (!b?.match) return <Missing value={b === undefined ? undefined : null} />
  return <div className="viewer"><h1>{b.title || 'Live score'}</h1><ScoreBug match={b.match} theme={b.theme} /></div>
}
