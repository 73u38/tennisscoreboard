import { useEffect, useState } from 'react'
import { loadAnnouncements, posterFromFile, saveAnnouncements } from '../lib/cloud.js'
import { MAX_ITEMS, cleanAnnouncement, fromLocalInput, newAnnouncement, safeLink, toLocalInput } from '../lib/announcements.js'
import { Poster, SmallCard } from './Announcements.jsx'
import { ask } from '../lib/dialog.js'
import { writeLocal } from '../lib/store.js'
import { _t, locale } from '../lib/i18n.js'

const THEMES = [['court', _t('Court')], ['trophy', _t('Trophy')], ['spark', _t('Celebration')]]
const when = (ms) => (ms ? new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')

function status(a, now = Date.now()) {
  if (!a.active) return [_t('Off'), 'off']
  if (a.start && a.start > now) return [_t('Starts {0}', [when(a.start)]), 'soon']
  if (a.end && a.end <= now) return [_t('Ended'), 'off']
  return [_t('Showing'), 'on']
}

/**
 * Viborix administrators: announcements shown when the app opens. "Big" is a full-screen poster, "Small" a compact card
 * at the bottom. Saved in meta/announcements; every signed-in app reads it once when it starts.
 */
export default function AnnouncementAdmin() {
  const [list, setList] = useState(null)
  const [f, setF] = useState(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [full, setFull] = useState(false)
  useEffect(() => { loadAnnouncements().then(setList, (e) => { setErr(e.message); setList([]) }) }, [])

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  const setTime = (k) => (e) => setF({ ...f, [k]: fromLocalInput(e.target.value) })
  const store = async (next, done) => {
    setErr(''); setMsg(''); setBusy(true)
    try { setList(await saveAnnouncements(next)); setMsg(done); return true } catch (e) { setErr(e.message); return false } finally { setBusy(false) }
  }
  const save = async () => {
    const a = cleanAnnouncement(f)
    if (!a) { setErr(_t('Write a title first')); return }
    if (f.link && !safeLink(f.link)) { setErr(_t('The button link must be a page of the app (#/…) or an address starting with https://')); return }
    if ((a.cta || a.ctaEn) && !a.link) { setErr(_t('The button needs a link')); return }
    const next = list.some((x) => x.id === a.id) ? list.map((x) => (x.id === a.id ? a : x)) : [a, ...list]
    // this device shows the saved announcements again, so the administrator sees the result
    if (await store(next, _t('Saved. Apps see it the next time they open.'))) { writeLocal('announcements.seen', {}); setF(null) }
  }
  const remove = async (a) => {
    if (!(await ask(_t('Delete the announcement "{0}"?', [a.title]), { danger: true, ok: _t('Delete') }))) return
    await store(list.filter((x) => x.id !== a.id), _t('Deleted.'))
  }
  const move = (i, d) => { const next = [...list]; [next[i], next[i + d]] = [next[i + d], next[i]]; store(next, _t('Order saved.')) }
  const pick = async (e) => {
    setErr('')
    try { const image = await posterFromFile(e.target.files?.[0]); setF((x) => ({ ...x, image })) } catch (x) { setErr(x.message) }
    e.target.value = ''
  }

  if (!list) return <div className="panel"><p className="muted">{_t('Loading…')}</p></div>

  if (!f) {
    return (
      <div className="panel ann-admin">
        <div className="ann-admin-head">
          <div>
            <h2>{_t('Announcements')}</h2>
            <p className="muted">{_t('Shown when the app opens, to every signed-in player. Big: a full-screen poster. Small: a compact card at the bottom. "Later" hides one for a day; "Don\'t show this again" and the button hide it for good.')}</p>
          </div>
          <button className="primary" disabled={list.length >= MAX_ITEMS} onClick={() => { setErr(''); setMsg(''); setF(newAnnouncement()) }}>{_t('New announcement')}</button>
        </div>
        {msg && <div className="hint">{msg}</div>}
        {err && <div className="error">{err}</div>}
        {!list.length && <p className="muted">{_t('No announcements yet.')}</p>}
        {list.map((a, i) => {
          const [label, tone] = status(a)
          return (
            <div key={a.id} className="ann-row">
              <div className={`ann-row-thumb theme-${a.theme}`}>{a.image ? <img src={a.image} alt="" /> : <span>{a.variant === 'big' ? _t('Big') : _t('Small')}</span>}</div>
              <div className="ann-row-text">
                <b>{a.title}</b>
                <span className="muted">{a.variant === 'big' ? _t('Big poster') : _t('Small card')}{a.end ? ` · ${_t('until {0}', [when(a.end)])}` : ''}{a.once ? ` · ${_t('once')}` : ''}</span>
              </div>
              <span className={`ann-status ${tone}`}>{label}</span>
              <div className="ann-row-actions">
                <button className="small" disabled={busy || i === 0} aria-label={_t('Move up')} onClick={() => move(i, -1)}>↑</button>
                <button className="small" disabled={busy || i === list.length - 1} aria-label={_t('Move down')} onClick={() => move(i, 1)}>↓</button>
                <button className="small" onClick={() => { setErr(''); setMsg(''); setF({ ...a }) }}>{_t('Edit')}</button>
                <button className="small danger" disabled={busy} onClick={() => remove(a)}>{_t('Delete')}</button>
              </div>
            </div>
          )
        })}
        <p className="muted">{_t('Only signed-in players see announcements. The first one in the list comes first.')}</p>
      </div>
    )
  }

  const preview = cleanAnnouncement(f) || { ...cleanAnnouncement({ ...f, title: _t('Your title') }) }
  const noop = () => {}
  return (
    <div className="panel ann-admin">
      <h2>{list.some((x) => x.id === f.id) ? _t('Edit announcement') : _t('New announcement')}</h2>
      <div className="ann-editor">
        <div className="ann-form">
          <div className="seg" role="radiogroup" aria-label={_t('Look')}>
            {[['big', _t('Big poster')], ['small', _t('Small card')]].map(([k, label]) => (
              <button key={k} role="radio" aria-checked={f.variant === k} className={f.variant === k ? 'on' : ''} onClick={() => setF({ ...f, variant: k })}>{label}</button>
            ))}
          </div>
          <label>{_t('Title (Bahasa Indonesia)')}<input value={f.title} maxLength={80} onChange={set('title')} placeholder={_t('e.g. Startomic Cup season 2 is open')} /></label>
          <label>{_t('Text')}<textarea rows={3} value={f.body} maxLength={280} onChange={set('body')} /></label>
          <details>
            <summary>{_t('English (optional)')}</summary>
            <label>{_t('Title')}<input value={f.titleEn} maxLength={80} onChange={set('titleEn')} /></label>
            <label>{_t('Text')}<textarea rows={3} value={f.bodyEn} maxLength={280} onChange={set('bodyEn')} /></label>
            <label>{_t('Button')}<input value={f.ctaEn} maxLength={30} onChange={set('ctaEn')} /></label>
          </details>
          <div className="row">
            <label>{_t('Button')}<input value={f.cta} maxLength={30} onChange={set('cta')} placeholder={_t('e.g. Register now')} /></label>
            <label>{_t('Button opens')}<input value={f.link} maxLength={300} onChange={set('link')} placeholder="#/cup" /></label>
          </div>
          <div className="row ann-picture">
            <label>{_t('Picture (optional)')}<input type="file" accept="image/*" onChange={pick} /></label>
            {f.image && <button className="link danger" onClick={() => setF({ ...f, image: '' })}>{_t('Remove picture')}</button>}
          </div>
          {!f.image && (
            <div className="field">{_t('Drawing')}
              <div className="seg">{THEMES.map(([k, label]) => <button key={k} className={f.theme === k ? 'on' : ''} aria-pressed={f.theme === k} onClick={() => setF({ ...f, theme: k })}>{label}</button>)}</div>
            </div>
          )}
          <div className="row">
            <label>{_t('Show from')}<input type="datetime-local" value={toLocalInput(f.start)} onChange={setTime('start')} /></label>
            <label>{_t('Until')}<input type="datetime-local" value={toLocalInput(f.end)} onChange={setTime('end')} /></label>
          </div>
          <label>{_t('Countdown to (optional)')}<input type="datetime-local" value={toLocalInput(f.countdown)} onChange={setTime('countdown')} /></label>
          <label className="check"><input type="checkbox" checked={f.once} onChange={set('once')} /> {_t('Show only once on each device')}</label>
          <label className="check"><input type="checkbox" checked={f.active} onChange={set('active')} /> {_t('Switched on')}</label>
          {err && <div className="error">{err}</div>}
          <div className="row">
            <button className="primary" disabled={busy} onClick={save}>{_t('Save')}</button>
            <button onClick={() => setFull(true)}>{_t('Preview full screen')}</button>
            <button className="link" onClick={() => setF(null)}>{_t('Cancel')}</button>
          </div>
        </div>
        <div className="ann-phone" aria-label={_t('Preview')}>
          <div className="ann-phone-screen">
            {preview.variant === 'big'
              ? <div className="ann-inline"><Poster list={[preview]} onLater={noop} onNever={noop} onAction={noop} /></div>
              : <div className="ann-inline small"><div className="ann-fake-page" /><SmallCard a={preview} onClose={noop} onAction={noop} /></div>}
          </div>
        </div>
      </div>
      {full && (preview.variant === 'big'
        ? <Poster list={[preview]} onLater={() => setFull(false)} onNever={() => setFull(false)} onAction={() => setFull(false)} />
        : <div className="ann-fixed-preview"><SmallCard a={preview} onClose={() => setFull(false)} onAction={() => setFull(false)} /></div>)}
    </div>
  )
}
