// Real tournaments ("cup"): group stage (round robin) followed by a knockout bracket
// (round of 32 / 16, quarter-finals, semi-finals, final, optional match for 3rd place).
//
// Entries are fixed pairs. Organisers either enter the pairs, or enter single players and let the app draw the pairs.
// Everything is stored in the same shape as the social tournaments (t.rounds[].matches[]) so that online sync,
// co-organisers, merging of scores entered on several phones and "finish" work the same way. Knockout matches store
// where their teams come from (`src`); `resolve(t)` fills in the teams from the group tables and earlier results.
import { newId, rng, stamp, FINISHED } from './padel.js'
import { PRESETS } from './scoring.js'
import { _t } from './i18n.js'

const GROUP_NAMES = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const teamName = (players) => players.join(' & ')

function shuffle(arr, rand) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

/** Round robin (circle method): list of matchdays, each a list of [i, j] pairs of positions. */
export function roundRobin(n) {
  const ids = Array.from({ length: n }, (_, i) => i)
  if (n % 2) ids.push(null)
  const m = ids.length
  const days = []
  for (let d = 0; d < m - 1; d++) {
    const day = []
    for (let k = 0; k < m / 2; k++) {
      const x = ids[k]
      const y = ids[m - 1 - k]
      if (x !== null && y !== null) day.push(d % 2 && k === 0 ? [y, x] : [x, y])
    }
    days.push(day)
    ids.splice(1, 0, ids.pop())
  }
  return days
}

/** Bracket positions: seed 1 meets the last seed, the two best seeds can only meet in the final. */
export function seedOrder(size) {
  let order = [1]
  while (order.length < size) { const n = order.length * 2; order = order.flatMap((s) => [s, n + 1 - s]) }
  return order
}

export const stageName = (size) => (size === 2 ? _t('Final') : size === 4 ? _t('Semi-finals') : size === 8 ? _t('Quarter-finals') : _t('Round of {0}', [size]))
export const shortStage = (size) => (size === 2 ? 'F' : size === 4 ? 'SF' : size === 8 ? 'QF' : `R${size}`)

/** Suggested number of groups: groups of about 4 pairs. */
export function suggestGroups(teams) {
  if (teams < 6) return teams >= 3 ? 1 : 0
  return Math.max(2, Math.round(teams / 4))
}

/** Pairs from single players: random draw or in the order entered (1+2, 3+4 ...). */
export function drawPairs(players, how = 'random', seed = 1) {
  const list = how === 'random' ? shuffle(players, rng(seed)) : [...players]
  const pairs = []
  for (let i = 0; i + 1 < list.length; i += 2) pairs.push([list[i], list[i + 1]])
  return pairs
}

/**
 * New tournament.
 * teams: [[p1, p2], ...] in seeding order (best first) unless draw = 'random'.
 * groups: 0 = knockout only. advance: pairs per group that reach the knockout stage.
 */
export function newCup({ name = _t('Padel tournament'), teams, entry = 'pairs', groups = null, advance = 2, third = false,
  draw = 'order', rules = PRESETS.padelSuper, venue = '', address = '', date = '', start = '09:00', minutes = 60, courts = 2,
  seed = Date.now() % 1e9 }) {
  const list = teams.map((p) => p.map((x) => String(x).trim()))
  if (list.length < 2) throw new Error(_t('At least 2 pairs are needed'))
  if (list.some((p) => p.length !== 2 || p.some((x) => !x))) throw new Error(_t('Every pair needs two players'))
  const players = list.flat()
  if (new Set(players.map((p) => p.toLowerCase())).size !== players.length) throw new Error(_t('Player names must be unique'))
  const rand = rng(seed)
  const order = draw === 'random' ? shuffle(list, rand) : list
  const G = groups === null ? suggestGroups(order.length) : Math.max(0, Math.min(Number(groups) || 0, Math.floor(order.length / 2)))
  const K = Math.max(1, Number(advance) || 1)
  const t = {
    id: newId('c'), kind: 'cup', name, format: 'cup', entry, players, teams: order.map((p) => ({ name: teamName(p), players: p })),
    groups: [], advance: K, third: !!third, scoring: 'games', rules: { ...rules }, pointsPerMatch: 0, compensation: 'none',
    venue, address, date, start, minutes: Number(minutes) || 60, courts: Math.max(1, Number(courts) || 1),
    seed, rounds: [], createdAt: new Date().toISOString(), rated: false, profiles: null,
  }
  // ---- groups: snake seeding A B C D D C B A ...
  if (G > 0) {
    t.groups = Array.from({ length: G }, (_, g) => ({ name: GROUP_NAMES[g], teams: [] }))
    order.forEach((_, i) => {
      const lap = Math.floor(i / G)
      const g = lap % 2 ? G - 1 - (i % G) : i % G
      t.groups[g].teams.push(i)
    })
    if (t.groups.some((g) => g.teams.length <= K)) throw new Error(_t('Every group needs more than {0} pairs — use fewer groups or let fewer pairs advance', [K]))
    const days = t.groups.map((g) => roundRobin(g.teams.length))
    const most = Math.max(...days.map((d) => d.length))
    for (let d = 0; d < most; d++) {
      const matches = []
      t.groups.forEach((g, gi) => (days[gi][d] || []).forEach(([x, y], k) => {
        const a = g.teams[x]
        const b = g.teams[y]
        matches.push({ id: `G${g.name}${d + 1}.${k + 1}`, group: gi, ta: a, tb: b, a: order[a], b: order[b], score: null })
      }))
      t.rounds.push({ stage: 'group', name: _t('Groups · round {0}', [d + 1]), matches, byes: [] })
    }
  }
  // ---- knockout
  const sources = G > 0
    ? [...Array(K).keys()].flatMap((pos) => t.groups.map((_, g) => ({ g, pos })))   // all winners, then all runners-up ...
    : order.map((_, i) => ({ team: i }))
  const Q = sources.length
  if (Q >= 2) {
    let size = 2
    while (size < Q) size *= 2
    const seeds = seedOrder(size).map((s) => (s <= Q ? sources[s - 1] : { bye: true }))
    // two pairs of the same group do not meet in the first knockout round when it can be avoided
    for (let i = 0; i < seeds.length; i += 2) {
      const x = seeds[i]
      const y = seeds[i + 1]
      if (x.g === undefined || y.g === undefined || x.g !== y.g) continue
      for (let j = 0; j < seeds.length; j += 2) {
        if (j === i) continue
        const z = seeds[j + 1]
        if (z.g !== undefined && z.g !== x.g && seeds[j].g !== y.g) { seeds[i + 1] = z; seeds[j + 1] = y; break }
      }
    }
    let prev = null
    for (let s = size; s >= 2; s /= 2) {
      const code = shortStage(s)
      const matches = []
      for (let i = 0; i < s / 2; i++) {
        const src = prev ? [{ w: prev[2 * i] }, { w: prev[2 * i + 1] }] : [seeds[2 * i], seeds[2 * i + 1]]
        const m = { id: `${code}${s > 2 ? i + 1 : ''}`, stage: code, src, a: null, b: null, score: null }
        if (src.some((x) => x.bye)) m.bye = true
        matches.push(m)
      }
      if (s === 2 && t.third && prev && prev.length === 2) {
        matches.unshift({ id: '3RD', stage: '3RD', src: [{ l: prev[0] }, { l: prev[1] }], a: null, b: null, score: null })
      }
      t.rounds.push({ stage: code, name: stageName(s), size: s, matches, byes: [] })
      prev = matches.filter((m) => m.stage === code).map((m) => m.id)
    }
  }
  t.plannedRounds = t.rounds.length
  return schedule(t, { date, start, minutes: t.minutes, courts: t.courts })
}

const decided = (m) => m.score && (m.result === 0 || m.result === 1)

/** Group table: wins, sets and games; ties by set difference, game difference, games won, head to head. */
export function groupTable(t, gi) {
  const g = t.groups[gi]
  const rows = Object.fromEntries(g.teams.map((ti) => [ti, { team: ti, name: t.teams[ti].name, played: 0, won: 0, drawn: 0, lost: 0, setsW: 0, setsL: 0, gamesW: 0, gamesL: 0 }]))
  const h2h = {}
  const matches = t.rounds.filter((r) => r.stage === 'group').flatMap((r) => r.matches.filter((m) => m.group === gi))
  for (const m of matches) {
    if (!m.score) continue
    const sides = [[m.ta, 0], [m.tb, 1]]
    for (const [ti, p] of sides) {
      const r = rows[ti]
      r.played++
      for (const s of m.sets || [m.score]) {
        if (s[p] > s[1 - p]) r.setsW++
        else if (s[p] < s[1 - p]) r.setsL++
        r.gamesW += s[p]
        r.gamesL += s[1 - p]
      }
      if (m.result === p) { r.won++; h2h[`${ti}>${p ? m.ta : m.tb}`] = true } else if (m.result === 'draw') r.drawn++
      else r.lost++
    }
  }
  const list = Object.values(rows).map((r) => ({ ...r, setDiff: r.setsW - r.setsL, gameDiff: r.gamesW - r.gamesL }))
  list.sort((x, y) => (y.won - x.won) || (y.drawn - x.drawn) || (y.setDiff - x.setDiff) || (y.gameDiff - x.gameDiff)
    || (y.gamesW - x.gamesW) || ((h2h[`${y.team}>${x.team}`] ? 1 : 0) - (h2h[`${x.team}>${y.team}`] ? 1 : 0)) || (x.team - y.team))
  const done = matches.length > 0 && matches.every((m) => m.score)
  return list.map((r, i) => ({ ...r, rank: i + 1, through: done && i < t.advance }))
    .map((r) => ({ ...r, complete: done }))
}

/** Copy with the teams of every knockout match filled in (null while not known yet). */
export function resolve(t) {
  const n = structuredClone(t)
  const tables = n.groups.map((_, gi) => groupTable(n, gi))
  const byId = {}
  const winner = {}
  const loser = {}
  const pick = (s) => {
    if (!s || s.bye) return null
    if (s.team !== undefined) return s.team
    if (s.g !== undefined) { const tb = tables[s.g]; return tb && tb[0]?.complete ? tb[s.pos]?.team ?? null : null }
    if (s.w) return winner[s.w] ?? null
    if (s.l) return loser[s.l] ?? null
    return null
  }
  for (const r of n.rounds) {
    for (const m of r.matches) {
      byId[m.id] = m
      if (!m.src) continue
      m.ta = pick(m.src[0])
      m.tb = pick(m.src[1])
      m.a = m.ta === null ? null : n.teams[m.ta].players
      m.b = m.tb === null ? null : n.teams[m.tb].players
      if (m.bye) {
        const ti = m.ta ?? m.tb
        if (ti !== null) winner[m.id] = ti
      } else if (decided(m) && m.ta !== null && m.tb !== null) {
        winner[m.id] = m.result === 0 ? m.ta : m.tb
        loser[m.id] = m.result === 0 ? m.tb : m.ta
      }
    }
  }
  return n
}

/** A match can be scored once both pairs are known (and it is not a bye). */
export const playable = (m) => !m.bye && Array.isArray(m.a) && Array.isArray(m.b)

/** Champion, runner-up and third place(s), once known. */
export function podium(t) {
  const r = resolve(t)
  const all = r.rounds.flatMap((x) => x.matches)
  const final = all.find((m) => m.stage === 'F')
  const out = []
  if (final && decided(final) && playable(final)) {
    out.push({ rank: 1, team: final.result === 0 ? final.ta : final.tb })
    out.push({ rank: 2, team: final.result === 0 ? final.tb : final.ta })
  }
  const third = all.find((m) => m.stage === '3RD')
  if (third && decided(third) && playable(third)) out.push({ rank: 3, team: third.result === 0 ? third.ta : third.tb })
  else if (!third) {
    const semis = all.filter((m) => m.stage === 'SF' && decided(m) && playable(m))
    for (const m of semis) out.push({ rank: 3, team: m.result === 0 ? m.tb : m.ta })
  }
  return out.map((x) => ({ ...x, name: t.teams[x.team].name, players: t.teams[x.team].players }))
}

const toMin = (hhmm) => { const [h, m] = String(hhmm || '09:00').split(':').map(Number); return (h || 0) * 60 + (m || 0) }
const toHHMM = (min) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`

/**
 * Automatic schedule: matches in order, on `courts` courts, `minutes` each; every round starts after the previous one.
 * A match keeps the time / court typed by hand (m.fixed) unless `all` is set.
 */
export function schedule(t, { date = t.date, start = t.start, minutes = t.minutes, courts = t.courts, all = false } = {}) {
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  Object.assign(n, { date, start, minutes: Number(minutes) || 60, courts: Math.max(1, Number(courts) || 1) })
  let slot = 0
  for (const r of n.rounds) {
    let used = 0
    for (const m of r.matches) {
      if (m.bye) { delete m.time; delete m.court; continue }
      if (m.fixed && !all) continue
      if (all) delete m.fixed
      if (used === n.courts) { slot++; used = 0 }
      m.court = used + 1
      m.time = toHHMM(toMin(start) + slot * n.minutes)
      m.day = date || ''
      used++
    }
    if (used) slot++
  }
  n.editedAt = stamp()
  return n
}

/** Time / court of one match typed by the organiser. */
export function setMatchPlan(t, ri, ci, { time, court, day }) {
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  const m = n.rounds[ri].matches[ci]
  if (time !== undefined) m.time = time
  if (court !== undefined) m.court = court === '' ? '' : Number(court) || court
  if (day !== undefined) m.day = day
  m.fixed = true
  m.at = stamp()
  return n
}

/** Venue, date and name. */
export function editCup(t, changes) {
  if (t.finished) throw new Error(FINISHED)
  const n = { ...structuredClone(t), ...changes }
  n.editedAt = stamp()
  return n
}

/** All matches in playing order (day, time, court) with their round / index. */
export function timeline(t) {
  const r = resolve(t)
  const out = []
  r.rounds.forEach((round, ri) => round.matches.forEach((m, ci) => { if (!m.bye) out.push({ m, ri, ci, round }) }))
  return out.sort((x, y) => String(x.m.day || '').localeCompare(String(y.m.day || '')) || String(x.m.time || '99').localeCompare(String(y.m.time || '99'))
    || (x.ri - y.ri) || ((Number(x.m.court) || 0) - (Number(y.m.court) || 0)))
}

/** Label of a match: "Group A", "Quarter-final 2", "Final" ... */
export function matchLabel(t, m) {
  if (m.group !== undefined) return _t('Group {0}', [t.groups[m.group].name])
  if (m.stage === '3RD') return '3rd place'
  if (m.stage === 'F') return _t('Final')
  const nr = m.id.replace(/^\D+/, '')
  return `${m.stage === 'SF' ? _t('Semi-final') : m.stage === 'QF' ? _t('Quarter-final') : _t('Round of {0}', [m.stage.slice(1)])} ${nr}`
}

/** Where a not yet known pair comes from: "Winner A", "2nd B", "Winner QF1" ... */
export function sourceLabel(t, s) {
  if (!s) return 'TBD'
  if (s.bye) return 'bye'
  if (s.team !== undefined) return t.teams[s.team].name
  if (s.g !== undefined) return _t('{0} group {1}', [s.pos === 0 ? 'Winner' : s.pos === 1 ? 'Runner-up' : `${s.pos + 1}th`, t.groups[s.g].name])
  if (s.w) return _t('Winner {0}', [s.w])
  if (s.l) return _t('Loser {0}', [s.l])
  return 'TBD'
}