import { useEffect } from 'react'
import { CHANGELOG, VERSION } from '../lib/changelog.js'
import { writeLocal } from '../lib/store.js'
import { _t, locale } from '../lib/i18n.js'

const KIND = { new: _t('New'), better: _t('Improved'), fixed: _t('Fixed') }

export default function Changelog() {
  useEffect(() => { writeLocal('seenVersion', VERSION) }, [])
  return (
    <div>
      <h1>{_t('Change log')}</h1>
      {CHANGELOG.map((v) => (
        <div key={v.version} className="panel">
          <h2>{v.version} — {v.title}</h2>
          <div className="muted">{new Date(`${v.date}T00:00`).toLocaleDateString(locale())}</div>
          <ul className="changes">{v.changes.map(([k, text]) => <li key={text}><span className={`kind ${k}`}>{KIND[k]}</span>{text}</li>)}</ul>
        </div>
      ))}
    </div>
  )
}
