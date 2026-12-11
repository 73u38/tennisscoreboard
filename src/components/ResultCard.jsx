import { useEffect, useRef, useState } from 'react'
import { drawCard, loadPhoto, toBlob } from '../lib/card.js'
import { shareImage, useBackButton } from '../lib/native.js'
import { _t } from '../lib/i18n.js'

/** Makes a picture of the result and opens the share sheet (Instagram, Threads, WhatsApp, X …). */
export default function ResultCard({ data, url, onClose }) {
  useBackButton(onClose)
  const ref = useRef(null)
  const [photo, setPhoto] = useState(null)
  const [msg, setMsg] = useState('')
  useEffect(() => { drawCard(ref.current, data, photo) }, [data, photo])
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
        <canvas ref={ref} className="card-canvas" role="img" aria-label={_t('Result card: {0}', [data.title])} />
        <div className="row">
          <label className="btn file">📷 {photo ? _t('Change photo') : _t('Add photo')}<input type="file" accept="image/*" onChange={pick} /></label>
          {photo && <button onClick={() => setPhoto(null)}>{_t('Remove photo')}</button>}
        </div>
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
