import { useEffect, useState } from 'react'
import { saveFeatures } from '../lib/cloud.js'
import { FEATURES, TRIALS, cleanOff, cleanOn } from '../lib/features.js'
import { useFeaturesOff, useTrialsOn } from '../lib/useFeatures.js'
import { _t } from '../lib/i18n.js'

/** Admin panel → Features: turn parts of the app on or off for everybody (config/features). */
export default function FeatureAdmin() {
  const saved = useFeaturesOff()
  const savedOn = useTrialsOn()
  const [off, setOff] = useState(saved)
  const [on, setOn] = useState(savedOn)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const key = saved.join(',')
  useEffect(() => setOff(saved), [key])   // eslint-disable-line react-hooks/exhaustive-deps
  const keyOn = savedOn.join(',')
  useEffect(() => setOn(savedOn), [keyOn])   // eslint-disable-line react-hooks/exhaustive-deps
  const changed = off.join(',') !== key || on.join(',') !== keyOn
  const flip = (k) => setOff((l) => cleanOff(l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))
  const flipOn = (k) => setOn((l) => cleanOn(l.includes(k) ? l.filter((x) => x !== k) : [...l, k]))
  const save = async () => {
    setBusy(true); setMsg('')
    try { await saveFeatures(cleanOff(off), cleanOn(on)); setMsg(_t('Saved: every app follows within a few seconds.')) }
    catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{_t('Features')}</h2>
      <p className="muted">{_t('Turn a part of the app off for everybody: its menu entry and Home tile disappear, and a link to it shows "not available right now". Data stays; turn it on again at any time. Administrators keep seeing every feature, marked off, so they can check it first.')}</p>
      <div className="feature-list">
        {FEATURES.map(([k, label, , note]) => (
          <label key={k} className="check feature-row">
            <input type="checkbox" role="switch" checked={!off.includes(k)} disabled={busy} onChange={() => flip(k)} />
            <span><b>{_t(label)}</b> <span className={`tag ${off.includes(k) ? 'status-beta' : 'status-live'}`}>{off.includes(k) ? _t('Off') : _t('On')}</span>
              <br /><span className="muted">{_t(note)}</span></span>
          </label>
        ))}
      </div>
      <h3>{_t('Trials')}</h3>
      <p className="muted">{_t('Off for everybody until you turn it on here. Administrators always see a trial, so they can check it first.')}</p>
      <div className="feature-list">
        {TRIALS.map(([k, label, note]) => (
          <label key={k} className="check feature-row">
            <input type="checkbox" role="switch" checked={on.includes(k)} disabled={busy} onChange={() => flipOn(k)} />
            <span><b>{_t(label)}</b> <span className={`tag ${on.includes(k) ? 'status-live' : 'status-beta'}`}>{on.includes(k) ? _t('On') : _t('Off')}</span>
              <br /><span className="muted">{_t(note)}</span></span>
          </label>
        ))}
      </div>
      <div className="row">
        <button className="primary" disabled={busy || !changed} onClick={save}>{_t('Save')}</button>
        {changed && <button disabled={busy} onClick={() => { setOff(saved); setOn(savedOn) }}>{_t('Undo changes')}</button>}
      </div>
      {msg && <div className="hint">{msg}</div>}
    </div>
  )
}
