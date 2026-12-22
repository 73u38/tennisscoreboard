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
 * Draw of n pairs: one list of pair numbers per group, or with 0 groups one list in bracket order (seed 1 first).
 * Seeded (in the order entered) or random; the groups are filled as a snake: A B C D D C B A ...
 */
export function drawGroups(n, groups, { random = false, seed = 1 } = {}) {
  const ids = Array.from({ length: n }, (_, i) => i)
  const order = random ? shuffle(ids, rng(seed)) : ids
  if (!groups) return [order]
  const split = Array.from({ length: groups }, () => [])
  order.forEach((id, i) => {
    const lap = Math.floor(i / groups)
    split[lap % 2 ? groups - 1 - (i % groups) : i % groups].push(id)
  })
  return split
}

/** The same draw with pairs x and y in each other's place. */
export const swapPairs = (split, x, y) => split.map((g) => g.map((i) => (i === x ? y : i === y ? x : i)))

/**
 * New tournament.
 * teams: [[p1, p2], ...] in seeding order (best first). split: the draw from drawGroups (left out: seeded).
 * groups: 0 = knockout only. advance: pairs per group that reach the knockout stage.
 */
export function newCup({ name = _t('Padel tournament'), teams, entry = 'pairs', groups = null, advance = 2, third = false,
  split = null, rules = PRESETS.padelSuper, venue = '', address = '', date = '', start = '09:00', until = '', minutes = 60, courts = 2, rest = 0,
  seed = Date.now() % 1e9 }) {
  const list = teams.map((p) => p.map((x) => String(x).trim()))
  if (list.length < 2) throw new Error(_t('At least 2 pairs are needed'))
  if (list.some((p) => p.length !== 2 || p.some((x) => !x))) throw new Error(_t('Every pair needs two players'))
  const players = list.flat()
  if (new Set(players.map((p) => p.toLowerCase())).size !== players.length) throw new Error(_t('Player names must be unique'))
  const G = groups === null ? suggestGroups(list.length) : Math.max(0, Math.min(Number(groups) || 0, Math.floor(list.length / 2)))
  const drawn = split || drawGroups(list.length, G)
  const K = Math.max(1, Number(advance) || 1)
  const t = {
    id: newId('c'), kind: 'cup', name, format: 'cup', entry, players, teams: list.map((p) => ({ name: teamName(p), players: p })),
    groups: [], advance: K, third: !!third, scoring: 'games', rules: { ...rules }, pointsPerMatch: 0, compensation: 'none',
    venue, address, date, start, until, rest: Number(rest) || 0, minutes: Number(minutes) || 60, courts: Math.max(1, Number(courts) || 1),
    seed, rounds: [], createdAt: new Date().toISOString(), rated: false, profiles: null,
  }
  // ---- groups
  if (G > 0) {
    t.groups = drawn.map((g, i) => ({ name: GROUP_NAMES[i], teams: [...g] }))
    if (t.groups.some((g) => g.teams.length <= K)) throw new Error(_t('Every group needs more than {0} pairs — use fewer groups or let fewer pairs advance', [K]))
    const days = t.groups.map((g) => roundRobin(g.teams.length))
    const most = Math.max(...days.map((d) => d.length))
    for (let d = 0; d < most; d++) {
      const matches = []
      t.groups.forEach((g, gi) => (days[gi][d] || []).forEach(([x, y], k) => {
        const a = g.teams[x]
        const b = g.teams[y]
        matches.push({ id: `G${g.name}${d + 1}.${k + 1}`, group: gi, ta: a, tb: b, a: list[a], b: list[b], score: null })
      }))
      t.rounds.push({ stage: 'group', name: _t('Groups · round {0}', [d + 1]), matches, byes: [] })
    }
  }
  // ---- knockout
  const sources = G > 0
    ? [...Array(K).keys()].flatMap((pos) => t.groups.map((_, g) => ({ g, pos })))   // all winners, then all runners-up ...
    : drawn[0].map((i) => ({ team: i }))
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
  return schedule(t)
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

const DAY = 1440
const addDays = (date, n) => (n ? new Date(Date.parse(`${date}T00:00Z`) + n * 86400000).toISOString().slice(0, 10) : date)
const daysFrom = (date, day) => (date && day ? Math.round((Date.parse(`${day}T00:00Z`) - Date.parse(`${date}T00:00Z`)) / 86400000) : 0)

/** Opening hours in minutes. No closing time: until midnight. Without a date the schedule cannot go on the next day. */
function hours({ date, start, until, minutes }) {
  const open = toMin(start)
  const close = until ? toMin(until) || DAY : DAY
  if (until && open + minutes > close) throw new Error(_t('No match fits between {0} and {1}', [start, until]))
  return { open, close: !date || open + minutes > close ? Infinity : close }
}

/**
 * Automatic schedule on `courts` courts, `minutes` per match, between `start` and `until` (what does not fit goes on the
 * next day). A pair gets at least `rest` minutes between two matches; a knockout round starts after the round before it.
 * A match keeps the time / court typed by hand (m.fixed) unless `all` is set; the others are planned around it.
 */
export function schedule(t, { date = t.date, start = t.start, until = t.until, minutes = t.minutes, courts = t.courts, rest = t.rest, all = false } = {}) {
  if (t.finished) throw new Error(FINISHED)
  const n = structuredClone(t)
  Object.assign(n, { date, start, until: until || '', minutes: Number(minutes) || 60, courts: Math.max(1, Number(courts) || 1), rest: Math.max(0, Number(rest) || 0) })
  const len = n.minutes
  const { open, close } = hours(n)
  // times are minutes since midnight of the first day
  const fit = (x) => {
    if (close === Infinity) return Math.max(x, open)
    const day = Math.floor(x / DAY) * DAY
    return x - day < open ? day + open : x - day + len > close ? day + DAY + open : x
  }
  const matches = n.rounds.flatMap((r) => r.matches)
  if (all) for (const m of matches) delete m.fixed
  const fixed = matches.filter((m) => m.fixed && m.time && !m.bye).map((m) => {
    const from = daysFrom(date, m.day) * DAY + toMin(m.time)
    return { m, from, to: from + len }
  })
  const ends = Object.fromEntries(fixed.map((x) => [x.m.id, x.to]))
  const free = Array(n.courts).fill(open)
  const ready = {}   // team -> when it can play again
  const afterSource = (s) => {
    const before = s.g !== undefined ? matches.filter((m) => m.group === s.g).map((m) => ends[m.id] || 0) : [ends[s.w || s.l] || 0]
    const last = Math.max(0, ...before)
    return last && last + n.rest
  }
  const slot = (m, from, court) => {
    let x = fit(Math.max(from, free[court]))
    for (;;) {
      const gap = (f) => (m.ta !== undefined && [f.m.ta, f.m.tb].some((i) => i === m.ta || i === m.tb) ? n.rest : null)
      const hit = fixed.find((f) => {
        const g = gap(f)
        return (g !== null || Number(f.m.court) === court + 1) && x < f.to + (g || 0) && f.from < x + len + (g || 0)
      })
      if (!hit) return x
      x = fit(hit.to + (gap(hit) || 0))
    }
  }
  // all group rounds together (a pair is never on two courts), then one knockout round after the other
  const stages = [n.rounds.filter((r) => r.stage === 'group'), ...n.rounds.filter((r) => r.stage !== 'group').map((r) => [r])]
  let floor = 0
  for (const rounds of stages) {
    const inStage = rounds.flatMap((r) => r.matches)
    const todo = inStage.filter((m) => !m.bye && !(m.fixed && m.time))
    while (todo.length) {
      const soonest = fit(Math.max(floor, Math.min(...free)))
      let best = null
      for (let i = 0; i < todo.length && best?.x !== soonest; i++) {
        const m = todo[i]
        const from = Math.max(floor, ready[m.ta] || 0, ready[m.tb] || 0, ...(m.src || []).map(afterSource))
        for (let c = 0; c < n.courts && best?.x !== soonest; c++) {
          const x = slot(m, from, c)
          if (!best || x < best.x) best = { x, c, i }
        }
      }
      const [m] = todo.splice(best.i, 1)
      const day = close === Infinity ? 0 : Math.floor(best.x / DAY)
      m.court = best.c + 1
      m.time = toHHMM(best.x - day * DAY)
      m.day = date ? addDays(date, day) : ''
      delete m.fixed
      ends[m.id] = free[best.c] = best.x + len
      if (m.ta !== undefined) ready[m.ta] = ready[m.tb] = best.x + len + n.rest
    }
    for (const m of inStage) { if (m.bye) { delete m.time; delete m.court } else floor = Math.max(floor, ends[m.id]) }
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
    d.end = Math.max(d.end, clock(m) + t.minutes)
    for (const i of [m.ta, m.tb]) {
      if (i === null || i === undefined) continue
      const key = `${day}:${i}`
      if (last[key] !== undefined) wait = Math.max(wait, clock(m) - last[key])
      last[key] = clock(m) + t.minutes
    }
  }
  return { matches: list.length, days: days.map(({ end, ...d }) => ({ ...d, to: toHHMM(end) })), wait }
}

/** Mistakes in the schedule of the matches still to play, as sentences for the organiser. */
export function cupChecks(t) {
  const all = timeline(t)
  const at = (m) => daysFrom(t.date || m.day, m.day) * DAY + clock(m)
  const label = (m) => `${matchLabel(t, m)}${m.group !== undefined ? ` ${t.teams[m.ta].name} – ${t.teams[m.tb].name}` : ''} (${m.time})`
  const byId = Object.fromEntries(all.map((x) => [x.m.id, x.m]))
  const out = []
  const open = all.map((x) => x.m).filter((m) => !m.score)
  const planned = open.filter((m) => m.time)
  const missing = open.filter((m) => !m.time || !m.court).length
  if (missing) out.push(_t('Matches without a time or court: {0}', [missing]))
  planned.forEach((m, i) => {
    for (const o of planned.slice(i + 1)) {
      if (Math.abs(at(o) - at(m)) >= t.minutes) continue
      if (m.court && String(m.court) === String(o.court)) out.push(_t('Court {0}: {1} and {2} overlap', [m.court, label(m), label(o)]))
      const twice = [m.ta, m.tb].find((x) => x !== null && x !== undefined && (x === o.ta || x === o.tb))
      if (twice !== undefined) out.push(_t('{0} plays two matches at the same time: {1} and {2}', [t.teams[twice].name, label(m), label(o)]))
    }
    const late = (m.src || []).flatMap((s) => (s.g !== undefined ? open.filter((x) => x.group === s.g) : [byId[s.w || s.l]]))
      .find((x) => x && !x.score && x.time && at(x) + t.minutes > at(m))
    if (late) out.push(_t('{0} starts before {1} is over', [label(m), label(late)]))
    if (t.until && (clock(m) < toMin(t.start) || clock(m) + t.minutes > (toMin(t.until) || DAY))) out.push(_t('{0} is outside the hours {1} – {2}', [label(m), t.start, t.until]))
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

/** Label of a match: "Group A", "Quarter-final 2", "Final" ... */
export function matchLabel(t, m) {
  if (m.group !== undefined) return _t('Group {0}', [t.groups[m.group].name])
  if (m.stage === '3RD') return _t('3rd place')
  if (m.stage === 'F') return _t('Final')
  const nr = m.id.replace(/^\D+/, '')
  return `${m.stage === 'SF' ? _t('Semi-final') : m.stage === 'QF' ? _t('Quarter-final') : _t('Round of {0}', [m.stage.slice(1)])} ${nr}`
}

/** Where a not yet known pair comes from: "Winner A", "2nd B", "Winner QF1" ... */
export function sourceLabel(t, s) {
  if (!s) return 'TBD'
  if (s.bye) return 'bye'
  if (s.team !== undefined) return t.teams[s.team].name
  if (s.g !== undefined) return _t('{0} group {1}', [s.pos === 0 ? _t('Winner') : s.pos === 1 ? _t('Runner-up') : _t('{0}. place', [s.pos + 1]), t.groups[s.g].name])
  if (s.w) return _t('Winner {0}', [s.w])
  if (s.l) return _t('Loser {0}', [s.l])
  return 'TBD'
}