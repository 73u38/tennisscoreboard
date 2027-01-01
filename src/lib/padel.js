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
// Compensation ('average'): a player who played fewer matches than the others (sat out more often, joined later) gets,
// for every missing match, his own average per match — points/games, and in games scoring also wins and difference —
// so that the standings compare players fairly. Players who left the tournament are not compensated.
import { PRESETS } from './scoring.js'
import { _t } from './i18n.js'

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

export function newTournament({ name = _t('Padel tournament'), format = 'americano', players, courts = 2,
  scoring = 'games', rules = PRESETS.race6, pointsPerMatch = 24, rounds = null, rated = false, profiles = null, compensation = 'average',
  seed = Date.now() % 1e9 }) {
  const list = players.map((p) => String(p).trim()).filter(Boolean)
  if (list.length < 4) throw new Error(_t('At least 4 players are needed'))
  if (new Set(list.map((p) => p.toLowerCase())).size !== list.length) throw new Error(_t('Player names must be unique'))
  const usable = Math.max(1, Math.min(Number(courts) || 1, Math.floor(list.length / 4)))
  const t = {
    id: newId('t'), name, format, players: list, courts: usable, scoring, compensation: compensation === 'none' ? 'none' : 'average',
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
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  const c = { name: n.name, format: n.format, courts: n.courts, rounds: n.plannedRounds, scoring: n.scoring,
    rules: n.rules, pointsPerMatch: n.pointsPerMatch, compensation: n.compensation || 'none', ...changes }
  const anyStarted = n.rounds.some(roundStarted)
  const list = (c.players || n.players.map((p) => ({ old: p, name: p, active: activePlayers(n).includes(p) })))
    .map((p) => ({ ...p, name: String(p.name || '').trim() }))
  if (list.some((p) => !p.name)) throw new Error(_t('Every player needs a name'))
  if (new Set(list.map((p) => p.name.toLowerCase())).size !== list.length) throw new Error(_t('Player names must be unique'))
  if (list.filter((p) => p.active).length < 4) throw new Error(_t('At least 4 players are needed'))
  if (c.scoring !== n.scoring && anyStarted) throw new Error(_t('The match scoring cannot change after the first score'))

  // keep everything up to the last round that has a score
  const kept = n.rounds.reduce((last, r, i) => (roundStarted(r) ? i + 1 : last), 0)
  const keptRounds = n.rounds.slice(0, kept)
  const appears = new Set(keptRounds.flatMap((r) => [...r.byes, ...r.matches.flatMap((m) => [...m.a, ...m.b])]))
  const listed = new Set(list.map((p) => p.old).filter(Boolean))
  for (const p of n.players) if (!listed.has(p) && appears.has(p)) throw new Error(_t('{0} already played — mark as left instead', [p]))
  const gone = new Set(list.filter((p) => !p.active && p.old).map((p) => p.old))
  keptRounds.forEach((r, i) => r.matches.forEach((m) => {
    const left = [...m.a, ...m.b].find((p) => gone.has(p))
    if (left && !m.score) throw new Error(_t('{0} has an unfinished match in round {1} — finish or reset it first', [left, i + 1]))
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
    if (missing.length) throw new Error(_t('Register first: {0}', [missing.join(', ')]))
    if (new Set(Object.values(n.profiles)).size !== keep.length) throw new Error(_t('A player is entered twice'))
  }
  n.players = keep.map((p) => p.name)
  n.retired = keep.filter((p) => !p.active).map((p) => p.name)
  n.courts = courts
  n.format = c.format
  n.scoring = c.scoring
  n.compensation = c.compensation === 'average' ? 'average' : 'none'
  n.rules = c.scoring === 'games' ? { ...(c.rules || PRESETS.race6) } : null
  n.pointsPerMatch = c.scoring === 'points' ? Number(c.pointsPerMatch) || 0 : 0
  n.plannedRounds = Math.max(kept, 1, Math.min(MAX_ROUNDS, Math.round(Number(c.rounds) || 0)) || defaultRounds(active.length, courts, c.format, c.scoring))
  if (replan) n.rounds = n.rounds.slice(0, kept)
  n.joined = joinCredit(n, kept, active.filter((p) => !p.old || !before.includes(p.old)).map((p) => p.name),
    Object.fromEntries(Object.entries(n.joined || {}).map(([p, x]) => [nm(p), x])))
  if (!Object.keys(n.joined).length) delete n.joined
  if (n.format === 'americano') {
    n.rounds = n.rounds.slice(0, n.plannedRounds)
    while (n.rounds.length < n.plannedRounds) n.rounds.push(americanoRound(n, n.rounds.length))
  } else {
    // Mexicano plans one round at a time, from the standings
    n.rounds = n.rounds.slice(0, Math.max(kept, 1))
    if (!n.rounds.length || (kept && kept === n.rounds.length && roundComplete(n.rounds[kept - 1]) && t.rounds.length > kept)) n.rounds.push(mexicanoRound(n))
  }
  n.editedAt = stamp()
  return n
}

// ---------------------------------------------------------------- finishing
export const FINISHED = _t('The tournament is finished: scores can no longer be changed')

/** Close the tournament: from now on no score, round or setting can change. */
export function finishTournament(t) {
  if (t.finished) return t
  const n = structuredClone(t)
  n.finished = new Date().toISOString()
  n.lockAt = stamp()
  n.editedAt = n.lockAt
  return n
}

/** Open a finished tournament again (owner only, checked by the caller and by the security rules). */
export function reopenTournament(t) {
  if (!t.finished) return t
  const n = structuredClone(t)
  delete n.finished
  n.lockAt = stamp()
  n.editedAt = n.lockAt
  return n
}

// ---------------------------------------------------------------- several organisers
// Every change is stamped: matches with `at`, settings and new rounds with `editedAt`. When two organisers change the same
// tournament at the same time, mergeTournament keeps the newest settings and, court by court, the newest score.
let last = 0
/** Strictly increasing time stamp (two changes in the same millisecond stay in order). */
export const stamp = () => { last = Math.max(Date.now(), last + 1); return last }

// cup matches have an id (their pairs may not be known yet); social matches are the same match when the players are
const same = (x, y) => x && y && (x.id || y.id ? x.id === y.id : x.a.join() === y.a.join() && x.b.join() === y.b.join())

export function mergeTournament(local, remote) {
  if (!remote) return local
  if (!local) return remote
  const [base, other] = (remote.editedAt || 0) > (local.editedAt || 0) ? [remote, local] : [local, remote]
  const out = structuredClone(base)
  // finished or not: the later finish / reopen decides, also when the other phone changed something afterwards
  const lock = (remote.lockAt || 0) > (local.lockAt || 0) ? remote : local
  if (lock.finished) { out.finished = lock.finished; out.lockAt = lock.lockAt } else { delete out.finished; if (lock.lockAt) out.lockAt = lock.lockAt }
  // team match: the courts it is really played on; the venue may move it during the match (see setCourts in team.js)
  const moved = (remote.onCourtsAt || 0) > (local.onCourtsAt || 0) ? remote : local
  if (moved.onCourts) { out.onCourts = structuredClone(moved.onCourts); out.onCourtsAt = moved.onCourtsAt }
  // after finishing only scores entered before the finish still count
  const until = out.finished ? out.lockAt || 0 : Infinity
  const ok = (x) => (x.at || 0) <= until
  out.rounds.forEach((r, i) => r.matches.forEach((m, c) => {
    const o = other.rounds[i]?.matches[c]
    if (!same(m, o)) return
    const newer = (o.at || 0) > (m.at || 0)
    if (ok(m) && ok(o) ? newer : ok(o) || (!ok(m) && !newer)) r.matches[c] = structuredClone(o)
  }))
  return out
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

/** Somebody who joins (or returns) after some rounds counts from the next round: for the turns to sit out he starts just
 *  below the player with the fewest matches. So he plays at once, and does not have to catch up the rounds he missed.
 *  Returns { player name: matches he is taken to have played already }, only used to divide the turns. */
function joinCredit(t, kept, joining, old) {
  const { played } = playedCounts(t, kept)
  const sum = (p) => played[p] + (old[p] || 0)
  const others = activePlayers(t).filter((p) => !joining.includes(p)).map(sum)
  const out = Object.fromEntries(Object.entries(old).filter(([p]) => t.players.includes(p)))
  const start = others.length ? Math.min(...others) - 0.5 : 0
  for (const p of joining) if (start > sum(p)) out[p] = start - played[p]
  return out
}

function pickActive(t, rand) {
  const need = t.courts * 4
  const { played, byes } = playedCounts(t)
  for (const [p, x] of Object.entries(t.joined || {})) if (p in played) played[p] += x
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
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  m.live = live
  m.at = stamp()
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
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  m.at = stamp()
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

const MAX_ROUNDS = 60

/** Rounds the next addRounds makes: as many as the tournament was set up with (extra rounds do not raise the number).
 *  Mexicano always makes one, because every round is built from the standings after the one before. */
export function nextRounds(t) {
  if (t.format === 'mexicano') return 1
  return Math.max(1, Math.min(t.roundSet || t.plannedRounds || 1, MAX_ROUNDS - t.rounds.length))
}

/** Add the next `count` rounds (Mexicano: one, from the standings; Americano: more balanced rounds). */
export function addRounds(t, count = nextRounds(t)) {
  if (t.finished) throw new Error(FINISHED)
  if (t.rounds.length && !roundComplete(t.rounds[t.rounds.length - 1])) {
    throw new Error(_t('Finish all scores of the current round first'))
  }
  const n = structuredClone(t)
  if (n.format === 'mexicano') n.rounds.push(mexicanoRound(n))
  else {
    n.roundSet = n.roundSet || n.plannedRounds   // plannedRounds grows below: remember the number that was set
    for (let i = 0; i < count; i++) n.rounds.push(americanoRound(n, n.rounds.length))
  }
  n.plannedRounds = Math.max(n.plannedRounds, n.rounds.length)
  n.editedAt = stamp()
  return n
}

/** Add one round. */
export const addRound = (t) => addRounds(t, 1)

/** Store a score. With a points-per-match format the other side is filled automatically. */
export function setScore(t, roundIdx, courtIdx, side, value) {
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  const m = n.rounds[roundIdx].matches[courtIdx]
  m.at = stamp()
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

/** Leaderboard: points scored, matches, wins/draws/losses, point difference, average.
 *  With compensation, `comp` (points), `compWon` and `compDiff` are added for missing matches; `total` and `wins` include them. */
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
  const active = new Set(activePlayers(t))
  const most = Math.max(0, ...Object.values(rows).filter((r) => active.has(r.player)).map((r) => r.played))
  const out = Object.values(rows).map((r) => {
    const diff = r.points - r.against
    const missing = t.compensation === 'average' && active.has(r.player) && r.played ? most - r.played : 0
    const per = (x) => (missing ? (missing * x) / r.played : 0)
    const comp = per(r.points)
    const compWon = per(r.won)
    const compDrawn = per(r.drawn)
    const compDiff = per(diff)
    return { ...r, diff, avg: r.played ? r.points / r.played : 0, missing, comp, compWon, compDrawn, compDiff,
      total: r.points + comp, wins: r.won + compWon }
  })
  const eps = (x) => (Math.abs(x) < 1e-9 ? 0 : x)
  return out.sort(t.scoring === 'games'
    ? (x, y) => eps(y.wins - x.wins) || eps(y.drawn + y.compDrawn - x.drawn - x.compDrawn) || eps(y.diff + y.compDiff - x.diff - x.compDiff) || eps(y.total - x.total) || x.player.localeCompare(y.player)
    : (x, y) => eps(y.total - x.total) || eps(y.diff + y.compDiff - x.diff - x.compDiff) || (y.won - x.won) || x.player.localeCompare(y.player))
    .map((r, i) => ({ ...r, rank: i + 1 }))
}

/** 12 → "12", 12.333 → "12.3" */
export const num = (x) => (Math.abs(x - Math.round(x)) < 0.05 ? String(Math.round(x)) : x.toFixed(1))

/** How often each pair of players were partners — used to show schedule fairness. */
export function partnerMatrix(t) {
  return history(t).partners
}
