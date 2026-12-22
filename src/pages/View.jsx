import { useEffect, useState } from 'react'
import Standings from '../components/Standings.jsx'
import ResultCard from '../components/ResultCard.jsx'
import { resultCard } from '../lib/card.js'
import ScoreBug from '../components/ScoreBug.jsx'
import { tournamentLink, watchBoard, watchTournament } from '../lib/cloud.js'
import { activePlayers, roundComplete, standings } from '../lib/padel.js'
import { resultText, rulesSummary } from './Tournament.jsx'
import { CupView } from './Cup.jsx'
import { _t } from '../lib/i18n.js'
import TeamBoard, { TeamScreen } from '../components/TeamBoard.jsx'
import { enterFullscreen, leaveFullscreen } from '../lib/fullscreen.js'
import TeamPoster from '../components/TeamPoster.jsx'
import { matchCourt, matchCourts, teamStatus } from '../lib/team.js'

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

const Missing = ({ value }) => <div className="panel">{value === undefined ? _t('Loading…') : _t('This link is not available. Ask the organiser to share it again.')}</div>
const team = (x) => x.join(' & ')

function Match({ m, title }) {
  return (
    <div className={`court ${m.score ? 'scored' : ''}`}>
      <div className="court-head">{title}{m.live && m.live.winner === null && m.live.pointsPlayed > 0 ? <span className="live">{_t('LIVE')}</span> : null}</div>
      {m.live && m.live.winner === null && m.live.pointsPlayed > 0 ? <ScoreBug match={m.live} theme="padel" /> : (
        <><div className={`team ${m.result === 0 ? 'win' : ''}`}>{team(m.a)}</div><div className="vs">{resultText(m) || 'vs'}</div>
          <div className={`team ${m.result === 1 ? 'win' : ''}`}>{team(m.b)}</div>{m.result === 'draw' && <div className="muted">{_t('Draw')}</div>}</>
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
  if (t.kind === 'cup') return <CupView t={t} />
  if (r !== undefined) {
    const m = t.rounds[r]?.matches[c]
    if (!m) return <Missing value={null} />
    return (
      <div className="viewer"><h1>{t.name}</h1><div className="muted">{_t('Round')} {Number(r) + 1} · {rulesSummary(t)}</div>
        <Match m={m} title={matchCourt(t, m.court)} /><a className="btn" href={`#/view/${id}`}>{_t('Whole tournament')}</a></div>
    )
  }
  if (t.kind === 'team' && t.team) return <TeamView t={t} id={id} />
  const cur = t.rounds.findIndex((x) => !roundComplete(x))
  const i = Math.min(sel ?? (cur === -1 ? t.rounds.length - 1 : cur), t.rounds.length - 1)
  return (
    <div>
      <div className="t-head"><div><h1>{t.name}</h1><div className="muted">{t.finished ? _t('🏁 Finished · ') : ''}{t.format === 'americano' ? _t('Americano') : _t('Mexicano')} · {activePlayers(t).length} {_t('players ·')} {rulesSummary(t)}</div></div>
        <div className="row"><button onClick={() => setCard(resultCard(t, standings(t)))}>{_t('🖼 Result card')}</button></div></div>
      {card && <ResultCard data={card} url={tournamentLink(id)} onClose={() => setCard(null)} />}
      <div className="chips">{t.rounds.map((x, k) => <button key={k} className={`${k === i ? 'active' : ''} ${roundComplete(x) ? 'done' : ''}`} onClick={() => setSel(k)}>R{k + 1}</button>)}</div>
      <div className="courts">{t.rounds[i].matches.map((m, k) => <Match key={k} m={m} title={_t('Court {0}', [m.court])} />)}</div>
      {t.rounds[i].byes.length > 0 && <p className="muted">{_t('Sitting out:')} {t.rounds[i].byes.join(', ')}</p>}
      <h2>{_t('Standings')}</h2>
      <Standings t={t} rows={standings(t)} full={false} />
    </div>
  )
}

/** Team match for spectators (2.48.0): live scoreboard, MVP so far, sets and pair standings; the poster once it is over. */
function TeamView({ t, id }) {
  const [poster, setPoster] = useState(false)
  const [tv, setTv] = useState(false)
  const [card, setCard] = useState(null)
  const done = teamStatus(t).winner !== null
  if (tv) return <TeamScreen t={t} link={tournamentLink(id).replace(/^https?:\/\//, '')} back={<button className="small tb-exit" onClick={() => { setTv(false); leaveFullscreen() }}>{_t('✕ Close big screen')}</button>} />
  return (
    <div className="viewer team-view">
      <h1>{t.name}</h1>
      {t.venue && <div className="muted">{[t.venue, matchCourts(t)].filter(Boolean).join(' · ')}</div>}
      <TeamBoard t={t} />
      <div className="tb-actions">
        {done && <button className="primary" onClick={() => setPoster(true)}>{_t('⬇ Download poster')}</button>}
        {teamStatus(t).played > 0 && <button onClick={() => setCard(resultCard(t))}>{_t('🖼 Result card')}</button>}
        <button onClick={() => { setTv(true); enterFullscreen() }}>{_t('📺 Big screen')}</button>
      </div>
      {card && <ResultCard data={card} url={tournamentLink(id)} onClose={() => setCard(null)} />}
      {poster && <TeamPoster t={t} onClose={() => setPoster(false)} />}
    </div>
  )
}

export function ViewBoard({ id }) {
  const b = useWatch(watchBoard, id)
  if (!b?.match) return <Missing value={b === undefined ? undefined : null} />
  return <div className="viewer"><h1>{b.title || _t('Live score')}</h1><ScoreBug match={b.match} theme={b.theme} /></div>
}
