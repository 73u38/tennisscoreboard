// Tennis & padel scoring engine — pure functions, no UI.
//
// config.bestOf         1, 2, 3 or 5 sets. With 2 sets a 1-1 result is a DRAW, unless finalSet is 'super'
//                       (then a super tiebreak decides).
// config.setGames       games needed to win a set (6; 4 for short sets)
// config.twoClear       true = a set needs a 2-game lead (7-5); false = "race to N" (first to 6 wins, 6-5 possible)
// config.tiebreakAt     games each when the 7-point tiebreak starts (6-6 classic, 5-5 for race to 6)
// config.starPointAfter 0 = always advantage; 1 = golden point at the first deuce;
//                       2 = "double deuce + star point": advantage at the first deuce, and when the game comes back
//                       to deuce the next point (star point) wins it; 3 = third deuce, ...
// config.finalSet       'tiebreak' | 'advantage' (no tiebreak in the deciding set) | 'super' (deciding set = super tiebreak)
// config.superTo        points of the super tiebreak (usually 10)

export const DEFAULT_CONFIG = {
  sport: 'tennis', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 0, finalSet: 'tiebreak',
  superTo: 10,
}

export const PRESETS = {
  tennis: { sport: 'tennis', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 0, finalSet: 'tiebreak' },
  padel: { sport: 'padel', bestOf: 3, setGames: 6, twoClear: true, tiebreakAt: 6, starPointAfter: 1, finalSet: 'super' },
  // social tournament rule: race to 6 games, tiebreak at 5-5, double deuce + star point, 1 set
  race6: { sport: 'padel', bestOf: 1, setGames: 6, twoClear: false, tiebreakAt: 5, starPointAfter: 2, finalSet: 'tiebreak' },
}

export function newMatch(config = {}, names = ['Player 1', 'Player 2'], server = 0) {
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
  }
}

const other = (p) => 1 - p

export function setsWon(s) {
  const w = [0, 0]
  for (const set of s.sets) w[set.games[0] > set.games[1] ? 0 : 1]++
  return w
}

const setsNeeded = (s) => Math.floor(s.config.bestOf / 2) + 1
const isDecidingSet = (s) => {
  const w = setsWon(s)
  return w[0] === setsNeeded(s) - 1 && w[1] === setsNeeded(s) - 1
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
  if (setsWon(s)[winner] >= setsNeeded(s)) {
    s.winner = winner
    s.games = [0, 0]
    s.points = [0, 0]
    s.tiebreak = false
    s.superTb = false
    return
  }
  if (s.config.bestOf % 2 === 0 && s.sets.length >= s.config.bestOf && s.config.finalSet !== 'super') {
    s.winner = 'draw'
    s.games = [0, 0]
    s.points = [0, 0]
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
  const lead = final && s.config.finalSet === 'advantage' ? 2 : s.config.twoClear ? 2 : 1
  if (g[p] >= s.config.setGames && g[p] - g[o] >= lead) {
    s.games = [g[0] - (p === 0 ? 1 : 0), g[1] - (p === 1 ? 1 : 0)]
    finishSet(s, p, null)
    return
  }
  s.games = g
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
  const o = other(p)
  if (s.tiebreak) {
    s.points[p]++
    const target = s.superTb ? s.config.superTo : 7
    // serve changes after the first point, then every two points
    const n = s.points[0] + s.points[1]
    s.server = Math.floor((n + 1) / 2) % 2 === 0 ? s.tbFirstServer : other(s.tbFirstServer)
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
  if (s.winner === 'draw') return 'Draw'
  if (s.winner !== null) return `${s.names[s.winner]} wins`
  if (s.superTb) return 'Super tiebreak'
  if (s.tiebreak) return 'Tiebreak'
  const [a, b] = s.points
  if (a === 3 && b === 3) {
    if (starActive(s)) return s.config.starPointAfter === 1 ? 'Golden point' : 'Star point'
    return s.deuces > 1 ? `Deuce ${s.deuces}` : 'Deuce'
  }
  return ''
}
