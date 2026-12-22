// Results poster of a team match (2.48.0), drawn on a canvas in the Viborix palette: feed 1080 × 1350 (Instagram,
// WhatsApp) or story 1080 × 1920. Same content as the team board: totals, match MVP, sets per court, pair standings.
import { matchCourt, teamBoard } from './team.js'
import { sizeName } from './brand.js'
import { _t } from './i18n.js'

export const POSTER_SIZES = { feed: [1080, 1350], story: [1080, 1920] }
const BASE = { bg: '#f4f6f8', navy: '#132d46', teal: '#265f58', gold: '#d29d2b', orange: '#b14a21', ink: '#14202e', muted: '#5f6b78', line: '#dde3ea', soft: '#e3efed', top: '#fbf3e0', live: '#fdf1ea', white: '#fff', dim: '#c9d6e3',
  winName: '#f0cf86', ring: 'rgba(210,157,43,.3)', head: '#f5f7fa' }
// the colours of the poster being drawn: Viborix, or the palette of the match's brand (palettes.js)
let C = BASE
const CUP = 'M7 3h10v2h3.5v3.2a4.3 4.3 0 0 1-4 4.3 5 5 0 0 1-3.4 2.9V18H16v2.5H8V18h2.9v-2.6a5 5 0 0 1-3.4-2.9 4.3 4.3 0 0 1-4-4.3V5H7zm0 4H5.5v1.2c0 1 .6 1.8 1.5 2.1zm10 0v3.3c.9-.3 1.5-1.1 1.5-2.1V7z'
const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'
const sign = (x) => (x > 0 ? `+${x}` : String(x))
const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
const firstNames = (pair) => pair.map((p) => String(p).split(/\s+/)[0]).join(' / ')

/** What the poster shows, from the team match and its day/time (see teamWhen in components/TeamBoard.jsx). */
export function posterData(t, when) {
  const b = teamBoard(t)
  return { names: t.team.names, games: b.games, won: b.won, winner: b.winner, mvp: b.mvp, sets: b.sets, courts: b.courts, courtNames: Array.from({ length: b.courts }, (_, c) => matchCourt(t, c + 1)), sides: b.sides, date: when.date, time: when.time,
    duo: t.team.n === 2, tag: t.team.label || sizeName(t.team.n), venue: t.venue || '' }
}

/** Draws the poster; logo: a loaded image of the dark Viborix logo, brandLogo: the logo of the city brand (or null). */
export function drawTeamPoster(canvas, d, kind = 'feed', logo = null, brandLogo = null, palette = null) {
  C = { ...BASE, ...(palette?.poster || {}) }
  const [W, H] = POSTER_SIZES[kind] || POSTER_SIZES.feed
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, W, H)
  const story = kind === 'story'
  const foot = story ? 120 : 64
  if (d.duo) duo(ctx, d, W, H - foot, story, logo, brandLogo)
  else {
    // lay out once without drawing to know the height, then draw scaled down when it does not fit
    const avail = H - foot - 24
    const end = layout(ctx, d, W, story, false)
    const k = end > avail ? avail / end : 1
    ctx.save()
    ctx.translate((W - W * k) / 2, 0)
    ctx.scale(k, k)
    layout(ctx, d, W, story, true, logo, brandLogo)
    ctx.restore()
  }
  ctx.fillStyle = C.navy
  ctx.fillRect(0, H - foot, W, foot)
  const fy = H - foot + 39
  text(ctx, _t('Official scores and player levels in the Viborix app'), 56, fy, 18, { color: C.dim, weight: 500, max: W * 0.6 })
  text(ctx, 'viborix.kakatoa.my.id', W - 56, fy, 18, { color: C.dim, weight: 500, align: 'right', max: W * 0.35 })
}

function font(ctx, size, weight = 700) { ctx.font = `${weight} ${size}px ${FONT}` }

/** Text that shrinks (down to 70 %) and then is cut with … to fit `max`. */
function text(ctx, s, x, y, size, { color = C.ink, weight = 700, align = 'left', max = 2000, spacing = 0 } = {}) {
  s = String(s)
  let z = size
  font(ctx, z, weight)
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`
  while (ctx.measureText(s).width > max && z > size * 0.7) font(ctx, (z -= 1), weight)
  let out = s
  if (ctx.measureText(out).width > max) {
    while (out.length > 1 && ctx.measureText(`${out}…`).width > max) out = out.slice(0, -1)
    out += '…'
  }
  ctx.textAlign = align
  ctx.fillStyle = color
  ctx.fillText(out, x, y)
  const w = ctx.measureText(out).width
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  return w
}

function box(ctx, x, y, w, h, r, fill, stroke) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke() }
}

/** Viborix logo and, for a match of a city brand, its logo behind a thin line; h high, from x, y. Returns the end. */
function logos(ctx, x, y, h, list, max = 300) {
  list.filter(Boolean).forEach((l, i) => {
    if (i) { ctx.fillStyle = C.line; ctx.fillRect(x + 23, y + h * 0.1, 2, h * 0.8); x += 48 }
    const w = Math.min(h * (l.width / l.height), max)
    const lh = w * (l.height / l.width)
    ctx.drawImage(l, x, y + (h - lh) / 2, w, lh)
    x += w
  })
  return x
}

function trophy(ctx, x, y, k) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.translate(-12, -12)
  ctx.fillStyle = C.gold
  ctx.fill(new Path2D(CUP), 'evenodd')
  ctx.restore()
}

/** Duo: the two pairs as large boxes with the score of every set, over the whole poster; the winner's box is teal, as on
 *  the scoreboard (components/DuoBoard.jsx). No totals, MVP or standings. */
function duo(ctx, d, W, end, story, logo, brandLogo) {
  const M = 56
  const CW = W - 2 * M
  let y = story ? 150 : 44
  const h = story ? 170 : 140
  logos(ctx, M, y, h, [logo, brandLogo], 270)
  text(ctx, d.date, W - M, y + h / 2 - 4, 32, { color: C.navy, weight: 800, align: 'right', max: 440 })
  text(ctx, [d.time, d.venue].filter(Boolean).join(' · '), W - M, y + h / 2 + 38, 26, { color: C.orange, align: 'right', max: 440 })
  y += h + (story ? 70 : 36)
  const headH = 84
  const bottom = end - (story ? 110 : 44)
  const rowH = (bottom - y - headH) / 2
  const n = d.sets.length
  const cw = n > 3 ? 116 : 144
  const right = M + CW - 26
  const colX = (k) => right - (n - k - 0.5) * cw
  const x = M + 48
  const max = right - n * cw - x - 16
  ctx.save()
  box(ctx, M, y, CW, headH + 2 * rowH, 32, C.white, C.line)
  ctx.clip()
  ctx.fillStyle = C.navy
  ctx.fillRect(M, y, CW, headH)
  text(ctx, d.tag, x, y + 54, 32, { color: C.gold, weight: 800, max })
  d.sets.forEach((s, k) => text(ctx, s.decider ? 'TB' : s.label, colX(k), y + 54, 30, { color: C.white, align: 'center', max: cw - 8 }))
  ;[0, 1].forEach((side) => {
    const top = y + headH + side * rowH
    const mid = top + rowH / 2
    const won = d.winner === side
    if (won) { ctx.fillStyle = C.teal; ctx.fillRect(M, top, CW, rowH); ctx.fillStyle = C.gold; ctx.fillRect(M, top, 14, rowH) }
    else if (side && d.winner === null) { ctx.fillStyle = C.line; ctx.fillRect(M, top, CW, 2) }
    const players = d.sides[side][0].players
    // one word a line, so that long names stay large
    const lines = players.flatMap((p) => { font(ctx, 46, 800); return ctx.measureText(p).width <= max ? [p] : String(p).split(/\s+/).reduce((o, w) => (o.length < 2 ? [...o, w] : [o[0], `${o[1]} ${w}`]), []) })
    const step = 56
    const cup = won ? 104 : 0
    let ly = mid - (cup + 46 + lines.length * step) / 2
    if (won) trophy(ctx, x + 42, ly + 40, 4)
    ly += cup
    text(ctx, d.names[side], x, ly + 28, 28, { color: won ? C.winName : C.orange, max })
    lines.forEach((l, i) => text(ctx, l, x, ly + 46 + 42 + i * step, 46, { color: won ? C.white : C.navy, weight: 800, max }))
    d.sets.forEach(({ matches: [m] }, k) => {
      const better = m.score && m.score[side] > m.score[1 - side]
      const color = won ? (better ? C.white : 'rgba(255,255,255,.65)') : better ? C.teal : C.muted
      const size = n > 3 ? 120 : 156
      text(ctx, m.score ? m.score[side] : '–', colX(k), mid + size * 0.36, size, { color, weight: better ? 900 : 700, align: 'center', max: cw - 4 })
    })
  })
  ctx.restore()
}

function layout(ctx, d, W, story, draw, logo = null, brandLogo = null) {
  const M = 56
  const CW = W - 2 * M
  let y = story ? 120 : 30
  // header: logo, day and time
  if (draw) logos(ctx, M, y, 110, [logo, brandLogo])
  if (draw) {
    text(ctx, d.date, W - M, y + 45, 30, { color: C.navy, weight: 800, align: 'right', max: brandLogo ? 460 : CW - 160 })
    if (d.time) text(ctx, d.time, W - M, y + 88, 26, { color: C.orange, weight: 700, align: 'right', max: 300 })
  }
  y += story ? 150 : 140
  // scoreboard
  const rowH = story ? 110 : 96
  const sh = 36 + 2 * rowH
  const gamesX = M + CW - 24 - 75
  const setsX = gamesX - 75 - 16 - 55
  if (draw) {
    ctx.save()
    box(ctx, M, y, CW, sh, 18, C.white, C.line)
    ctx.clip()
    text(ctx, _t('SETS'), setsX, y + 26, 14, { color: C.muted, weight: 800, align: 'center', spacing: 2 })
    text(ctx, _t('GAMES'), gamesX, y + 26, 14, { color: C.muted, weight: 800, align: 'center', spacing: 2 })
    ;[0, 1].forEach((side) => {
      const ry = y + 36 + side * rowH
      const win = d.winner === side
      ctx.fillStyle = C.line
      ctx.fillRect(M, ry, CW, 1)
      if (win) { ctx.fillStyle = C.soft; ctx.fillRect(M, ry + 1, CW, rowH - 1); ctx.fillStyle = C.gold; ctx.fillRect(M, ry, 8, rowH) }
      box(ctx, M + 24, ry + (rowH - 60) / 2, 60, 60, 14, win ? C.teal : C.navy)
      text(ctx, initials(d.names[side]), M + 54, ry + rowH / 2 + 8, 22, { color: C.white, weight: 800, align: 'center' })
      const nw = text(ctx, d.names[side], M + 104, ry + rowH / 2 + 12, 34, { weight: 800, max: setsX - 60 - (M + 104) - (win ? 120 : 0) })
      if (win) {
        font(ctx, 13, 800)
        const label = _t('WINNER')
        const tw = ctx.measureText(label).width + 30
        box(ctx, M + 104 + nw + 14, ry + rowH / 2 - 14, tw, 28, 6, C.gold)
        text(ctx, label, M + 104 + nw + 14 + tw / 2, ry + rowH / 2 + 5, 13, { color: C.navy, weight: 800, align: 'center', spacing: 2 })
      }
      text(ctx, d.won[side], setsX, ry + rowH / 2 + 14, 40, { color: C.muted, align: 'center' })
      text(ctx, d.games[side], gamesX, ry + rowH / 2 + 22, 64, { color: win ? C.teal : C.navy, weight: 900, align: 'center' })
    })
    ctx.restore()
  }
  y += sh + 20
  // match MVP
  if (d.mvp) {
    const mh = 118
    if (draw) {
      box(ctx, M, y, CW, mh, 18, C.navy)
      ctx.beginPath(); ctx.arc(M + 63, y + mh / 2, 43, 0, Math.PI * 2); ctx.fillStyle = C.ring; ctx.fill()
      ctx.beginPath(); ctx.arc(M + 63, y + mh / 2, 37, 0, Math.PI * 2); ctx.fillStyle = C.gold; ctx.fill()
      text(ctx, '★', M + 63, y + mh / 2 + 15, 40, { color: C.navy, align: 'center' })
      text(ctx, _t('MATCH MVP'), M + 128, y + 34, 15, { color: C.gold, weight: 800, spacing: 3 })
      text(ctx, d.mvp.players.join(' & '), M + 128, y + 72, 32, { color: C.white, weight: 800, max: CW - 150 })
      text(ctx, _t('{0} games · difference {1} · won {2} of {3} sets', [d.mvp.pts, sign(d.mvp.gd), d.mvp.w, d.mvp.p]), M + 128, y + 100, 17, { color: C.dim, weight: 500, max: CW - 150 })
    }
    y += mh + 26
  }
  // sets per court
  if (draw) text(ctx, _t('Results per set').toUpperCase(), M, y, 15, { color: C.orange, weight: 800, spacing: 3 })
  y += 14
  const head = d.courts > 1 ? 32 : 0
  const lineH = story ? 44 : 36
  const th = head + d.sets.length * lineH
  const lw = 96
  const cw = (CW - lw) / d.courts
  if (draw) {
    ctx.save()
    box(ctx, M, y, CW, th, 14, C.white, C.line)
    ctx.clip()
    if (head) {
      ctx.fillStyle = C.head; ctx.fillRect(M, y, CW, head)
      for (let c = 0; c < d.courts; c++) text(ctx, d.courtNames[c], M + lw + c * cw + 12, y + 21, 13, { color: C.muted, weight: 700, max: cw - 20 })
    }
    d.sets.forEach((x, i) => {
      const ry = y + head + i * lineH
      ctx.fillStyle = C.line; ctx.fillRect(M, ry, CW, 1)
      text(ctx, x.label, M + 12, ry + lineH / 2 + 6, 15, { color: C.navy, weight: 700, max: lw - 16 })
      x.matches.forEach((m, c) => {
        const cx = M + lw + c * cw
        ctx.fillStyle = C.line; ctx.fillRect(cx, ry, 1, lineH)
        const [a, b] = m.score || []
        const done = m.state === 'done'
        const mid = cx + cw / 2
        const fs = d.courts > 2 ? 13 : 16
        const nameMax = cw / 2 - 40
        const by = ry + lineH / 2 + 6
        text(ctx, firstNames(m.a), cx + 12, by, fs, { color: done && a > b ? C.ink : C.muted, weight: done && a > b ? 700 : 500, max: nameMax })
        text(ctx, firstNames(m.b), cx + cw - 12, by, fs, { color: done && b > a ? C.ink : C.muted, weight: done && b > a ? 700 : 500, align: 'right', max: nameMax })
        if (m.score) {
          text(ctx, '–', mid, by, 18, { color: C.muted, align: 'center' })
          text(ctx, a, mid - 8, by, 18, { color: done && a > b ? C.teal : C.muted, weight: done && a > b ? 900 : 700, align: 'right' })
          text(ctx, b, mid + 8, by, 18, { color: done && b > a ? C.teal : C.muted, weight: done && b > a ? 900 : 700 })
        }
      })
    })
    ctx.restore()
  }
  y += th + 34
  // pair standings
  if (draw) text(ctx, _t('Pair standings').toUpperCase(), M, y, 15, { color: C.orange, weight: 800, spacing: 3 })
  y += 14
  const pairRow = story ? 64 : 54
  const cards = d.sides.map((rows) => 96 + rows.length * pairRow)
  const side = story ? 1 : 2
  const cardW = side === 2 ? (CW - 16) / 2 : CW
  const place = [0, 1].map((s) => (side === 2 ? [M + s * (cardW + 16), y] : [M, y + (s ? cards[0] + 16 : 0)]))
  if (draw) {
    d.sides.forEach((rows, s) => {
      const [x0, y0] = place[s]
      box(ctx, x0, y0, cardW, cards[s], 14, C.white, C.line)
      box(ctx, x0 + 16, y0 + 14, 34, 34, 9, C.navy)
      text(ctx, initials(d.names[s]), x0 + 33, y0 + 37, 14, { color: C.white, weight: 800, align: 'center' })
      text(ctx, d.names[s], x0 + 60, y0 + 39, 21, { weight: 800, max: cardW - 80 })
      const col = { pts: cardW - 38, gd: cardW - 96, w: cardW - 146, p: cardW - 188 }
      const hy = y0 + 76
      text(ctx, '#', x0 + 22, hy, 12, { color: C.muted, align: 'center' })
      text(ctx, _t('Pair'), x0 + 40, hy, 12, { color: C.muted })
      ;[['p', 'P'], ['w', 'W'], ['gd', 'GD'], ['pts', 'Pts']].forEach(([k, l]) => text(ctx, l, x0 + col[k], hy, 12, { color: C.muted, align: 'center' }))
      ctx.fillStyle = C.navy; ctx.fillRect(x0 + 14, hy + 8, cardW - 28, 2)
      rows.forEach((r, i) => {
        const ry = hy + 10 + i * pairRow
        if (r.mvp) { ctx.fillStyle = C.top; ctx.fillRect(x0 + 14, ry, cardW - 28, pairRow) }
        if (i) { ctx.fillStyle = C.line; ctx.fillRect(x0 + 14, ry, cardW - 28, 1) }
        const cy = ry + pairRow / 2
        const fs = story ? 17 : 15
        text(ctx, i + 1, x0 + 22, cy + 6, 15, { color: C.muted, weight: 500, align: 'center' })
        const nameMax = col.p - 70
        text(ctx, r.players[0] || '', x0 + 40, cy - 3, fs, { weight: 600, max: nameMax })
        text(ctx, r.players[1] || '', x0 + 40, cy + fs + 1, fs, { weight: 600, max: nameMax })
        if (r.mvp) text(ctx, '★', x0 + col.p - 36, cy + 8, 22, { color: C.gold, align: 'center' })
        text(ctx, r.p, x0 + col.p, cy + 6, fs, { weight: 500, align: 'center' })
        text(ctx, r.w, x0 + col.w, cy + 6, fs, { weight: 500, align: 'center' })
        text(ctx, sign(r.gd), x0 + col.gd, cy + 6, fs, { weight: 500, align: 'center' })
        text(ctx, r.pts, x0 + col.pts, cy + 6, fs, { weight: 900, color: r.mvp ? C.orange : C.navy, align: 'center' })
      })
    })
  }
  y += side === 2 ? Math.max(...cards) : cards[0] + 16 + cards[1]
  y += 26
  if (draw) text(ctx, _t('P sets played · W sets won · GD game difference · Pts games won · ★ team MVP'), M, y, 14, { color: C.muted, weight: 500, max: CW })
  return y + 10
}

export const posterBlob = (canvas) => new Promise((ok, bad) => { canvas.toBlob((b) => (b ? ok(b) : bad(new Error(_t('Cannot create the picture')))), 'image/png') })
