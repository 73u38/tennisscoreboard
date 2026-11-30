// Padel social / mass tournaments: Americano and Mexicano.
//
// Americano  — partners rotate every round; the schedule tries to give everyone new partners and new opponents.
// Mexicano   — round 1 is random (or in entry order), every next round is built from the live standings:
//              in each group of four, 1st + 4th play 2nd + 3rd, so matches stay close.
// Two ways to score a match:
//   scoring 'games'  — a real (short) padel match with the scoring engine, default rules: race to 6 games,
//                      tiebreak at 5-5, double deuce + star point, best of 1 (or 2) sets. Players earn the games
//                      their team won; the ranking is by matches won, then game difference.
//   scoring 'points' — classic Americano: play to a fixed total of points (e.g. 24: a 15-9 result gives 15 and 9).
// When there are more players than court places, players sit out in turn (fewest byes first).
import { PRESETS } from './scoring.js'

// ---------------------------------------------------------------- seeded random
export function rng(seed) {
  let s = (seed >>> 0) || 1
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffle(arr, rand) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

const key = (x, y) => (x < y ? `${x}|${y}` : `${y}|${x}`)

/** Id that cannot be guessed: shared links are only protected by it. */
export function newId(prefix) {
  const b = crypto.getRandomValues(new Uint8Array(12))
  return prefix + Date.now().toString(36) + [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

export function newTournament({ name = 'Padel tournament', format = 'americano', players, courts = 2,
  scoring = 'games', rules = PRESETS.race6, pointsPerMatch = 24, rounds = null, rated = false, profiles = null, seed = Date.now() % 1e9 }) {
  const list = players.map((p) => String(p).trim()).filter(Boolean)
  if (list.length < 4) throw new Error('At least 4 players are needed')
  if (new Set(list.map((p) => p.toLowerCase())).size !== list.length) throw new Error('Player names must be unique')
  const usable = Math.max(1, Math.min(Number(courts) || 1, Math.floor(list.length / 4)))
  const t = {
    id: newId('t'), name, format, players: list, courts: usable, scoring,
    rated: !!rated, profiles: rated ? { ...profiles } : null,   // profiles: { player name: registered player id }
    rules: scoring === 'games' ? { ...rules } : null,
    pointsPerMatch: scoring === 'points' ? Number(pointsPerMatch) || 0 : 0, seed, rounds: [], createdAt: new Date().toISOString(),
    plannedRounds: Number(rounds) || defaultRounds(list.length, usable, format, scoring),
  }
  if (format === 'americano') {
    for (let r = 0; r < t.plannedRounds; r++) t.rounds.push(americanoRound(t, r))
  } else {
    t.rounds.push(mexicanoRound(t))
  }
  return t
}

/** Points Americano: enough rounds for (about) everyone to partner everyone once.
 *  Games scoring (a real set per match, ~25-40 min): about 5 matches per player. */
export function defaultRounds(n, courts, format, scoring = 'games') {
  const perRound = courts * 4
  if (scoring === 'games') return Math.max(3, Math.ceil((5 * n) / perRound))
  if (format === 'mexicano') return Math.max(4, Math.min(10, n - 1))
  return Math.max(3, Math.ceil(((n - 1) * n) / perRound))
}

/** Courts to book: 4-7 players → 1 court, 8-15 → 2, 16-23 → 3 … (never more than everyone-plays). */
export function idealCourts(n) {
  if (n < 4) return 0
  return Math.min(Math.floor(n / 4), Math.floor(n / 8) + 1)
}

/** Courts on which nobody has to sit out. */
export const maxCourts = (n) => Math.floor(n / 4)

/** Players still taking part (players who left keep their results in the standings). */
export const activePlayers = (t) => t.players.filter((p) => !(t.retired || []).includes(p))

// ---------------------------------------------------------------- editing a running tournament
export const matchStarted = (m) => !!m.score || !!(m.live && m.live.pointsPlayed > 0)
export const roundStarted = (r) => r.matches.some(matchStarted)

/** Change the settings of a tournament, also while it is running. Started rounds and their results are never changed:
 *  rules apply to matches that have not started, and only rounds without any score are planned again (when players,
 *  courts or format change). `players`: [{ old: current name or null, name, active }]. */
export function editTournament(t, changes) {
  const n = structuredClone(t)
  const c = { name: n.name, format: n.format, courts: n.courts, rounds: n.plannedRounds, scoring: n.scoring,
    rules: n.rules, pointsPerMatch: n.pointsPerMatch, ...changes }
  const anyStarted = n.rounds.some(roundStarted)
  const list = (c.players || n.players.map((p) => ({ old: p, name: p, active: activePlayers(n).includes(p) })))
    .map((p) => ({ ...p, name: String(p.name || '').trim() }))
  if (list.some((p) => !p.name)) throw new Error('Every player needs a name')
  if (new Set(list.map((p) => p.name.toLowerCase())).size !== list.length) throw new Error('Player names must be unique')
  if (list.filter((p) => p.active).length < 4) throw new Error('At least 4 players are needed')
  if (c.scoring !== n.scoring && anyStarted) throw new Error('The match scoring cannot change after the first score')

  // keep everything up to the last round that has a score
  const kept = n.rounds.reduce((last, r, i) => (roundStarted(r) ? i + 1 : last), 0)
  const keptRounds = n.rounds.slice(0, kept)
  const appears = new Set(keptRounds.flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]))
  const listed = new Set(list.map((p) => p.old).filter(Boolean))
  for (const p of n.players) if (!listed.has(p) && appears.has(p)) throw new Error(`${p} already played — mark as left instead`)
  const gone = new Set(list.filter((p) => !p.active && p.old).map((p) => p.old))
  keptRounds.forEach((r, i) => r.matches.forEach((m) => {
    const left = [...m.a, ...m.b].find((p) => gone.has(p))
    if (left && !m.score) throw new Error(`${left} has an unfinished match in round ${i + 1} — finish or reset it first`)
  }))

  const before = activePlayers(n)
  const map = Object.fromEntries(list.filter((p) => p.old).map((p) => [p.old, p.name]))
  const nm = (p) => map[p] || p
  // a player who never appeared and is not active any more simply disappears
  const keep = list.filter((p) => p.active || (p.old && appears.has(p.old)))
  const active = keep.filter((p) => p.active)
  const samePlayers = active.length === before.length && active.every((p) => p.old && before.includes(p.old))
  const courts = Math.max(1, Math.min(Number(c.courts) || 1, Math.floor(active.length / 4)))
  const replan = !samePlayers || courts !== n.courts || c.format !== n.format

  for (const r of n.rounds) {
    r.byes = r.byes.map(nm)
    for (const m of r.matches) {
      m.a = m.a.map(nm)
      m.b = m.b.map(nm)
      if (m.live) m.live.names = [m.a.join(' & '), m.b.join(' & ')]
    }
  }
  n.name = String(c.name || '').trim() || n.name
  if (n.rated) {
    const linked = { ...c.profiles }
    n.profiles = Object.fromEntries(keep.map((p) => [p.name, (p.old && t.profiles[p.old]) || linked[p.name]]))
    const missing = keep.filter((p) => !n.profiles[p.name]).map((p) => p.name)
    if (missing.length) throw new Error(`Register first: ${missing.join(', ')}`)
    if (new Set(Object.values(n.profiles)).size !== keep.length) throw new Error('A player is entered twice')
  }
  n.players = keep.map((p) => p.name)
  n.retired = keep.filter((p) => !p.active).map((p) => p.name)
  n.courts = courts
  n.format = c.format
  n.scoring = c.scoring
  n.rules = c.scoring === 'games' ? { ...(c.rules || PRESETS.race6) } : null
  n.pointsPerMatch = c.scoring === 'points' ? Number(c.pointsPerMatch) || 0 : 0
  n.plannedRounds = Math.max(kept, 1, Math.min(60, Math.round(Number(c.rounds) || 0)) || defaultRounds(active.length, courts, c.format, c.scoring))
  if (replan) n.rounds = n.rounds.slice(0, kept)
  if (n.format === 'americano') {
    n.rounds = n.rounds.slice(0, n.plannedRounds)
    while (n.rounds.length < n.plannedRounds) n.rounds.push(americanoRound(n, n.rounds.length))
  } else {
    // Mexicano plans one round at a time, from the standings
    n.rounds = n.rounds.slice(0, Math.max(kept, 1))
    if (!n.rounds.length || (kept && kept === n.rounds.length && roundComplete(n.rounds[kept - 1]) && t.rounds.length > kept)) n.rounds.push(mexicanoRound(n))
  }
  return n
}

// ---------------------------------------------------------------- byes
function playedCounts(t, roundsLimit = t.rounds.length) {
  const played = Object.fromEntries(t.players.map((p) => [p, 0]))
  const byes = Object.fromEntries(t.players.map((p) => [p, 0]))
  for (const r of t.rounds.slice(0, roundsLimit)) {
    for (const m of r.matches) for (const p of [...m.a, ...m.b]) played[p]++
    for (const p of r.byes) byes[p]++
  }
  return { played, byes }
}

function pickActive(t, rand) {
  const need = t.courts * 4
  const { played, byes } = playedCounts(t)
  const lastByes = new Set(t.rounds.length ? t.rounds[t.rounds.length - 1].byes : [])
  // fewest games first; those who sat out last round get priority; random among equals
  const order = shuffle(activePlayers(t), rand).sort((x, y) => (played[x] - played[y]) || (byes[y] - byes[x]) ||
    (lastByes.has(y) - lastByes.has(x)))
  return { active: order.slice(0, need), byes: order.slice(need) }
}

// ---------------------------------------------------------------- Americano
function history(t) {
  const partners = {}
  const opponents = {}
  for (const r of t.rounds) {
    for (const m of r.matches) {
      partners[key(...m.a)] = (partners[key(...m.a)] || 0) + 1
      partners[key(...m.b)] = (partners[key(...m.b)] || 0) + 1
      for (const x of m.a) for (const y of m.b) opponents[key(x, y)] = (opponents[key(x, y)] || 0) + 1
    }
  }
  return { partners, opponents }
}

function cost(matches, h) {
  let c = 0
  for (const m of matches) {
    c += 100 * (h.partners[key(...m.a)] || 0) ** 2 + 100 * (h.partners[key(...m.b)] || 0) ** 2
    for (const x of m.a) for (const y of m.b) c += 3 * (h.opponents[key(x, y)] || 0) ** 2
  }
  return c
}

function americanoRound(t, index) {
  const rand = rng(t.seed + index * 7919)
  const { active, byes } = pickActive(t, rand)
  const h = history(t)
  let best = null
  let bestCost = Infinity
  for (let attempt = 0; attempt < 400 && bestCost > 0; attempt++) {
    const s = shuffle(active, rand)
    const matches = []
    for (let i = 0; i < s.length; i += 4) matches.push({ a: [s[i], s[i + 1]], b: [s[i + 2], s[i + 3]] })
    const c = cost(matches, h)
    if (c < bestCost) { bestCost = c; best = matches }
  }
  return { matches: best.map((m, i) => ({ court: i + 1, ...m, score: null })), byes }
}

// ---------------------------------------------------------------- Mexicano
function mexicanoRound(t) {
  const rand = rng(t.seed + t.rounds.length * 104729)
  const { active, byes } = pickActive(t, rand)
  let ordered
  if (!t.rounds.length) ordered = shuffle(active, rand)
  else {
    const rank = standings(t).map((s) => s.player)
    ordered = [...active].sort((x, y) => rank.indexOf(x) - rank.indexOf(y))
  }
  const matches = []
  for (let i = 0; i < ordered.length; i += 4) {
    const [p1, p2, p3, p4] = ordered.slice(i, i + 4)
    matches.push({ court: matches.length + 1, a: [p1, p4], b: [p2, p3], score: null })
  }
  return { matches, byes }
}

export function roundComplete(r) {
  return r.matches.every((m) => m.score && m.score.length === 2)
}

/** Total games per side of a finished (or running) engine match; a super tiebreak counts as one game. */
export function gamesOf(live) {
  const g = [0, 0]
  for (const set of live.sets) { g[0] += set.games[0]; g[1] += set.games[1] }
  return g
}

/** Save the live scoring state of a match; when the match is over its result becomes the score. */
export function setLive(t, roundIdx, courtIdx, live) {
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  m.live = live
  if (live && live.winner !== null) {
    m.score = gamesOf(live)
    m.sets = live.sets.map((x) => x.games)
    m.result = live.winner
  } else {
    m.score = null
    m.sets = null
    m.result = undefined
  }
  return n
}

/** Enter the set scores by hand, e.g. [[6, 4]] or [[6, 3], [4, 6]] (games mode). */
export function setSets(t, roundIdx, courtIdx, sets) {
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  const clean = (sets || []).map((x) => [Math.max(0, Number(x[0]) || 0), Math.max(0, Number(x[1]) || 0)])
    .filter((x) => x[0] || x[1])
  if (!clean.length) { m.score = null; m.sets = null; m.result = undefined; m.live = null; return n }
  const won = [0, 0]
  for (const [a, b] of clean) if (a !== b) won[a > b ? 0 : 1]++
  m.sets = clean
  m.score = clean.reduce((acc, [a, b]) => [acc[0] + a, acc[1] + b], [0, 0])
  m.result = won[0] === won[1] ? 'draw' : won[0] > won[1] ? 0 : 1
  m.live = null
  return n
}

/** Add the next round (Mexicano: from standings, Americano: one more balanced round). */
export function addRound(t) {
  if (t.rounds.length && !roundComplete(t.rounds[t.rounds.length - 1])) {
    throw new Error('Finish all scores of the current round first')
  }
  const n = structuredClone(t)
  n.rounds.push(n.format === 'mexicano' ? mexicanoRound(n) : americanoRound(n, n.rounds.length))
  n.plannedRounds = Math.max(n.plannedRounds, n.rounds.length)
  return n
}

/** Store a score. With a points-per-match format the other side is filled automatically. */
export function setScore(t, roundIdx, courtIdx, side, value) {
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  if (value === '' || value === null) { m.score = null; return n }
  const v = Math.max(0, Math.round(Number(value)))
  if (n.pointsPerMatch > 0) {
    const x = Math.min(v, n.pointsPerMatch)
    m.score = side === 0 ? [x, n.pointsPerMatch - x] : [n.pointsPerMatch - x, x]
  } else {
    const s = m.score ? [...m.score] : [0, 0]
    s[side] = v
    m.score = s
  }
  return n
}

/** Leaderboard: points scored, matches, wins/draws/losses, point difference, average. */
export function standings(t) {
  const rows = Object.fromEntries(t.players.map((p) => [p, { player: p, points: 0, against: 0, played: 0, won: 0,
    drawn: 0, lost: 0, byes: 0 }]))
  // sit-outs count only for rounds that have started (at least one score), not for the planned future
  const started = t.rounds.reduce((last, r, i) => (r.matches.some((m) => m.score) ? i : last), -1)
  t.rounds.forEach((r, i) => { if (i <= started) for (const p of r.byes) rows[p].byes++ })
  for (const r of t.rounds) {
    for (const m of r.matches) {
      if (!m.score) continue
      const [sa, sb] = m.score
      const res = m.result !== undefined && m.result !== null ? m.result : sa === sb ? 'draw' : sa > sb ? 0 : 1
      for (const [team, own, opp, side] of [[m.a, sa, sb, 0], [m.b, sb, sa, 1]]) {
        for (const p of team) {
          const row = rows[p]
          row.points += own
          row.against += opp
          row.played++
          if (res === 'draw') row.drawn++
          else if (res === side) row.won++
          else row.lost++
        }
      }
    }
  }
  return Object.values(rows).map((r) => ({ ...r, diff: r.points - r.against, avg: r.played ? r.points / r.played : 0 }))
    .sort(t.scoring === 'games'
      ? (x, y) => (y.won - x.won) || (y.drawn - x.drawn) || (y.diff - x.diff) || (y.points - x.points) || x.player.localeCompare(y.player)
      : (x, y) => (y.points - x.points) || (y.diff - x.diff) || (y.won - x.won) || x.player.localeCompare(y.player))
    .map((r, i) => ({ ...r, rank: i + 1 }))
}

/** How often each pair of players were partners — used to show schedule fairness. */
export function partnerMatrix(t) {
  return history(t).partners
}
