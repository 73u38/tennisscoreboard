import { useEffect } from 'react'
import { CHANGELOG, VERSION } from '../lib/changelog.js'
import { writeLocal } from '../lib/store.js'

const KIND = { new: 'New', better: 'Improved', fixed: 'Fixed' }

export default function Changelog() {
  useEffect(() => { writeLocal('seenVersion', VERSION) }, [])
  return (
    <div>
      <h1>Change log</h1>
      {CHANGELOG.map((v) => (
        <div key={v.version} className="panel">
          <h2>{v.version} — {v.title}</h2>
          <div className="muted">{new Date(`${v.date}T00:00`).toLocaleDateString()}</div>
          <ul className="changes">{v.changes.map(([k, text]) => <li key={text}><span className={`kind ${k}`}>{KIND[k]}</span>{text}</li>)}</ul>
        </div>
      ))}
    </div>
  )
}
