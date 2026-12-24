// Small shared building blocks so pages look and behave the same (2.29.9). Use them in new code; older pages move over
// step by step. Styles: "Base components" in styles.css, all from the design tokens.
import { useEffect, useRef, useState } from 'react'
import { onToast } from '../lib/toast.js'
import { tierOf } from '../lib/rating.js'
import { _t } from '../lib/i18n.js'

/** A wide table that scrolls sideways on its own on a phone instead of pushing the page wider. label: for screen readers. */
export function DataTable({ label, children, className = '' }) {
  return <div className={`table-scroll ${className}`} role="region" aria-label={label} tabIndex={0}>{children}</div>
}

/**
 * Tabs with keyboard support (arrow keys, Home, End). items: [[key, label], …] (a falsy entry is left out).
 * Draws the existing .tabs look; the content below stays the page's own.
 */
export function Tabs({ items, value, onChange, label, wrap = false }) {
  const list = items.filter(Boolean)
  const refs = useRef({})
  const move = (e) => {
    const i = list.findIndex(([k]) => k === value)
    const to = e.key === 'ArrowRight' ? (i + 1) % list.length : e.key === 'ArrowLeft' ? (i - 1 + list.length) % list.length
      : e.key === 'Home' ? 0 : e.key === 'End' ? list.length - 1 : -1
    if (to < 0) return
    e.preventDefault()
    onChange(list[to][0])
    refs.current[list[to][0]]?.focus()
  }
  return (
    <div className={`tabs ${wrap ? 'wrap-tabs' : ''}`} role="tablist" aria-label={label} onKeyDown={move}>
      {list.map(([k, l]) => (
        <button key={k} type="button" role="tab" ref={(el) => { refs.current[k] = el }} aria-selected={k === value} tabIndex={k === value ? 0 : -1}
          className={k === value ? 'active' : ''} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  )
}

/** Loading, empty and error states in one look. kind: loading | empty | error. */
export function PageState({ kind = 'loading', title, children, action, panel = true }) {
  const text = title || (kind === 'loading' ? _t('Loading…') : kind === 'error' ? _t('Something went wrong') : _t('Nothing here yet'))
  return (
    <div className={`page-state ${kind} ${panel ? 'panel' : ''}`} role={kind === 'error' ? 'alert' : 'status'} aria-busy={kind === 'loading' || undefined}>
      {kind === 'loading' && <span className="spinner" aria-hidden="true" />}
      <b>{text}</b>
      {children && <div className="muted">{children}</div>}
      {action}
    </div>
  )
}

/** A page title with an optional back link and buttons on the right. */
export function PageHeader({ title, back, backLabel = _t('Back'), children }) {
  return (
    <div className="page-header">
      {back && <a className="page-back" href={back}>‹ {backLabel}</a>}
      <h1>{title}</h1>
      {children && <div className="page-header-actions">{children}</div>}
    </div>
  )
}

/** Short messages after an action ("Saved"), from toast() in lib/toast.js. Mounted once, in main.jsx. */
export function ToastHost() {
  const [list, setList] = useState([])
  useEffect(() => onToast((t) => {
    setList((l) => [...l.slice(-2), t])
    setTimeout(() => setList((l) => l.filter((x) => x.id !== t.id)), t.ms)
  }), [])
  return (
    <div className="toasts" role="status" aria-live="polite">
      {list.map((t) => <div key={t.id} className={`toast ${t.kind}`}>{t.text}</div>)}
    </div>
  )
}

/** A coloured label in the colour of the level's tier: the name (Ratings page) or, with number, the level itself (lineups). */
export function TierLabel({ rating, number = false }) {
  const t = tierOf(rating)
  return <span className={`tier tier-${t.key}`}>{number ? rating.toFixed(2) : t.name}</span>
}
