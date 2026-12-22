import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import Icon from './Icon.jsx'
import { slotGroup, teamName } from '../lib/cup.js'
import { ask } from '../lib/dialog.js'
import { _t } from '../lib/i18n.js'

const ROW = 88          // height of a name on the reel in px (.ds-reel in styles.css)
const SPIN_MS = 3400
const PAUSE_MS = 1300   // between two draws when it runs by itself

/** A fair number from 0 to n-1 (no pair is more likely than another). */
function fair(n) {
  const max = Math.floor(2 ** 32 / n) * n
  const box = new Uint32Array(1)
  do crypto.getRandomValues(box); while (box[0] >= max)
  return box[0] % n
}
const calm = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * The draw as a show for the technical meeting, full screen on a laptop, projector or TV: the names roll, stop at the
 * drawn pair and it takes its place in the group. The pair is drawn first (fair()), the reel only shows it.
 * teams: [[p1, p2], ...]; groups: number of groups (0 = bracket); order: pairs drawn so far, the `top` seeded pairs first;
 * onOrder(order) after every draw (the parent keeps it, so a closed or reloaded page goes on where it was).
 */
export default function DrawShow({ title, category, teams, groups, top, order, onOrder, onClose }) {
  const [spin, setSpin] = useState(null)       // { names, pick, run }
  const [auto, setAuto] = useState(false)
  const button = useRef(null)
  const latest = useRef({})
  const left = teams.map((_, i) => i).filter((i) => !order.includes(i))
  const done = !left.length
  const last = order.length > top ? order.at(-1) : null

  const draw = () => {
    if (spin || done) return
    const pick = left[fair(left.length)]
    if (calm() || left.length === 1) { onOrder([...order, pick]); return }
    const names = Array.from({ length: 34 }, (_, k) => left[(k * 7 + fair(left.length)) % left.length])
    names[31] = pick
    setSpin({ names, pick, run: false })
  }
  const land = () => { if (spin) { onOrder([...order, spin.pick]); setSpin(null) } }
  latest.current = { draw, land, onClose }

  // start rolling one frame after the names are there; the timer also lands it when the browser skips the animation
  useEffect(() => {
    if (!spin || spin.run) return undefined
    const f = requestAnimationFrame(() => requestAnimationFrame(() => setSpin((s) => s && { ...s, run: true })))
    return () => cancelAnimationFrame(f)
  }, [spin])
  const rolling = !!spin
  useEffect(() => {
    if (!rolling) return undefined
    const i = setTimeout(() => latest.current.land(), SPIN_MS + 350)
    return () => clearTimeout(i)
  }, [rolling])
  useEffect(() => {
    if (!auto || rolling || done) return undefined
    const i = setTimeout(() => latest.current.draw(), order.length > top ? PAUSE_MS : 200)
    return () => clearTimeout(i)
  }, [auto, rolling, done, order.length, top])

  useEffect(() => {
    const before = document.activeElement
    const scroll = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    button.current?.focus()
    const key = (e) => { if (e.key === 'Escape' && !document.fullscreenElement && !document.querySelector('.dialog-ovl')) latest.current.onClose() }
    window.addEventListener('keydown', key)
    return () => {
      document.body.style.overflow = scroll
      window.removeEventListener('keydown', key)
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
      before?.focus?.()
    }
  }, [])

  const again = async () => {
    if (await ask(_t('Start the draw again? The pairs drawn so far go back in.'), { danger: true, ok: _t('Start again') })) { setAuto(false); setSpin(null); onOrder(order.slice(0, top)) }
  }
  const slots = Array.from({ length: Math.max(1, groups) }, () => [])
  teams.forEach((_, i) => slots[groups ? slotGroup(i, groups) : 0].push(i))
  const place = (i) => (groups ? _t('Group {0}', [String.fromCharCode(65 + slotGroup(i, groups))]) : _t('Place {0} in the bracket', [i + 1]))
  return createPortal(
    <div className="ds" role="dialog" aria-modal="true" aria-label={_t('Live draw')}>
      <header className="ds-top">
        <div><h2>{title || _t('Live draw')}</h2>{category && <span>{category}</span>}</div>
        {document.documentElement.requestFullscreen && <button type="button" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {})}><Icon name="monitor" size={18} />{_t('Full screen')}</button>}
        <button type="button" onClick={onClose}><Icon name="close" size={18} />{_t('Close')}</button>
      </header>
      <main className="ds-main">
        <section className="ds-stage">
          <p className="ds-for">{done ? _t('The draw is complete') : _t('Next: {0}', [place(order.length)])}</p>
          <div className={`ds-reel ${rolling ? 'rolling' : ''} ${!rolling && last !== null ? 'landed' : ''}`} key={rolling ? 'spin' : `rest${order.length}`}>
            {rolling
              ? <div className="ds-strip" aria-hidden="true" onTransitionEnd={land} style={{ transform: `translateY(${spin.run ? -(31 - 1) * ROW : ROW}px)`, transitionDuration: spin.run ? `${SPIN_MS}ms` : '0ms' }}>
                {spin.names.map((i, k) => <div key={k}>{teamName(teams[i])}</div>)}</div>
              : <div className="ds-result">{last === null ? _t('Ready to draw') : teamName(teams[last])}</div>}
          </div>
          <p className="ds-live" role="status">{!rolling && last !== null ? _t('{0} → {1}', [teamName(teams[last]), place(order.length - 1)]) : ''}</p>
          <div className="ds-buttons">
            {done ? <button type="button" className="primary" onClick={onClose}>{_t('Use this draw')}</button> : <>
              <button type="button" ref={button} className="primary" disabled={rolling || auto} onClick={draw}><Icon name="shuffle" size={22} />{_t('Draw a pair')}</button>
              <button type="button" aria-pressed={auto} onClick={() => setAuto(!auto)}>{auto ? _t('Stop') : _t('Draw all, one by one')}</button></>}
            {order.length > top && !rolling && !auto && <button type="button" onClick={again}>{_t('Start again')}</button>}
          </div>
          {!done && <p className="ds-left">{_t('Still in the draw: {0}', [left.length])}</p>}
        </section>
        <section className={`ds-groups ${groups ? '' : 'one'}`}>
          {slots.map((list, g) => (
            <div key={g} className="ds-group">
              <h3>{groups ? _t('Group {0}', [String.fromCharCode(65 + g)]) : _t('Order in the bracket')}</h3>
              <ol>{list.map((i, k) => (
                <li key={i} className={`${order[i] === undefined ? '' : 'full'} ${i === order.length - 1 && last !== null ? 'new' : ''} ${i === order.length && !done ? 'next' : ''}`}>
                  <span>{k + 1}</span><b>{order[i] === undefined ? '' : teamName(teams[order[i]])}</b>{i < top && <em>{_t('Seeded')}</em>}
                </li>
              ))}</ol>
            </div>
          ))}
        </section>
      </main>
    </div>, document.body)
}
