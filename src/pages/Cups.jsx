import { useState } from 'react'
import { go } from '../App.jsx'
import { dayText } from '../components/CupParts.jsx'
import GuestNote, { replaceGuest } from '../components/GuestNote.jsx'
import CupWizard, { today } from '../components/CupWizard.jsx'
import Icon from '../components/Icon.jsx'
import { isMine, queueTournament, useAccount } from '../lib/cloud.js'
import { cupWhen } from '../lib/cup.js'
import { ask } from '../lib/dialog.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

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

/** Tournament (cup): the list, and a new tournament in four steps (CupWizard). */
export default function Cups() {
  const [list, setList] = useShared('tournaments', [])
  const me = useAccount()
  const [draft] = useShared('cup.draft', null)
  const cups = list.filter((x) => x.kind === 'cup').map((x) => ({ x, t: readLocal(`tournament:${x.id}`) }))
  const [open, setOpen] = useState(!cups.length)
  const create = async (t) => {
    if (!me.user && !(await replaceGuest('cup'))) return
    writeLocal(`tournament:${t.id}`, t)
    setList((all) => [{ id: t.id, name: t.name, format: 'cup', kind: 'cup', players: t.players.length, createdAt: t.createdAt, owner: t.owner, ...(me.user ? {} : { guest: true }) }, ...all])
    queueTournament(t)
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
      {open && <CupWizard onCreate={create} onClose={cups.length ? () => setOpen(false) : null} />}
      {[['today', _t('On today')], ['upcoming', _t('Coming up')]].map(([w, title]) => when(w).length > 0 && (
        <section key={w} className="panel"><h2>{title}</h2>{rows(when(w))}</section>
      ))}
      {past.length > 0 && <details className="panel fold"><summary><span className="fold-title"><h2>{_t('Past tournaments')}</h2><span className="muted">{past.length}</span></span></summary>{rows(past)}</details>}
    </div>
  )
}
