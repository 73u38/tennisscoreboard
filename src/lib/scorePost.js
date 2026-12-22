// Score post of a team match for Instagram: a photo of the players over the whole picture and one score panel at the
// bottom (feed 1080 × 1350 or story 1080 × 1920), in the Viborix palette. Uses the data of teamCard() in card.js.
import { fit } from './card.js'
import { _t } from './i18n.js'

export const POST_SIZES = { feed: [1080, 1350], story: [1080, 1920] }
const C = { navy: '#132d46', deep: '#0c1f31', teal: '#265f58', gold: '#d29d2b', dim: '#c9d6e3', muted: '#5f6b78', white: '#fff' }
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
function trophy(ctx, x, y, k = 1) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(k, k)
  ctx.fillStyle = ctx.strokeStyle = C.gold
  ctx.lineWidth = 5
  ctx.beginPath(); ctx.arc(-15, -13, 8, Math.PI * 0.4, Math.PI * 1.6); ctx.stroke()
  ctx.beginPath(); ctx.arc(15, -13, 8, -Math.PI * 0.6, Math.PI * 0.6); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(-16, -25); ctx.lineTo(16, -25); ctx.lineTo(16, -12)
  ctx.bezierCurveTo(16, 4, 8, 8, 0, 9); ctx.bezierCurveTo(-8, 8, -16, 4, -16, -12); ctx.closePath(); ctx.fill()
  ctx.fillRect(-3.5, 6, 7, 11)
  ctx.beginPath(); ctx.roundRect(-14, 16, 28, 9, 2); ctx.fill()
  ctx.restore()
}

/** Without a photo: an empty court seen from behind the back line. */
function court(ctx, W, H, floor) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, '#1d4263'); g.addColorStop(1, C.deep)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  const top = floor * 0.52
  ctx.fillStyle = C.teal
  ctx.beginPath(); ctx.moveTo(W * 0.24, top); ctx.lineTo(W * 0.76, top); ctx.lineTo(W * 1.12, H); ctx.lineTo(-W * 0.12, H); ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,.55)'
  ctx.lineWidth = 6
  const at = (k) => { const y = top + (H - top) * k; const half = W * (0.26 + 0.36 * k); return [W / 2 - half, W / 2 + half, y] }
  for (const k of [0.07, 0.42]) { const [a, b, y] = at(k); ctx.beginPath(); ctx.moveTo(a, y); ctx.lineTo(b, y); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(W / 2, at(0.07)[2]); ctx.lineTo(W / 2, at(0.42)[2]); ctx.stroke()
}

/** Gold crown, 120 wide, standing on x, y and turned by `turn`. */
function crown(ctx, x, y, turn) {
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(turn)
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(-54, 0); ctx.lineTo(-62, -62); ctx.lineTo(-30, -34); ctx.lineTo(0, -80); ctx.lineTo(30, -34); ctx.lineTo(62, -62); ctx.lineTo(54, 0)
  ctx.closePath()
  ctx.strokeStyle = C.deep; ctx.lineWidth = 12; ctx.stroke()
  ctx.fillStyle = '#f0c04a'; ctx.fill()
  ctx.fillStyle = C.gold; ctx.fillRect(-54, -16, 108, 16)
  for (const [bx, by] of [[-62, -66], [0, -84], [62, -66]]) { ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2); ctx.fillStyle = '#f0c04a'; ctx.fill() }
  ctx.restore()
}

/** Confetti around the winners: always the same pieces, so the picture does not change when it is drawn again. */
function confetti(ctx, cx, cy) {
  const colors = [C.gold, C.white, '#b14a21', '#6fb3a8']
  for (let i = 0; i < 46; i++) {
    const a = i * 2.39996
    const far = 175 + ((i * 53) % 130)
    ctx.save()
    ctx.translate(cx + Math.cos(a) * far * 1.05, cy + Math.sin(a) * far * 0.85)
    ctx.rotate(a * 3)
    ctx.fillStyle = colors[i % 4]
    ctx.fillRect(-8, -4, 16, i % 3 ? 8 : 14)
    ctx.restore()
  }
}

/** Duo without a match photo: the four players as circles, each pair on its own side; initials for a player without a
 *  photo. The winners get a glow,
 *  confetti, a gold ring, a crown each and a ribbon. faces: [[image | null, …], […]] as d.players. */
function drawFaces(ctx, W, mid, d, faces) {
  const R = 116
  const step = 176
  d.players.forEach((pair, i) => {
    const won = d.winner === i
    const cx = i ? W - 60 - R - step : 60 + R
    if (won) {
      const g = ctx.createRadialGradient(cx + step / 2, mid, 80, cx + step / 2, mid, 330)
      g.addColorStop(0, 'rgba(240,192,74,.55)'); g.addColorStop(1, 'rgba(240,192,74,0)')
      ctx.fillStyle = g
      ctx.fillRect(cx + step / 2 - 330, mid - 330, 660, 660)
      confetti(ctx, cx + step / 2, mid)
    }
    pair.forEach((p, k) => {
      const x = cx + k * step
      const y = mid + (k ? 44 : -44)
      ctx.beginPath(); ctx.arc(x, y, R + 8, 0, Math.PI * 2); ctx.fillStyle = won ? C.gold : C.white; ctx.fill()
      ctx.save()
      ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.clip()
      ctx.fillStyle = won ? C.teal : C.navy
      ctx.fillRect(x - R, y - R, 2 * R, 2 * R)
      const face = faces?.[i]?.[k]
      if (face) ctx.drawImage(face, x - R, y - R, 2 * R, 2 * R)
      ctx.restore()
      if (!face) write(ctx, initials(p), x, y + 28, 80, { align: 'center', weight: 800, max: 2 * R - 40 })
    })
    if (won) {
      crown(ctx, cx - 30, mid - 44 - R + 10, -0.24)
      crown(ctx, cx + step + 30, mid + 44 - R + 10, 0.24)
      const label = _t('WINNER')
      const w = 250
      const x = cx + step / 2 - w / 2
      const y = mid + 44 + R - 22
      ctx.fillStyle = '#9c7019'
      for (const s of [-1, 1]) { const e = s < 0 ? x : x + w; ctx.beginPath(); ctx.moveTo(e - s * 20, y + 12); ctx.lineTo(e + s * 34, y + 12); ctx.lineTo(e + s * 18, y + 38); ctx.lineTo(e + s * 34, y + 64); ctx.lineTo(e - s * 20, y + 64); ctx.closePath(); ctx.fill() }
      ctx.fillStyle = '#f0c04a'
      ctx.fillRect(x, y, w, 52)
      write(ctx, label, x + w / 2, y + 37, 30, { align: 'center', weight: 800, color: C.navy, max: w - 24, spacing: 2 })
    }
  })
  ctx.beginPath(); ctx.arc(W / 2, mid, 44, 0, Math.PI * 2); ctx.fillStyle = C.deep; ctx.fill()
  write(ctx, 'VS', W / 2, mid + 13, 36, { align: 'center', weight: 800, color: C.gold })
}

/** d: teamCard() data; faces: profile photos for a Duo card without a match photo; photo: image or canvas (null: a drawn court); logo: the light Viborix logo (or null). */
export function drawScorePost(canvas, d, { photo = null, faces = null, kind = 'feed', logo = null } = {}) {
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
  } else court(ctx, W, H, y0)
  const shade = (from, to, a, b) => {
    const g = ctx.createLinearGradient(0, from, 0, to)
    g.addColorStop(0, `rgba(12,31,49,${a})`); g.addColorStop(1, `rgba(12,31,49,${b})`)
    ctx.fillStyle = g
    ctx.fillRect(0, Math.min(from, to), W, Math.abs(to - from))
  }
  shade(0, story ? 520 : 330, 0.8, 0)
  shade(y0 - 260, H, 0, 0.9)
  if (logo) { const h = story ? 190 : 150; const w = h * (logo.width / logo.height); ctx.drawImage(logo, (W - w) / 2, story ? 170 : 36, w, h) }

  if (!photo && d.players.every((x) => x.length === 2)) drawFaces(ctx, W, story ? 850 : 520, d, faces)

  // label of the match, standing on the panel
  const PW = W - 2 * M
  ctx.font = '800 27px Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'
  const tag = String(d.tag || '').toUpperCase()
  if (tag) {
    const tw = Math.min(ctx.measureText(tag).width + 56 + tag.length, PW - STRIP)
    ctx.fillStyle = C.gold
    ctx.fillRect(M + PW - tw, y0 - 52, tw, 52)
    write(ctx, tag, M + PW - tw / 2, y0 - 16, 27, { color: C.navy, weight: 800, align: 'center', max: tw - 40, spacing: 1 })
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
  const duo = d.sets.every((s) => s.a.length === 0)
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
    const ink = lost ? C.navy : C.white
    const soft = lost ? C.muted : C.dim
    if (won || lost) { ctx.fillStyle = won ? C.teal : C.white; ctx.fillRect(M + STRIP, y, PW - STRIP, rowH) }
    else if (i) { ctx.fillStyle = 'rgba(255,255,255,.45)'; ctx.fillRect(textX, y - 1, M + PW - textX, 2) }
    if (won) { ctx.fillStyle = C.gold; ctx.fillRect(M + STRIP, y, 8, rowH) }
    ctx.beginPath(); ctx.arc(M + STRIP + 64, mid, 40, 0, Math.PI * 2)
    ctx.fillStyle = won ? C.gold : lost ? C.navy : 'rgba(255,255,255,.14)'; ctx.fill()
    write(ctx, initials(name), M + STRIP + 64, mid + 11, 31, { align: 'center', weight: 800, color: won ? C.navy : C.white })
    const max = cupX - 34 - textX
    if (duo) {
      write(ctx, name, textX, mid - 36, 22, { color: lost ? C.muted : won ? '#f2d38f' : C.gold, weight: 700, max })
      d.players[i].forEach((p, k) => write(ctx, p.toUpperCase(), textX, mid + 3 + k * 38, 30, { color: ink, weight: won ? 800 : 600, max }))
    } else {
      write(ctx, name.toUpperCase(), textX, mid + 2, 36, { color: ink, weight: 800, max })
      write(ctx, d.lineups[i], textX, mid + 38, 23, { weight: 500, color: soft, max })
    }
    if (won) trophy(ctx, cupX, mid, 1.15)
    cells(i).forEach((c, k) => {
      // every number shows whether that set (or total) was won
      const better = c > cells(1 - i)[k]
      const color = won ? (better ? C.white : 'rgba(255,255,255,.65)') : lost ? (better ? C.teal : C.muted) : C.white
      write(ctx, c, colX(k), mid + 25, 70, { align: 'center', weight: 800, color, max: cw - 6 })
      if (heads && !i) write(ctx, heads[k], colX(k), y + 27, 18, { align: 'center', color: lost ? C.muted : won ? '#f2d38f' : C.gold, spacing: 1, max: cw })
    })
  })

  // date, time and venue
  ctx.fillStyle = C.navy
  ctx.fillRect(0, end - FOOT, W, FOOT)
  write(ctx, d.when.toUpperCase(), M, end - 20, 25, { weight: 600, max: PW * 0.55, spacing: 0.5 })
  write(ctx, (d.venue || 'viborix.kakatoa.my.id').toUpperCase(), W - M, end - 20, 25, { weight: 600, align: 'right', max: PW * 0.42, spacing: 0.5 })
}
