// The scoreboard as two big buttons (new design): tap the half of the side that won the point. Readable at arm's length
// next to the court; the small score bug for the stream stays in the overlay settings.
import { pointLabels, setsWon, statusText } from '../lib/scoring.js'
import { _t } from '../lib/i18n.js'

export default function ScorePad({ match, title, onPoint }) {
  const over = match.winner !== null
  const pts = pointLabels(match)
  const sets = setsWon(match)
  return (
    <>
      <div className="sp-top">
        <span>{title || (match.config.sport === 'padel' ? _t('Padel') : _t('Tennis'))}</span>
        <span role="status">{over ? _t('Match over') : statusText(match) || _t('Set {0}', [match.sets.length + 1])}</span>
      </div>
      <div className="sp">
        {[0, 1].map((p) => (
          <button key={p} className={`sp-side s${p} ${match.winner === p ? 'won' : ''}`} disabled={over} onClick={() => onPoint(p)}
            aria-label={_t('Point for {0}, now {1}', [match.names[p], over ? sets[p] : pts[p]])}>
            <span className="sp-name">{match.names[p]}
              {!over && match.server === p && <small><i />{_t('serving')}</small>}
              {match.winner === p && <small>{_t('won the match')}</small>}</span>
            <span className="sp-games">
              {match.sets.map((s, i) => <span key={i}>{s.super && s.tb ? s.tb[p] : s.games[p]}</span>)}
              {!over && !match.superTb && <b>{match.games[p]}</b>}
            </span>
            <span className="sp-pts">{over ? sets[p] : pts[p]}</span>
          </button>
        ))}
      </div>
    </>
  )
}
