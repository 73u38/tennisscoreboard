// Padel skill rating, 0.5 (first time on court) … 7.0 (professional). Pure functions, no UI.
//
// Every rating is replayed from the list of finished matches, so correcting or clearing a score corrects all ratings.
//  - The player registers with a self-assessed level. The first CALIBRATION matches move the rating fast.
//  - Expected result = logistic curve of the difference between the two team averages
//    (equal teams 50%, one level stronger about 86%).
//  - change = K × weight × margin × (result − expected). A win never lowers and a loss never raises a rating;
//    beating a stronger pair gives more, losing to a weaker pair costs more. A draw moves both towards each other.

export const MIN = 0.5
export const MAX = 7
export const CALIBRATION = 5
const SPREAD = 1.25
const K_CALIBRATION = [0.6, 0.5, 0.4, 0.35, 0.3]
const K_SETTLED = 0.15

export const LEVELS = [
  [0.5, 'First steps', 'Never or hardly played'],
  [1, 'Beginner', 'Learning to keep the ball in play'],
  [1.5, 'Beginner +', 'Short rallies, starting to use the glass'],
  [2, 'Lower intermediate', 'Regular rallies, basic volleys and serve'],
  [2.5, 'Lower intermediate +', 'Plays off the back glass, some lobs'],
  [3, 'Intermediate', 'Controls direction, knows when to go to the net'],
  [3.5, 'Intermediate +', 'Consistent volleys and lobs, first bandejas'],
  [4, 'Upper intermediate', 'Reliable bandeja, good positions, few errors'],
  [4.5, 'Upper intermediate +', 'Varies pace and spin, vibora, plays club events'],
  [5, 'Advanced', 'Strong in attack and defence, wins club events'],
  [5.5, 'Advanced +', 'Regional tournaments, complete shot range'],
  [6, 'Expert', 'National level'],
  [6.5, 'Semi-pro', 'International tournaments'],
  [7, 'Professional', 'Pro tour'],
]

const r2 = (v) => Math.round(v * 100) / 100
export const clamp = (v) => Math.max(MIN, Math.min(MAX, v))
export const levelName = (rating) => LEVELS.reduce((name, [min, n]) => (rating >= min ? n : name), LEVELS[0][1])
export const expected = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / SPREAD))

/** What the players confirm: teams and score. A corrected score has another signature, so old votes do not count. */
export const signature = (m) => JSON.stringify([m.a, m.b, m.sets || m.score, m.result])
export function myVote(m, uid) {
  const v = m.votes?.[uid]
  return v === `ok:${signature(m)}` ? 'ok' : v === `no:${signature(m)}` ? 'no' : null
}
/** Online matches count when all four players confirmed the same score. */
export function matchStatus(m) {
  const ids = [...m.a, ...m.b]
  const ok = ids.filter((x) => myVote(m, x) === 'ok')
  const no = ids.filter((x) => myVote(m, x) === 'no')
  const waiting = ids.filter((x) => !myVote(m, x))
  return { ok, no, waiting, state: no.length ? 'disputed' : waiting.length ? 'waiting' : 'confirmed' }
}
export const counts = (m) => !m.online || matchStatus(m).state === 'confirmed'

export function newPlayer(name, start, players = []) {
  const clean = String(name || '').trim()
  if (!clean) throw new Error('Enter a name')
  if (players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) throw new Error(`${clean} is already registered`)
  const s = Number(start)
  if (!(s >= MIN && s <= MAX)) throw new Error('Choose a starting level')
  return { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: clean, start: s, createdAt: new Date().toISOString() }
}

/** Replays all matches. Returns { [id]: { rating, start, played, won, drawn, lost, calibrating, history: [...] } }. */
export function computeRatings(players, matches) {
  const out = Object.fromEntries(players.map((p) => [p.id, { id: p.id, name: p.name, start: p.start, rating: p.start, played: 0,
    won: 0, drawn: 0, lost: 0, calibrating: true, history: [] }]))
  const ordered = matches.filter((m) => counts(m) && [...m.a, ...m.b].every((id) => out[id]))
    .sort((x, y) => x.date.localeCompare(y.date) || (x.order ?? 0) - (y.order ?? 0) || x.id.localeCompare(y.id))
  for (const m of ordered) {
    const avg = (ids) => ids.reduce((s, id) => s + out[id].rating, 0) / ids.length
    const rating = [avg(m.a), avg(m.b)]
    const win = expected(rating[0], rating[1])
    const total = m.score[0] + m.score[1]
    const margin = 0.8 + 0.4 * (total ? Math.abs(m.score[0] - m.score[1]) / total : 0)
    const weight = Math.max(0.5, Math.min(1, total / (m.points ? 24 : 8)))
    const changes = []
    for (const [side, ids] of [[0, m.a], [1, m.b]]) {
      const result = m.result === 'draw' ? 0.5 : m.result === side ? 1 : 0
      const exp = side === 0 ? win : 1 - win
      for (const id of ids) {
        const k = K_CALIBRATION[out[id].played] ?? K_SETTLED
        let d = k * weight * margin * (result - exp)
        if (result === 1) d = Math.max(0.01, d)
        if (result === 0) d = Math.min(-0.01, d)
        changes.push([id, side, result, exp, d])
      }
    }
    for (const [id, side, result, exp, d] of changes) {
      const p = out[id]
      const before = p.rating
      p.rating = r2(clamp(before + d))
      p.played++
      if (result === 1) p.won++
      else if (result === 0) p.lost++
      else p.drawn++
      p.calibrating = p.played < CALIBRATION
      const [mine, theirs] = side === 0 ? [m.a, m.b] : [m.b, m.a]
      p.history.push({ matchId: m.id, date: m.date, event: m.event, round: m.round, result: ['L', 'D', 'W'][result * 2],
        partner: mine.filter((x) => x !== id), opponents: theirs, expected: exp, before, after: p.rating,
        change: r2(p.rating - before), sets: (m.sets || [m.score]).map((s) => (side === 0 ? s : [s[1], s[0]])) })
    }
  }
  return out
}

/** Copies the finished matches of a rated tournament into the match list (adds, updates, and removes cleared scores). */
export function recordTournament(matches, t, now = new Date().toISOString()) {
  const owner = t.owner && Object.values(t.profiles || {}).includes(t.owner) ? t.owner : null
  if (!t.rated || !t.profiles) return matches
  const old = Object.fromEntries(matches.map((m) => [m.id, m]))
  const rest = matches.filter((m) => m.tournament !== t.id)
  const mine = []
  t.rounds.forEach((r, ri) => r.matches.forEach((m, ci) => {
    if (!m.score) return
    const ids = (team) => team.map((n) => t.profiles[n])
    const a = ids(m.a)
    const b = ids(m.b)
    if (![...a, ...b].every(Boolean)) return
    const id = `${t.id}:${ri}:${ci}`
    const result = m.result ?? (m.score[0] === m.score[1] ? 'draw' : m.score[0] > m.score[1] ? 0 : 1)
    const rec = { id, tournament: t.id, event: t.name, round: ri + 1, order: ri * 100 + ci, date: old[id]?.date || now, a, b,
      score: m.score, sets: m.sets || null, points: t.scoring === 'points', result }
    if (t.owner) {
      // online: everybody has to confirm; the organiser who plays himself confirms by entering the score
      rec.online = true
      rec.votes = { ...old[id]?.votes }
      if (owner && [...a, ...b].includes(owner) && !myVote(rec, owner)) rec.votes[owner] = `ok:${signature(rec)}`
    }
    mine.push(rec)
  }))
  return [...rest, ...mine]
}
