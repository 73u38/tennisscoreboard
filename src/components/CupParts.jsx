import { useState } from 'react'
import { DataTable } from './ui.jsx'
import { advanceOf, catOf, catsOf, groupTable, matchCode, matchLabel, planSummary, playable, sourceLabel, teamName, timeline } from '../lib/cup.js'
import { _t, locale } from '../lib/i18n.js'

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
      <div className="bk-head"><span>{m.stage === '3RD' ? _t('3rd place') : matchCode(m.id)}</span><span>{live ? 'LIVE' : m.time ? `${m.time}${m.court ? ` · C${m.court}` : ''}` : ''}</span></div>
      {side(0)}{side(1)}
    </div>
  )
}

/** Knockout bracket of a category: one column per round, the final (and 3rd place) last. */
export function Bracket({ t, onOpen, cat = 0 }) {
  const rounds = t.rounds.map((r, ri) => ({ r, ri })).filter(({ r }) => r.stage !== 'group' && catOf(r) === cat)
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

/** Tables of the groups of a category. */
export function GroupTables({ t, compact = false, cat = 0 }) {
  return (
    <div className={`groups ${compact ? 'compact' : ''}`}>
      {t.groups.map((g, gi) => {
        if (catOf(g) !== cat) return null
        const rows = groupTable(t, gi)
        return (
          <div key={g.name} className="group">
            <div className="group-title">{_t('Group')} {g.name}{rows[0]?.complete ? <span className="tag">{_t('complete')}</span> : null}</div>
            <table className="gtable">
              <thead><tr><th>#</th><th>{_t('Pair')}</th><th>P</th><th>W</th><th>L</th><th>{_t('Sets')}</th><th>{_t('Games')}</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.team} className={r.rank <= advanceOf(t, gi) ? (r.through ? 'through' : 'zone') : ''}>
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


/** Buttons to show all categories or one; nothing for a tournament without categories. value: number or null (all). */
export function CategoryChips({ t, value, onChange }) {
  if (!t.cats || t.cats.length < 2) return null
  return (
    <div className="chips" role="group" aria-label={_t('Categories')}>
      <button type="button" className={value === null ? 'active' : ''} aria-pressed={value === null} onClick={() => onChange(null)}>{_t('All categories')}</button>
      {t.cats.map((c, i) => <button key={c.name} type="button" className={value === i ? 'active' : ''} aria-pressed={value === i} onClick={() => onChange(i)}>{c.name}</button>)}
    </div>
  )
}

/** The same part (tables, bracket) for every category shown, each under its name. children(ci); has(ci): is there something. */
export function PerCategory({ t, value = null, has = () => true, children }) {
  return catsOf(t).map((c, i) => (value === null || value === i) && has(i) && (
    <section key={i}>{c.name && <h3 className="cat-title">{c.name}</h3>}{children(i)}</section>
  ))
}

export const dayText = (d, o = { weekday: 'long', day: 'numeric', month: 'long' }) => (d ? new Date(`${d}T00:00`).toLocaleDateString(locale(), o) : '')

/** 90 -> "1 h 30 min" */
export const durationText = (min) => (min < 60 ? _t('{0} min', [min]) : min % 60 ? _t('{0} h {1} min', [Math.floor(min / 60), min % 60]) : _t('{0} h', [min / 60]))

/** The schedule in numbers: matches, end of every day, longest break of a pair. */
export function PlanStats({ t }) {
  const s = planSummary(t)
  return (
    <div className="stat-grid plan-stats">
      <div className="stat"><span>{_t('Matches')}</span><b>{s.matches}</b></div>
      {s.days.slice(0, 4).map((d) => (
        <div key={d.day} className="stat"><span>{d.day ? dayText(d.day) : _t('Matches')}</span><b>{d.from} – {d.to}</b><span>{_t('{0} matches', [d.matches])}</span></div>
      ))}
      {s.days.length > 4 && <div className="stat"><span>{_t('Days')}</span><b>{s.days.length}</b></div>}
      {s.wait > 0 && <div className="stat"><span>{_t('Longest break of a pair')}</span><b>{durationText(s.wait)}</b></div>}
    </div>
  )
}

/** Court board: one row per time, one column per court. t: resolved tournament; teams: pairs to highlight. */
export function CourtBoard({ t, onOpen, teams = [], cat = null }) {
  const list = timeline(t).filter(({ m }) => m.time && (cat === null || catOf(m) === cat))
  const days = [...new Set(list.map(({ m }) => m.day || ''))]
  const [chosen, setDay] = useState(null)
  const day = days.includes(chosen) ? chosen : days.find((d) => list.some(({ m }) => (m.day || '') === d && !m.score)) ?? days[0]
  const shown = list.filter(({ m }) => (m.day || '') === day)
  if (!shown.length) return <p className="muted">{_t('No match has a time yet.')}</p>
  const times = [...new Set(shown.map(({ m }) => m.time))].sort()
  const used = [...new Set(shown.map(({ m }) => String(m.court ?? '')))]
  const courts = [...new Set([...Array.from({ length: t.courts }, (_, i) => String(i + 1)), ...used.filter(Boolean)])].concat(used.includes('') ? [''] : [])
  const side = (m, p) => (p === 0 ? m.a : m.b) ? teamName(p === 0 ? m.a : m.b) : sourceLabel(t, m.src?.[p])
  const cell = ({ m, ri, ci }) => {
    const live = m.live && m.live.winner === null
    const mine = teams.includes(m.ta) || teams.includes(m.tb)
    const body = <>
      <small>{matchLabel(t, m)}{live && <span className="live">{_t('LIVE')}</span>}</small>
      <span className={m.score && m.result === 0 ? 'win' : ''}>{side(m, 0)}</span>
      <span className={m.score && m.result === 1 ? 'win' : ''}>{side(m, 1)}</span>
      {m.score && <b>{(m.sets || [m.score]).map((s) => s.join('-')).join(', ')}</b>}
    </>
    const cls = `cb-match ${m.group !== undefined ? 'is-group' : 'is-ko'} ${m.score ? 'done' : ''} ${live ? 'is-live' : ''} ${mine ? 'is-mine' : ''}`
    return onOpen && playable(m) ? <button key={m.id} type="button" className={cls} onClick={() => onOpen(ri, ci)}>{body}</button> : <div key={m.id} className={cls}>{body}</div>
  }
  return (
    <div className="court-board">
      {days.length > 1 && <div className="chips">{days.map((d) => (
        <button key={d} type="button" className={d === day ? 'active' : ''} aria-pressed={d === day} onClick={() => setDay(d)}>{dayText(d, { weekday: 'short', day: 'numeric', month: 'short' }) || '–'}</button>
      ))}</div>}
      <DataTable label={_t('Court board')}>
        <table style={{ minWidth: 64 + courts.length * 150 }}>
          <thead><tr><th scope="col">{_t('Time')}</th>{courts.map((c) => <th key={c} scope="col">{c ? _t('Court {0}', [c]) : _t('No court')}</th>)}</tr></thead>
          <tbody>{times.map((time) => (
            <tr key={time}><th scope="row">{time}</th>
              {courts.map((c) => <td key={c}>{shown.filter(({ m }) => m.time === time && String(m.court ?? '') === c).map(cell)}</td>)}</tr>
          ))}</tbody>
        </table>
      </DataTable>
    </div>
  )
}
