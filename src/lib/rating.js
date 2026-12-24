import { _t } from './i18n.js'
import { resolve } from './cup.js'
// Padel skill rating, 0.5 (first time on court) … 7.0 (professional). Pure functions, no UI.
//
// Every rating is replayed from the list of finished matches, so correcting or clearing a score corrects all ratings.
//  - The player registers with a self-assessed level. That level is only a first guess: the player is "calibrating"
//    and the level is provisional until the results confirm it (auto calibration, 2.44.0).
//  - Hybrid of win/loss (Elo) and points won (DUPR style), half each:
//      performance = ½ × result (win 1, draw ½, loss 0) + ½ × share of the games (points in Americano) won
//      expected    = ½ × chance to win + ½ × expected share of the games
//    Chance to win and expected share are logistic curves of the difference between the two team averages
//    (equal teams 50%; one level stronger: wins about 86% of the matches and about 66% of the games).
//  - change = K × weight × (performance − expected); a gain is 3% larger (WIN_BONUS) so that a club whose players
//    improve does not slowly sink (plain Elo only moves points around). Every match moves the rating: a win at least
//    +0.01, a loss at least −0.01, unless the loser played clearly better than expected (a close loss against a much
//    stronger pair), which then gains at least +0.01. Beating a stronger pair gives more, losing to a weaker pair costs more.
//
// Auto calibration (Glicko / Dota MMR style):
//  - Every player has an uncertainty (in levels): U_START 1.0 at registration, never below U_MIN.
//  - Surprise = how far the share of games is from the expected share (0 … 1). Up to NOISE it is a normal result and
//    the uncertainty shrinks by SHRINK; a bigger surprise shrinks it less, and a big one makes it grow again.
//  - While calibrating, K goes from K_START (uncertainty 1.0) down to K_PLAYER (uncertainty U_MIN), and a surprising
//    result multiplies it by up to BOOST_MAX. A strong player who registers too low (a "smurf") reaches the real
//    level in 2 to 3 matches; a player whose results match the guess leaves calibration after CALIBRATION matches.
//  - Calibration ends when the uncertainty is at most U_DONE after at least CALIBRATION matches, or after
//    CALIBRATION_MAX matches. After calibration K is K_PLAYER, as before 2.44.0.
//  - Long break (owner, 2026-12-24): from IDLE_FROM days without a counted match the uncertainty has grown again (at most
//    U_IDLE) and a settled player gets a comeback weight: 30 days 1/6, 90 days ½, IDLE_FULL days or more 1. That is the part
//    of the calibration K (for that uncertainty and surprise) used instead of K_PLAYER, so a short break changes little and a
//    long one a lot. It fades with every match (1 to 3 normal results). The rating itself never drops from a break, only the
//    next results move it more. This is hidden: no page shows the uncertainty or the comeback weight.
// Anti smurf (only for admins, never shown on public pages): a player is flagged when the rating climbs at least
// CLIMB levels within CLIMB_WINDOW matches, falls as fast (registered far too high: 'drop', 2.79.0), or after UPSETS big wins in a row (games share at least UPSET_SHARE) against
// a pair the player had at most UPSET_CHANCE to beat. A flag stays active for FLAG_KEEP matches. levelEligible() keeps
// calibrating and flagged players out of anything limited to a level.

export const MIN = 0.5
export const MAX = 7
/** Highest starting level a player may choose alone; above it the player starts here until an administrator approves the wish
 *  (owner, 2026-12-24; was 4.0). Also in firestore.rules. */
export const START_MAX = 3.5
/** What a new account stores for the chosen level: { start } or { start: START_MAX, startWish }. */
export const startFields = (level) => (Number(level) > START_MAX ? { start: START_MAX, startWish: Number(level) } : { start: Number(level) })
/** Fewest matches before calibration can end (with results as expected, 3 matches are enough). */
export const CALIBRATION = 3
/** Calibration always ends after this many matches, however surprising the results. */
export const CALIBRATION_MAX = 10
const SPREAD = 1.25
const GAME_SPREAD = 3.5
const MIX = 0.5
const K_START = 0.6
const K_SETTLED = 0.15
const K_PLAYER = 0.2
const WIN_BONUS = 1.03
export const U_START = 1
export const U_MIN = 0.15
export const U_DONE = 0.4
/** Days without a match from which a break counts, and from which it counts fully. */
export const IDLE_FROM = 30
export const IDLE_FULL = 180
/** Growth of the uncertainty in a break (variance a day), and the most a break can bring it to. */
const IDLE_VAR = 0.0023
export const U_IDLE = 0.7
/** What a normal result leaves of the comeback weight, the most any result leaves, and when it is over. */
const FADE = 0.4
const FADE_MAX = 0.8
const COMEBACK_MIN = 0.1
const SHRINK = 0.72
const NOISE = 0.15
const GROW = 2
const BOOST = 6
const BOOST_MAX = 3
const MAX_CHANGE = 1
export const CLIMB = 1
export const CLIMB_WINDOW = 5
export const UPSETS = 3
const UPSET_CHANCE = 0.25
const UPSET_SHARE = 0.6
export const FLAG_KEEP = 10

export const LEVELS = [
  [0.5, _t('Never or hardly played')],
  [1, _t('Learning to keep the ball in play')],
  [1.5, _t('Short rallies, starting to use the glass')],
  [2, _t('Regular rallies, basic volleys and serve')],
  [2.5, _t('Plays off the back glass, some lobs')],
  [3, _t('Controls direction, knows when to go to the net')],
  [3.5, _t('Consistent volleys and lobs, first bandejas')],
  [4, _t('Reliable bandeja, good positions, few errors')],
  [4.5, _t('Varies pace and spin, vibora, plays club events')],
  [5, _t('Strong in attack and defence, wins club events')],
  [5.5, _t('Regional tournaments, complete shot range')],
  [6, _t('National level')],
  [6.5, _t('International tournaments')],
  [7, _t('Pro tour')],
]

/** Tiers of the level, lowest first (owner, 2026-12-24): one per whole level. Only a name and a colour, the rating does not
 *  use them. The names stand on the Ratings page only; a lineup shows the number in the colour. Same names in every language. */
export const TIERS = [
  { key: 'rookie', name: 'Rookie', min: MIN },
  { key: 'beginner', name: 'Beginner', min: 1 },
  { key: 'bronze', name: 'Bronze', min: 2 },
  { key: 'silver', name: 'Silver', min: 3 },
  { key: 'gold', name: 'Gold', min: 4 },
  { key: 'platinum', name: 'Platinum', min: 5 },
  { key: 'world', name: 'World Player', min: 6 },
]
export const tierOf = (rating) => TIERS.findLast((t) => rating >= t.min) || TIERS[0]

const r2 = (v) => Math.round(v * 100) / 100
export const clamp = (v) => Math.max(MIN, Math.min(MAX, v))
export const expected = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / SPREAD))
/** Expected share of the games (or points) for the team rated ra against rb. */
export const expectedShare = (ra, rb) => 1 / (1 + 10 ** ((rb - ra) / GAME_SPREAD))

/** What the players confirm: teams and score. A corrected score has another signature, so old votes do not count. */
export const signature = (m) => JSON.stringify([m.a, m.b, m.sets || m.score, m.result])
export function myVote(m, uid) {
  const v = m.votes?.[uid]
  return v === `ok:${signature(m)}` ? 'ok' : v === `no:${signature(m)}` ? 'no' : null
}
/** A set of a team match also counts AUTO_HOURS after its score was entered when nobody disputed it (owner, 2026-12-22).
 *  Older results, and matches of four single players, still need all four confirmations. */
export const AUTO_HOURS = 24
const AUTO_FROM = '2026-12-22'
/** When a waiting result counts by itself (ms), null when it never does. A corrected score starts again. */
export const autoAt = (m) => (m.online && (m.group || m.auto) && m.date >= AUTO_FROM ? Date.parse(m.scoredAt || m.date) + AUTO_HOURS * 3600000 : null)
/** Online matches count when all four players confirmed the same score, or by themselves (auto, see autoAt). */
export function matchStatus(m, now = Date.now()) {
  const ids = [...m.a, ...m.b]
  const ok = ids.filter((x) => myVote(m, x) === 'ok')
  const no = ids.filter((x) => myVote(m, x) === 'no')
  const waiting = ids.filter((x) => !myVote(m, x))
  const at = autoAt(m)
  const auto = !no.length && waiting.length > 0 && at !== null && now >= at
  return { ok, no, waiting, auto, autoAt: at, state: no.length ? 'disputed' : waiting.length && !auto ? 'waiting' : 'confirmed' }
}
export const counts = (m) => !m.online || matchStatus(m).state === 'confirmed'

export function newPlayer(name, start, players = []) {
  const clean = String(name || '').trim()
  if (!clean) throw new Error(_t('Enter a name'))
  if (players.some((p) => p.name.toLowerCase() === clean.toLowerCase())) throw new Error(_t('{0} is already registered', [clean]))
  const s = Number(start)
  if (!(s >= MIN && s <= MAX)) throw new Error(_t('Choose a starting level'))
  return { id: `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: clean, start: s, createdAt: new Date().toISOString() }
}

/** K while calibrating: K_START at uncertainty 1.0 down to K_PLAYER at U_MIN. */
const kFor = (u) => K_PLAYER + (K_START - K_PLAYER) * Math.max(0, Math.min(1, (u - U_MIN) / (U_START - U_MIN)))
/** Bigger K for a surprising result while calibrating (1 … BOOST_MAX). */
const boost = (surprise) => Math.min(BOOST_MAX, 1 + BOOST * Math.max(0, surprise - NOISE))
/** New uncertainty after a match with this surprise. */
export const nextUncertainty = (u, surprise) => Math.max(U_MIN, Math.min(U_START, u * (SHRINK + GROW * Math.max(0, surprise - NOISE))))

/** Uncertainty after `days` without a match (Glicko: the variance grows with time). Never lower than before the break. */
export const idleUncertainty = (u, days) => (days >= IDLE_FROM ? Math.max(u, Math.min(U_IDLE, Math.sqrt(u * u + IDLE_VAR * days))) : u)
/** Comeback weight (0 … 1) of the first match after `days` without one. */
export const comebackWeight = (days) => (days >= IDLE_FROM ? Math.min(1, days / IDLE_FULL) : 0)
const daysBetween = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000

/** One match of player `id`, for the match history: a single match, or all sets of a team match together (owner, 2026-12-24).
 *  records: the sets that decide the result (also those of other pairs); parts: the entries of the sets this player played.
 *  Returns { matchId, date, event, n (players a side of a team match), result: 'W' | 'D' | 'L', or null while a team match is
 *  not decided, games and won (a team match: [own team, other team]), partner, opponents, sets, change (sum), parts }. */
function matchEntry(id, records, parts) {
  const first = records[0]
  const mine = records.find((m) => [...m.a, ...m.b].includes(id))
  const side = mine.a.includes(id) ? 0 : 1
  const own = (x) => (side === 0 ? x : [x[1], x[0]])
  const uniq = (key) => [...new Set(parts.flatMap((h) => h[key]))]
  const entry = { matchId: first.group || first.id, date: parts[0].date, event: parts[0].event, result: parts[0].result,
    partner: uniq('partner'), opponents: uniq('opponents'), sets: parts.flatMap((h) => h.sets),
    change: parts.some((h) => h.change === null) ? null : r2(parts.reduce((s, h) => s + h.change, 0)), parts }
  if (!first.group || !first.team) return entry
  const { n, legs, winBy, bestOf } = first.team
  const res = teamResult(records.filter((m) => !m.decider), n, records.find((m) => m.decider), { legs, winBy, bestOf })
  return { ...entry, n, result: res.winner === null ? null : res.winner === side ? 'W' : 'L', games: own(res.games), won: own(res.won) }
}

/** Replays all matches. Returns { [id]: { rating, start, played, won, drawn, lost, calibrating, uncertainty, comeback, flags,
 *  flagged, history: [...] } }. uncertainty and comeback (weight after a long break) are internal: never show them to players.
 *  The sets of one team match (same `group`) are one step: they are calculated from the ratings before the team match,
 *  count once for calibration and change the rating by `factor` (0.5) each. A super tie-break (`decider`) changes no rating.
 *  history: one entry per set of a team match (or per single match); results: one entry per match (see matchEntry), which is
 *  also what played, won, drawn and lost count.
 *  flags: [{ kind: 'climb' | 'drop' | 'upsets', matchId, date, step, value }] (for admins); flagged: a flag in the last FLAG_KEEP steps. */
export function computeRatings(players, matches) {
  const out = Object.fromEntries(players.map((p) => [p.id, { id: p.id, name: p.name, start: p.start, rating: p.start, played: 0,
    won: 0, drawn: 0, lost: 0, steps: 0, calibrating: true, uncertainty: U_START, comeback: 0, flags: [], flagged: false, history: [], results: [] }]))
  const trail = Object.fromEntries(players.map((p) => [p.id, [p.start]]))   // rating after every step, start first
  const last = {}                                                           // date of the latest match of every player
  const streak = Object.fromEntries(players.map((p) => [p.id, 0]))          // big wins in a row against a much stronger pair
  const ordered = matches.filter((m) => counts(m) && !m.decider && [...m.a, ...m.b].every((id) => out[id]))
    .sort((x, y) => x.date.localeCompare(y.date) || (x.order ?? 0) - (y.order ?? 0) || x.id.localeCompare(y.id))
  // every counted set of a team match, with the super tie-break: they decide who won it
  const counted = {}
  for (const m of matches) if (m.group && counts(m)) (counted[m.group] ||= []).push(m)
  // one unit = a single match, or all sets of one team match (placed where its first set is)
  const units = []
  const byGroup = {}
  for (const m of ordered) {
    if (!m.group) units.push([m])
    else if (byGroup[m.group]) byGroup[m.group].push(m)
    else units.push((byGroup[m.group] = [m]))
  }
  for (const unit of units) {
    const changes = []
    const ids = [...new Set(unit.flatMap((m) => [...m.a, ...m.b]))]
    const surprises = Object.fromEntries(ids.map((id) => [id, []]))
    for (const id of ids) {
      const p = out[id]
      const away = last[id] ? daysBetween(last[id], unit[0].date) : 0
      p.uncertainty = r2(idleUncertainty(p.uncertainty, away))
      if (!p.calibrating) p.comeback = Math.max(p.comeback, comebackWeight(away))
      last[id] = unit.at(-1).date
    }
    for (const m of unit) {
      const avg = (ids) => ids.reduce((s, id) => s + out[id].rating, 0) / ids.length
      const win = expected(avg(m.a), avg(m.b))
      const games = expectedShare(avg(m.a), avg(m.b))
      const total = m.score[0] + m.score[1]
      const weight = Math.max(0.5, Math.min(1, total / (m.points ? 24 : 8))) * (m.factor ?? 1)
      for (const [side, ids] of [[0, m.a], [1, m.b]]) {
        const result = m.result === 'draw' ? 0.5 : m.result === side ? 1 : 0
        const exp = side === 0 ? win : 1 - win
        const share = total ? m.score[side] / total : 0.5
        const expShare = side === 0 ? games : 1 - games
        const surprise = Math.abs(share - expShare)
        const perf = MIX * result + (1 - MIX) * share
        const target = MIX * exp + (1 - MIX) * expShare
        for (const id of ids) {
          const p = out[id]
          surprises[id].push(surprise)
          const fast = kFor(p.uncertainty) * boost(surprise)
          const k = p.calibrating ? fast : K_PLAYER + (fast - K_PLAYER) * p.comeback
          const step = 0.01 * (m.factor ?? 1)
          const cap = MAX_CHANGE * (m.factor ?? 1)
          let d = k * weight * (perf - target)
          if (d > 0) d *= WIN_BONUS
          d = Math.max(-cap, Math.min(cap, d))
          if (result === 1) d = Math.max(step, d)
          if (result === 0) d = d >= step / 2 ? Math.max(step, d) : Math.min(-step, d)
          changes.push([m, id, side, result, exp, share, d, p.calibrating])
        }
      }
    }
    for (const [m, id, side, result, exp, share, d, calibrating] of changes) {
      const p = out[id]
      const before = p.rating
      p.rating = r2(clamp(before + d))
      // a big win against a pair the player had little chance to beat
      streak[id] = result === 1 && exp <= UPSET_CHANCE && share >= UPSET_SHARE ? streak[id] + 1 : 0
      if (streak[id] >= UPSETS) {
        p.flags.push({ kind: 'upsets', matchId: m.id, date: m.date, step: p.steps + 1, value: streak[id] })
        streak[id] = 0
      }
      const [mine, theirs] = side === 0 ? [m.a, m.b] : [m.b, m.a]
      p.history.push({ matchId: m.id, date: m.date, event: m.event, round: m.round, result: ['L', 'D', 'W'][result * 2],
        partner: mine.filter((x) => x !== id), opponents: theirs, expected: exp, before, after: p.rating,
        change: r2(p.rating - before), sets: (m.sets || [m.score]).map((s) => (side === 0 ? s : [s[1], s[0]])),
        ...(calibrating ? { calibrating: true } : {}), ...(m.group ? { team: true } : {}) })
    }
    const all = unit[0].group ? counted[unit[0].group] : unit
    for (const id of ids) {
      const p = out[id]
      const parts = p.history.slice(-surprises[id].length)
      const entry = { ...matchEntry(id, all, parts), before: parts[0].before, after: p.rating, ...(parts[0].calibrating ? { calibrating: true } : {}) }
      p.results.push(entry)
      p.played++
      if (entry.result === 'W') p.won++
      else if (entry.result === 'L') p.lost++
      else if (entry.result === 'D') p.drawn++
      const s = surprises[id].reduce((a, b) => a + b, 0) / surprises[id].length
      p.steps++
      p.uncertainty = r2(nextUncertainty(p.uncertainty, s))
      if (p.calibrating && ((p.steps >= CALIBRATION && p.uncertainty <= U_DONE) || p.steps >= CALIBRATION_MAX)) p.calibrating = false
      p.comeback *= Math.min(FADE_MAX, FADE + GROW * Math.max(0, s - NOISE))
      if (p.comeback < COMEBACK_MIN) p.comeback = 0
      const t = trail[id]
      t.push(p.rating)
      const recent = t.slice(-CLIMB_WINDOW - 1)
      for (const [kind, moved] of [['climb', p.rating - Math.min(...recent)], ['drop', Math.max(...recent) - p.rating]]) {
        const prev = p.flags.filter((f) => f.kind === kind).at(-1)
        if (moved >= CLIMB - 1e-9 && !(prev && p.steps - prev.step < CLIMB_WINDOW)) {
          p.flags.push({ kind, matchId: unit.at(-1).id, date: unit.at(-1).date, step: p.steps, value: r2(moved) })
        }
      }
      p.flagged = p.flags.some((f) => p.steps - f.step < FLAG_KEEP)
    }
  }
  return out
}

/** May this player enter a match, tournament or league limited to a level? Not while calibrating or flagged. */
export const levelEligible = (r) => !!r && !r.calibrating && !r.flagged

// ---------------------------------------------------------------- Startomic (team matches in fixed formats)
/** Standard sizes: Duo 2, Trio 3, Quatro 4, Sextet 6 a side (names in brand.js). A city brand may also use 5 and 7 to 10. */
export const TEAM_FORMATS = [2, 3, 4, 6]
export const TEAM_SIZES = [2, 3, 4, 5, 6, 7, 8, 9, 10]
/** Accepted when reading stored matches (2.12.0 allowed 3 … 10 a side); a roster holds up to TEAM_MAX accounts. */
export const TEAM_MIN = 2
export const TEAM_MAX = 10
/** Most accounts in a new or changed roster: 10 (a city brand may set fewer, Startomic 8 = Sextet 6 + 2 substitutes). */
export const ROSTER_MAX = 100   // no real limit (owner 2026-12-21: unlimited); 100 only keeps a team document small
export const TEAM_FACTOR = 0.5
const TEAM_K = [0.4, 0.35, 0.3, 0.25, 0.2]

/** Most sets of a Duo match (owner, 2026-12-22: 3, was 4). */
export const DUO_SETS = 3
/** New Duo matches are best of 3 (owner, 2026-12-22): over as soon as a pair has won 2 sets. 0: every set is played, as in the
 *  other formats and in Duo matches made before 2.72.0. Stored in the match as team.bestOf. */
export const teamBestOf = (n, legs = 2) => (n === 2 && legs !== 1 ? DUO_SETS : 0)
/** How a new team match is won: Duo by most sets (owner, 2026-12-22), the others by most games unless a brand says otherwise.
 *  The rule is stored in the match, so matches made before keep the rule they were made with. */
export const teamWinBy = (n, winBy = 'games') => (n === 2 || winBy === 'sets' ? 'sets' : 'games')

/** Pairs of one round for N players a team: (1,2) (2,3) … (N,1), as waves of sets without a shared player
 *  (played at the same time on different courts). Returns [[[i, j], …], …] with 0-based player positions.
 *  Duo has a single pair, which plays DUO_SETS sets: two in round 1, the rest in round 2. */
export function teamWaves(n) {
  if (!(n >= TEAM_MIN && n <= TEAM_MAX)) throw new Error(_t('A team match needs {0} to {1} players a team', [TEAM_MIN, TEAM_MAX]))
  if (n === 2) return [[[0, 1]], [[0, 1]]]
  const pairs = Array.from({ length: n }, (_, i) => [i, (i + 1) % n])
  if (n === 3) return pairs.map((p) => [p])                          // one court: AB, BC, CA
  if (n === 4) return [[[0, 1], [2, 3]], [[0, 3], [2, 1]]]           // Quatro: A1A2, A3A4, then A1A4, A3A2
  const odd = pairs.filter((_, i) => i % 2 === 0 && !(n % 2 && i === n - 1))
  const even = pairs.filter((_, i) => i % 2 === 1)
  return n % 2 ? [odd, even, [pairs[n - 1]]] : [odd, even]
}

/** Quatro (owner's poster, 2026-12-21): places 1 and 3 play left, 2 and 4 right, so every pair is one left + one right
 *  player. Set 1: A1A2 x B1B2, A3A4 x B3B4. Set 2: A1A4 x B1B4, A3A2 x B3B2. Set 3: A1A2 x B3B2, A3A4 x B1B4.
 *  Set 4: A1A4 x B1B2, A3A2 x B3B4. Every player plays 4 sets against changing opponents. */
export const QUATRO_SETS = [
  [{ a: [0, 1], b: [0, 1] }, { a: [2, 3], b: [2, 3] }],
  [{ a: [0, 3], b: [0, 3] }, { a: [2, 1], b: [2, 1] }],
  [{ a: [0, 1], b: [2, 1] }, { a: [2, 3], b: [0, 3] }],
  [{ a: [0, 3], b: [0, 1] }, { a: [2, 1], b: [2, 3] }],
]

/** Side of a lineup place in Quatro: 'left' (places 1, 3) or 'right' (2, 4); null in the other formats. */
export const teamSide = (n, i) => (n === 4 ? (i % 2 ? 'right' : 'left') : null)

/** Who meets whom in round `leg` (1 or 2): waves of { a, b } (places of each team's pair). The other team's pair has the
 *  same numbers and round 2 repeats round 1 (Duo: only its third set), except in Quatro (sets 1-2, then 3-4 of QUATRO_SETS). */
export const teamMatchups = (n, leg = 1) => (n === 4 ? QUATRO_SETS.slice((leg - 1) * 2, leg * 2).map((w) => w.map((x) => ({ a: [...x.a], b: [...x.b] })))
  : teamWaves(n).slice(0, n === 2 && leg === 2 ? DUO_SETS - 2 : undefined).map((wave) => wave.map((a) => ({ a, b: a }))))

/** Sets of a complete team match (two rounds), and the courts it needs at the same time. */
export const teamSets = (n, legs = 2) => (n === 2 ? (legs === 1 ? 2 : DUO_SETS) : n * (legs === 1 ? 1 : 2))
export const teamCourts = (n) => Math.max(...teamWaves(n).map((w) => w.length))

/** Result of one team match from its sets (records of one group): most games, then most sets, then the super tie-break.
 *  total: sets of this match when it was made with more than the format has now (Duo before 2.60.0).
 *  bestOf: the match is complete once a team has won more than half of these sets (0: all sets are played).
 *  winner: 0 | 1 | null (not decided yet: sets missing or a super tie-break is needed). */
export function teamResult(sets, n, decider = null, { legs = 2, winBy = 'games', bestOf = 0, total = teamSets(n, legs) } = {}) {
  const games = [0, 0]
  const won = [0, 0]
  for (const m of sets) {
    games[0] += m.score[0]; games[1] += m.score[1]
    if (m.result === 0 || m.result === 1) won[m.result]++
  }
  const complete = sets.length >= total || (bestOf > 0 && Math.max(...won) > bestOf / 2)
  let winner = null
  let by = null
  if (complete) {
    const order = winBy === 'sets' ? [['sets', won], ['games', games]] : [['games', games], ['sets', won]]
    for (const [k, x] of order) if (winner === null && x[0] !== x[1]) { winner = x[0] > x[1] ? 0 : 1; by = k }
    if (winner === null && decider && (decider.result === 0 || decider.result === 1)) { winner = decider.result; by = 'decider' }
  }
  return { games, won, complete, needsDecider: complete && games[0] === games[1] && won[0] === won[1], winner, by }
}

/** Team ratings, replayed from the confirmed sets of all team matches. Every format (players a side) has its own rating,
 *  which starts at the team's starting level.
 *  teams: [{ id, name, start }]. Returns { [teamId]: { id, name, start, formats: { [n]: { n, rating, played, won, lost, history } } } }. */
export function computeTeamRatings(teams, matches) {
  const out = Object.fromEntries(teams.map((t) => [t.id, { id: t.id, name: t.name, start: t.start, formats: {} }]))
  const fmt = (id, n) => (out[id].formats[n] ||= { n, rating: out[id].start, played: 0, won: 0, lost: 0, history: [] })
  const groups = {}
  for (const m of matches) if (m.group && m.team) (groups[m.group] ||= []).push(m)
  const done = []
  for (const [id, list] of Object.entries(groups)) {
    const { a, b, n, legs, winBy, bestOf } = list[0].team
    if (!out[a] || !out[b] || a === b) continue
    const sets = list.filter((m) => !m.decider)
    const decider = list.find((m) => m.decider) || null
    if (!sets.every(counts) || (decider && !counts(decider))) continue
    const res = teamResult(sets, n, decider, { legs, winBy, bestOf })
    if (res.winner === null) continue
    const date = list.map((m) => m.date).sort().at(-1)
    done.push({ id, a, b, n, date, res, event: list[0].event })
  }
  done.sort((x, y) => x.date.localeCompare(y.date) || x.id.localeCompare(y.id))
  for (const g of done) {
    const [fa, fb] = [fmt(g.a, g.n), fmt(g.b, g.n)]
    const win = expected(fa.rating, fb.rating)
    const change = [fa, fb].map((f, side) => (TEAM_K[f.played] ?? K_SETTLED) * ((g.res.winner === side ? 1 : 0) - (side === 0 ? win : 1 - win)))
    ;[fa, fb].forEach((t, side) => {
      const before = t.rating
      t.rating = r2(clamp(before + change[side]))
      t.played++
      if (g.res.winner === side) t.won++
      else t.lost++
      t.history.push({ matchId: g.id, date: g.date, event: g.event, opponent: side === 0 ? g.b : g.a, n: g.n,
        result: g.res.winner === side ? 'W' : 'L', games: side === 0 ? g.res.games : [...g.res.games].reverse(),
        expected: side === 0 ? win : 1 - win, before, after: t.rating, change: r2(t.rating - before) })
    })
  }
  return out
}

/** Startomic usage per month (YYYY-MM): team matches with at least one uploaded set, by venue, team and player.
 *  Returns [{ month, matches, players, byVenue: { [venue]: count }, byTeam: { [teamId]: count }, byPlayer: { [id]: count } }],
 *  newest first. players counts places (a player in two matches counts twice). */
export function teamUsage(matches) {
  const groups = {}
  for (const m of matches) if (m.group && m.team) (groups[m.group] ||= []).push(m)
  const months = {}
  for (const list of Object.values(groups)) {
    const first = list[0]
    const day = first.day || list.map((m) => m.date).sort()[0]
    const month = String(day || '').slice(0, 7)
    if (!/^\d{4}-\d{2}$/.test(month)) continue
    const u = (months[month] ||= { month, matches: 0, players: 0, byVenue: {}, byTeam: {}, byPlayer: {} })
    const ids = [...new Set(list.flatMap((m) => [...m.a, ...m.b]))]
    const venue = first.venue || '—'
    u.matches++
    u.players += ids.length
    u.byVenue[venue] = (u.byVenue[venue] || 0) + 1
    for (const t of [first.team.a, first.team.b]) u.byTeam[t] = (u.byTeam[t] || 0) + 1
    for (const p of ids) u.byPlayer[p] = (u.byPlayer[p] || 0) + 1
  }
  return Object.values(months).sort((x, y) => y.month.localeCompare(x.month))
}

/** Copies the finished matches of a rated tournament into the match list (adds, updates, and removes cleared scores).
 *  autoVote: the owner confirms by entering the score himself; false when the scores came from somebody else's phone. */
export function recordTournament(matches, t, now = new Date().toISOString(), { autoVote = true, scoredAt = now } = {}) {
  const owner = autoVote && t.owner && Object.values(t.profiles || {}).includes(t.owner) ? t.owner : null
  if (!t.rated || !t.profiles) return matches
  const old = Object.fromEntries(matches.map((m) => [m.id, m]))
  const rest = matches.filter((m) => m.tournament !== t.id)
  const mine = []
  // a bracket: the pairs of the knockout matches follow from the results before them
  const rounds = t.kind === 'cup' ? resolve(t).rounds : t.rounds
  rounds.forEach((r, ri) => r.matches.forEach((m, ci) => {
    if (!m.score || !m.a || !m.b) return
    const ids = (team) => team.map((n) => t.profiles[n])
    const a = ids(m.a)
    const b = ids(m.b)
    if (![...a, ...b].every(Boolean)) return
    const id = `${t.id}:${ri}:${ci}`
    const result = m.result ?? (m.score[0] === m.score[1] ? 'draw' : m.score[0] > m.score[1] ? 0 : 1)
    const rec = { id, tournament: t.id, event: t.name, round: ri + 1, order: ri * 100 + ci, date: old[id]?.date || now, a, b,
      score: m.score, sets: m.sets || null, points: t.scoring === 'points', result }
    // Ranked Team: every set belongs to the team match; a super tie-break only decides the team result
    if (t.kind === 'team' && t.team) {
      Object.assign(rec, { group: t.id, factor: r.decider ? 0 : TEAM_FACTOR, team: { a: t.team.a, b: t.team.b, n: t.team.n,
        ...(t.team.legs === 1 ? { legs: 1 } : {}), ...(t.team.winBy === 'sets' ? { winBy: 'sets' } : {}), ...(t.team.bestOf ? { bestOf: t.team.bestOf } : {}), ...(t.team.brand ? { brand: t.team.brand } : {}) } })
      if (r.decider) rec.decider = true
      if (t.venue) rec.venue = String(t.venue).slice(0, 60)
      if (/^\d{4}-\d{2}-\d{2}$/.test(t.date || '')) rec.day = t.date
    }
    // team matches and tournaments with registered pairs: the 24 hours to dispute start when this score was entered; a
    // correction starts them again
    if (t.kind === 'cup') rec.auto = true
    if (rec.group || rec.auto) {
      const same = old[id] && signature(old[id]) === signature(rec)
      if (!same) rec.scoredAt = scoredAt
      else if (old[id].scoredAt) rec.scoredAt = old[id].scoredAt
    }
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

/** Results of a tournament that are missing, deleted or different in the stored match list (stored: what is online). The
 *  owner did not enter them on this phone, so nobody has confirmed them yet. */
export function missingResults(t, stored) {
  const have = Object.fromEntries(stored.map((m) => [m.id, signature(m)]))
  return recordTournament(stored, t, t.finished || undefined, { autoVote: false, scoredAt: new Date().toISOString() })
    .filter((m) => m.tournament === t.id && have[m.id] !== signature(m))
}

/** Matches of a player that do not count yet, newest first, each as a match entry (see matchEntry) with `matches` (the waiting
 *  records) and `change`: the change to expect once everybody confirmed (null while a score is disputed). The waiting sets of
 *  one team match are one entry. */
export function pendingResults(players, matches, id) {
  const mine = matches.filter((m) => [...m.a, ...m.b].includes(id) && !counts(m))
  if (!mine.length) return []
  const open = new Set(mine.filter((m) => matchStatus(m).state === 'waiting').map((m) => m.id))
  const history = computeRatings(players, matches.map((m) => (open.has(m.id) ? { ...m, online: false } : m)))[id]?.history || []
  const change = Object.fromEntries(history.map((h) => [h.matchId, h.change]))
  const groups = {}
  for (const m of mine) (groups[m.group || m.id] ||= []).push(m)
  const part = (m) => {
    const side = m.a.includes(id) ? 0 : 1
    const [us, them] = side === 0 ? [m.a, m.b] : [m.b, m.a]
    return { matchId: m.id, date: m.date, event: m.event, result: m.result === 'draw' ? 'D' : m.result === side ? 'W' : 'L',
      partner: us.filter((x) => x !== id), opponents: them, change: m.decider ? 0 : change[m.id] ?? null,
      sets: (m.sets || [m.score]).map((s) => (side === 0 ? s : [s[1], s[0]])) }
  }
  return Object.values(groups).map((list) => {
    list.sort((x, y) => (x.order ?? 0) - (y.order ?? 0))
    const all = list[0].group ? matches.filter((m) => m.group === list[0].group) : list
    return { ...matchEntry(id, all, list.map(part)), matches: list }
  }).sort((x, y) => y.date.localeCompare(x.date) || (y.matches[0].order ?? 0) - (x.matches[0].order ?? 0))
}

/** The confirmation of several sets as one status, for Votes: disputed when one set is, a vote counts when it is on all sets. */
export function joinStatus(list) {
  if (list.length === 1) return list[0]
  const uniq = (key) => [...new Set(list.flatMap((s) => s[key]))]
  const no = uniq('no')
  const waiting = uniq('waiting').filter((x) => !no.includes(x))
  const at = list.map((s) => s.autoAt)
  return { ok: uniq('ok').filter((x) => !no.includes(x) && !waiting.includes(x)), no, waiting, auto: list.some((s) => s.auto),
    autoAt: at.includes(null) ? null : Math.max(...at),
    state: no.length ? 'disputed' : list.every((s) => s.state === 'confirmed') ? 'confirmed' : 'waiting' }
}

// Pages call computeRatings on every render (typing in a form re-draws the page). The same players and matches lists
// (useShared keeps them until they change) give the same result, so it is computed once per pair of lists.
const ratingCache = new WeakMap()
/** computeRatings, remembered for the same players and matches arrays until the next result counts by itself. Treat the
 *  result as read-only. */
export function cachedRatings(players, matches) {
  let byMatches = ratingCache.get(players)
  if (!byMatches) { byMatches = new WeakMap(); ratingCache.set(players, byMatches) }
  const now = Date.now()
  let hit = byMatches.get(matches)
  if (!hit || now >= hit.until) {
    const until = matches.reduce((t, m) => { const at = autoAt(m); return at !== null && at > now ? Math.min(t, at) : t }, Infinity)
    hit = { out: computeRatings(players, matches), until }
    byMatches.set(matches, hit)
  }
  return hit.out
}
