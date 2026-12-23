// Startomic (team mode): two teams of N players (Duo 2, Trio 3, Quatro 4, Sextet 6) play two rounds of doubles sets. Pairs (1,2) (2,3) … (N,1) of each team meet the
// pair with the same numbers of the other team; the second round repeats the first. Quatro (2.45.0) follows the owner's
// poster instead: 1 and 3 play left, 2 and 4 right, four different sets (QUATRO_SETS in rating.js). Every player plays 4 sets, in Duo 2 or 3 (best of 3).
// MVP (2.45.0): the pair of a team with the most games won (then game difference, then sets won); the match MVP is the
// MVP pair of the winning team.
// Duo: best of 3, the first team with 2 sets wins. Else the team with the most games wins (then the most sets, then a super tie-break to 10). A team match is a tournament of
// kind 'team': every set is a rated match of 4 accounts, so votes, upload and ratings work as for a ranked match.
import { newId, stamp } from './padel.js'
import { PRESETS } from './scoring.js'
import { DUO_SETS, TEAM_SIZES, teamCourts, teamMatchups, teamResult, teamBestOf, teamSets, teamWaves, teamWinBy } from './rating.js'
import { _t } from './i18n.js'

/** One official FIP set: race to 6 games, 5-5 → play to 7, tiebreak at 6-6, Star Point. */
export const TEAM_RULES = { ...PRESETS.padel, bestOf: 1 }
/** Quatro (owner's poster): one deuce with advantage, at the second deuce a Star Point. */
export const teamRules = (n) => (n === 4 ? { ...TEAM_RULES, starPointAfter: 2 } : { ...TEAM_RULES })
export const DECIDER_TO = 10

export function newTeamMatch({ teamA, teamB, lineupA, lineupB, profiles, venue = '', date = '', time = '', legs = 2, winBy = 'games', label = '', brand = '' }) {
  const n = lineupA.length
  if (teamA.id === teamB.id) throw new Error(_t('Choose another team as opponent'))
  if (n !== lineupB.length) throw new Error(_t('Both teams play with the same number of players'))
  if (!TEAM_SIZES.includes(n)) throw new Error(_t('A team match is played with 2 to 10 players a team'))
  const all = [...lineupA, ...lineupB]
  if (all.some((x) => !x) || new Set(all).size !== all.length) throw new Error(_t('Choose different players for every place'))
  if (!all.every((x) => profiles[x])) throw new Error(_t('Every player needs a Viborix account'))
  const rounds = []
  for (let leg = 1; leg <= (legs === 1 ? 1 : 2); leg++) {
    teamMatchups(n, leg).forEach((wave, w) => rounds.push({ leg, wave: w + 1, byes: [],
      matches: wave.map(({ a: [i, j], b: [k, l] }, c) => ({ court: c + 1, a: [lineupA[i], lineupA[j]], b: [lineupB[k], lineupB[l]], score: null })) }))
  }
  return {
    id: newId('t'), name: `${teamA.name} vs ${teamB.name}`, format: 'team', kind: 'team', players: all,
    courts: teamCourts(n), scoring: 'games', compensation: 'none', rated: true, profiles: { ...profiles },
    rules: teamRules(n), pointsPerMatch: 0, seed: 0, rounds, plannedRounds: rounds.length, createdAt: new Date().toISOString(),
    team: { a: teamA.id, b: teamB.id, names: [teamA.name, teamB.name], n, lineups: [[...lineupA], [...lineupB]],
      ...(legs === 1 ? { legs: 1 } : {}), ...(teamWinBy(n, winBy) === 'sets' ? { winBy: 'sets' } : {}),
      ...(teamBestOf(n, legs) ? { bestOf: teamBestOf(n, legs) } : {}), ...(label ? { label } : {}), ...(brand ? { brand } : {}) },
    venue, date, time,
  }
}

/**
 * The courts of the venue this match is booked on, for the score page, the TV and spectators without an account:
 * onCourts[i] = { n: number at the venue, name: '' or the venue's name for it } for court i + 1 of the match. Returns t
 * itself when nothing changed. onCourtsAt (not editedAt): a move never competes with scores or settings when phones merge.
 */
export function setCourts(t, courts, names = []) {
  const onCourts = courts.map((n) => ({ n, name: names[n - 1] || '' }))
  if (JSON.stringify(onCourts) === JSON.stringify(t.onCourts || [])) return t
  return { ...t, onCourts, onCourtsAt: stamp() }
}
/** Name of court n (1 …) of a match: as the venue calls it once known, else 'Court n'. */
export function matchCourt(t, n) {
  const c = t.onCourts?.[n - 1]
  return c?.name || _t('Court {0}', [c?.n || n])
}
/** All courts of a team match in one line, '' while they are not known. */
export const matchCourts = (t) => (t.onCourts || []).map((_, i) => matchCourt(t, i + 1)).join(', ')

/** Sets and courts of a format, and the time it takes when one set lasts `minutes`. */
export function teamPlan(n, minutes = 30, legs = 2) {
  const waves = n === 2 ? teamSets(n, legs) : (legs === 1 ? 1 : 2) * teamWaves(n).length
  return { sets: teamSets(n, legs), courts: teamCourts(n), waves, minutes: waves * minutes }
}

/** Best of 3: the set that is not needed any more because a pair has won the sets before it. Back again when a score is corrected. */
const decided = (t, i) => !!t.team.bestOf && !t.rounds[i].matches[0].score
  && [0, 1].some((side) => t.rounds.filter((r, k) => k < i && !r.decider && r.matches[0].result === side).length > t.team.bestOf / 2)
/** Rounds of a Duo match that are stored but not played. Best of 3 that ended 2-0: the third set (see decided).
 *  A Duo match made before 2.60.0 still stores a 4th set. It is not part of the match unless it was played or is being
 *  scored; it stays in the stored rounds, so older apps and the other organisers' phones keep the same set numbers. */
export const spareRound = (t, i) => t.kind === 'team' && t.team?.n === 2 && !t.rounds[i].decider
  && (decided(t, i) || (i >= DUO_SETS && t.rounds[i].matches.every((m) => !m.score && !liveGames(m))))
/** The rounds that count, as shown everywhere (without the spare sets of a Duo match). */
export const matchRounds = (t) => t.rounds.filter((_, i) => !spareRound(t, i))

/** Where the team match stands: totals, winner, and whether a super tie-break is needed. */
export function teamStatus(t) {
  const sets = matchRounds(t).filter((r) => !r.decider).flatMap((r) => r.matches)
  const played = sets.filter((m) => m.score)
  const decider = t.rounds.find((r) => r.decider)?.matches[0] || null
  const res = teamResult(played, t.team.n, decider?.score ? decider : null, { legs: t.team.legs, winBy: t.team.winBy, bestOf: t.team.bestOf, total: sets.length })
  return { ...res, played: played.length, total: sets.length, decider }
}

const pairKey = (p) => [...p].sort().join('\u0000')

/**
 * Standings of the pairs of each team (sets of both rounds, without the super tie-break), as in a results poster:
 * P sets played, W sets won, GD game difference, Pts games won. Sorted by Pts, then GD, then W. The first pair of a team
 * that played is its MVP; the match MVP is the MVP of the winning team (null while there is no winner).
 * Returns { sides: [[{ players, p, w, l, gf, ga, gd, pts, mvp }], …], mvp: { side, players } | null, winner }.
 */
export function teamStandings(t) {
  const s = teamStatus(t)
  const sides = [{}, {}]
  const row = (side, players) => (sides[side][pairKey(players)] ||= { players: [...players], p: 0, w: 0, l: 0, gf: 0, ga: 0 })
  matchRounds(t).filter((r) => !r.decider).forEach((r) => r.matches.forEach((m) => {
    row(0, m.a); row(1, m.b)
    if (!m.score) return
    for (const side of [0, 1]) {
      const x = row(side, side ? m.b : m.a)
      x.p++
      x.gf += m.score[side]; x.ga += m.score[1 - side]
      if (m.result === side) x.w++
      else if (m.result === 1 - side) x.l++
    }
  }))
  const order = (x, y) => y.pts - x.pts || y.gd - x.gd || y.w - x.w
  const out = sides.map((rows) => {
    const list = Object.values(rows).map((x) => ({ ...x, gd: x.gf - x.ga, pts: x.gf, mvp: false })).sort(order)
    if (list[0]?.p) list[0].mvp = true
    return list
  })
  const top = s.winner === null ? null : out[s.winner].find((x) => x.mvp)
  return { sides: out, mvp: top ? { side: s.winner, players: top.players } : null, winner: s.winner }
}

/** Games of a set that is being scored live right now ([a, b]), else null. */
export const liveGames = (m) => (!m.score && m.live && m.live.winner === null && m.live.pointsPlayed > 0 ? [...m.live.games] : null)

/**
 * Everything the results / live view and the poster show (2.48.0): status, totals with the live sets counted, the sets
 * by wave (each { label, decider, matches: [{ court, a, b, score, state: 'done' | 'live' | 'next' }] }), the pair
 * standings and the MVP. `mvp` is the match MVP once there is a winner, before that the MVP of the team that leads.
 */
export function teamBoard(t) {
  const s = teamStatus(t)
  const { sides } = teamStandings(t)
  const games = [...s.games]
  let wave = 0
  const sets = matchRounds(t).map((r) => {
    const matches = r.matches.map((m) => {
      const lg = liveGames(m)
      if (lg) { games[0] += lg[0]; games[1] += lg[1] }
      return { court: m.court, a: m.a, b: m.b, score: m.score || lg, state: m.score ? 'done' : lg ? 'live' : 'next' }
    })
    return { label: r.decider ? _t('Super tie-break') : _t('Set {0}', [++wave]), decider: !!r.decider, matches }
  })
  const live = sets.some((x) => x.matches.some((m) => m.state === 'live'))
  const now = sets.findIndex((x) => x.matches.some((m) => m.state !== 'done'))
  const finished = s.winner !== null
  const lead = finished ? s.winner : games[0] === games[1] ? null : games[0] > games[1] ? 0 : 1
  const top = lead === null ? null : sides[lead].find((x) => x.mvp) || null
  return { ...s, games, finished, live, lead, now, sets, sides, waves: wave,
    courts: Math.max(1, ...t.rounds.filter((r) => !r.decider).map((r) => r.matches.length)),
    mvp: top ? { side: lead, ...top } : null }
}

/** Plain text of the result (champion, MVP, pair standings) for whoever designs the results poster. */
export function teamResultText(t) {
  const { sides, mvp, winner } = teamStandings(t)
  const s = teamStatus(t)
  const names = t.team.names
  const lines = [`${names[0]} x ${names[1]}`, `${names[0]} ${s.games[0]} - ${s.games[1]} ${names[1]} (${_t('games')})`]
  if (winner !== null) lines.push(`${_t('Champion')}: ${names[winner]}`)
  if (mvp) lines.push(`MVP: ${mvp.players.join(' / ')}`)
  sides.forEach((rows, side) => {
    lines.push('', `${names[side]} — # · ${_t('Pair')} · P · W · GD · Pts`)
    rows.forEach((x, i) => lines.push(`${i + 1}. ${x.players.join(' / ')} · ${x.p} · ${x.w} · ${x.gd > 0 ? '+' : ''}${x.gd} · ${x.pts}${x.mvp ? ' · MVP' : ''}`))
  })
  return lines.join('\n')
}

/** Adds the super tie-break (to 10) when games and sets are equal; each team chooses its pair. */
export function addDecider(t, pairA, pairB) {
  const s = teamStatus(t)
  if (!s.needsDecider) throw new Error(_t('A super tie-break is only played when games and sets are equal'))
  if (s.decider) throw new Error(_t('The super tie-break is already there'))
  const ok = (pair, side) => pair.length === 2 && pair[0] !== pair[1] && pair.every((p) => t.team.lineups[side].includes(p))
  if (!ok(pairA, 0) || !ok(pairB, 1)) throw new Error(_t('Choose two players of each team'))
  const n = structuredClone(t)
  n.rounds.push({ decider: true, byes: [], matches: [{ court: 1, a: [...pairA], b: [...pairB], score: null }] })
  n.plannedRounds = n.rounds.length
  n.editedAt = stamp()
  return n
}

/** n: players a side; Duo has one pair, so its rounds are simply sets. */
export const roundLabel = (r, i, n = 0) => (r.decider ? _t('Super tie-break') : n === 2 ? _t('Set {0}', [i + 1]) : r.leg ? _t('Round {0} · wave {1}', [r.leg, r.wave]) : _t('Round {0}', [i + 1]))

/**
 * The captain's roster edit, as the security rules allow it: nobody becomes a member without saying yes. wanted: the
 * account ids the captain wants (captain first); team: the team now (null for a new team). Members who stay remain
 * members, everybody new is invited; members and invitations left out are removed.
 */
export function rosterChange(wanted, team = null, owner = wanted[0]) {
  const list = [...new Set(wanted)]
  const now = new Set(team ? team.members : [owner])
  const members = [owner, ...list.filter((x) => x !== owner && now.has(x))]
  const invites = list.filter((x) => x !== owner && !now.has(x))
  return { members, invites }
}

/** Vice-captains of a team (2.78.0): members named by the captain. Somebody who left the team no longer counts. */
export const vicesOf = (team) => (team?.vices || []).filter((x) => x !== team.owner && team.members.includes(x))

/** May this player prepare matches for the team (book, challenge, answer, lineup, reveal)? The captain and the
 *  vice-captains; name, roster and vice-captains stay with the captain. */
export const runsTeam = (team, uid) => !!team && !!uid && (team.owner === uid || vicesOf(team).includes(uid))

/** The side of a challenge this player runs: 'a', 'b' or null. His own team goes before one he is vice-captain of. */
export const sideRun = (ta, tb, uid) => {
  if (!uid) return null
  return ta?.owner === uid ? 'a' : tb?.owner === uid ? 'b' : runsTeam(ta, uid) ? 'a' : runsTeam(tb, uid) ? 'b' : null
}

/**
 * Teams are flexible (2.47.0, owner 2026-12-21): a team has no format of its own. The format (players a side) is chosen
 * per match, and the captain picks that many players of the roster for the lineup. A team can play a format when its
 * roster has enough players.
 */
export const canPlay = (team, n) => (team?.members?.length || 0) >= n

/**
 * Team strength (owner 2026-12-21): there is no team rating of its own. A team is as strong as the average level of its
 * players: of the whole roster, or of the lineup once it is known (players: account ids). ratings: { [id]: { rating } };
 * a player without a rating counts as 3. NaN for a team without players.
 */
export function teamLevel(team, ratings, players = team?.members || []) {
  if (!players.length) return NaN
  return Math.round(players.reduce((s, id) => s + (ratings[id]?.rating ?? 3), 0) / players.length * 100) / 100
}

/** Matches, wins and losses of a team over all formats (tr: its entry of computeTeamRatings). */
export function teamRecord(tr) {
  const f = Object.values(tr?.formats || {})
  return { played: f.reduce((s, x) => s + x.played, 0), won: f.reduce((s, x) => s + x.won, 0), lost: f.reduce((s, x) => s + x.lost, 0) }
}
