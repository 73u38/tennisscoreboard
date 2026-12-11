import { groupTable, matchLabel, sourceLabel, teamName } from '../lib/cup.js'
import { _t } from '../lib/i18n.js'

const sets = (m, p) => (m.sets || (m.score ? [m.score] : [])).map((s) => s[p])

/** One knockout box: both pairs (or where they come from), set scores, winner highlighted. */
export function BracketMatch({ t, m, onOpen }) {
  const side = (p) => {
    const players = p === 0 ? m.a : m.b
    const known = Array.isArray(players)
    const win = m.score && m.result === p
    const live = m.live && m.live.winner === null
    return (
      <div className={`bk-team ${win ? 'win' : ''} ${known ? '' : 'tbd'}`}>
        <span className="bk-name">{known ? teamName(players) : sourceLabel(t, m.src?.[p])}</span>
        <span className="bk-sets">{live ? <><b>{m.live.sets.map((s) => s.games[p]).concat(m.live.games[p]).join(' ')}</b></> : sets(m, p).map((g, i) => <b key={i}>{g}</b>)}</span>
      </div>
    )
  }
  if (m.bye) {
    const ti = m.ta ?? m.tb
    return <div className="bk-match bye"><div className="bk-team"><span className="bk-name">{ti !== null && ti !== undefined ? t.teams[ti].name : sourceLabel(t, m.src.find((s) => !s.bye))}</span><span className="bk-sets"><i>{_t('bye')}</i></span></div></div>
  }
  const live = m.live && m.live.winner === null
  return (
    <div className={`bk-match ${live ? 'live' : ''} ${m.score ? 'done' : ''}`} onClick={onOpen} role={onOpen ? 'button' : undefined}>
      <div className="bk-head"><span>{m.id === '3RD' ? _t('3rd place') : m.id}</span><span>{live ? 'LIVE' : m.time ? `${m.time}${m.court ? ` · C${m.court}` : ''}` : ''}</span></div>
      {side(0)}{side(1)}
    </div>
  )
}

/** Knockout bracket: one column per round, the final (and 3rd place) last. */
export function Bracket({ t, onOpen }) {
  const rounds = t.rounds.map((r, ri) => ({ r, ri })).filter(({ r }) => r.stage !== 'group')
  if (!rounds.length) return <p className="muted">{_t('No knockout stage.')}</p>
  return (
    <div className="bracket" style={{ '--cols': rounds.length }}>
      {rounds.map(({ r, ri }) => (
        <div key={ri} className="bk-col">
          <div className="bk-title">{r.name}</div>
          <div className="bk-list">
            {r.matches.map((m, ci) => m.stage === '3RD' ? null : <BracketMatch key={m.id} t={t} m={m} onOpen={onOpen ? () => onOpen(ri, ci) : undefined} />)}
          </div>
          {r.matches.filter((m) => m.stage === '3RD').map((m) => <div key={m.id} className="bk-third"><BracketMatch t={t} m={m} onOpen={onOpen ? () => onOpen(ri, r.matches.indexOf(m)) : undefined} /></div>)}
        </div>
      ))}
    </div>
  )
}

/** Tables of all groups. */
export function GroupTables({ t, compact = false }) {
  return (
    <div className={`groups ${compact ? 'compact' : ''}`}>
      {t.groups.map((g, gi) => {
        const rows = groupTable(t, gi)
        return (
          <div key={g.name} className="group">
            <div className="group-title">{_t('Group')} {g.name}{rows[0]?.complete ? <span className="tag">{_t('complete')}</span> : null}</div>
            <table className="gtable">
              <thead><tr><th>#</th><th>{_t('Pair')}</th><th>P</th><th>W</th><th>L</th><th>{_t('Sets')}</th><th>{_t('Games')}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team} className={r.rank <= t.advance ? (r.through ? 'through' : 'zone') : ''}>
                    <td>{r.rank}</td><td className="gname">{r.name}</td><td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                    <td>{r.setDiff > 0 ? '+' : ''}{r.setDiff}</td><td>{r.gameDiff > 0 ? '+' : ''}{r.gameDiff}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      })}
    </div>
  )
}

export { matchLabel }