import { useState } from 'react'
import { shareText, useBackButton } from '../lib/native.js'

/** Dialog with a public link: WhatsApp, other apps, copy. */
export default function ShareLink({ title, url, onClose }) {
  useBackButton(onClose)
  const [note, setNote] = useState('')
  const text = `${title}\n${url}`
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>Share link</b><button className="link" onClick={onClose}>Close</button></div>
        <p className="muted">Everybody with this link can watch names and live scores without an account. Only the organiser can change them.</p>
        <input readOnly value={url} aria-label="Link" onFocus={(e) => e.target.select()} />
        <div className="row">
          <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
          <button onClick={async () => { try { await navigator.clipboard.writeText(url); setNote('Copied') } catch { setNote('Select the link and copy it') } }}>{note || 'Copy link'}</button>
          <button onClick={() => shareText(title, text)}>Other apps</button>
        </div>
      </div>
    </div>
  )
}
