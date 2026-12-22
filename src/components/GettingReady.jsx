import { useState } from 'react'
import Icon from './Icon.jsx'
import { useShared } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

/** Progress ring next to the title; the text beside it says the same in words. */
function Ring({ done, total }) {
  const r = 14
  const len = 2 * Math.PI * r
  return (
    <svg className="guide-ring" width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r={r} />
      <circle className="on" cx="18" cy="18" r={r} strokeDasharray={`${(done / total) * len} ${len}`} transform="rotate(-90 18 18)" />
    </svg>
  )
}

/**
 * The "Getting ready" card (lib/guide.js): how many steps are done, the next one with its button, and the whole list when
 * it is open. "Got it" hides the card on this device; a small button brings it back.
 * id: which guide (remembered per guide); action(step): { label, href?, onClick? } or null; title, note: header texts.
 */
export default function GettingReady({ id, guide, action, title = _t('Getting ready'), note, startOpen = true }) {
  const [hidden, setHidden] = useShared(`guide.hidden.${id}`, false)
  const [open, setOpen] = useState(startOpen)
  if (hidden) return <button className="link guide-show" onClick={() => setHidden(false)}><Icon name="help" size={18} /> {_t('Show the steps')}</button>
  const { steps, done, total, now } = guide
  const a = now && action?.(now)
  return (
    <details className={`panel fold guide ${guide.ready ? 'is-ready' : ''}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <Ring done={done} total={total} />
        <span className="fold-title"><h2>{title}</h2>
          <span className="muted">{_t('{0} of {1} steps', [done, total])}{!open && now ? ` · ${now.title}` : ''}</span></span>
      </summary>
      {note && <p className="guide-note">{note}</p>}
      <ol className="lock-steps">
        {steps.map((s, i) => (
          <li key={s.key} className={`step-${s.state === 'wait' ? 'now' : s.state}`} aria-current={s === now ? 'step' : undefined}>
            <span className="lock-step-no">{s.state === 'done' ? <Icon name="check" size={16} label={_t('done')} /> : i + 1}</span>
            <span className="guide-step">
              <span>{s.title}{s.state === 'wait' && <em className="guide-wait"> {_t('waiting')}</em>}</span>
              {s === now && <small className="muted">{s.text}</small>}
              {s === now && a && (a.href
                ? <a className="btn guide-go" href={a.href} onClick={a.onClick}>{a.label}</a>
                : <button className="guide-go" onClick={a.onClick}>{a.label}</button>)}
            </span>
          </li>
        ))}
      </ol>
      <button className="link guide-hide" onClick={() => setHidden(true)}>{_t('Got it, hide this')}</button>
    </details>
  )
}
