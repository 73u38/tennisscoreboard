import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { dayText } from '../components/CupParts.jsx'
import GuestNote, { replaceGuest } from '../components/GuestNote.jsx'
import CupWizard, { today } from '../components/CupWizard.jsx'
import Icon from '../components/Icon.jsx'
import { isMine, loadSignups, queueTournament, saveSignup, useAccount } from '../lib/cloud.js'
import { cupWhen } from '../lib/cup.js'
import { ask } from '../lib/dialog.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { signupState } from '../lib/signup.js'
import { toast } from '../lib/toast.js'
import { _t, locale } from '../lib/i18n.js'

/** One tournament in the list: date, venue, how far it is. */
function CupRow({ x, t, onRemove }) {
  const matches = t ? t.rounds.flatMap((r) => r.matches).filter((m) => !m.bye) : []
  const done = matches.filter((m) => m.score).length
  return (
    <div className="cup-row">
      <a href={`#/padel/${x.id}`}>
        <b>{x.name}</b>
        {t && <span className="muted">{[dayText(t.date, { day: 'numeric', month: 'short', year: 'numeric' }), t.venue, _t('{0} pairs', [t.teams.length]), t.cats && _t('{0} categories', [t.cats.length])].filter(Boolean).join(' · ')}</span>}
        {t && <span className="cup-progress"><span aria-hidden="true"><i style={{ width: `${matches.length ? (done / matches.length) * 100 : 0}%` }} /></span>
          <small>{t.finished ? _t('Finished') : _t('{0} of {1} matches played', [done, matches.length])}</small></span>}
        {x.owner && <small className="muted">{isMine(x) ? _t('Online') : _t('Organised by another player')}</small>}
      </a>
      {isMine(x) && <button className="link danger" aria-label={_t('Delete {0}', [x.name])} onClick={() => onRemove(x.id)}>{_t('delete')}</button>}
    </div>
  )
}

const until = (ms) => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const signupRow = (s) => (
  <div key={s.id} className="cup-row"><a href={`#/signup/${s.id}`}><b>{s.name}</b>
    <span className="muted">{[dayText(s.date, { day: 'numeric', month: 'short', year: 'numeric' }), s.venue].filter(Boolean).join(' · ')}</span>
    <small>{signupState(s) === 'open' ? _t('Registration open until {0}', [until(s.closes)]) : _t('Registration closed, ready for the draw')}</small></a><Icon name="chevron" size={18} /></div>
)

/** Tournaments that take registrations now, the own ones first. */
function Signups() {
  const { user } = useAccount()
  const [x, setX] = useState(null)
  const [entries] = useShared('cloud.entries', [])
  const uid = user?.uid
  useEffect(() => {
    if (!uid) return undefined
    let gone = false
    loadSignups().then((v) => !gone && setX(v), () => {})
    return () => { gone = true }
  }, [uid])
  if (!uid || !x) return null
  const entered = new Set(entries.map((e) => e.signup))
  return [[_t('Registrations you run'), x.mine], [_t('You entered'), x.open.filter((s) => entered.has(s.id))], [_t('Registration open'), x.open.filter((s) => !entered.has(s.id))]]
    .map(([title, list]) => list.length > 0 && <section key={title} className="panel"><h2>{title}</h2>{list.map(signupRow)}</section>)
}

/** Tournament (cup): the list, and a new tournament in four steps (CupWizard). */
export default function Cups() {
  const [list, setList] = useShared('tournaments', [])
  const me = useAccount()
  const [draft] = useShared('cup.draft', null)
  const cups = list.filter((x) => x.kind === 'cup').map((x) => ({ x, t: readLocal(`tournament:${x.id}`) }))
  const [open, setOpen] = useState(!cups.length || !!draft?.signup)
  const create = async (t) => {
    if (!me.user && !(await replaceGuest('cup'))) return
    writeLocal(`tournament:${t.id}`, t)
    setList((all) => [{ id: t.id, name: t.name, format: 'cup', kind: 'cup', players: t.players.length, createdAt: t.createdAt, owner: t.owner, ...(me.user ? {} : { guest: true }) }, ...all])
    queueTournament(t)
    if (t.signup) saveSignup(t.signup, { tournament: t.id, open: false }).catch((e) => toast(_t('The registration page does not link to the tournament yet: {0}', [e.message])))
    go(`/padel/${t.id}`)
    window.scrollTo(0, 0)   // the next steps are at the top
  }
  const remove = async (id) => {
    if (!(await ask(_t('Delete this tournament?'), { danger: true, ok: _t('Delete') }))) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const day = today()
  const when = (w) => cups.filter(({ t }) => (t ? cupWhen(t, day) : 'past') === w)
  const rows = (items) => items.map(({ x, t }) => <CupRow key={x.id} x={x} t={t} onRemove={remove} />)
  const past = when('past')
  return (
    <div className="cups">
      <section className="mode-hero cup-hero">
        <h1>{_t('Tournament')}</h1>
        <p>{_t('Create, add the pairs, draw the groups, make the schedule: your tournament is ready in four steps.')}</p>
        {!open && <button className="cup-new" onClick={() => setOpen(true)}><Icon name="plus" size={18} />{draft ? _t('Continue your draft') : _t('New tournament')}</button>}
      </section>
      <GuestNote />
      <Signups />
      {open && <CupWizard onCreate={create} onSignup={(id) => go(`/signup/${id}`)} onClose={cups.length ? () => setOpen(false) : null} />}
      {[['today', _t('On today')], ['upcoming', _t('Coming up')]].map(([w, title]) => when(w).length > 0 && (
        <section key={w} className="panel"><h2>{title}</h2>{rows(when(w))}</section>
      ))}
      {past.length > 0 && <details className="panel fold"><summary><span className="fold-title"><h2>{_t('Past tournaments')}</h2><span className="muted">{past.length}</span></span></summary>{rows(past)}</details>}
    </div>
  )
}
