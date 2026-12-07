import { useEffect, useRef, useState } from 'react'
import { answerDialog, currentDialog, onDialog } from '../lib/dialog.js'

/** Shows the questions of ask() / askText() (lib/dialog.js) one after another. Mounted once, in main.jsx. */
export default function DialogHost() {
  const [d, setD] = useState(currentDialog)
  useEffect(() => onDialog(setD), [])
  return d ? <Dialog key={d.id} d={d} /> : null
}

export function Dialog({ d }) {
  const prompt = d.kind === 'prompt'
  const cancelValue = prompt ? null : false
  const [text, setText] = useState(d.value || '')
  const okRef = useRef(null)
  const cancelRef = useRef(null)
  const inputRef = useRef(null)
  const boxRef = useRef(null)
  const done = (v) => answerDialog(v)
  useEffect(() => {
    const before = document.activeElement
    const first = prompt ? inputRef.current : d.danger ? cancelRef.current : okRef.current
    first?.focus()
    // Escape and the Android back button cancel; Tab stays inside the dialog
    const key = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); done(cancelValue) }
      if (e.key === 'Tab') {
        const items = [...boxRef.current.querySelectorAll('button, input')]
        const i = items.indexOf(document.activeElement)
        const next = e.shiftKey ? (i <= 0 ? items.length - 1 : i - 1) : (i + 1) % items.length
        e.preventDefault(); items[next]?.focus()
      }
    }
    // capture + stop: the dialog answers first, a sheet or page below it stays open
    const back = (e) => { e.preventDefault(); e.stopImmediatePropagation(); done(cancelValue) }
    window.addEventListener('keydown', key, true)
    window.addEventListener('app:back', back, true)
    return () => {
      window.removeEventListener('keydown', key, true); window.removeEventListener('app:back', back, true)
      if (before && document.contains(before)) before.focus?.()
    }
  }, [])
  const submit = (e) => { e.preventDefault(); done(prompt ? text.trim() : true) }
  return (
    <div className="ovl dialog-ovl" onMouseDown={(e) => e.target === e.currentTarget && done(cancelValue)}>
      <form ref={boxRef} className="modal dialog" role="alertdialog" aria-modal="true" aria-labelledby={`dlg-${d.id}`} onSubmit={submit}>
        {d.title && <h2>{d.title}</h2>}
        <p id={`dlg-${d.id}`} className="dialog-text">{d.message}</p>
        {prompt && <label>{d.label || ''}<input ref={inputRef} value={text} maxLength={d.maxLength || 200} onChange={(e) => setText(e.target.value)} /></label>}
        <div className="dialog-actions">
          <button type="button" ref={cancelRef} onClick={() => done(cancelValue)}>{d.cancel}</button>
          <button type="submit" ref={okRef} className={d.danger ? 'primary danger-fill' : 'primary'} disabled={prompt && d.required && !text.trim()}>{d.ok}</button>
        </div>
      </form>
    </div>
  )
}
