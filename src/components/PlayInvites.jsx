import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { PLAY_MAX, PLAY_MIN, playProblem, playState, startOf } from '../lib/casualInvite.js'
import { createPlay, loadPlays, useAccount } from '../lib/cloud.js'
import { _t, locale } from '../lib/i18n.js'
import Icon from './Icon.jsx'

const pad = (n) => String(n).padStart(2, '0')
const blank = () => { const d = new Date(Date.now() + 86400000); return { name: '', venue: '', date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, time: '19:00', max: 8 } }

/** Casual page of a player with an account: ask players with a link instead of typing the names. */
export default function PlayInvites() {
  const { user, profile } = useAccount()
  const [list, setList] = useState([])
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const uid = profile ? user?.uid : null
  useEffect(() => {
    if (!uid) return undefined
    let gone = false
    loadPlays().then((x) => !gone && setList(x), () => {})
    return () => { gone = true }
  }, [uid])
  if (!uid) return null
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setErr('') }
  const create = async (e) => {
    e.preventDefault()
    const problem = playProblem(form)
    if (problem) { setErr(problem); return }
    setBusy(true)
    try { go(`/join/${await createPlay({ ...form, start: startOf(form), max: Number(form.max) })}`) } catch (x) { setErr(x.message); setBusy(false) }
  }
  const open = list.filter((p) => playState(p) !== 'ready')
  return (
    <section className="panel">
      <h2>{_t('Invite players with a link')}</h2>
      <p className="muted">{_t('Send one link to the group chat. Players type their name and say yes, without an account.')}</p>
      {open.map((p) => (
        <div key={p.id} className="cup-row"><a href={`#/join/${p.id}`}><b>{p.name}</b>
          <small>{new Date(p.start).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{playState(p) === 'closed' ? ` · ${_t('closed')}` : ''}</small></a><Icon name="chevron" size={18} /></div>
      ))}
      {!form ? <button className="su-wide" onClick={() => setForm(blank())}><Icon name="plus" size={18} />{_t('New invitation')}</button> : (
        <form onSubmit={create}>
          <div className="row">
            <label>{_t('Name')}<input value={form.name} maxLength={80} placeholder={_t('Friday night padel')} onChange={set('name')} /></label>
            <label>{_t('Place')}<input value={form.venue} maxLength={120} onChange={set('venue')} /></label>
          </div>
          <div className="row">
            <label>{_t('Date')}<input type="date" value={form.date} onChange={set('date')} /></label>
            <label>{_t('Time')}<input type="time" value={form.time} onChange={set('time')} /></label>
            <label>{_t('Number of players')}<input type="number" inputMode="numeric" min={PLAY_MIN} max={PLAY_MAX} value={form.max} onChange={set('max')} /></label>
          </div>
          {err && <div className="error" role="alert">{err}</div>}
          <div className="su-two"><button type="button" onClick={() => setForm(null)}>{_t('Cancel')}</button><button className="primary" disabled={busy}>{busy ? _t('Sending…') : _t('Create invitation')}</button></div>
        </form>
      )}
    </section>
  )
}
