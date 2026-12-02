import { pointLabels, statusText } from '../lib/scoring.js'

export const THEMES = {
  grass: 'Grass court (green)',
  hard: 'Hard court (blue)',
  clay: 'Clay court (terracotta)',
  minimal: 'Minimal (dark glass)',
  padel: 'Padel (black & lime)',
}

/** Broadcast-style score bug: names, finished sets, current games and points. */
export default function ScoreBug({ match, theme = 'grass', title }) {
  if (!match) return null
  const pts = pointLabels(match)
  const status = statusText(match)
  const cols = match.sets.length
  return (
    <div className={`bug theme-${theme}`}>
      {title && <div className="bug-title">{title}</div>}
      {[0, 1].map((p) => (
        <div key={p} className={`bug-row ${match.winner === p ? 'won' : ''}`}>
          <span className="bug-serve">{match.winner === null && match.server === p ? '●' : ''}</span>
          <span className="bug-name">{match.names[p]}</span>
          {match.sets.map((s, i) => (
            <span key={i} className={`bug-set ${s.games[p] > s.games[1 - p] ? 'setwon' : ''}`}>
              {s.games[p]}{s.tb && !s.super && s.games[p] < s.games[1 - p] ? <sup>{s.tb[p]}</sup> : null}
              {s.super ? <sup>{s.tb[p]}</sup> : null}
            </span>
          ))}
          {match.winner === null && <span className="bug-set current"><span key={match.superTb ? 's' : match.games[p]}>{match.superTb ? '' : match.games[p]}</span></span>}
          {match.winner === null && <span className="bug-pts"><span key={`${match.sets.length}.${match.games.join()}.${pts[p]}`}>{pts[p]}</span></span>}
        </div>
      ))}
      {status && <div className="bug-status" data-cols={cols}>{status}</div>}
    </div>
  )
}
