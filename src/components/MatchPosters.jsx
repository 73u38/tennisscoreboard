// Posters of upcoming team matches (2.59.0): finished pictures (made by a designer) that a venue admin or a Viborix
// administrator uploads, shown on the main page of the team mode until the match is over.
import { useEffect, useState } from 'react'
import { loadMatchPoster, loadVenueBookings, removeMatchPoster, saveMatchPoster, sync, tidyMatchPosters } from '../lib/cloud.js'
import { matchPosters, startsAt, upcomingMatches } from '../lib/challenge.js'
import { monthsBetween } from '../lib/metrics.js'
import { shareImage, useBackButton } from '../lib/native.js'
import { useBrands, useModeName } from '../lib/brands.js'
import { venueBrand } from '../lib/brandRules.js'
import { useShared } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { toast } from '../lib/toast.js'
import { PageState } from './ui.jsx'
import { _t, locale } from '../lib/i18n.js'

const title = (c) => c.names.join(' vs ')
const when = (c) => new Date(startsAt(c)).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/** The picture of a match: undefined while it loads, null when it cannot be read. */
function usePoster(c) {
  const [pic, setPic] = useState({})
  const key = c.poster ? `${c.id}:${c.poster}` : ''
  useEffect(() => {
    if (!key) return undefined
    let live = true
    loadMatchPoster(c.id, c.poster).then((data) => live && setPic({ key, data }), () => live && setPic({ key, data: null }))
    return () => { live = false }
  }, [key])   // eslint-disable-line react-hooks/exhaustive-deps
  return pic.key === key ? pic.data : undefined
}

/** Main page of the team mode: the posters of the coming matches side by side; a tap shows one large. */
export function MatchPosters({ challenges }) {
  const list = matchPosters(challenges)
  const [open, setOpen] = useState('')
  const ids = list.map((c) => `${c.id}:${c.poster}`).join(',')
  useEffect(() => { tidyMatchPosters(list) }, [ids])   // eslint-disable-line react-hooks/exhaustive-deps
  const shown = list.find((c) => c.id === open)
  if (!list.length) return null
  return (
    <section className="panel" aria-labelledby="mp-title">
      <h2 id="mp-title">{_t('Upcoming matches')}</h2>
      <ul className="mp-strip">{list.map((c) => <li key={c.id}><Card c={c} onOpen={() => setOpen(c.id)} /></li>)}</ul>
      {shown && <Full c={shown} onClose={() => setOpen('')} />}
    </section>
  )
}

function Card({ c, onOpen }) {
  const data = usePoster(c)
  return (
    <button className="mp-card" onClick={onOpen} aria-label={_t('Open poster: {0}', [`${title(c)}, ${when(c)}`])}>
      <span className="mp-pic">{data ? <img src={data} alt="" /> : data === null ? _t('This poster cannot be shown right now.') : <span className="spinner" aria-hidden="true" />}</span>
      <span className="mp-text"><b>{title(c)}</b><span className="muted">{when(c)}{c.venue && ` · ${c.venue}`}</span></span>
    </button>
  )
}

/** JPEG copy of the picture: chat apps do not all take WebP. */
async function toJpeg(data) {
  const img = new Image()
  img.src = data
  await img.decode()
  const canvas = document.createElement('canvas')
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight
  const g = canvas.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(img, 0, 0)
  return new Promise((ok, no) => { canvas.toBlob((b) => (b ? ok(b) : no(new Error(_t('Cannot create the picture')))), 'image/jpeg', 0.92) })
}

function Full({ c, onClose }) {
  useBackButton(onClose)
  const data = usePoster(c)
  const [msg, setMsg] = useState('')
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  })
  const file = `viborix-${title(c).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.jpg`
  const share = (how) => async () => {
    try {
      const res = await shareImage(await toJpeg(data), file, title(c), how)
      setMsg(res === 'saved' ? _t('Poster saved: find it in your downloads or gallery.') : '')
    } catch (e) { setMsg(e.message) }
  }
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={_t('Poster: {0}', [title(c)])}>
        <div className="modal-head"><b>{title(c)}</b><button className="link" autoFocus onClick={onClose}>{_t('Close')}</button></div>
        {data ? <img className="mp-full" src={data} alt={_t('Poster: {0}', [title(c)])} />
          : <PageState panel={false} kind={data === null ? 'error' : 'loading'} title={data === null ? _t('This poster cannot be shown right now.') : _t('Loading the poster…')} />}
        <span className="muted">{when(c)}{c.venue && ` · ${c.venue}`}</span>
        {data && <div className="row">
          <button className="primary" onClick={share('save')}>{_t('⬇ Download poster')}</button>
          <button onClick={share('share')}>{_t('↗ Share')}</button>
        </div>}
        {msg && <div className="hint" role="status">{msg}</div>}
      </div>
    </div>
  )
}

/** Venue panel (venue: its own matches) and Admin panel (no venue: every match): upload, replace or remove posters. */
export function PosterAdmin({ venue = null, canAct = true }) {
  const ownMode = useModeName()
  const ruling = useBrands().filter((b) => b.status !== 'draft')
  const mode = venueBrand(venue, ruling)?.name || ownMode   // what the players there call it
  const [challenges] = useShared('challenges', [])
  const [mine, setMine] = useState(venue ? null : new Set())   // the bookings of this venue
  const [err, setErr] = useState('')
  useEffect(() => {
    let live = true
    const month = (plus) => new Date(Date.now() + plus * 86400000).toISOString().slice(0, 7)
    Promise.all([venue ? loadVenueBookings(venue.id, monthsBetween(month(-1), month(90))) : [], sync()])
      .then(([list]) => live && setMine(new Set(list.map((b) => b.id))), (e) => { if (live) { setErr(e.message); setMine((x) => x || new Set()) } })
    return () => { live = false }
  }, [venue?.id])   // eslint-disable-line react-hooks/exhaustive-deps
  if (!mine) return <PageState />
  const list = upcomingMatches(challenges).filter((c) => !venue || mine.has(c.booking))
  return (
    <div className="panel">
      <h2>{_t('Match posters')}</h2>
      <p className="muted">{_t('Upload the finished poster of an upcoming match. Players see it on the main {0} page until 3 hours after the start. Upright pictures (4:5 or 9:16) look best.', [mode])}</p>
      {err && <div className="error" role="alert">{err}</div>}
      {!list.length && <p className="muted">{_t('No upcoming matches yet. A match appears here once the opponent has accepted the challenge.')}</p>}
      {list.map((c) => <AdminRow key={c.id} c={c} mode={mode} canAct={canAct} />)}
    </div>
  )
}

function AdminRow({ c, mode, canAct }) {
  const data = usePoster(c)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (fn, done) => {
    setBusy(true); setErr('')
    try { await fn(); toast(done, { kind: 'ok' }) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const pick = (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (file) run(() => saveMatchPoster(c, file), _t('Poster uploaded. Players see it on the {0} page.', [mode]))
  }
  const remove = async () => {
    if (await ask(_t('Remove the poster of {0}?', [title(c)]), { danger: true, ok: _t('Remove') })) run(() => removeMatchPoster(c), _t('Poster removed.'))
  }
  return (
    <div className="mp-row">
      <span className="mp-pic" aria-hidden="true">{data ? <img src={data} alt="" /> : c.poster && data === undefined ? <span className="spinner" /> : '–'}</span>
      <div className="mp-info">
        <b>{title(c)}</b>
        <span className="muted">{when(c)}{c.venue && ` · ${c.venue}`}</span>
        <span className="muted">{c.poster ? _t('Poster is shown') : _t('No poster yet')}</span>
        {canAct && <div className="row">
          <label className={`btn file ${busy ? 'busy' : ''}`}>{busy ? _t('Uploading…') : c.poster ? _t('Replace poster') : _t('Upload poster')}
            <input type="file" accept="image/*" disabled={busy} onChange={pick} aria-label={`${c.poster ? _t('Replace poster') : _t('Upload poster')}: ${title(c)}`} /></label>
          {c.poster > 0 && <button className="link danger" disabled={busy} onClick={remove}>{_t('Remove poster')}</button>}
        </div>}
        {err && <div className="error" role="alert">{err}</div>}
      </div>
    </div>
  )
}
