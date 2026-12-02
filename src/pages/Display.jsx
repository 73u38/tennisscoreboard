import { useEffect, useState } from 'react'
import ScoreBug from '../components/ScoreBug.jsx'
import { roundComplete, num, standings } from '../lib/padel.js'
import { isNative, useKeepAwake } from '../lib/native.js'
import { useShared } from '../lib/store.js'
import { resultText, rulesSummary } from './Tournament.jsx'

// Big-screen view for the club TV / projector: current round courts (live scores) + leaderboard.
export default function Display({ id }) {
  const [t] = useShared(`tournament:${id}`, null)
  const [, tick] = useState(0)
  useKeepAwake()
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 5000); return () => clearInterval(i) }, [])
  if (!t) return <div className="display"><h1>Tournament not found</h1></div>
  const cur = t.rounds.findIndex((r) => !roundComplete(r))
  const ri = cur === -1 ? t.rounds.length - 1 : cur
  const round = t.rounds[ri]
  const st = standings(t)
  return (
    <div className="display">
      <header>{isNative && <a className="d-back" href={`#/padel/${id}`}>‹ Back</a>}<h1>{t.name}</h1><span>{t.finished ? 'Final standings' : `Round ${ri + 1} of ${t.plannedRounds}`} · {rulesSummary(t)}</span></header>
      <div className="display-grid">
        <section>
          {round.matches.map((m) => (
            <div key={m.court} className="d-court">
              <div className="d-court-no">Court {m.court}</div>
              {m.live && m.live.winner === null ? <ScoreBug match={m.live} theme="padel" />
                : (
                  <div className="d-match">
                    <div className={m.result === 0 ? 'win' : ''}>{m.a.join(' & ')}</div>
                    <div className="d-score">{resultText(m) || 'vs'}</div>
                    <div className={m.result === 1 ? 'win' : ''}>{m.b.join(' & ')}</div>
                  </div>
                )}
            </div>
          ))}
          {round.byes.length > 0 && <div className="d-byes">Sitting out: {round.byes.join(', ')}</div>}
        </section>
        <section>
          <table className="d-table">
            <thead><tr><th>#</th><th>Player</th><th>W</th><th>{t.scoring === 'games' ? 'Games' : 'Pts'}</th><th>+/-</th></tr></thead>
            <tbody>{st.map((s) => <tr key={s.player}><td>{s.rank}</td><td>{s.player}</td><td>{s.won}{s.compWon > 0 && t.scoring === 'games' ? <small> +{num(s.compWon)}</small> : null}</td><td>{s.points}{s.comp ? <small> +{num(s.comp)}</small> : null}</td><td>{s.diff > 0 ? `+${s.diff}` : s.diff}</td></tr>)}</tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
