import { _t } from '../lib/i18n.js'

const Trophy = () => (
  <svg className="duo-cup" viewBox="0 0 24 24" role="img" aria-label={_t('Winner')}><path fill="currentColor" d="M7 3h10v2h3.5v3.2a4.3 4.3 0 0 1-4 4.3 5 5 0 0 1-3.4 2.9V18H16v2.5H8V18h2.9v-2.6a5 5 0 0 1-3.4-2.9 4.3 4.3 0 0 1-4-4.3V5H7zm0 4H5.5v1.2c0 1 .6 1.8 1.5 2.1zm10 0v3.3c.9-.3 1.5-1.1 1.5-2.1V7z" /></svg>
)

/** Duo (2 vs 2, one pair a team): the score of every set next to each pair, as on a match scoreboard. No totals and no pair
 *  standings: with one pair a team they say the same thing twice. b: teamBoard(t). */
export default function DuoBoard({ b, names }) {
  return (
    <div className="duo" role="table" aria-label={_t('Score')} style={{ '--sets': b.sets.length }}>
      <div className="duo-row duo-head" role="row">
        <span role="columnheader">{_t('Pair')}</span>
        {b.sets.map((x, i) => <span key={i} role="columnheader" className={x.matches[0].state === 'live' ? 'on' : ''}>{x.decider ? _t('Tie-break') : x.label}</span>)}
      </div>
      {[0, 1].map((side) => (
        <div key={side} role="row" className={`duo-row ${b.finished ? (b.winner === side ? 'won' : 'lost') : ''}`}>
          <div className="duo-who" role="rowheader">
            <small>{names[side]}</small>
            {b.sides[side][0].players.map((p) => <b key={p}>{p}</b>)}
            {b.finished && b.winner === side && <Trophy />}
          </div>
          {b.sets.map(({ matches: [m] }, i) => (
            <span key={i} role="cell" className={`duo-n ${m.state} ${m.state === 'done' && m.score[side] > m.score[1 - side] ? 'w' : ''}`}>{m.score ? m.score[side] : '–'}</span>
          ))}
        </div>
      ))}
    </div>
  )
}
