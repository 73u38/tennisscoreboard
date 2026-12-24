import { useState } from 'react'
import { MAX, MIN } from '../lib/rating.js'
import { _t } from '../lib/i18n.js'

// Rating after every match, all sets of a team match together (one series, one axis). Hover / touch / arrow keys show the values;
// the match history below the chart is the table view.
export default function RatingChart({ player, date, last: only = 0 }) {
  const [hi, setHi] = useState(null)
  const all = [{ label: _t('Start'), v: player.start }, ...player.results.map((h) => ({ label: date(h.date), v: h.after, change: h.change, result: h.result }))]
  // only the last N results (the point before them is the starting point of the line)
  const from = only ? Math.max(0, all.length - 1 - only) : 0
  const pts = all.slice(from)
  const W = 720, H = 240, L = 40, R = 20, T = 30, B = 28
  const vals = pts.map((p) => p.v)
  let lo = Math.max(MIN, Math.floor((Math.min(...vals) - 0.15) * 2) / 2)
  let up = Math.min(MAX, Math.ceil((Math.max(...vals) + 0.15) * 2) / 2)
  if (up - lo < 1) { up = Math.min(MAX, lo + 1); lo = Math.max(MIN, up - 1) }
  const x = (i) => L + (pts.length === 1 ? 0 : (i * (W - L - R)) / (pts.length - 1))
  const y = (v) => T + ((up - v) * (H - T - B)) / (up - lo)
  const ticks = []
  for (let v = lo; v <= up + 1e-9; v += 0.5) ticks.push(v)
  // the matches played while calibrating (always the first ones)
  const cal = Math.max(0, player.results.filter((h) => h.calibrating).length - from)
  const move = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - box.left) / box.width) * W
    setHi(Math.max(0, Math.min(pts.length - 1, Math.round(((px - L) / (W - L - R)) * (pts.length - 1)))))
  }
  const key = (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!d) return
    e.preventDefault()
    setHi((h) => Math.max(0, Math.min(pts.length - 1, (h ?? pts.length - 1) + d)))
  }
  const last = pts.length - 1
  const p = hi === null ? null : pts[hi]
  const summary = _t('Rating from {0} to {1} over {2} matches', [player.start.toFixed(2), player.rating.toFixed(2), last])
  return (
    <div className="rchart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} tabIndex={0} onPointerMove={move} onPointerDown={move}
           onPointerLeave={() => setHi(null)} onKeyDown={key} onBlur={() => setHi(null)}>
        {cal > 0 && <rect x={x(0)} y={T} width={x(cal) - x(0)} height={H - T - B} className="rc-cal" />}
        {cal > 1 && <text x={x(0) + 6} y={T + 13} className="rc-text">{_t('calibration')}</text>}
        {ticks.map((v) => (
          <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} className="rc-grid" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" className="rc-text">{v.toFixed(1)}</text></g>
        ))}
        {p && <line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} className="rc-cross" />}
        <polyline points={pts.map((q, i) => `${x(i)},${y(q.v)}`).join(' ')} className="rc-line" />
        {pts.length <= 25 && pts.map((q, i) => i !== last && <circle key={i} cx={x(i)} cy={y(q.v)} r={3} className="rc-dot" />)}
        <circle cx={x(last)} cy={y(pts[last].v)} r={5} className="rc-dot" />
        {!p && <text x={x(last) + 6} y={y(pts[last].v) - 12} textAnchor="end" className="rc-value">{pts[last].v.toFixed(2)}</text>}
        {p && <circle cx={x(hi)} cy={y(p.v)} r={6} className="rc-dot" />}
        <text x={L} y={H - 8} className="rc-text">{from ? _t('match {0}', [from]) : _t('Start')}</text>
        {last > 0 && <text x={W - R} y={H - 8} textAnchor="end" className="rc-text">{_t('match')} {from + last}</text>}
      </svg>
      {p && (
        <div className="rc-tip" style={{ left: `${(x(hi) / W) * 100}%`, transform: `translateX(${hi > last / 2 ? '-105%' : '5%'})` }}>
          <b>{p.v.toFixed(2)}</b>{p.change !== undefined && <span> {p.change > 0 ? '▲ +' : p.change < 0 ? '▼ ' : ''}{p.change.toFixed(2)}</span>}
          <div>{hi + from === 0 ? _t('Starting level') : hi === 0 ? _t('Before match {0}', [from + 1]) : _t('Match {0} · {1} · {2}', [hi + from, p.label, { W: _t('Won'), D: _t('Tie'), L: _t('Lost') }[p.result] || _t('Not decided yet')])}</div>
        </div>
      )}
    </div>
  )
}
