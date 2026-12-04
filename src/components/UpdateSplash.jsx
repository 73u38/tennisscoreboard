import { useState } from 'react'
import { CHANGELOG, VERSION } from '../lib/changelog.js'
import { readLocal, writeLocal } from '../lib/store.js'
import { getUpdate, useUpdate } from '../lib/update.js'

const KIND = { new: 'New', better: 'Improved', fixed: 'Fixed' }

/**
 * Full-screen notes: "Update available" when a newer version exists (button straight to the Play Store or the new web
 * version; "Later" hides it until the app starts again), and once after an update "What's new" with the change log.
 */
export default function UpdateSplash() {
  const update = useUpdate()
  const [later, setLater] = useState('')
  const [seen, setSeen] = useState(() => readLocal('seenVersion'))
  if (update && later !== update.version) {
    return (
      <div className="ovl update-splash">
        <div className="modal" role="dialog" aria-label="Update available">
          <div className="splash-icon">⬆️</div>
          <h2>Update available</h2>
          <p>Viborix {update.version} is ready (you have {VERSION}).{update.notes && <> {update.notes}</>}</p>
          <button className="primary" onClick={() => getUpdate(update)}>{update.how === 'store' ? 'Update in Google Play' : 'Update now'}</button>
          <button className="link" onClick={() => setLater(update.version)}>Later</button>
        </div>
      </div>
    )
  }
  // after an update (not on the very first start): what changed
  if (seen && seen !== VERSION) {
    const close = () => { writeLocal('seenVersion', VERSION); setSeen(VERSION) }
    const fresh = CHANGELOG.slice(0, Math.max(1, CHANGELOG.findIndex((v) => v.version === seen)))
    return (
      <div className="ovl update-splash">
        <div className="modal" role="dialog" aria-label="What's new">
          <div className="splash-icon">🎉</div>
          <h2>What’s new in {VERSION}</h2>
          {fresh.slice(0, 3).map((v) => (
            <div key={v.version}><b>{v.title}</b>
              <ul className="changes">{v.changes.map(([k, text]) => <li key={text}><span className={`kind ${k}`}>{KIND[k]}</span>{text}</li>)}</ul>
            </div>
          ))}
          <button className="primary" onClick={() => { close(); window.location.hash = '/changelog' }}>Open the change log</button>
          <button className="link" onClick={close}>Close</button>
        </div>
      </div>
    )
  }
  if (seen === undefined || seen === null) writeLocal('seenVersion', VERSION)   // first start: nothing to tell
  return null
}
