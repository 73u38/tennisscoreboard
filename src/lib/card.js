// Result card (1080 × 1350, the portrait size of Instagram and Threads) drawn on a canvas, optionally over a photo.
// The photo never leaves the device unless the user shares the finished picture.
export const W = 1080
export const H = 1350
import { num } from './padel.js'
import { sizeName } from './brand.js'
import { teamBoard } from './team.js'
import { _t, locale } from './i18n.js'

const LIME = '#d29d2b'
const FONT = 'Inter, "Segoe UI", system-ui, -apple-system, Roboto, sans-serif'

export function fit(ctx, text, max, size, weight = 700) {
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
  } else if (data.kind !== 'team') {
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

  if (data.kind === 'team') drawTeam(ctx, text, data, photo)
  else if (data.kind === 'match') {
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

/** Team match: who won and how, both teams with their score, and every set. Two players a side: the sets are columns
 *  behind the names; larger teams: a list with the pairs of every set (two columns when it is long). */
function drawTeam(ctx, text, d, photo) {
  const duo = d.sets.every((s) => s.a.length === 0)
  const cols = duo ? 0 : d.sets.length > (photo ? 6 : 8) ? 2 : 1
  const lines = cols ? Math.ceil(d.sets.length / cols) : 0
  const rowH = photo ? 128 : duo ? 190 : 150
  const lineH = photo ? 46 : Math.min(72, Math.floor(470 / Math.max(lines, 1)))
  const height = 116 + 44 + 2 * rowH + 14 + (cols ? 24 + lines * lineH : 0)
  let y = photo ? H - 120 - height : 280 + Math.max(0, (H - 130 - 280 - height) / 2)
  if (photo) {
    // keep the score readable on a light photo
    const g = ctx.createLinearGradient(0, y - 80, 0, y + 40)
    g.addColorStop(0, 'rgba(10,20,14,0)')
    g.addColorStop(1, 'rgba(10,20,14,.7)')
    ctx.fillStyle = g
    ctx.fillRect(0, y - 80, W, H - y + 80)
  }
  text(d.verdict, W / 2, y + 48, 50, { align: 'center', weight: 800, color: d.winner === null ? '#fff' : LIME })
  text(d.detail, W / 2, y + 92, 30, { align: 'center', weight: 500, color: '#d3dde8' })
  y += 116
  // columns, right to left: total games, then the sets (Duo) or the number of sets won
  const total = W - 150
  const heads = duo ? d.sets.map((s) => s.short) : [_t('SETS')]
  const cw = duo ? Math.min(92, 368 / heads.length) : 130
  const left = total - 80 - heads.length * cw
  const colX = (k) => left + (k + 0.5) * cw
  heads.forEach((h, k) => text(h, colX(k), y + 28, 22, { align: 'center', weight: 700, color: '#d3dde8', max: cw }))
  text(_t('GAMES'), total, y + 28, 22, { align: 'center', weight: 700, color: '#d3dde8', max: 150 })
  y += 44
  d.teams.forEach((name, i) => {
    const won = d.winner === i
    const color = won ? '#132d46' : '#fff'
    ctx.fillStyle = won ? 'rgba(198,227,60,.95)' : photo ? 'rgba(255,255,255,.18)' : 'rgba(255,255,255,.12)'
    ctx.beginPath(); ctx.roundRect(60, y, W - 120, rowH, 24); ctx.fill()
    const mid = y + rowH / 2
    text(name, 92, mid - 2, 46, { color, weight: 800, max: left - 104 })
    text(d.lineups[i], 92, mid + 38, 26, { color, weight: 500, max: left - 104 })
    const cells = duo ? d.sets.map((s) => (s.score ? s.score[i] : '–')) : [d.won[i]]
    cells.forEach((c, k) => text(c, colX(k), mid + 19, 54, { align: 'center', color, weight: 600, max: cw }))
    text(d.games[i], total, mid + 30, 86, { align: 'center', color, weight: 900, max: 150 })
    y += rowH + 14
  })
  if (!cols) return
  y += 10
  const width = (W - 120 - (cols - 1) * 40) / cols
  const size = Math.min(cols === 2 ? 26 : 32, lineH - 14)
  d.sets.forEach((s, i) => {
    const x = 60 + Math.floor(i / lines) * (width + 40)
    const by = y + (i % lines) * lineH + lineH / 2 + size / 3
    const label = cols === 2 ? 50 : 110
    const mid = x + label + (width - label) / 2
    const side = (width - label) / 2 - size * 1.7
    const pair = (p) => p.join(cols === 2 ? '/' : ' / ')
    const [a, b] = s.score || ['–', '–']
    const look = (wins) => (s.score && wins ? { color: '#fff', weight: 800 } : { color: '#b9c7d6', weight: 500 })
    text(cols === 2 ? s.short : s.label, x + 8, by, size - 4, { color: LIME, weight: 700, max: label - 12 })
    text(pair(s.a), x + label, by, size - 2, { ...look(a > b), max: side })
    text(pair(s.b), x + width - 8, by, size - 2, { ...look(b > a), align: 'right', max: side })
    text(a, mid - 12, by, size + 2, { ...look(a > b), align: 'right' })
    text('–', mid, by, size, { align: 'center', color: '#b9c7d6', weight: 500 })
    text(b, mid + 12, by, size + 2, look(b > a))
  })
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

const first = (pair) => pair.map((p) => String(p).split(/\s+/)[0])

/** Team match (Startomic / Ranked Team): the score of both teams, how it was won and every set. */
export function teamCard(t) {
  const b = teamBoard(t)
  const { games, won, winner } = b
  const extra = b.decider?.score
  const detail = winner === null ? _t('{0} of {1} sets played', [b.played, b.total])
    : b.by === 'decider' ? _t('Super tie-break {0}–{1} · games and sets equal', extra)
      : b.by === 'sets' ? _t('Sets {0}–{1} · games {2}–{3}', [...won, ...games])
        : _t('Games {0}–{1} · sets {2}–{3}', [...games, ...won])
  const day = t.date ? new Date(`${t.date}T00:00`) : new Date(t.createdAt || Date.now())
  return { kind: 'team', title: t.name, date: day.toLocaleDateString(locale()),
    subtitle: [winner !== null && _t('Final'), t.team.label || sizeName(t.team.n), t.venue].filter(Boolean).join(' · '),
    verdict: winner === null ? _t('Score so far') : _t('{0} wins', [t.team.names[winner]]), detail,
    tag: t.team.label || sizeName(t.team.n), venue: t.venue || '', players: t.team.lineups.map((x) => [...x]),
    brand: t.team.brand || '', duo: t.team.n === 2, ids: t.team.lineups.map((x) => x.map((p) => t.profiles?.[p] || null)),
    when: [day.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }), t.time && `${t.time.replace(':', '.')}`].filter(Boolean).join(' | '),
    teams: [...t.team.names], lineups: t.team.lineups.map((x) => (x.length > 2 ? first(x).join(', ') : x.join(' & '))), games, won, winner,
    sets: b.sets.map((s, i) => s.matches.map((m) => ({ label: s.decider ? _t('Tie-break') : s.label, short: s.decider ? 'TB' : `S${i + 1}`, score: m.score,
      ...(t.team.n === 2 ? { a: [], b: [] } : { a: first(m.a), b: first(m.b) }) }))).flat() }
}

/** The card of a whole tournament page: a match between two sides shows its score, anything else the standings. */
export function resultCard(t, rows) {
  if (t.kind === 'team' && t.team) return teamCard(t)
  const m = t.kind === 'ranked' && t.rounds.length === 1 && t.rounds[0].matches.length === 1 ? t.rounds[0].matches[0] : null
  if (m?.score) return matchCard({ title: t.name, subtitle: [_t('Ranked match'), t.venue].filter(Boolean).join(' · '), ...m, result: matchResult(m) })
  return tournamentCard(t, rows)
}

/** 0 | 1 | 'draw' of a match with a score. */
export const matchResult = (m) => m.result ?? (m.score[0] === m.score[1] ? 'draw' : m.score[0] > m.score[1] ? 0 : 1)
