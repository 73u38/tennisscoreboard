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

/** A random order of n pairs in which the first `top` (the seeded pairs of the list) keep their place. */
export function drawOrder(n, { top = 0, random = true, seed = 1 } = {}) {
  const ids = Array.from({ length: n }, (_, i) => i)
  return random ? [...ids.slice(0, top), ...shuffle(ids.slice(top), rng(seed))] : ids
}

/**
 * Pairs in drawing order -> one list per group, or with 0 groups one list in bracket order (seed 1 first).
 * The groups are filled as a snake: A B C D D C B A ... so the first pairs all land in different groups.
 */
export function drawGroups(order, groups) {
  if (!groups) return [[...order]]
  const split = Array.from({ length: groups }, () => [])
  order.forEach((id, i) => split[slotGroup(i, groups)].push(id))
  return split
}
/** The group that gets the i-th drawn pair. */
export const slotGroup = (i, groups) => (Math.floor(i / groups) % 2 ? groups - 1 - (i % groups) : i % groups)

/** The same draw with pairs x and y in each other's place. */
export const swapPairs = (split, x, y) => split.map((g) => g.map((i) => (i === x ? y : i === y ? x : i)))

/** Categories of a tournament ("Men Rookie", "Men Bronze Open" ...). Without categories: one without a name. */
export const catsOf = (t) => (t.cats?.length ? t.cats : [{ name: '', advance: t.advance, third: t.third }])
/** Category number of a match, round or group. */
export const catOf = (x) => x.cat || 0

/** Parts of a tournament that can have their own rules and match length, in playing order. */
export const PHASES = ['group', 'early', 'QF', 'SF', 'F']
export const phaseName = (p) => ({ group: _t('Group stage'), early: _t('Knockout before the quarter-finals'), QF: _t('Quarter-finals'), SF: _t('Semi-finals'), F: _t('Final and 3rd place') })[p]
export const phaseOf = (m) => (m.group !== undefined ? 'group' : m.stage === '3RD' ? 'F' : ['QF', 'SF', 'F'].includes(m.stage) ? m.stage : 'early')
/** The parts this tournament really has. */
export const phasesOf = (t) => PHASES.filter((p) => t.rounds.some((r) => r.matches.some((m) => !m.bye && phaseOf(m) === p)))
/** Scoring rules of a match: those of its part of the tournament (t.stageRules), otherwise the default t.rules. */
export const rulesOf = (t, m) => t.stageRules?.[phaseOf(m)] || t.rules
/** Minutes planned for a match: those of its part of the tournament (t.stageMinutes), otherwise t.minutes. */
export const minutesOf = (t, m) => Number(t.stageMinutes?.[phaseOf(m)]) || t.minutes
/** Only known parts that have a value. */
const perPhase = (x, read) => Object.fromEntries(PHASES.filter((p) => x?.[p]).map((p) => [p, read(x[p])]))
const readMinutes = (x) => perPhase(x, (v) => Math.max(5, Math.round(Number(v)) || 60))

/** Example of rules that get longer round by round; the default (full FIP) holds for the semi-finals and the final. */
export const GROWING = {
  rules: PRESETS.padel,
  stageRules: { group: PRESETS.race6Golden, early: PRESETS.padel1, QF: PRESETS.padel1 },
  stageMinutes: { group: 30, early: 45, QF: 45, SF: 90, F: 90 },
}

/** Match code without the category in front: "SF1". */
export const matchCode = (id) => String(id).replace(/^\d+-/, '')

/** The groups and rounds of one category (number ci) are added to t. */
function addCategory(t, ci, { name = '', teams, groups = null, advance = 2, third = false, split = null }, many) {
  const fail = (text) => { throw new Error(many ? `${name}: ${text}` : text) }
  const list = teams.map((p) => p.map((x) => String(x).trim()))
  if (list.length < 2) fail(_t('At least 2 pairs are needed'))
  if (list.some((p) => p.length !== 2 || p.some((x) => !x))) fail(_t('Every pair needs two players'))
  const players = list.flat()
  if (new Set(players.map((p) => p.toLowerCase())).size !== players.length) fail(_t('Player names must be unique'))
  const G = groups === null ? suggestGroups(list.length) : Math.max(0, Math.min(Number(groups) || 0, Math.floor(list.length / 2)))
  const firstTeam = t.teams.length
  const firstGroup = t.groups.length
  const drawn = (split || drawGroups(list.map((_, i) => i), G)).map((g) => g.map((i) => i + firstTeam))
  const K = Math.max(1, Number(advance) || 1)
  const cat = many ? { cat: ci } : {}
  const pre = many ? `${ci + 1}-` : ''
  t.teams.push(...list.map((p) => ({ name: teamName(p), players: p, ...cat })))
  const pair = (i) => t.teams[i].players
  // ---- groups
  if (G > 0) {
    const own = drawn.map((g, i) => ({ name: GROUP_NAMES[i], teams: g, ...cat }))
    if (own.some((g) => g.teams.length <= K)) fail(_t('Every group needs more than {0} pairs — use fewer groups or let fewer pairs advance', [K]))
    t.groups.push(...own)
    const days = own.map((g) => roundRobin(g.teams.length))
    const most = Math.max(...days.map((d) => d.length))
    for (let d = 0; d < most; d++) {
      const matches = []
      own.forEach((g, gi) => (days[gi][d] || []).forEach(([x, y], k) => {
        const a = g.teams[x]
        const b = g.teams[y]
        matches.push({ id: `${pre}G${g.name}${d + 1}.${k + 1}`, group: firstGroup + gi, ...cat, ta: a, tb: b, a: pair(a), b: pair(b), score: null })
      }))
      t.rounds.push({ stage: 'group', name: _t('Groups · round {0}', [d + 1]), ...cat, matches, byes: [] })
    }
  }
  // ---- knockout
  const sources = G > 0
    ? [...Array(K).keys()].flatMap((pos) => drawn.map((_, g) => ({ g: firstGroup + g, pos })))   // all winners, then all runners-up ...
    : drawn[0].map((i) => ({ team: i }))
  const Q = sources.length
  if (Q < 2) return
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
      const m = { id: `${pre}${code}${s > 2 ? i + 1 : ''}`, stage: code, ...cat, src, a: null, b: null, score: null }
      if (src.some((x) => x.bye)) m.bye = true
      matches.push(m)
    }
    if (s === 2 && third && prev && prev.length === 2) {
      matches.unshift({ id: `${pre}3RD`, stage: '3RD', ...cat, src: [{ l: prev[0] }, { l: prev[1] }], a: null, b: null, score: null })
    }
    t.rounds.push({ stage: code, name: stageName(s), size: s, ...cat, matches, byes: [] })
    prev = matches.filter((m) => m.stage === code).map((m) => m.id)
  }
}

/**
 * New tournament with one or more categories that share the courts.
 * categories: [{ name, teams, groups, advance, third, split }]; without them the same fields of one nameless category.
 * teams: [[p1, p2], ...] in seeding order (best first). split: the draw from drawGroups (left out: seeded).
 * groups: 0 = knockout only. advance: pairs per group that reach the knockout stage.
 * A player may enter several categories: the same name is the same person and never plays two matches at once.
 */
export function newCup({ name = _t('Padel tournament'), categories = null, teams, groups, advance, third, split, entry = 'pairs',
  rated = false, profiles = null, signup = '', rules = PRESETS.padel, stageRules = null, stageMinutes = null, venue = '', address = '', date = '', start = '09:00', until = '', minutes = 60, courts = 2, rest = 0,
  seed = Date.now() % 1e9 }) {
  const list = categories || [{ teams, groups, advance, third, split }]
  const many = list.length > 1 || !!list[0].name
  const names = list.map((c) => String(c.name || '').trim())
  if (list.length > 1 && names.some((x) => !x)) throw new Error(_t('Every category needs a name'))
  if (new Set(names.map((x) => x.toLowerCase())).size !== names.length) throw new Error(_t('Two categories have the same name'))
  const cats = list.map((c, i) => ({ name: names[i], advance: Math.max(1, Number(c.advance ?? 2) || 1), third: !!c.third }))
  const t = {
    id: newId('c'), kind: 'cup', name, format: 'cup', entry, players: [], teams: [],
    groups: [], ...(many ? { cats } : {}), advance: cats[0].advance, third: cats[0].third, scoring: 'games', rules: { ...rules }, stageRules: perPhase(stageRules, (r) => ({ ...r })), stageMinutes: readMinutes(stageMinutes), pointsPerMatch: 0, compensation: 'none',
    venue, address, date, start, until, rest: Number(rest) || 0, minutes: Number(minutes) || 60, courts: Math.max(1, Number(courts) || 1),
    seed, rounds: [], createdAt: new Date().toISOString(),
    // registered pairs (signup.js): every player is an account, so the results can count for the ratings
    rated: !!(rated && profiles), profiles: profiles ? { ...profiles } : null, ...(signup ? { signup } : {}),
  }
  list.forEach((c, i) => addCategory(t, i, { ...c, name: names[i] }, many))
  t.players = [...new Set(t.teams.flatMap((x) => x.players))]
  t.plannedRounds = t.rounds.length
  return schedule(t)
}

const decided = (m) => m.score && (m.result === 0 || m.result === 1)

/** Pairs of this group that reach the knockout stage. */
export const advanceOf = (t, gi) => catsOf(t)[catOf(t.groups[gi])].advance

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
  return list.map((r, i) => ({ ...r, rank: i + 1, through: done && i < advanceOf(t, gi) }))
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

/** Champion, runner-up and third place(s) of a category, once known. */
export function podium(t, cat = 0) {
  const r = resolve(t)
  const all = r.rounds.flatMap((x) => x.matches).filter((m) => catOf(m) === cat)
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

const DAY = 1440
const addDays = (date, n) => (n ? new Date(Date.parse(`${date}T00:00Z`) + n * 86400000).toISOString().slice(0, 10) : date)
const daysFrom = (date, day) => (date && day ? Math.round((Date.parse(`${day}T00:00Z`) - Date.parse(`${date}T00:00Z`)) / 86400000) : 0)

/** Opening hours in minutes. No closing time: until midnight. Without a date the schedule cannot go on the next day. */
function hours({ date, start, until }, minutes) {
  const open = toMin(start)
  const close = until ? toMin(until) || DAY : DAY
  if (until && open + minutes > close) throw new Error(_t('No match fits between {0} and {1}', [start, until]))
  return { open, close: !date || open + minutes > close ? Infinity : close }
}

/**
 * Automatic schedule on `courts` courts, `minutes` per match (or `stageMinutes` for its part of the tournament), between
 * `start` and `until` (what does not fit goes on the next day). All categories share the courts. A player gets at least `rest` minutes between two matches, also between two
 * categories; a knockout round starts after the round before it in its category.
 * A match keeps the time / court typed by hand (m.fixed) unless `all` is set; the others are planned around it.
 */
export function schedule(t, { date = t.date, start = t.start, until = t.until, minutes = t.minutes, stageMinutes = t.stageMinutes, courts = t.courts, rest = t.rest, all = false } = {}) {
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  Object.assign(n, { date, start, until: until || '', minutes: Number(minutes) || 60, stageMinutes: readMinutes(stageMinutes), courts: Math.max(1, Number(courts) || 1), rest: Math.max(0, Number(rest) || 0) })
  const matches = n.rounds.flatMap((r) => r.matches)
  const lengths = matches.filter((m) => !m.bye).map((m) => minutesOf(n, m))
  const shortest = Math.min(...lengths)
  const { open, close } = hours(n, Math.max(...lengths))
  // times are minutes since midnight of the first day
  const fit = (x, len) => {
    if (close === Infinity) return Math.max(x, open)
    const day = Math.floor(x / DAY) * DAY
    return x - day < open ? day + open : x - day + len > close ? day + DAY + open : x
  }
  if (all) for (const m of matches) delete m.fixed
  const fixed = matches.filter((m) => m.fixed && m.time && !m.bye).map((m) => {
    const from = daysFrom(date, m.day) * DAY + toMin(m.time)
    return { m, from, to: from + minutesOf(n, m) }
  })
  const ends = Object.fromEntries(fixed.map((x) => [x.m.id, x.to]))
  const free = Array(n.courts).fill(open)
  const known = (m) => (m.group !== undefined ? [...m.a, ...m.b] : (m.src || []).flatMap((s) => (s.team !== undefined ? n.teams[s.team].players : []))).map((p) => p.toLowerCase())
  const byId = Object.fromEntries(matches.map((m) => [m.id, m]))
  // players of a knockout match who are also in another category: they may turn up in it, so they get their rest too
  const inCats = {}
  for (const x of n.teams) for (const p of x.players) (inCats[p.toLowerCase()] ||= new Set()).add(catOf(x))
  const maybe = {}
  const possible = (m) => (maybe[m.id] ||= [...new Set(known(m).concat((m.src || []).flatMap((s) => (s.g !== undefined
    ? n.groups[s.g].teams.flatMap((i) => n.teams[i].players.map((p) => p.toLowerCase())) : s.w || s.l ? possible(byId[s.w || s.l]) : []))))]
    .filter((p) => inCats[p].size > 1))
  const ready = {}   // player -> { category: when free again }
  const readyAt = (m) => Math.max(0, ...known(m).flatMap((p) => Object.values(ready[p] || {})),
    ...possible(m).flatMap((p) => Object.entries(ready[p] || {}).filter(([c]) => Number(c) !== catOf(m)).map(([, x]) => x)))
  const afterSource = (s) => {
    const before = s.g !== undefined ? matches.filter((m) => m.group === s.g).map((m) => ends[m.id] || 0) : [ends[s.w || s.l] || 0]
    const last = Math.max(0, ...before)
    return last && last + n.rest
  }
  const slot = (m, from, court) => {
    const players = fixed.length ? known(m) : []
    const len = minutesOf(n, m)
    let x = fit(Math.max(from, free[court]), len)
    for (;;) {
      const gap = (f) => (known(f.m).some((p) => players.includes(p)) ? n.rest : null)
      const hit = fixed.find((f) => {
        const g = gap(f)
        return (g !== null || Number(f.m.court) === court + 1) && x < f.to + (g || 0) && f.from < x + len + (g || 0)
      })
      if (!hit) return x
      x = fit(hit.to + (gap(hit) || 0), len)
    }
  }
  // per category: all group rounds together (a player is never on two courts), then one knockout round after the other
  const stages = catsOf(n).map((_, ci) => {
    const own = n.rounds.filter((x) => catOf(x) === ci)
    return [own.filter((x) => x.stage === 'group'), ...own.filter((x) => x.stage !== 'group').map((x) => [x])]
      .filter((x) => x.length).map((x) => x.flatMap((y) => y.matches))
  })
  for (const m of matches) if (m.bye) { delete m.time; delete m.court }
  const unplanned = (m) => !m.bye && !(m.fixed && m.time)
  const at = stages.map(() => ({ stage: 0, floor: 0 }))
  const left = stages.map((list) => list.map((ms) => ms.filter(unplanned).length))
  // a category moves on to its next stage once every match of the current one has a time
  const advanceStage = (ci) => {
    const x = at[ci]
    while (x.stage < stages[ci].length && !left[ci][x.stage]) {
      x.floor = Math.max(x.floor, ...stages[ci][x.stage].filter((m) => !m.bye).map((m) => ends[m.id]))
      x.stage++
    }
  }
  stages.forEach((_, ci) => advanceStage(ci))
  // in playing order: first rounds of all categories first
  const todo = n.rounds.map((x) => ({ x, nr: n.rounds.filter((y) => catOf(y) === catOf(x)).indexOf(x) })).sort((p, q) => p.nr - q.nr)
    .flatMap(({ x }) => x.matches.filter(unplanned).map((m) => ({ m, ci: catOf(m), stage: stages[catOf(m)].findIndex((ms) => ms.includes(m)) })))
  while (todo.length) {
    const soonest = fit(Math.min(...free), shortest)
    let best = null
    for (let i = 0; i < todo.length && best?.x !== soonest; i++) {
      const { m, ci, stage } = todo[i]
      if (stage !== at[ci].stage) continue
      const from = Math.max(at[ci].floor, readyAt(m), ...(m.src || []).map(afterSource))
      for (let c = 0; c < n.courts && best?.x !== soonest; c++) {
        const x = slot(m, from, c)
        if (!best || x < best.x) best = { x, c, i }
      }
    }
    const [{ m, ci, stage }] = todo.splice(best.i, 1)
    const day = close === Infinity ? 0 : Math.floor(best.x / DAY)
    m.court = best.c + 1
    m.time = toHHMM(best.x - day * DAY)
    m.day = date ? addDays(date, day) : ''
    delete m.fixed
    ends[m.id] = free[best.c] = best.x + minutesOf(n, m)
    for (const p of new Set([...known(m), ...possible(m)])) (ready[p] ||= {})[ci] = ends[m.id] + n.rest
    left[ci][stage]--
    advanceStage(ci)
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

/** Venue, date and name. Another date moves the days of all matches with it. */
export function editCup(t, changes) {
  if (t.finished) throw new Error(FINISHED)
  const n = { ...structuredClone(t), ...changes }
  const move = changes.date ? daysFrom(t.date, changes.date) : 0
  if (move) for (const m of n.rounds.flatMap((r) => r.matches)) if (m.day) m.day = addDays(m.day, move)
  n.editedAt = stamp()
  return n
}

/** Other scoring rules: the default and per part of the tournament. A match that was started keeps the rules it began with. */
export function setCupRules(t, { rules, stageRules }) {
  return editCup(t, { rules: { ...rules }, stageRules: perPhase(stageRules, (r) => ({ ...r })) })
}

/** Can this pair still be replaced? Only before its first score. */
export const replaceable = (t, ti) => !resolve(t).rounds.some((r) => r.matches.some((m) => (m.ta === ti || m.tb === ti) && (m.score || m.live)))

/** Another pair of accounts in the place of pair ti (somebody cannot come). pair: [{ id, name }, { id, name }]. */
export function replacePair(t, ti, pair) {
  if (t.finished) throw new Error(FINISHED)
  if (!replaceable(t, ti)) throw new Error(_t('This pair has already played'))
  const n = structuredClone(t)
  const names = pair.map((p) => p.name)
  const old = t.teams[ti].players
  const others = t.teams.filter((x, i) => i !== ti && catOf(x) === catOf(t.teams[ti])).flatMap((x) => x.players)
  if (pair[0].id === pair[1].id) throw new Error(_t('Choose 2 different players'))
  const twice = names.find((x) => others.includes(x))
  if (twice) throw new Error(_t('{0} already plays in this category', [twice]))
  n.teams[ti] = { ...n.teams[ti], name: teamName(names), players: names }
  for (const m of n.rounds.flatMap((r) => r.matches)) {
    if (m.group === undefined || (m.ta !== ti && m.tb !== ti)) continue
    m[m.ta === ti ? 'a' : 'b'] = names
    m.at = stamp()
  }
  n.players = [...new Set(n.teams.flatMap((x) => x.players))]
  n.profiles = { ...t.profiles, ...Object.fromEntries(pair.map((p) => [p.name, p.id])) }
  for (const p of old) if (!n.players.includes(p)) delete n.profiles[p]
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

const clock = (m) => toMin(m.time)

/** The schedule in numbers: { matches, days: [{ day, matches, from, to }], wait } (wait: longest break of a pair, minutes). */
export function planSummary(t) {
  const list = timeline(t).map((x) => x.m).filter((m) => m.time)
  const days = []
  const last = {}
  let wait = 0
  for (const m of list) {
    const day = m.day || ''
    let d = days.at(-1)
    if (!d || d.day !== day) days.push(d = { day, matches: 0, from: m.time, end: 0 })
    d.matches++
    d.end = Math.max(d.end, clock(m) + minutesOf(t, m))
    for (const i of [m.ta, m.tb]) {
      if (i === null || i === undefined) continue
      const key = `${day}:${i}`
      if (last[key] !== undefined) wait = Math.max(wait, clock(m) - last[key])
      last[key] = clock(m) + minutesOf(t, m)
    }
  }
  return { matches: list.length, days: days.map(({ end, ...d }) => ({ ...d, to: toHHMM(end) })), wait }
}

/** Mistakes in the schedule of the matches still to play, as sentences for the organiser. */
export function cupChecks(t) {
  const all = timeline(t)
  const at = (m) => daysFrom(t.date || m.day, m.day) * DAY + clock(m)
  const label = (m) => `${matchLabel(t, m)}${m.group !== undefined ? ` ${t.teams[m.ta].name} – ${t.teams[m.tb].name}` : ''} (${m.time})`
  const names = (m) => [...(m.a || []), ...(m.b || [])]
  const byId = Object.fromEntries(all.map((x) => [x.m.id, x.m]))
  const out = []
  const open = all.map((x) => x.m).filter((m) => !m.score)
  const planned = open.filter((m) => m.time)
  const missing = open.filter((m) => !m.time || !m.court).length
  if (missing) out.push(_t('Matches without a time or court: {0}', [missing]))
  planned.forEach((m, i) => {
    for (const o of planned.slice(i + 1)) {
      if (at(o) >= at(m) + minutesOf(t, m) || at(m) >= at(o) + minutesOf(t, o)) continue
      if (m.court && String(m.court) === String(o.court)) out.push(_t('Court {0}: {1} and {2} overlap', [m.court, label(m), label(o)]))
      const others = names(o)
      const twice = names(m).find((p) => others.some((x) => x.toLowerCase() === p.toLowerCase()))
      if (twice) out.push(_t('{0} plays two matches at the same time: {1} and {2}', [twice, label(m), label(o)]))
    }
    const late = (m.src || []).flatMap((s) => (s.g !== undefined ? open.filter((x) => x.group === s.g) : [byId[s.w || s.l]]))
      .find((x) => x && !x.score && x.time && at(x) + minutesOf(t, x) > at(m))
    if (late) out.push(_t('{0} starts before {1} is over', [label(m), label(late)]))
    if (t.until && (clock(m) < toMin(t.start) || clock(m) + minutesOf(t, m) > (toMin(t.until) || DAY))) out.push(_t('{0} is outside the hours {1} – {2}', [label(m), t.start, t.until]))
  })
  return [...new Set(out)]
}

/** Where a tournament belongs in the list on `today` (YYYY-MM-DD): 'today' | 'upcoming' | 'past'. */
export function cupWhen(t, today) {
  const days = t.rounds.flatMap((r) => r.matches.map((m) => m.day)).concat(t.date).filter(Boolean).sort()
  if (t.finished || (days.length && days.at(-1) < today)) return 'past'
  return days.length && days[0] <= today ? 'today' : 'upcoming'
}

/** What visitors want to know first: the matches being played now and the next ones (first unscored match per court). */
export function nowAndNext(t) {
  const open = timeline(t).filter(({ m }) => !m.score)
  const live = open.filter(({ m }) => m.live && m.live.winner === null)
  const next = open.filter((x) => !live.includes(x))
  const seen = new Set()
  return { live, next: next.filter(({ m }) => !seen.has(String(m.court)) && seen.add(String(m.court))).slice(0, t.courts) }
}

/** Numbers of the pairs with this text in a player's name. */
export function findTeams(t, text) {
  const q = text.trim().toLowerCase()
  return q ? t.teams.map((x, i) => (x.players.some((p) => p.toLowerCase().includes(q)) ? i : -1)).filter((i) => i >= 0) : []
}

/** "Andi & Budi", "Andi / Budi", "Andi, Budi" or "Andi - Budi" on one line = one pair. */
export function parsePairs(text) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\s*(?:&|\/|,|\+|\s-\s|\t)\s*/).filter(Boolean))
}
export const parsePlayers = (text) => text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean)

/** Label of a match: "Group A", "Quarter-final 2", "Final" ... with the category in front when there are several. */
export function matchLabel(t, m, { cat = true } = {}) {
  const c = cat && catsOf(t)[catOf(m)]?.name
  return c ? `${c} · ${stageLabel(t, m)}` : stageLabel(t, m)
}
function stageLabel(t, m) {
  if (m.group !== undefined) return _t('Group {0}', [t.groups[m.group].name])
  if (m.stage === '3RD') return _t('3rd place')
  if (m.stage === 'F') return _t('Final')
  const nr = matchCode(m.id).replace(/^\D+/, '')
  return `${m.stage === 'SF' ? _t('Semi-final') : m.stage === 'QF' ? _t('Quarter-final') : _t('Round of {0}', [m.stage.slice(1)])} ${nr}`
}

/** Where a not yet known pair comes from: "Winner A", "2nd B", "Winner QF1" ... */
export function sourceLabel(t, s) {
  if (!s) return 'TBD'
  if (s.bye) return 'bye'
  if (s.team !== undefined) return t.teams[s.team].name
  if (s.g !== undefined) return _t('{0} group {1}', [s.pos === 0 ? _t('Winner') : s.pos === 1 ? _t('Runner-up') : _t('{0}. place', [s.pos + 1]), t.groups[s.g].name])
  if (s.w) return _t('Winner {0}', [matchCode(s.w)])
  if (s.l) return _t('Loser {0}', [matchCode(s.l)])
  return 'TBD'
}