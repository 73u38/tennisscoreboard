import { useEffect, useRef, useState } from 'react'
import { drawCard, loadPhoto, toBlob } from '../lib/card.js'
import { drawScorePost } from '../lib/scorePost.js'
import { loadPhoto as profilePhoto } from '../lib/cloud.js'
import { photoOnCard } from '../lib/social.js'
import { readLocal } from '../lib/store.js'
import { useBrands } from '../lib/brands.js'
import { paletteOf } from '../lib/palettes.js'
import { Tabs } from './ui.jsx'
import { shareImage, useBackButton } from '../lib/native.js'
import { _t } from '../lib/i18n.js'

const image = (src) => new Promise((ok) => {
  const img = new Image()
  img.onload = () => ok(img)
  img.onerror = () => ok(null)
  img.src = src
})
let logo = null
const loadLogo = () => (logo ||= image('./logo-light.png'))

/** Profile photos of the players of a team match (null: initials), as d.players. */
async function loadFaces(ids) {
  const players = new Map(readLocal('players', []).map((p) => [p.id, p]))
  const blocked = readLocal('blocks', [])
  const one = async (id) => {
    const p = players.get(id)
    if (!photoOnCard(p, blocked)) return null
    try { const data = await profilePhoto(id, p.photoAt); return data ? await image(data) : null } catch { return null }
  }
  return Promise.all(ids.map((pair) => Promise.all(pair.map(one))))
}

/** Makes a picture of the result and opens the share sheet (Instagram, Threads, WhatsApp, X …). */
export default function ResultCard({ data, url, onClose }) {
  useBackButton(onClose)
  const ref = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [msg, setMsg] = useState('')
  // team match: the score post for Instagram; larger teams can also choose the card with every set
  const team = data.kind === 'team'
  const [kind, setKind] = useState('feed')
  const [extra, setExtra] = useState({ faces: null, logo: null, brandLogo: null })
  // the brand of the match, not of the viewer (Startomic: the logo of its venue)
  const brand = useBrands().find((b) => b.id === data.brand)
  const brandSrc = brand?.logo || ''
  const palette = paletteOf(brand)
  const post = team && kind !== 'sets'
  useEffect(() => {
    if (!team) return undefined
    let live = true
    const add = (x) => live && setExtra((e) => ({ ...e, ...x }))
    loadLogo().then((l) => add({ logo: l }))
    loadFaces(data.ids).then((faces) => add({ faces }))
    return () => { live = false }
  }, [team, data])
  useEffect(() => {
    if (!team || !brandSrc) return undefined
    let live = true
    image(brandSrc).then((brandLogo) => live && setExtra((e) => ({ ...e, brandLogo })))
    return () => { live = false }
  }, [team, brandSrc])
  useEffect(() => {
    if (post) drawScorePost(ref.current, data, { photo, kind, ...extra, palette })
    else drawCard(ref.current, data, photo)
  }, [data, photo, post, kind, extra, palette])
  const pick = async (e) => {
    const f = e.target.files[0]
    if (!f) return
    try { setPhoto(await loadPhoto(f)); setMsg('') } catch { setMsg(_t('This picture cannot be opened')) }
  }
  const share = async (how) => {
    try {
      const res = await shareImage(await toBlob(ref.current), 'viborix-result.jpg', data.title, how)
      setMsg({ saved: _t('Picture saved — open Instagram, Threads or X and choose it from your gallery or downloads.'), shared: '', cancelled: '' }[res])
    } catch (e) { setMsg(e.message) }
  }
  const text = encodeURIComponent(_t('{0} — Viborix', [data.title]))
  const link = url ? encodeURIComponent(url) : ''
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{_t('Result card')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        {team && <div className="tb-size"><Tabs label={_t('Poster size')} value={kind} onChange={setKind} items={[['feed', _t('Feed 4:5')], ['story', _t('Story 9:16')], ...(data.duo ? [] : [['sets', _t('Every set')]])]} /></div>}
        <canvas ref={ref} className="card-canvas" role="img" aria-label={_t('Result card: {0}', [data.title])} />
        <div className="row">
          <label className="btn file">📷 {photo ? _t('Change photo') : _t('Add photo')}<input type="file" accept="image/*" onChange={pick} /></label>
          {photo && <button onClick={() => setPhoto(null)}>{_t('Remove photo')}</button>}
        </div>
        {post && !photo && <p className="muted">{_t('Add a photo of the match, or keep the profile photos of the players. A private profile shows initials.')}</p>}
        <div className="row">
          <button className="primary" onClick={() => share('share')}>{_t('↗ Share picture')}</button>
          <button onClick={() => share('save')}>{_t('⬇ Save picture')}</button>
        </div>
        <p className="muted">{_t('“Share picture” lets you choose Instagram, Threads, WhatsApp, X, Facebook and other apps on your phone.')}</p>
        {url && (
          <div className="row">
            <span className="muted">{_t('Post the link:')}</span>
            <a className="btn" href={`https://x.com/intent/post?text=${text}&url=${link}`} target="_blank" rel="noreferrer">X</a>
            <a className="btn" href={`https://www.threads.net/intent/post?text=${text}%20${link}`} target="_blank" rel="noreferrer">{_t('Threads')}</a>
            <a className="btn" href={`https://www.facebook.com/sharer/sharer.php?u=${link}`} target="_blank" rel="noreferrer">{_t('Facebook')}</a>
          </div>
        )}
        {msg && <div className="hint">{msg}</div>}
      </div>
    </div>
  )
}
