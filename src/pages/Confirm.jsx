import { useEffect, useState } from 'react'
import { castVote, startCloud, sync, useAccount } from '../lib/cloud.js'
import { matchStatus, myVote } from '../lib/rating.js'
import { useShared } from '../lib/store.js'
import { PageState } from '../components/ui.jsx'
import { _t, locale } from '../lib/i18n.js'

/** Results of my matches: every player has to confirm before the rating changes. */
export function waitingFor(matches, uid) {
  return matches.filter((m) => m.online && [...m.a, ...m.b].includes(uid) && !myVote(m, uid))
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
  const vote = async (m, ok) => {
    setBusy(m.id); setErr('')
    try { await castVote(m, ok) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  const row = (m, answer) => {
    const s = matchStatus(m)
    return (
      <div key={m.id} className="panel confirm">
        <div className="muted">{new Date(m.date).toLocaleDateString(locale())} · {m.event} {_t('· round')} {m.round}</div>
        <div className="confirm-score"><b>{team(m.a)}</b><span>{(m.sets || [m.score]).map((x) => x.join('-')).join(', ')}</span><b>{team(m.b)}</b></div>
        <Votes s={s} names={names} />
        <div className="row">
          <button className={answer === 'ok' ? '' : 'primary'} disabled={busy === m.id || answer === 'ok'} onClick={() => vote(m, true)}>{_t('✓ Score is correct')}</button>
          <button className="danger" disabled={busy === m.id || answer === 'no'} onClick={() => vote(m, false)}>{_t('✗ Score is wrong')}</button>
        </div>
      </div>
    )
  }
  return (
    <div>
      <h1>{_t('Confirm results')}</h1>
      <p className="muted">{_t('A rated match counts when all four players confirm the same score. If the organiser corrects it, everybody confirms again.')}</p>
      {err && <div className="error">{err}</div>}
      {!open.length && <div className="panel">{_t('Nothing to confirm.')}</div>}
      {open.map((m) => row(m, null))}
      {done.length > 0 && <><h2>{_t('Waiting for the other players')}</h2>{done.map((m) => row(m, myVote(m, uid)))}</>}
    </div>
  )
}

export function Votes({ s, names }) {
  if (s.state === 'confirmed') return <div className="up">{_t('✓ Confirmed by all players')}</div>
  return (
    <div className="muted">
      {s.state === 'disputed' && <div className="down">{_t('✗ Score disputed by')} {s.no.map((x) => names[x] || '?').join(', ')}</div>}
      {s.waiting.length > 0 && <div>{_t('Waiting for')} {s.waiting.map((x) => names[x] || '?').join(', ')} ({s.ok.length}{_t('/4 confirmed)')}</div>}
    </div>
  )
}
