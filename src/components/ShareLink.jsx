import { useState } from 'react'
import { shareText, useBackButton } from '../lib/native.js'
import { _t } from '../lib/i18n.js'

/** Dialog with a public link: WhatsApp, other apps, copy. */
export default function ShareLink({ title, url, onClose, note: about }) {
  useBackButton(onClose)
  const [note, setNote] = useState('')
  const text = `${title}\n${url}`
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{_t('Share link')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        <p className="muted">{about || _t('Everybody with this link can watch names and live scores without an account. Only the organiser can change them.')}</p>
        <input readOnly value={url} aria-label={_t('Link')} onFocus={(e) => e.target.select()} />
        <div className="row">
          <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{_t('WhatsApp')}</a>
          <button onClick={async () => { try { await navigator.clipboard.writeText(url); setNote(_t('Copied')) } catch { setNote(_t('Select the link and copy it')) } }}>{note || _t('Copy link')}</button>
          <button onClick={() => shareText(title, text)}>{_t('Other apps')}</button>
        </div>
      </div>
    </div>
  )
}
