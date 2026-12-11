// Startomic (team mode): two teams of N players (Duo 2, Trio 3, Quatro 4, Sextet 6) play two rounds of doubles sets. Pairs (1,2) (2,3) … (N,1) of each team meet the
// pair with the same numbers of the other team (Quatro ABCD x EFGH: AB x EF, CD x GH, then AC x EH, BD x FG); the second round
// repeats the first. Every player plays 4 sets.
// The team with the most games wins (then the most sets, then a super tie-break to 10). A team match is a tournament of
// kind 'team': every set is a rated match of 4 accounts, so votes, upload and ratings work as for a ranked match.
import { newId, stamp } from './padel.js'
import { PRESETS } from './scoring.js'
import { TEAM_SIZES, teamCourts, teamMatchups, teamResult, teamSets, teamWaves } from './rating.js'
import { _t } from './i18n.js'

/** One official FIP set: race to 6 games, 5-5 → play to 7, tiebreak at 6-6, Star Point. */
export const TEAM_RULES = { ...PRESETS.padel, bestOf: 1 }
export const DECIDER_TO = 10

export function newTeamMatch({ teamA, teamB, lineupA, lineupB, profiles, venue = '', date = '', time = '', legs = 2, winBy = 'games', label = '', brand = '' }) {
  const n = lineupA.length
  if (teamA.id === teamB.id) throw new Error(_t('Choose another team as opponent'))
  if (n !== lineupB.length) throw new Error(_t('Both teams play with the same number of players'))
  if (!TEAM_SIZES.includes(n)) throw new Error(_t('A team match is played with 2 to 10 players a team'))
  const all = [...lineupA, ...lineupB]
  if (all.some((x) => !x) || new Set(all).size !== all.length) throw new Error(_t('Choose different players for every place'))
  if (!all.every((x) => profiles[x])) throw new Error(_t('Every player needs a Viborix account'))
  const waves = teamMatchups(n)
  const rounds = []
  for (let leg = 1; leg <= (legs === 1 ? 1 : 2); leg++) {
    waves.forEach((wave, w) => rounds.push({ leg, wave: w + 1, byes: [],
      matches: wave.map(({ a: [i, j], b: [k, l] }, c) => ({ court: c + 1, a: [lineupA[i], lineupA[j]], b: [lineupB[k], lineupB[l]], score: null })) }))
  }
  return {
    id: newId('t'), name: `${teamA.name} vs ${teamB.name}`, format: 'team', kind: 'team', players: all,
    courts: teamCourts(n), scoring: 'games', compensation: 'none', rated: true, profiles: { ...profiles },
    rules: { ...TEAM_RULES }, pointsPerMatch: 0, seed: 0, rounds, plannedRounds: rounds.length, createdAt: new Date().toISOString(),
    team: { a: teamA.id, b: teamB.id, names: [teamA.name, teamB.name], n, lineups: [[...lineupA], [...lineupB]],
      ...(legs === 1 ? { legs: 1 } : {}), ...(winBy === 'sets' ? { winBy: 'sets' } : {}), ...(label ? { label } : {}), ...(brand ? { brand } : {}) },
    venue, date, time,
  }
}

/** Sets and courts of a format, and the time it takes when one set lasts `minutes`. */
export function teamPlan(n, minutes = 30, legs = 2) {
  const waves = (legs === 1 ? 1 : 2) * teamWaves(n).length
  return { sets: teamSets(n, legs), courts: teamCourts(n), waves, minutes: waves * minutes }
}

/** Where the team match stands: totals, winner, and whether a super tie-break is needed. */
export function teamStatus(t) {
  const sets = t.rounds.filter((r) => !r.decider).flatMap((r) => r.matches)
  const played = sets.filter((m) => m.score)
  const decider = t.rounds.find((r) => r.decider)?.matches[0] || null
  const res = teamResult(played, t.team.n, decider?.score ? decider : null, { legs: t.team.legs, winBy: t.team.winBy })
  return { ...res, played: played.length, total: sets.length, decider }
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

export const roundLabel = (r, i) => (r.decider ? _t('Super tie-break') : r.leg ? _t('Round {0} · wave {1}', [r.leg, r.wave]) : _t('Round {0}', [i + 1]))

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

/**
 * The one format (players a side) a team plays: fixed when the team is created (2.36.0). Teams from before that have
 * none; they count as the format they played most (tr: the team's entry of computeTeamRatings), else 0 = not chosen yet.
 */
export function teamSize(team, tr = null) {
  if (Number.isInteger(team?.n) && team.n >= 2 && team.n <= 10) return team.n
  const played = Object.values(tr?.formats || {}).filter((f) => f.played > 0).sort((a, b) => b.played - a.played || a.n - b.n)
  return played[0]?.n || 0
}

/** Teams grouped by format, in the order of `sizes`; teams without a format come last under 0. */
export function teamsBySize(teams, sizes, sizeOf = teamSize) {
  const out = sizes.map((n) => ({ n, teams: [] }))
  const none = { n: 0, teams: [] }
  for (const t of teams) (out.find((g) => g.n === sizeOf(t)) || none).teams.push(t)
  return none.teams.length ? [...out, none] : out
}
