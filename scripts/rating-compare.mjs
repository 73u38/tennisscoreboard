// Compares the hybrid rating (src/lib/rating.js) with the previous formula (win/loss × score margin) on a simulated club:
// players with a hidden true level play one-set doubles matches, point by point (golden point, tie-break at 6-6).
// With "drift", 30% of the players improve by one level over the run and 10% drop 0.7 (does the rating keep up?).
// Usage: node scripts/rating-compare.mjs [players=40] [matches=1500] [runs=20] [drift]
import { computeRatings, expected } from '../src/lib/rating.js'

const [PLAYERS = 40, MATCHES = 1500, RUNS = 20] = process.argv.slice(2, 5).map(Number)
const DRIFT = process.argv.includes('drift')

// ---------------------------------------------------------------- previous formula (until 2.32.0), for comparison only
const K_CAL = [0.6, 0.5, 0.4, 0.35, 0.3]
const clamp = (v) => Math.max(0.5, Math.min(7, v))
const r2 = (v) => Math.round(v * 100) / 100
function classic(players, matches) {
  const out = Object.fromEntries(players.map((p) => [p.id, { rating: p.start, steps: 0, history: [] }]))
  for (const m of matches) {
    const avg = (ids) => ids.reduce((s, id) => s + out[id].rating, 0) / ids.length
    const win = expected(avg(m.a), avg(m.b))
    const total = m.score[0] + m.score[1]
    const margin = 0.8 + 0.4 * (total ? Math.abs(m.score[0] - m.score[1]) / total : 0)
    const weight = Math.max(0.5, Math.min(1, total / 8))
    const changes = []
    for (const [side, ids] of [[0, m.a], [1, m.b]]) {
      const result = m.result === side ? 1 : 0
      for (const id of ids) {
        let d = (K_CAL[out[id].steps] ?? 0.15) * weight * margin * (result - (side === 0 ? win : 1 - win))
        d = result ? Math.max(0.01, d) : Math.min(-0.01, d)
        changes.push([id, d])
      }
    }
    for (const [id, d] of changes) { const p = out[id]; const b = p.rating; p.rating = r2(clamp(b + d)); p.steps++; p.history.push({ change: r2(p.rating - b) }) }
  }
  return out
}

// ---------------------------------------------------------------- simulated club
let seed = 1
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd())
const pointProb = (diff) => Math.max(0.2, Math.min(0.8, 0.5 + 0.045 * diff)) // one level stronger wins ~54.5% of the points
function game(p) { let a = 0, b = 0; for (;;) { if (rnd() < p) a++; else b++; if (a === 4) return 1; if (b === 4) return 0 } } // golden point at 3-3
function set(p) {
  let a = 0, b = 0
  while (!((a >= 6 || b >= 6) && Math.abs(a - b) >= 2) && !(a === 7 || b === 7)) {
    if (a === 6 && b === 6) { let x = 0, y = 0; while (!((x >= 7 || y >= 7) && Math.abs(x - y) >= 2)) rnd() < p ? x++ : y++; x > y ? a++ : b++; break }
    game(p) ? a++ : b++
  }
  return [a, b]
}

function run(s) {
  seed = s * 7919 + 13
  const base = Array.from({ length: PLAYERS }, () => 1.5 + rnd() * 4)
  const change = base.map((_, i) => (!DRIFT ? 0 : i % 10 < 3 ? 1 : i % 10 === 3 ? -0.7 : 0))
  const level = (p, i) => base[p] + change[p] * i / MATCHES
  const truth = base.map((_, p) => level(p, MATCHES))
  const players = base.map((t, i) => ({ id: `p${i}`, name: `P${i}`, start: Math.round(clamp(t + gauss() * 0.75) * 2) / 2 }))
  const matches = []
  for (let i = 0; i < MATCHES; i++) {
    // players meet others of a similar true level most of the time (clubs, matchmaking), sometimes anyone
    const centre = Math.floor(rnd() * PLAYERS)
    const pool = [...base.keys()].sort((x, y) => Math.abs(level(x, i) - level(centre, i)) - Math.abs(level(y, i) - level(centre, i))).slice(0, rnd() < 0.7 ? 8 : PLAYERS)
    const four = []
    while (four.length < 4) { const p = pool[Math.floor(rnd() * pool.length)]; if (!four.includes(p)) four.push(p) }
    const form = four.map((p) => level(p, i) + gauss() * 0.3)
    const [a, b] = set(pointProb((form[0] + form[1] - form[2] - form[3]) / 2))
    matches.push({ id: `m${String(i).padStart(5, '0')}`, date: '2026-01-01', order: i, a: [`p${four[0]}`, `p${four[1]}`], b: [`p${four[2]}`, `p${four[3]}`],
      score: [a, b], sets: [[a, b]], result: a > b ? 0 : 1 })
  }
  return { truth, players, matches, change }
}

// winner prediction on the last quarter of matches, with ratings from all matches before it
function evaluate(fn, { truth, players, matches, change }) {
  const cut = Math.floor(matches.length * 0.75)
  const before = fn(players, matches.slice(0, cut))
  let right = 0
  for (const m of matches.slice(cut)) {
    const avg = (ids) => ids.reduce((s, id) => s + before[id].rating, 0) / 2
    right += (avg(m.a) > avg(m.b) ? 0 : 1) === m.result ? 1 : 0
  }
  const all = fn(players, matches)
  const err = players.map((p, i) => Math.abs(all[p.id].rating - truth[i]))
  const early = players.map((p, i) => Math.abs(fn(players, matches.slice(0, Math.floor(matches.length * 0.1)))[p.id].rating - truth[i]))
  const up = players.map((p, i) => i).filter((i) => change[i] > 0)
  const lag = up.length ? up.reduce((s, i) => s + truth[i] - all[players[i].id].rating, 0) / up.length : 0
  const settled = Object.values(all).flatMap((p) => p.history.slice(10).map((h) => Math.abs(h.change)))
  return { mae: err.reduce((s, x) => s + x, 0) / err.length, early: early.reduce((s, x) => s + x, 0) / early.length,
    acc: right / (matches.length - cut), lag, move: settled.reduce((s, x) => s + x, 0) / settled.length }
}

const sum = { classic: { mae: 0, early: 0, acc: 0, lag: 0, move: 0 }, hybrid: { mae: 0, early: 0, acc: 0, lag: 0, move: 0 } }
for (let s = 1; s <= RUNS; s++) {
  const club = run(s)
  for (const [name, fn] of [['classic', classic], ['hybrid', computeRatings]]) {
    const e = evaluate(fn, club)
    for (const k of Object.keys(e)) sum[name][k] += e[k] / RUNS
  }
}
const f = (x, d = 3) => x.toFixed(d)
console.log(`${PLAYERS} players, ${MATCHES} one-set matches, ${RUNS} runs${DRIFT ? ', 30% of the players improve one level' : ''}`)
console.log('formula   error after 10%  error at end  winner predicted  improvers behind  avg move (settled)')
for (const [name, v] of Object.entries(sum)) console.log(`${name.padEnd(9)} ${f(v.early).padStart(15)} ${f(v.mae).padStart(13)} ${f(v.acc * 100, 1).padStart(16)}% ${f(v.lag).padStart(17)} ${f(v.move).padStart(19)}`)
