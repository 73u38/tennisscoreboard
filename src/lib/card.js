// Result card (1080 × 1350, the portrait size of Instagram and Threads) drawn on a canvas, optionally over a photo.
// The photo never leaves the device unless the user shares the finished picture.
export const W = 1080
export const H = 1350
import { num } from './padel.js'
import { locale } from './i18n.js'

const LIME = '#d29d2b'
const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'

function fit(ctx, text, max, size, weight = 700) {
  let s = size
  do { ctx.font = `${weight} ${s}px ${FONT}`; s -= 2 } while (ctx.measureText(text).width > max && s > 20)
  if (ctx.measureText(text).width <= max) return text
  let t = text
  while (t.length > 3 && ctx.measureText(`${t}…`).width > max) t = t.slice(0, -1)
  return `${t}…`
}

export function drawCard(canvas, data, photo) {
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#132d46'
  ctx.fillRect(0, 0, W, H)
  if (photo) {
    const k = Math.max(W / photo.width, H / photo.height)
    ctx.drawImage(photo, (W - photo.width * k) / 2, (H - photo.height * k) / 2, photo.width * k, photo.height * k)
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, 'rgba(10,20,14,.75)')
    g.addColorStop(0.3, 'rgba(10,20,14,.25)')
    g.addColorStop(0.55, 'rgba(10,20,14,.8)')
    g.addColorStop(1, 'rgba(10,20,14,.95)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else {
    ctx.strokeStyle = 'rgba(198,227,60,.14)'
    ctx.lineWidth = 6
    ctx.strokeRect(90, 290, W - 180, H - 420)
    ctx.beginPath(); ctx.moveTo(W / 2, 290); ctx.lineTo(W / 2, H - 130); ctx.stroke()
  }
  const text = (t, x, y, size, o = {}) => {
    ctx.textAlign = o.align || 'left'
    ctx.fillStyle = o.color || '#fff'
    ctx.fillText(fit(ctx, String(t), o.max || W - 140, size, o.weight), x, y)
  }
  text('VIBORIX', 70, 110, 44, { color: LIME, weight: 800 })
  text(data.date, W - 70, 110, 34, { align: 'right', weight: 500, color: '#d3dde8', max: 420 })
  text(data.title, 70, 190, 54)
  text(data.subtitle, 70, 240, 32, { weight: 500, color: '#d3dde8' })

  if (data.kind === 'match') {
    const top = photo ? 760 : 470
    data.teams.forEach((team, i) => {
      const y = top + i * 210
      const won = data.winner === i
      ctx.fillStyle = won ? 'rgba(198,227,60,.95)' : 'rgba(255,255,255,.12)'
      ctx.beginPath(); ctx.roundRect(60, y, W - 120, 180, 28); ctx.fill()
      const scores = data.sets.map((s) => s[i])
      const width = scores.length * 96
      text(team, 100, y + 112, 58, { color: won ? '#132d46' : '#fff', max: W - 250 - width })
      scores.forEach((s, k) => text(s, W - 100 - width + k * 96 + 48, y + 120, 84, { align: 'center', color: won ? '#132d46' : '#fff', weight: 800, max: 92 }))
    })
    if (data.winner === 'draw') text('DRAW', W / 2, top + 470, 50, { align: 'center', color: LIME, weight: 800 })
  } else {
    const rows = data.rows.slice(0, photo ? 6 : 10)
    const h = 88
    const top = photo ? H - 170 - rows.length * h : 320
    rows.forEach((r, i) => {
      const y = top + i * h
      ctx.fillStyle = i === 0 ? 'rgba(198,227,60,.95)' : 'rgba(255,255,255,.1)'
      ctx.beginPath(); ctx.roundRect(60, y, W - 120, h - 12, 18); ctx.fill()
      const color = i === 0 ? '#132d46' : '#fff'
      text(r.rank, 110, y + 54, 42, { align: 'center', color, weight: 800, max: 70 })
      text(r.name, 170, y + 54, 42, { color, max: 520 })
      text(r.info, W - 90, y + 52, 34, { align: 'right', color, weight: 600, max: 270 })
    })
  }
  text('viborix.kakatoa.my.id', W / 2, H - 60, 30, { align: 'center', weight: 500, color: '#d3dde8' })
}

export const toBlob = (canvas) => new Promise((ok, bad) => { canvas.toBlob((b) => (b ? ok(b) : bad(new Error('Cannot create the picture'))), 'image/jpeg', 0.92) })

/** Loads a chosen photo, scaled down so that large phone photos do not exhaust the memory. */
export async function loadPhoto(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' })
  const k = Math.min(1, 2200 / Math.max(img.width, img.height))
  if (k === 1) return img
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return c
}

export function matchCard({ title, subtitle, a, b, sets, score, result }) {
  return { kind: 'match', title, subtitle, date: new Date().toLocaleDateString(locale()), teams: [a.join(' & '), b.join(' & ')], sets: sets || [score], winner: result }
}

export function tournamentCard(t, rows) {
  const unit = t.scoring === 'games' ? 'games' : 'pts'
  return { kind: 'tournament', title: t.name, subtitle: `${t.finished ? 'Final · ' : ''}${t.format === 'americano' ? 'Americano' : 'Mexicano'} · ${t.players.length} players`,
    date: new Date().toLocaleDateString(locale()), rows: rows.map((s) => ({ rank: s.rank, name: s.player, info: `${num(s.wins ?? s.won)}W · ${num(s.total ?? s.points)} ${unit}` })) }
}
