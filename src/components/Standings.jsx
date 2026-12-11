import { num } from '../lib/padel.js'
import { useFlip } from '../lib/motion.js'
import { DataTable } from './ui.jsx'
import { _t } from '../lib/i18n.js'

const sign = (x) => (x > 0 ? `+${x}` : `${x}`)

/** Standings table; with compensation a column shows what was added for matches a player did not play. */
export default function Standings({ t, rows, full = true }) {
  const games = t.scoring === 'games'
  const comp = t.compensation === 'average'
  const [ref] = useFlip(rows.map((s) => s.player))
  const anyComp = comp && rows.some((s) => s.missing > 0)
  const name = (s) => (t.rated && t.profiles?.[s.player] && full ? <a href={`#/players/${t.profiles[s.player]}`}>{s.player}</a> : s.player)
  return (
    <>
      <DataTable label={_t('Standings')}><table className="standings">
        <thead><tr><th>#</th><th>{_t('Player')}</th><th>P</th><th>W</th><th>D</th><th>L</th>
          <th>{games ? _t('Games') : _t('Points')}</th><th>+/-</th>{!games && full && <th>{_t('Avg')}</th>}{full && <th>{_t('Sat out')}</th>}
          {anyComp && <th title={_t('Added for matches not played: own average per match')}>{_t('Comp.')}</th>}</tr></thead>
        <tbody ref={ref}>
          {rows.map((s) => (
            <tr key={s.player} data-k={s.player}><td>{s.rank}</td><td>{name(s)}{(t.retired || []).includes(s.player) ? <span className="muted"> {_t('(left)')}</span> : null}</td>
              <td>{s.played}</td><td>{s.won}</td><td>{s.drawn}</td><td>{s.lost}</td>
              <td><b>{s.points}</b></td><td>{sign(s.diff)}</td>{!games && full && <td>{s.avg.toFixed(1)}</td>}{full && <td>{s.byes}</td>}
              {anyComp && <td className="comp">{s.missing ? (games ? [s.compWon > 0 && `+${num(s.compWon)} W`, `+${num(s.comp)} g`].filter(Boolean).join(' · ') : `+${num(s.comp)} → ${num(s.total)}`) : ''}</td>}</tr>
          ))}
        </tbody>
      </table></DataTable>
      <p className="muted">{games ? _t('Ranked by matches won, then draws, game difference and games won.') : _t('Ranked by total points, then point difference and wins.')}
        {comp ? _t(' Players with fewer matches get their own average for every missing match (Comp.).') : ''}</p>
    </>
  )
}
