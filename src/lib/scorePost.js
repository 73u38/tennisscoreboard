// Score post of a team match for Instagram: a photo of the players over the whole picture and one score panel at the
// bottom (feed 1080 × 1350 or story 1080 × 1920), in the Viborix palette. Uses the data of teamCard() in card.js.
import { fit } from './card.js'
import { _t } from './i18n.js'

export const POST_SIZES = { feed: [1080, 1350], story: [1080, 1920] }
const BASE = { navy: '#132d46', deep: '#0c1f31', top: '#1d4263', teal: '#265f58', gold: '#d29d2b', crown: '#f0c04a', won: '#ffcf4a', wonDark: '#b14a21', wonName: '#f2d38f',
  dim: '#c9d6e3', muted: '#5f6b78', white: '#fff', shade: '12,31,49' }
// the colours of the card being drawn: Viborix, or the palette of the match's brand (palettes.js)
let C = BASE
const M = 60          // side margin of the panel
const STRIP = 54      // upright strip with "Final score"
const FOOT = 58       // date, time and venue

const initials = (name) => String(name || '?').split(/[^\p{L}\p{N}]+/u).filter((w) => w && w.toLowerCase() !== 'x').map((w) => w[0]).join('').slice(0, 2).toUpperCase()

function write(ctx, s, x, y, size, { color = C.white, weight = 700, align = 'left', max = 900, spacing = 0 } = {}) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`
  const out = fit(ctx, String(s), max, size, weight)
  ctx.textAlign = align
  ctx.fillStyle = color
  ctx.fillText(out, x, y)
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
}

/** Trophy, 48 wide and 50 high, with its middle at x, y. */
function trophy(ctx, x, y, k = 1, color = C.gold) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.fillStyle = ctx.strokeStyle = color
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.arc(-15, -13, 8, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke()
  ctx.beginPath(); ctx.arc(15, -13, 8, -Math.PI * 0.6, Math.PI * 0.6); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(-16, -25); ctx.lineTo(16, -25); ctx.lineTo(16, -12)
  ctx.bezierCurveTo(16, 4, 8, 8, 0, 9); ctx.bezierCurveTo(-8, 8, -16, 4, -16, -12); ctx.closePath(); ctx.fill()
  ctx.fillRect(-3.5, 6, 7, 11)
  ctx.beginPath(); ctx.roundRect(-14, 16, 28, 9, 2); ctx.fill()
  ctx.restore()
}

/** Without a photo: an empty court seen from behind the back line; no lines where names stand on it. */
function court(ctx, W, H, floor, lines) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, C.top); g.addColorStop(1, C.deep)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const top = floor * 0.52
  ctx.fillStyle = C.teal
  ctx.beginPath(); ctx.moveTo(W * 0.24, top); ctx.lineTo(W * 0.76, top); ctx.lineTo(W * 1.12, H); ctx.lineTo(-W * 0.12, H); ctx.fill()
  if (!lines) return
  ctx.strokeStyle = 'rgba(255,255,255,.55)'
  ctx.lineWidth = 6
  const at = (k) => { const y = top + (H - top) * k; const half = W * (0.26 + 0.36 * k); return [W / 2 - half, W / 2 + half, y] }
  for (const k of [0.07, 0.42]) { const [a, b, y] = at(k); ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(W / 2, at(0.07)[2]); ctx.lineTo(W / 2, at(0.42)[2]); ctx.stroke()
}

/** Gold crown, 120 wide, standing on x, y and turned by `turn`. */
function crown(ctx, x, y, turn, k) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.scale(k, k)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-54, 0); ctx.lineTo(-62, -62); ctx.lineTo(-30, -34); ctx.lineTo(0, -80); ctx.lineTo(30, -34); ctx.lineTo(62, -62); ctx.lineTo(54, 0)
  ctx.closePath()
  ctx.strokeStyle = C.deep; ctx.lineWidth = 12; ctx.stroke()
  ctx.fillStyle = C.crown; ctx.fill()
  ctx.fillStyle = C.gold; ctx.fillRect(-54, -16, 108, 16)
  for (const [bx, by] of [[-62, -66], [0, -84], [62, -66]]) { ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fillStyle = C.crown; ctx.fill() }
  ctx.restore()
}

/** One player as a circle: profile photo, or initials without one. Winners get a gold ring and a crown. */
function face(ctx, img, name, x, y, R, won, turn) {
  ctx.beginPath(); ctx.arc(x, y, R * 1.07, 0, Math.PI * 2); ctx.fillStyle = won ? C.gold : C.white; ctx.fill()
  ctx.save()
  ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.clip()
  ctx.fillStyle = won ? C.teal : C.navy
  ctx.fillRect(x - R, y - R, 2 * R, 2 * R)
  if (img) ctx.drawImage(img, x - R, y - R, 2 * R, 2 * R)
  ctx.restore()
  if (!img) write(ctx, initials(name), x, y + R * 0.24, Math.round(R * 0.7), { align: 'center', weight: 800, max: 2 * R - 30 })
  if (won) crown(ctx, x + turn * R * 1.05, y - R * 0.93, turn, R / 116)
}

function versus(ctx, x, y) {
  ctx.beginPath(); ctx.arc(x, y, 44, 0, Math.PI * 2); ctx.fillStyle = C.deep; ctx.fill()
  write(ctx, 'VS', x, y + 13, 36, { align: 'center', weight: 800, color: C.gold })
}

/** Without a match photo: the players themselves. faces: [[image | null, …], […]] as d.players. Duo: a pair on each side;
 *  larger teams: a row for each team with the first names. mid: middle of the free space. */
function drawFaces(ctx, W, mid, d, faces) {
  const n = d.players[0].length
  if (n === 2) {
    const [R, step] = [116, 176]
    d.players.forEach((pair, i) => pair.forEach((p, k) => face(ctx, faces?.[i]?.[k], p,
      (i ? W - 60 - R - step : 60 + R) + k * step, mid + (k ? 44 : -44), R, d.winner === i, k ? 0.24 : -0.24)))
    versus(ctx, W / 2, mid)
    return
  }
  const slot = Math.min(250, (W - 80) / n)
  const R = Math.min(94, slot * 0.42)
  d.players.forEach((team, i) => {
    const y = mid + (i ? 1 : -1) * (R + 72) + (i ? 14 : -14)
    team.forEach((p, k) => {
      const x = W / 2 + (k - (n - 1) / 2) * slot
      face(ctx, faces?.[i]?.[k], p, x, y, R, d.winner === i, 0)
      write(ctx, String(p).split(/\s+/)[0], x, y + R + 40, 27, { align: 'center', weight: 700, max: slot - 12 })
    })
  })
}

/** Logos side by side in the middle, all `h` high, with a thin line between them. */
function drawLogos(ctx, W, y, h, logos) {
  const gap = 44
  const widths = logos.map((l) => Math.min(h * (l.width / l.height), 380))
  let x = (W - widths.reduce((a, b) => a + b, 0) - 2 * gap * (logos.length - 1)) / 2
  logos.forEach((l, i) => {
    if (i) { ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(x + gap - 1, y + h * 0.12, 2, h * 0.76); x += 2 * gap }
    const lh = widths[i] * (l.height / l.width)
    ctx.drawImage(l, x, y + (h - lh) / 2, widths[i], lh)
    x += widths[i]
  })
}

/** d: teamCard() data; faces: profile photos for a card without a match photo; photo: image or canvas (null: a drawn court); logo: the light Viborix logo; brandLogo:
 *  the logo of the city brand of the match (or null). */
export function drawScorePost(canvas, d, { photo = null, faces = null, kind = 'feed', logo = null, brandLogo = null, palette = null, mark = '', box = '' } = {}) {
  C = { ...BASE, ...(palette?.post || {}) }
  const [W, H] = POST_SIZES[kind] || POST_SIZES.feed
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  const story = kind === 'story'
  const rowH = 150
  // Instagram covers the lower part of a story with its own buttons
  const end = story ? H - 230 : H
  const y0 = end - FOOT - 2 * rowH
  if (photo) {
    const k = Math.max(W / photo.width, H / photo.height)
    ctx.drawImage(photo, (W - photo.width * k) / 2, (H - photo.height * k) / 2, photo.width * k, photo.height * k)
  } else court(ctx, W, H, y0, d.duo)
  const shade = (from, to, a, b) => {
    const g = ctx.createLinearGradient(0, from, 0, to)
    g.addColorStop(0, `rgba(${C.shade},${a})`); g.addColorStop(1, `rgba(${C.shade},${b})`)
    ctx.fillStyle = g
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from))
  }
  shade(0, story ? 520 : 330, 0.8, 0)
  shade(y0 - 260, H, 0, 0.9)
  drawLogos(ctx, W, story ? 170 : 34, story ? 210 : 172, [logo, brandLogo].filter(Boolean))

  if (!photo) drawFaces(ctx, W, story ? 850 : d.duo ? 520 : 560, d, faces)

  // label of the match, standing on the panel
  const PW = W - 2 * M
  ctx.font = '800 27px Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'
  const tag = String(d.tag || '').toUpperCase()
  // on a cream box ('light' with a paper colour) the gold of the palette would vanish: its marks take a stronger colour
  const paper = box === 'light' && d.winner !== null ? C.paper : null
  const quiet = paper ? C.quiet : C.muted
  const accent = paper ? C.mark : C.gold
  const onAccent = paper ? C.paper : C.navy
  if (tag) {
    const tw = Math.min(ctx.measureText(tag).width + 56 + tag.length, PW - STRIP)
    ctx.fillStyle = accent
    ctx.fillRect(M + PW - tw, y0 - 52, tw, 52)
    write(ctx, tag, M + PW - tw / 2, y0 - 16, 27, { color: onAccent, weight: 800, align: 'center', max: tw - 40, spacing: 1 })
  }

  // panel: the winner's box is teal, the other one white (both navy while nobody has won)
  ctx.fillStyle = C.navy
  ctx.fillRect(M, y0, PW, 2 * rowH)
  ctx.save()
  ctx.translate(M + STRIP / 2 + 9, y0 + rowH)
  ctx.rotate(-Math.PI / 2)
  write(ctx, (d.winner === null ? _t('Score so far') : _t('Final score')).toUpperCase(), 0, 0, 25, { color: C.gold, weight: 800, align: 'center', max: 2 * rowH - 24, spacing: 2 })
  ctx.restore()

  // Duo: one number per set; larger teams play too many sets for that, so sets won and total games
  const duo = d.duo
  const cells = (i) => (duo ? d.sets.map((s) => (s.score ? s.score[i] : '-')) : [d.won[i], d.games[i]])
  const n = cells(0).length
  const cw = n > 3 ? 84 : duo ? 98 : 124
  const right = M + PW - 22
  const colX = (k) => right - (n - k - 0.5) * cw
  const cupX = right - n * cw - 34
  const textX = M + STRIP + 126
  const heads = duo ? null : [_t('SETS'), _t('GAMES')]
  d.teams.forEach((name, i) => {
    const y = y0 + i * rowH
    const mid = y + rowH / 2
    const won = d.winner === i
    const lost = d.winner === 1 - i
    // box: both rows on one background ('light' | 'dark'), otherwise the winner's row is teal and the other one white
    const light = (won || lost) && (box ? box === 'light' : lost)
    const dark = (won || lost) && !light
    const ink = light ? C.navy : C.white
    const soft = light ? quiet : C.dim
    if (won || lost) { ctx.fillStyle = dark ? C.teal : paper || C.white; ctx.fillRect(M + STRIP, y, PW - STRIP, rowH) }
    if (box && i && (won || lost)) { ctx.fillStyle = light ? 'rgba(0,0,0,.14)' : 'rgba(255,255,255,.3)'; ctx.fillRect(M + STRIP + 24, y - 1, PW - STRIP - 48, 2) }
    else if (i) { ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(textX, y - 1, M + PW - textX, 2) }
    if (won) { ctx.fillStyle = accent; ctx.fillRect(M + STRIP, y, 8, rowH) }
    ctx.beginPath(); ctx.arc(M + STRIP + 64, mid, 40, 0, Math.PI * 2)
    ctx.fillStyle = won ? accent : lost ? C.navy : 'rgba(255,255,255,.14)'; ctx.fill()
    write(ctx, initials(name), M + STRIP + 64, mid + 11, 31, { align: 'center', weight: 800, color: won ? onAccent : C.white })
    const max = cupX - 34 - textX
    if (duo) {
      write(ctx, name, textX, mid - 36, 22, { color: light ? quiet : dark ? C.wonName : C.gold, weight: 700, max })
      d.players[i].forEach((p, k) => write(ctx, p.toUpperCase(), textX, mid + 3 + k * 38, 30, { color: ink, weight: won ? 800 : 600, max }))
    } else {
      // the names stand under the faces already
      write(ctx, name.toUpperCase(), textX, mid + (photo ? 2 : 13), 36, { color: ink, weight: 800, max })
      if (photo) write(ctx, d.lineups[i], textX, mid + 38, 23, { weight: 500, color: soft, max })
    }
    if (won) trophy(ctx, cupX, mid, 1.15, accent)
    cells(i).forEach((c, k) => {
      // every number shows whether that set (or total) was won
      const better = c > cells(1 - i)[k] || (won && c === cells(1 - i)[k])
      const lit = mark && d.winner !== null && better
      if (lit && mark === 'circle' && duo) { ctx.strokeStyle = light ? C.wonDark : C.won; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(colX(k), mid, 43, 0, Math.PI * 2); ctx.stroke() }
      const color = lit && mark === 'color' ? (light ? C.wonDark : C.won) : dark ? (better ? C.white : 'rgba(255,255,255,.65)') : light ? (better ? C.teal : quiet) : C.white
      write(ctx, c, colX(k), mid + 25, 70, { align: 'center', weight: 800, color, max: cw - 6 })
      if (heads && !i) write(ctx, heads[k], colX(k), y + 27, 18, { align: 'center', color: lost ? quiet : won ? C.wonName : C.gold, spacing: 1, max: cw })
    })
  })

  // date, time and venue
  ctx.fillStyle = C.navy
  ctx.fillRect(0, end - FOOT, W, FOOT)
  write(ctx, d.when.toUpperCase(), M, end - 20, 25, { weight: 600, max: PW * 0.55, spacing: 0.5 })
  write(ctx, (d.venue || 'viborix.kakatoa.my.id').toUpperCase(), W - M, end - 20, 25, { weight: 600, align: 'right', max: PW * 0.42, spacing: 0.5 })
}
