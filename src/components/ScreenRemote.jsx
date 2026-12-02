import { useEffect, useState } from 'react'
import { SITE, saveScreen, useAccount, watchScreen } from '../lib/cloud.js'
import { shareText, tap, useBackButton } from '../lib/native.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => LETTERS[x % LETTERS.length]).join('')
export const tvLink = (code) => `${SITE}#/tv/${code}`

/** What the big screen can show, per kind of tournament. */
export function screenViews(t) {
  return t.kind === 'cup'
    ? [['auto', '🔄', 'Automatic'], ['courts', '🎾', 'Courts & live score'], ['groups', '📋', 'Group tables'], ['bracket', '🌳', 'Bracket'], ['schedule', '🕒', 'Schedule'], ['podium', '🏆', 'Podium']]
    : [['auto', '🔄', 'Automatic'], ['courts', '🎾', 'Courts & live score'], ['standings', '📊', 'Standings'], ['podium', '🏆', 'Podium']]
}

/**
 * The view the big screen shows: chosen on this device (a second window) or from a phone through the screen code.
 * The latest choice wins.
 */
export function useScreenView(id, code) {
  const [local] = useShared(`screen:${id}`, null)
  const [remote, setRemote] = useState(null)
  useEffect(() => {
    if (!code) return undefined
    let stop = null
    let gone = false
    watchScreen(code, (s) => !gone && setRemote(s && s.tid === id ? s : null)).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [id, code])
  const pick = [local, remote].filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0))[0]
  return pick?.view || 'auto'
}

/** Organiser's remote control for the TV: code + link for the TV, and buttons for what to show. */
export default function ScreenRemote({ t, onClose }) {
  useBackButton(onClose)
  const me = useAccount()
  const online = !!(t.owner && me.user)
  const [code] = useState(() => {
    const saved = readLocal(`screen.code:${t.id}`)
    if (saved) return saved
    const c = newCode()
    writeLocal(`screen.code:${t.id}`, c)
    return c
  })
  const [cur] = useShared(`screen:${t.id}`, null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const show = async (view) => {
    tap()
    const value = { tid: t.id, view, at: Date.now() }
    writeLocal(`screen:${t.id}`, value)
    setErr('')
    if (!online) return
    try { await saveScreen(code, value) } catch (e) { setErr(e.message) }
  }
  // connect the code to this tournament; the TV starts in the view chosen last
  useEffect(() => {
    if (online) saveScreen(code, { ...(cur || { view: 'auto' }), tid: t.id, at: Date.now() }).catch((e) => setErr(e.message))
  }, [online])
  const share = async () => {
    const r = await shareText(`${t.name} — big screen`, tvLink(code))
    if (r === 'copied') { setMsg('Link copied'); setTimeout(() => setMsg(''), 1800) }
  }
  const view = cur?.view || 'auto'
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal remote" role="dialog" aria-label="Remote big screen">
        <div className="modal-head"><h2>📺 Remote big screen</h2><button className="link" onClick={onClose}>Close</button></div>
        {online ? (
          <div className="remote-pair">
            <div className="muted">On the TV open</div>
            <b className="remote-url">{SITE.replace(/^https?:\/\//, '')}#/tv</b>
            <div className="muted">and enter the code</div>
            <div className="remote-code">{code}</div>
            <div className="row"><button onClick={share}>{msg || '🔗 Share TV link'}</button>
              <a className="btn" href={`#/tv/${code}`} target="_blank" rel="noreferrer">Open here</a></div>
          </div>
        ) : (
          <p className="hint">{me.user ? 'This tournament is not online.' : 'Log in to control a TV from this phone.'} The buttons below
            only change a big screen opened on this device (for example a second window on the laptop connected to the TV).</p>
        )}
        <div className="remote-views">
          {screenViews(t).map(([v, icon, label]) => (
            <button key={v} className={v === view ? 'on' : ''} onClick={() => show(v)}><span>{icon}</span>{label}</button>
          ))}
        </div>
        {err && <div className="error">{err}</div>}
        <p className="muted">The TV follows within a second. Automatic switches between courts, tables and bracket by itself.</p>
      </div>
    </div>
  )
}