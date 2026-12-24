import { useEffect, useState } from 'react'
import { castVote, startCloud, sync, useAccount } from '../lib/cloud.js'
import { counts, matchStatus, myVote } from '../lib/rating.js'
import { useShared } from '../lib/store.js'
import { PageState } from '../components/ui.jsx'
import { _t, locale } from '../lib/i18n.js'

/** Results of my matches: every player has to confirm before the rating changes. */
export function waitingFor(matches, uid) {
  return matches.filter((m) => m.online && [...m.a, ...m.b].includes(uid) && !myVote(m, uid) && !counts(m))
}

/** The sets of one team match together (one tap confirms them all); other matches stay on their own. */
export function byTeamMatch(list) {
  const groups = new Map()
  for (const m of list) groups.set(m.group || m.id, [...(groups.get(m.group || m.id) || []), m])
  return [...groups.values()].map((ms) => ms.sort((x, y) => (x.order ?? 0) - (y.order ?? 0)))
}

export default function Confirm() {
  const me = useAccount()
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { startCloud(true).then(() => sync()).catch((e) => setErr(e.message)) }, [])
  if (!me.ready) return <PageState>{err && <span className="error">{err}</span>}</PageState>
  if (!me.user) return <div className="panel"><a href="#/account"><b>{_t('Log in')}</b></a> {_t('to confirm the results of your matches.')}</div>
  const uid = me.user.uid
  const names = Object.fromEntries(players.map((p) => [p.id, p.name]))
  const team = (ids) => ids.map((x) => names[x] || '?').join(' & ')
  const open = waitingFor(matches, uid)
  const done = matches.filter((m) => m.online && [...m.a, ...m.b].includes(uid) && myVote(m, uid) && matchStatus(m).state !== 'confirmed')
  const vote = async (list, ok) => {
    setBusy(list[0].group || list[0].id); setErr('')
    try { for (const m of list) await castVote(m, ok) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  const row = (m, answer) => {
    const s = matchStatus(m)
    return (
      <div key={m.id} className="panel confirm">
        <div className="muted">{new Date(m.date).toLocaleDateString(locale())} · {m.event} {_t('· round')} {m.round}</div>
        <div className="confirm-score"><b>{team(m.a)}</b><span>{(m.sets || [m.score]).map((x) => x.join('-')).join(', ')}</span><b>{team(m.b)}</b></div>
        <Votes s={s} names={names} />
        <div className="row">
          <button className={answer === 'ok' ? '' : 'primary'} disabled={busy === (m.group || m.id) || answer === 'ok'} onClick={() => vote([m], true)}>{_t('✓ Score is correct')}</button>
          <button className="danger" disabled={busy === (m.group || m.id) || answer === 'no'} onClick={() => vote([m], false)}>{_t('✗ Score is wrong')}</button>
        </div>
      </div>
    )
  }
  const teamRow = (ms) => (
    <div key={ms[0].group} className="panel confirm">
      <div className="muted">{new Date(ms[0].date).toLocaleDateString(locale())} · {ms[0].event}</div>
      {ms.map((m) => (
        <div key={m.id} className="confirm-set">
          <div className="confirm-score"><b>{team(m.a)}</b><span>{(m.sets || [m.score]).map((x) => x.join('-')).join(', ')}</span><b>{team(m.b)}</b></div>
          <div className="row"><Votes s={matchStatus(m)} names={names} />
            <button className="link danger" disabled={busy === m.group} onClick={() => vote([m], false)}>{_t('✗ Score is wrong')}</button></div>
        </div>
      ))}
      <button className="primary" disabled={busy === ms[0].group} onClick={() => vote(ms, true)}>{_t('✓ All {0} scores are correct', [ms.length])}</button>
    </div>
  )
  return (
    <div>
      <h1>{_t('Confirm results')}</h1>
      <p className="muted">{_t('A rated match counts when all four players confirm the same score. If the organiser corrects it, everybody confirms again.')} {_t('Team matches and tournaments with registered pairs also count by themselves after 24 hours when nobody disputes the score.')}</p>
      {err && <div className="error">{err}</div>}
      {!open.length && <div className="panel">{_t('Nothing to confirm.')}</div>}
      {byTeamMatch(open).map((ms) => (ms.length > 1 ? teamRow(ms) : row(ms[0], null)))}
      {done.length > 0 && <><h2>{_t('Waiting for the other players')}</h2>{done.map((m) => row(m, myVote(m, uid)))}</>}
    </div>
  )
}

export function Votes({ s, names }) {
  if (s.state === 'confirmed') return <div className="up">{s.auto ? _t('✓ Counted after 24 hours, nobody disputed it') : _t('✓ Confirmed by all players')}</div>
  return (
    <div className="muted">
      {s.state === 'disputed' && <div className="down">{_t('✗ Score disputed by')} {s.no.map((x) => names[x] || '?').join(', ')}</div>}
      {s.waiting.length > 0 && <div>{_t('Waiting for')} {s.waiting.map((x) => names[x] || '?').join(', ')} ({_t('{0}/{1} confirmed', [s.ok.length, s.ok.length + s.no.length + s.waiting.length])})</div>}
      {s.state === 'waiting' && s.autoAt && <div>{_t('Counts by itself on {0} if nobody disputes it', [new Date(s.autoAt).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })])}</div>}
    </div>
  )
}
