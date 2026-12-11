import { useEffect, useRef, useState } from 'react'
import { useAnnouncements } from '../lib/cloud.js'
import { countdownParts, never, pending, snooze, words } from '../lib/announcements.js'
import { VERSION } from '../lib/changelog.js'
import { useShared } from '../lib/store.js'
import { useUpdate } from '../lib/update.js'
import { useBackButton } from '../lib/native.js'
import { _t, lang } from '../lib/i18n.js'

/** The drawing on a poster without its own picture. Three looks, all in the Viborix palette. */
export function PosterArt({ theme = 'court' }) {
  if (theme === 'trophy') {
    return (
      <svg className="ann-art-svg" viewBox="0 0 400 240" aria-hidden="true">
        <g className="ann-rays">{Array.from({ length: 14 }, (_, i) => <path key={i} d="M200 128 L188 -40 L212 -40 Z" transform={`rotate(${i * (360 / 14)} 200 128)`} />)}</g>
        <circle cx="200" cy="128" r="78" className="ann-glow" />
        <g className="ann-float">
        <path d="M152 62h96v30c0 34-21 58-48 58s-48-24-48-58z" className="ann-gold" />
        <path d="M152 72h-22c0 24 12 38 30 40M248 72h22c0 24-12 38-30 40" className="ann-gold-line" />
        <rect x="188" y="148" width="24" height="22" className="ann-gold" />
        <rect x="166" y="170" width="68" height="16" rx="4" className="ann-orange" />
        <path d="M200 78l7 14 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z" className="ann-star" />
        </g>
        <g className="ann-confetti"><rect x="70" y="50" width="10" height="5" rx="2" transform="rotate(30 75 52)" /><rect x="320" y="70" width="10" height="5" rx="2" transform="rotate(-25 325 72)" />
          <circle cx="96" cy="150" r="5" /><circle cx="306" cy="160" r="4" /><rect x="110" y="96" width="8" height="4" rx="2" transform="rotate(60 114 98)" /><rect x="286" y="112" width="9" height="4" rx="2" transform="rotate(-50 290 114)" /></g>
      </svg>
    )
  }
  if (theme === 'spark') {
    return (
      <svg className="ann-art-svg" viewBox="0 0 400 240" aria-hidden="true">
        <circle cx="200" cy="120" r="96" className="ann-glow" />
        <circle cx="200" cy="120" r="58" className="ann-ring" />
        <path d="M200 52l14 44 46 2-36 28 12 44-36-26-36 26 12-44-36-28 46-2z" className="ann-gold ann-float" />
        <g className="ann-confetti">
          <circle cx="76" cy="62" r="7" /><circle cx="330" cy="58" r="5" /><circle cx="60" cy="176" r="4" /><circle cx="344" cy="182" r="7" />
          <rect x="112" y="34" width="12" height="5" rx="2" transform="rotate(25 118 36)" /><rect x="282" y="196" width="12" height="5" rx="2" transform="rotate(-30 288 198)" />
          <rect x="300" y="110" width="10" height="5" rx="2" transform="rotate(70 305 112)" /><rect x="88" y="118" width="10" height="5" rx="2" transform="rotate(-60 93 120)" /></g>
      </svg>
    )
  }
  return (
    <svg className="ann-art-svg" viewBox="0 0 400 240" aria-hidden="true">
      <path d="M86 236 L146 70 H254 L314 236 Z" className="ann-court" />
      <path d="M86 236 L146 70 H254 L314 236 Z M116 152 H284 M200 70 V236 M104 186 H296" className="ann-lines" />
      <path d="M120 128 H280" className="ann-net" />
      <path d="M50 40 Q130 10 214 52" className="ann-trail" />
      <path d="M62 64 Q132 36 206 68" className="ann-trail ann-trail-2" />
      <g className="ann-float">
        <circle cx="252" cy="70" r="30" className="ann-gold" />
        <path d="M232 52 Q252 70 232 90 M272 50 Q252 70 272 90" className="ann-ball-seam" />
      </g>
      <g transform="rotate(-28 318 150)">
        <rect x="292" y="92" width="54" height="74" rx="24" className="ann-orange" />
        <g className="ann-holes">{[0, 1, 2].map((r) => [0, 1].map((c) => <circle key={`${r}${c}`} cx={310 + c * 18} cy={112 + r * 18} r="4" />))}</g>
        <rect x="312" y="162" width="14" height="44" rx="6" className="ann-handle" />
      </g>
    </svg>
  )
}

function Countdown({ to }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const p = countdownParts(to, now)
  if (!p) return null
  const cells = [[p.d, _t('days')], [p.h, _t('hours')], [p.m, _t('min')], [p.s, _t('sec')]]
  return (
    <div className="ann-countdown" role="timer" aria-label={_t('Starts in {0} days {1} hours {2} minutes', [p.d, p.h, p.m])}>
      {cells.map(([n, label]) => <span key={label}><b>{String(n).padStart(2, '0')}</b><small>{label}</small></span>)}
    </div>
  )
}

const open = (link) => {
  if (!link) return
  if (link.startsWith('#/')) window.location.hash = link.slice(1)
  else window.open(link, '_blank', 'noopener')
}

/** The full-screen poster. list: the big announcements left; the buttons act on the one shown. */
export function Poster({ list, onLater, onNever, onAction }) {
  const [i, setI] = useState(0)
  const a = list[Math.min(i, list.length - 1)]
  const touch = useRef(null)
  useBackButton(() => a && onLater(a))
  useEffect(() => { if (i >= list.length) setI(Math.max(0, list.length - 1)) }, [i, list.length])
  useEffect(() => {
    const key = (e) => { if (e.key === 'Escape') onLater(a) }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [a, onLater])
  if (!a) return null
  const w = words(a, lang())
  const swipe = (e) => {
    const x = e.changedTouches?.[0]?.clientX
    if (touch.current == null || x == null || list.length < 2) return
    if (x - touch.current < -50) setI((i + 1) % list.length)
    if (x - touch.current > 50) setI((i - 1 + list.length) % list.length)
    touch.current = null
  }
  return (
    <div className="ann-ovl">
      <div className={`ann-poster theme-${a.theme}`} role="dialog" aria-modal="true" aria-labelledby="ann-title" key={a.id}
        onTouchStart={(e) => { touch.current = e.touches?.[0]?.clientX }} onTouchEnd={swipe}>
        <button className="ann-close" aria-label={_t('Close')} onClick={() => onLater(a)}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <div className="ann-art">{a.image ? <img src={a.image} alt="" /> : <PosterArt theme={a.theme} />}</div>
        <div className="ann-copy">
          <span className="ann-kicker">{_t('Announcement')}{list.length > 1 && ` · ${i + 1}/${list.length}`}</span>
          <h2 id="ann-title">{w.title}</h2>
          {w.body && <p>{w.body}</p>}
          {a.countdown > 0 && <Countdown to={a.countdown} />}
          <div className="ann-actions">
            {w.cta && a.link && <button className="ann-cta" onClick={() => onAction(a)}>{w.cta}
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>}
            <button className="ann-later" onClick={() => onLater(a)}>{_t('Later')}</button>
          </div>
          <button className="ann-never" onClick={() => onNever(a)}>{_t('Don\'t show this again')}</button>
        </div>
        {list.length > 1 && (
          <div className="ann-dots" role="tablist" aria-label={_t('Announcements')}>
            {list.map((x, k) => <button key={x.id} role="tab" aria-selected={k === i} aria-label={_t('Announcement {0}', [k + 1])} className={k === i ? 'on' : ''} onClick={() => setI(k)} />)}
          </div>
        )}
      </div>
    </div>
  )
}

/** The compact card at the bottom of the screen. */
export function SmallCard({ a, onClose, onAction }) {
  const w = words(a, lang())
  return (
    <aside className={`ann-toast theme-${a.theme}`} role="status" aria-labelledby={`ann-t-${a.id}`}>
      <div className="ann-thumb">{a.image ? <img src={a.image} alt="" /> : <PosterArt theme={a.theme} />}</div>
      <div className="ann-toast-copy">
        <b id={`ann-t-${a.id}`}>{w.title}</b>
        {w.body && <span>{w.body}</span>}
        {a.countdown > 0 && <Countdown to={a.countdown} />}
        {w.cta && a.link && <button className="ann-toast-cta" onClick={() => onAction(a)}>{w.cta} ›</button>}
      </div>
      <button className="ann-toast-x" aria-label={_t('Close')} onClick={() => onClose(a)}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </aside>
  )
}

/** In the app: the announcements of the administrators, after the update and "What's new" screens. */
export default function Announcements({ hidden }) {
  const items = useAnnouncements()
  const [seen, setSeen] = useShared('announcements.seen', {})
  const [seenVersion] = useShared('seenVersion', null)
  const update = useUpdate()
  const [ready, setReady] = useState(false)
  useEffect(() => { const t = setTimeout(() => setReady(true), 700); return () => clearTimeout(t) }, [])
  // "show once": counted as seen as soon as it appears, but it stays on screen this time until it is closed
  const [held, setHeld] = useState([])
  const [closed, setClosed] = useState([])
  const effective = { ...(seen || {}) }
  held.forEach((id) => { if (!closed.includes(id)) delete effective[id] })
  const { big, small } = pending(items, effective)
  const first = big[0] || small
  const blocked = !ready || hidden || !!update || (seenVersion && seenVersion !== VERSION)
  useEffect(() => {
    if (blocked || !first?.once || held.includes(first.id)) return
    setHeld((h) => [...h, first.id])
    setSeen((s) => never(s || {}, first.id))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocked, first?.id])
  if (blocked) return null
  const done = (a) => setClosed((c) => [...c, a.id])
  const later = (a) => { done(a); if (!a.once) setSeen((s) => snooze(s || {}, a.id)) }
  const stop = (a) => { done(a); setSeen((s) => never(s || {}, a.id)) }
  const act = (a) => { stop(a); open(a.link) }
  if (big.length) return <Poster list={big} onLater={later} onNever={stop} onAction={act} />
  if (small) return <SmallCard a={small} onClose={stop} onAction={act} />
  return null
}
