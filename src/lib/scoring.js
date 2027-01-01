import { _t } from './i18n.js'
// Tennis & padel scoring engine — pure functions, no UI.
//
// config.bestOf         1, 2, 3 or 5 sets. With 2 sets a 1-1 result is a DRAW, unless finalSet is 'super'
//                       (then a super tiebreak decides).
// Set formats:
// config.setGames       games needed to win a set (6 classic; 4 = FIP mini set)
// config.twoClear       true = a set needs a 2-game lead (7-5); false = "race to N" (first to N wins, N-(N-1) possible)
// config.tiebreakAt     games each when the 7-point tiebreak starts (6-6 classic, 5-5 for race to 6);
//                       0 = no tiebreak: race to N is then decided by the last game (3-3 → 4-3), a classic set goes on
//                       until somebody leads by 2 games
// config.totalGames     > 0 = "total games" set: the set ends after exactly that many games (e.g. 5 → 3-2, 4-1, 5-0);
//                       with an even total a tie (e.g. 3-3) is decided by a 7-point tiebreak,
//                       or stays a tied set without a tiebreak (tiebreakAt 0)
// Deuce:
// config.starPointAfter 0 = advantage (classic); 1 = golden point at the first deuce;
//                       3 = FIP Star Point (2026): advantage is played at most twice, the third deuce is a single
//                       decisive point (the receiving pair chooses the side); 2 = one advantage, decisive second deuce.
// Tiebreaks (FIP / ITF procedure): first to 7 (super tiebreak: first to config.superTo, usually 10) with a 2-point
//   lead; the next server serves point 1, then each side serves two points; ends change every 6 points; the side that
//   served first in the tiebreak receives first in the next set. A tiebreak set is recorded 7-6 (or 6-5 in race to 6).
// Change of ends: after the 1st, 3rd, 5th … game of each set; at the end of a set only if its number of games was odd.
// config.finalSet       'tiebreak' (normal deciding set) | 'advantage' (no tiebreak in the deciding set) |
//                       'super' (deciding set replaced by a super tiebreak)

export const DEFAULT_CONFIG = {
  sport: 'tennis', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, totalGames: 0, starPointAfter: 0,
  finalSet: 'tiebreak', superTo: 10,
}

const base = { totalGames: 0, superTo: 10 }
export const PRESETS = {
  tennis: { ...base, sport: 'tennis', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 0, finalSet: 'tiebreak' },
  // FIP: best of 3 sets, tiebreak at 6-6, Star Point, third set as a normal set
  padel: { ...base, sport: 'padel', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 3, finalSet: 'tiebreak' },
  // FIP option for organisers: deciding set replaced by a 10-point super tiebreak
  padelSuper: { ...base, sport: 'padel', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 3, finalSet: 'super' },
  // social tournament: race to 6 games, tiebreak at 5-5, Star Point, 1 set
  race6: { ...base, sport: 'padel', bestOf: 1, setGames: 6, twoClear: false, tiebreakAt: 5, starPointAfter: 3, finalSet: 'tiebreak' },
  // the same with the golden point: short matches, e.g. in a group stage
  race6Golden: { ...base, sport: 'padel', bestOf: 1, setGames: 6, twoClear: false, tiebreakAt: 5, starPointAfter: 1, finalSet: 'tiebreak' },
  // one full FIP set
  padel1: { ...base, sport: 'padel', bestOf: 1, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 3, finalSet: 'tiebreak' },
}

export function newMatch(config = {}, names = [_t('Player 1'), _t('Player 2')], server = 0) {
  const cfg = { ...DEFAULT_CONFIG, ...config }
  if (config.goldenPoint && !config.starPointAfter) cfg.starPointAfter = 1   // older option name
  delete cfg.goldenPoint
  return {
    config: cfg,
    names: [...names],
    sets: [],            // finished sets: [{ games: [a, b], tb: [a, b] | null }]
    games: [0, 0],
    points: [0, 0],
    tiebreak: false,     // regular set tiebreak or super tiebreak in progress
    superTb: false,
    tbFirstServer: null,
    server,
    winner: null,        // 0 | 1 | 'draw'
    deuces: 0,           // deuces in the current game (star point rule)
    pointsPlayed: 0,
    changeEnds: false,   // true right after a point that requires the players to change ends
  }
}

const other = (p) => 1 - p

export function setsWon(s) {
  const w = [0, 0]
  for (const { games: [a, b] } of s.sets) if (a !== b) w[a > b ? 0 : 1]++   // a tied set counts for nobody
  return w
}

const setsNeeded = (s) => Math.floor(s.config.bestOf / 2) + 1
const isDecidingSet = (s) => {
  const w = setsWon(s)
  const { bestOf } = s.config
  return w[0] === w[1] && s.sets.length === (bestOf % 2 === 0 ? bestOf : bestOf - 1)
}

function startSet(s) {
  s.games = [0, 0]
  s.points = [0, 0]
  s.deuces = 0
  s.tiebreak = false
  s.superTb = false
  if (s.config.finalSet === 'super' && isDecidingSet(s)) {
    s.tiebreak = true
    s.superTb = true
    s.tbFirstServer = s.server
  }
}

function finishSet(s, winner, tbPoints) {
  const games = [...s.games]
  if (s.superTb) { games[0] = winner === 0 ? 1 : 0; games[1] = winner === 1 ? 1 : 0 }
  else games[winner]++
  s.sets.push({ games, tb: tbPoints, super: s.superTb || undefined })
  // ends change at the end of a set only if the set had an odd number of games (a super tiebreak counts as one game)
  s.changeEnds = (games[0] + games[1]) % 2 === 1
  nextSet(s)
}

/** After a set: the match is over, or the next set starts. */
function nextSet(s) {
  const w = setsWon(s)
  const allPlayed = s.sets.length >= s.config.bestOf
  const lead = w[0] === w[1] ? 'draw' : w[0] > w[1] ? 0 : 1
  const superNext = s.config.finalSet === 'super' && isDecidingSet(s)
  if (Math.max(...w) >= setsNeeded(s) || (allPlayed && !superNext)) {
    s.winner = lead
    s.games = [0, 0]
    s.points = [0, 0]
    s.tiebreak = false
    s.superTb = false
    return
  }
  startSet(s)
}

function winGame(s, p) {
  s.points = [0, 0]
  s.deuces = 0
  s.server = other(s.server)
  const g = [...s.games]
  g[p]++
  const o = other(p)
  const final = isDecidingSet(s)
  const total = Number(s.config.totalGames) || 0
  if (total > 0) {
    // "total games" set: play exactly `total` games, a tie after an even total is decided by a tiebreak
    if (g[0] + g[1] >= total) {
      if (g[0] !== g[1]) {
        const w = g[0] > g[1] ? 0 : 1
        s.games = [g[0] - (w === 0 ? 1 : 0), g[1] - (w === 1 ? 1 : 0)]
        finishSet(s, w, null)
      } else if (!s.config.tiebreakAt) {
        s.sets.push({ games: g, tb: null })
        s.changeEnds = false   // an even number of games
        nextSet(s)
      } else {
        s.games = g
        s.tiebreak = true
        s.tbFirstServer = s.server
      }
      return
    }
    s.games = g
    s.changeEnds = (g[0] + g[1]) % 2 === 1
    return
  }
  const lead = final && s.config.finalSet === 'advantage' ? 2 : s.config.twoClear ? 2 : 1
  if (g[p] >= s.config.setGames && g[p] - g[o] >= lead) {
    s.games = [g[0] - (p === 0 ? 1 : 0), g[1] - (p === 1 ? 1 : 0)]
    finishSet(s, p, null)
    return
  }
  s.games = g
  s.changeEnds = (g[0] + g[1]) % 2 === 1
  if (g[0] === s.config.tiebreakAt && g[1] === s.config.tiebreakAt && !(final && s.config.finalSet === 'advantage')) {
    s.tiebreak = true
    s.tbFirstServer = s.server
  }
}

/** Award a point to side p (0 or 1). Returns a NEW state. */
export function point(state, p) {
  if (state.winner !== null) return state
  const s = structuredClone(state)
  s.pointsPlayed++
  s.changeEnds = false
  const o = other(p)
  if (s.tiebreak) {
    s.points[p]++
    const target = s.superTb ? s.config.superTo : 7
    // serve changes after the first point, then every two points; ends change every 6 points
    const n = s.points[0] + s.points[1]
    s.server = Math.floor((n + 1) / 2) % 2 === 0 ? s.tbFirstServer : other(s.tbFirstServer)
    s.changeEnds = n % 6 === 0
    if (s.points[p] >= target && s.points[p] - s.points[o] >= 2) {
      const tb = [...s.points]
      s.server = other(s.tbFirstServer)   // the player who received first serves the next set
      finishSet(s, p, tb)
    }
    return s
  }
  // regular game; advantage is stored as 4-3, deuce as 3-3
  const [a, b] = [s.points[p], s.points[o]]
  if (a === 3 && b === 3) {
    if (starActive(s)) winGame(s, p)                             // golden / star point
    else s.points[p] = 4                                         // advantage
  } else if (a === 4) winGame(s, p)                              // advantage converted
  else if (b === 4) { s.points = [3, 3]; s.deuces++ }            // back to deuce
  else if (a === 3) winGame(s, p)                                // 40 vs 0/15/30
  else {
    s.points[p]++
    if (s.points[0] === 3 && s.points[1] === 3) s.deuces = 1
  }
  return s
}

const starActive = (s) => s.config.starPointAfter > 0 && s.deuces >= s.config.starPointAfter

const LABELS = ['0', '15', '30', '40']

/** Points as shown on a scoreboard: ['40', 'AD'], ['15', '0'], tiebreak numbers... */
export function pointLabels(s) {
  if (s.winner !== null) return ['', '']
  if (s.tiebreak) return s.points.map(String)
  const [a, b] = s.points
  if (a >= 3 && b >= 3) {
    if (a === b) return ['40', '40']
    return a > b ? ['AD', '40'] : ['40', 'AD']
  }
  return [LABELS[a], LABELS[b]]
}

export function statusText(s) {
  if (s.winner === 'draw') return _t('Draw')
  if (s.winner !== null) return `${s.names[s.winner]} wins`
  const ends = s.changeEnds ? _t('Change ends') : ''
  if (s.superTb) return ends ? _t('Super tiebreak · {0}', [ends]) : _t('Super tiebreak')
  if (s.tiebreak) return ends ? _t('Tiebreak · {0}', [ends]) : _t('Tiebreak')
  const [a, b] = s.points
  if (a === 3 && b === 3) {
    if (starActive(s)) return s.config.starPointAfter === 3 ? _t('Star point') : _t('Golden point')
    return s.deuces > 1 ? _t('Deuce {0}', [s.deuces]) : _t('Deuce')
  }
  return ends
}

/** True when the next point decides the game (golden / star point): the receiving side chooses the service side. */
export const decisivePoint = (s) => !s.tiebreak && s.winner === null && s.points[0] === 3 && s.points[1] === 3 && starActive(s)
