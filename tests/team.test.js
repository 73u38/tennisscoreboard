import { describe, expect, it } from 'vitest'
import { mergeTournament, setSets } from '../src/lib/padel.js'
import { TEAM_FACTOR, computeRatings, computeTeamRatings, recordTournament, signature, teamResult, teamUsage, teamWaves } from '../src/lib/rating.js'
import { addDecider, canPlay, matchCourt, matchCourts, matchRounds, setCourts, teamBoard, newTeamMatch, rosterChange, runsTeam, sideRun, teamLevel, teamPlan, teamRecord, teamResultText, teamStandings, teamStatus, vicesOf } from '../src/lib/team.js'
import { teamSide } from '../src/lib/rating.js'

const lineup = (p, n) => Array.from({ length: n }, (_, i) => `${p}${i + 1}`)
const make = (n, extra = {}) => {
  const la = lineup('A', n)
  const lb = lineup('B', n)
  const profiles = Object.fromEntries([...la, ...lb].map((x) => [x, x.toLowerCase()]))
  return newTeamMatch({ teamA: { id: 'ta', name: 'Startomic' }, teamB: { id: 'tb', name: 'Viper' }, lineupA: la, lineupB: lb, profiles, ...extra })
}
const players = (n, start = 3) => [...lineup('a', n), ...lineup('b', n)].map((id) => ({ id, name: id, start }))
const scoreAll = (t, sets) => {
  let k = 0
  t.rounds.forEach((r, ri) => r.matches.forEach((_, ci) => { t = setSets(t, ri, ci, [sets[k++ % sets.length]]) }))
  return t
}
const confirm = (ms) => ms.map((m) => ({ ...m, online: false }))

describe('team pairs and waves', () => {
  for (let n = 3; n <= 10; n++) {
    it(`${n} players: every pair once a round, nobody twice in a wave`, () => {
      const waves = teamWaves(n)
      const pairs = waves.flat()
      expect(pairs).toHaveLength(n)
      for (const w of waves) expect(new Set(w.flat()).size).toBe(w.length * 2)
      expect(waves.length).toBe(n === 3 ? 3 : n % 2 ? 3 : 2)
    })
  }
  for (const [n, sets, courts, hours] of [[2, 3, 1, 1.5], [3, 6, 1, 3], [4, 8, 2, 2], [6, 12, 3, 2]]) {
    it(`format ${n} vs ${n}: ${sets} sets on ${courts} court(s), ${hours} hours at 30 minutes a set, every player ${n === 2 ? 3 : 4} sets`, () => {
      expect(teamPlan(n)).toMatchObject({ sets, courts, minutes: hours * 60 })
      const t = make(n)
      const all = t.rounds.flatMap((r) => r.matches)
      expect(all).toHaveLength(sets)
      expect(t.courts).toBe(courts)
      for (const r of t.rounds) expect(new Set(r.matches.flatMap((m) => [...m.a, ...m.b])).size).toBe(r.matches.length * 4)
      for (const p of t.players) expect(all.filter((m) => [...m.a, ...m.b].includes(p))).toHaveLength(n === 2 ? 3 : 4)
    })
  }
  it('Quatro follows the poster: 1 and 3 left, 2 and 4 right, four different sets on 2 courts', () => {
    const t = make(4)
    const [A1, A2, A3, A4] = t.team.lineups[0]
    const [B1, B2, B3, B4] = t.team.lineups[1]
    const wave = (r) => r.matches.map((m) => [m.a, m.b])
    expect(t.rounds.map(wave)).toEqual([
      [[[A1, A2], [B1, B2]], [[A3, A4], [B3, B4]]],
      [[[A1, A4], [B1, B4]], [[A3, A2], [B3, B2]]],
      [[[A1, A2], [B3, B2]], [[A3, A4], [B1, B4]]],
      [[[A1, A4], [B1, B2]], [[A3, A2], [B3, B4]]],
    ])
    expect(t.rounds.map((r) => r.leg)).toEqual([1, 1, 2, 2])
    expect([0, 1, 2, 3].map((i) => teamSide(4, i))).toEqual(['left', 'right', 'left', 'right'])
    expect(teamSide(6, 0)).toBe(null)
    // every pair is one left + one right player
    for (const m of t.rounds.flatMap((r) => r.matches)) for (const [side, pair] of [[0, m.a], [1, m.b]])
      expect(pair.map((p) => teamSide(4, t.team.lineups[side].indexOf(p)))).toEqual(['left', 'right'])
    // one deuce, then Star Point; the other formats keep the FIP Star Point
    expect(t.rules.starPointAfter).toBe(2)
    expect(make(6).rules.starPointAfter).toBe(3)
    expect(make(4, { legs: 1 }).rounds.map(wave)).toEqual(t.rounds.slice(0, 2).map(wave))
  })
  it('2 to 10 players a side (5 and 7 to 10 for city brands)', () => {
    for (const n of [5, 7, 8, 10]) expect(make(n).team.n).toBe(n)
    expect(() => make(11)).toThrow('2 to 10')
  })
  it('Trio is AB-DE, BC-EF, CA-FD on one court, twice', () => {
    const t = make(3)
    expect(t.rounds.map((r) => [r.matches[0].a.join(''), r.matches[0].b.join('')])).toEqual([
      ['A1A2', 'B1B2'], ['A2A3', 'B2B3'], ['A3A1', 'B3B1'], ['A1A2', 'B1B2'], ['A2A3', 'B2B3'], ['A3A1', 'B3B1']])
    expect(t.courts).toBe(1)
  })
  it('rejects wrong line-ups', () => {
    expect(() => newTeamMatch({ teamA: { id: 'x' }, teamB: { id: 'x' }, lineupA: ['a'], lineupB: ['b'], profiles: {} })).toThrow()
    expect(() => newTeamMatch({ teamA: { id: 'x' }, teamB: { id: 'y' }, lineupA: ['a', 'b'], lineupB: ['c', 'd'], profiles: {} })).toThrow()
    expect(() => newTeamMatch({ teamA: { id: 'x' }, teamB: { id: 'y' }, lineupA: ['a', 'b', 'c'], lineupB: ['a', 'e', 'f'], profiles: {} })).toThrow('different')
  })
})

describe('Duo is 3 sets (2.60.0)', () => {
  // a match made before 2.60.0 stores 4 sets
  const old = () => {
    const t = make(2)
    t.rounds.push({ ...structuredClone(t.rounds[2]), wave: 2 })
    delete t.team.winBy
    delete t.team.bestOf
    return { ...t, plannedRounds: 4 }
  }
  const play = (t, ...sets) => { sets.forEach((s, i) => { t = setSets(t, i, 0, [s]) }); return t }
  it('a planned 4-set match shows 3 sets and has a winner, MVP and board after set 3', () => {
    let t = old()
    expect(teamStatus(t)).toMatchObject({ total: 3, complete: false })
    expect(teamBoard(t)).toMatchObject({ waves: 3, now: 0 })
    expect(teamBoard(t).sets).toHaveLength(3)
    t = play(t, [6, 3], [4, 6])
    expect(teamStatus(t)).toMatchObject({ played: 2, winner: null })
    t = setSets(t, 2, 0, [[6, 4]])
    expect(teamStatus(t)).toMatchObject({ played: 3, total: 3, winner: 0, by: 'games' })
    expect(teamStandings(t).mvp).toEqual({ side: 0, players: ['A1', 'A2'] })
    expect(t.rounds).toHaveLength(4)      // the stored rounds stay as they are
    const tr = computeTeamRatings([{ id: 'ta', name: 'A', start: 3 }, { id: 'tb', name: 'B', start: 3 }], confirm(recordTournament([], t)))
    expect(tr.ta.formats[2]).toMatchObject({ played: 1, won: 1 })
  })
  it('a match played over 4 sets keeps its result; a 4th set being scored still counts', () => {
    const t = play(old(), [6, 4], [6, 4], [2, 6], [2, 6])
    expect(teamStatus(t)).toMatchObject({ played: 4, total: 4, games: [16, 20], winner: 1 })
    const live = play(old(), [6, 4], [6, 4], [2, 6])
    live.rounds[3].matches[0].live = { winner: null, pointsPlayed: 3, games: [0, 0] }
    expect(teamStatus(live)).toMatchObject({ total: 4, winner: null })
    expect(teamBoard(live).sets).toHaveLength(4)
  })
  it('a super tie-break after a tie comes right after set 3, also in an old match', () => {
    for (const t0 of [make(2), old()]) {
      const t = play(t0, [6, 3], [3, 6], [4, 4])
      expect(teamStatus(t).needsDecider).toBe(true)
      let d = addDecider(t, ['A1', 'A2'], ['B1', 'B2'])
      d = setSets(d, d.rounds.length - 1, 0, [[10, 7]])
      expect(teamStatus(d)).toMatchObject({ winner: 0, by: 'decider', total: 3 })
      expect(teamBoard(d).sets.map((x) => x.decider)).toEqual([false, false, false, true])
    }
  })
  it('a new Duo match is won by most sets, an older one by most games', () => {
    const t = play(make(2), [0, 6], [6, 4], [7, 5])
    expect(teamStatus(t)).toMatchObject({ games: [13, 15], won: [2, 1], winner: 0, by: 'sets' })
    const before = structuredClone(t)
    delete before.team.winBy
    delete before.team.bestOf
    expect(teamStatus(before)).toMatchObject({ winner: 1, by: 'games' })
    expect(make(3).team.winBy).toBeUndefined()
    const tr = computeTeamRatings([{ id: 'ta', name: 'A', start: 3 }, { id: 'tb', name: 'B', start: 3 }], confirm(recordTournament([], t)))
    expect(tr.ta.formats[2]).toMatchObject({ won: 1 })
    // made in 2.68.0 to 2.71.0: most sets, but all 3 sets are played
    const three = play(make(2), [6, 0], [6, 0])
    delete three.team.bestOf
    expect(teamStatus(three)).toMatchObject({ winner: null, total: 3 })
    expect(make(3).team.bestOf).toBeUndefined()
    expect(make(2, { legs: 1 }).team.bestOf).toBeUndefined()
  })
  it('a new Duo match is best of 3: over at 2-0, set 3 only at 1-1', () => {
    const two = play(make(2), [6, 4], [7, 6])
    expect(teamStatus(two)).toMatchObject({ winner: 0, by: 'sets', played: 2, total: 2, won: [2, 0], complete: true })
    expect(teamBoard(two)).toMatchObject({ finished: true, waves: 2, now: -1 })
    expect(teamBoard(two).sets).toHaveLength(2)
    expect(matchRounds(two)).toHaveLength(2)
    expect(two.rounds).toHaveLength(3)
    // ratings and league: two sets are enough, but only once both are confirmed
    const recs = recordTournament([], two)
    expect(recs).toHaveLength(2)
    expect(recs[0].team.bestOf).toBe(3)
    const teams = [{ id: 'ta', name: 'A', start: 3 }, { id: 'tb', name: 'B', start: 3 }]
    expect(computeTeamRatings(teams, confirm(recs)).ta.formats[2]).toMatchObject({ played: 1, won: 1 })
    // a corrected score brings set 3 back
    const fixed = play(two, [6, 4], [6, 7])
    expect(teamStatus(fixed)).toMatchObject({ winner: null, played: 2, total: 3, won: [1, 1] })
    expect(teamStatus(setSets(fixed, 2, 0, [[3, 6]]))).toMatchObject({ winner: 1, total: 3, won: [1, 2] })
    expect(teamStatus(play(make(2), [6, 4])).winner).toBe(null)
  })
  it('one round stays 2 sets', () => { expect(make(2, { legs: 1 }).rounds).toHaveLength(2); expect(teamPlan(2, 30, 1).sets).toBe(2) })
})

describe('team result', () => {
  it('the most games wins, even when the sets are 3-3', () => {
    const t = scoreAll(make(3), [[6, 3], [4, 6], [7, 6], [5, 7], [6, 2], [3, 6]])
    const s = teamStatus(t)
    expect(s).toMatchObject({ games: [31, 30], won: [3, 3], winner: 0, by: 'games', needsDecider: false })
  })
  it('equal games: the most sets, else a super tie-break', () => {
    expect(teamResult([{ score: [6, 0], result: 0 }, { score: [6, 7], result: 1 }, { score: [6, 7], result: 1 }, { score: [7, 5], result: 0 },
      { score: [6, 4], result: 0 }, { score: [3, 6], result: 1 }], 3)).toMatchObject({ games: [34, 29] })
    const tie = scoreAll(make(3), [[6, 4], [4, 6]])
    const s = teamStatus(tie)
    expect(s).toMatchObject({ games: [30, 30], won: [3, 3], winner: null, needsDecider: true })
    expect(() => addDecider(tie, ['A1', 'B1'], ['B1', 'B2'])).toThrow()
    let d = addDecider(tie, ['A1', 'A3'], ['B2', 'B3'])
    d = setSets(d, d.rounds.length - 1, 0, [[8, 10]])
    expect(teamStatus(d)).toMatchObject({ winner: 1, by: 'decider' })
    expect(() => addDecider(scoreAll(make(3), [[6, 3]]), ['A1', 'A2'], ['B1', 'B2'])).toThrow()
  })
})

describe('ratings from a team match', () => {
  it('each set changes the level by half, from the levels before the team match; the super tie-break changes none', () => {
    let t = scoreAll(make(3), [[6, 4], [4, 6]])
    t = addDecider(t, ['A1', 'A2'], ['B1', 'B2'])
    t = setSets(t, t.rounds.length - 1, 0, [[10, 4]])
    const ms = confirm(recordTournament([], t))
    expect(ms).toHaveLength(7)
    expect(ms.filter((m) => m.decider)).toHaveLength(1)
    expect(ms.every((m) => m.group === t.id && m.team.n === 3)).toBe(true)
    const r = computeRatings(players(3), ms)
    expect(r.a1.history).toHaveLength(4)
    expect(r.a1).toMatchObject({ played: 1, won: 1, lost: 0 })              // one match, won on the super tie-break
    expect(r.b1).toMatchObject({ played: 1, won: 0, lost: 1 })
    expect(r.a1.history.every((h) => h.expected === 0.5)).toBe(true)      // levels frozen at the start: equal players
    expect(r.a1.steps).toBe(1)                                             // one calibration step
    // equal players, one win 6-4: K 0.6 × weight 1 × factor 0.5 × (½ × 1 + ½ × 0.6 − 0.5)
    expect(r.a1.history[0].change).toBeCloseTo(Math.round(0.6 * TEAM_FACTOR * 0.3 * 100) / 100, 2)
  })
  it('team ratings follow the team result, only when every set is confirmed', () => {
    const t = scoreAll({ ...make(4), owner: 'zz' }, [[6, 2], [6, 3], [4, 6]])
    const ms = recordTournament([], t)
    const teams = [{ id: 'ta', name: 'Startomic', start: 3.2 }, { id: 'tb', name: 'Viper', start: 3 }]
    expect(computeTeamRatings(teams, ms).ta.formats[4]).toBeUndefined()    // online, not confirmed yet
    const all = confirm(ms)
    const tr = computeTeamRatings(teams, all)
    expect(tr.ta.formats[4]).toMatchObject({ played: 1, won: 1 })
    expect(tr.tb.formats[4]).toMatchObject({ played: 1, lost: 1 })
    // favourite wins: 0.4 × (1 − 59%) ≈ +0.16 in its first team match
    expect(tr.ta.formats[4].rating).toBeCloseTo(3.2 + 0.4 * (1 - 1 / (1 + 10 ** (-0.2 / 1.25))), 2)
    expect(computeTeamRatings(teams, all.slice(1)).ta.formats[4]).toBeUndefined()      // a set is missing
  })
  it('every format has its own team rating', () => {
    const teams = [{ id: 'ta', name: 'Startomic', start: 3 }, { id: 'tb', name: 'Viper', start: 3 }]
    const quatro = confirm(recordTournament([], scoreAll(make(4), [[6, 2]])))
    const duo = confirm(recordTournament([], scoreAll(make(2), [[2, 6]])))
    const tr = computeTeamRatings(teams, [...quatro, ...duo])
    expect(tr.ta.formats[4]).toMatchObject({ played: 1, won: 1, rating: 3.2 })
    expect(tr.ta.formats[2]).toMatchObject({ played: 1, lost: 1, rating: 2.8 })
    expect(tr.ta.formats[3]).toBeUndefined()
  })
  it('a downloaded set keeps its team, a forged factor or group is replaced or refused', async () => {
    globalThis.window ||= { location: { origin: 'http://x', pathname: '/' } }
    const { parseMatch } = await import('../src/lib/cloud.js')
    const t = scoreAll(make(3), [[6, 2]])
    const m = recordTournament([], t)[0]
    const doc = (body) => ({ tournament: t.id, players: [...m.a, ...m.b], votes: {}, json: JSON.stringify(body) })
    const id = `${t.id}:0:0`
    expect(parseMatch(id, doc({ ...m, factor: 5 }))).toMatchObject({ group: t.id, factor: TEAM_FACTOR, team: { a: 'ta', b: 'tb', n: 3 } })
    expect(parseMatch(id, doc({ ...m, group: 'other' }))).toBe(null)
    expect(parseMatch(id, doc({ ...m, team: { ...m.team, n: 50 } }))).toBe(null)
    expect(signature(parseMatch(id, doc(m)))).toBe(signature(m))
    expect(parseMatch(id, doc(m)).scoredAt).toBe(m.scoredAt)
  })
})

describe('usage per month', () => {
  it('counts team matches by month, court, team and player, with the venue and date of the match', async () => {
    const a = recordTournament([], scoreAll(make(3, { venue: 'Court One', date: '2026-12-20' }), [[6, 2]]), '2026-12-03T10:00:00Z')
    const b = recordTournament([], scoreAll(make(2, { venue: 'Court One', date: '2027-01-05' }), [[6, 2]]))
    const c = recordTournament([], scoreAll(make(4), [[6, 2]]), '2026-12-04T10:00:00Z')
    const u = teamUsage([...a, ...b, ...c])
    expect(u.map((x) => x.month)).toEqual(['2027-01', '2026-12'])
    expect(u[1]).toMatchObject({ matches: 2, players: 14, byVenue: { 'Court One': 1, '—': 1 }, byTeam: { ta: 2, tb: 2 } })
    expect(u[1].byPlayer.a1).toBe(2)
    expect(u[1].byPlayer.a4).toBe(1)
    expect(u[0]).toMatchObject({ matches: 1, players: 4 })
    globalThis.window ||= { location: { origin: 'http://x', pathname: '/' } }
    const { parseMatch } = await import('../src/lib/cloud.js')
    const m = a[0]
    const back = parseMatch(m.id, { tournament: m.tournament, players: [...m.a, ...m.b], votes: {}, json: JSON.stringify(m) })
    expect(back).toMatchObject({ venue: 'Court One', day: '2026-12-20' })
  })
})

describe('roster changes need the player\'s yes', () => {
  it('the captain and his vice-captains run the team, as long as they are members (2.78.0)', () => {
    const t = { owner: 'cap', members: ['cap', 'v', 'p'], vices: ['v', 'gone'] }
    expect(vicesOf(t)).toEqual(['v'])
    expect(['cap', 'v', 'p', 'gone', undefined].map((u) => runsTeam(t, u))).toEqual([true, true, false, false, false])
    expect(runsTeam({ owner: 'cap', members: ['cap'] }, 'x')).toBe(false)   // teams of older apps have no vices
    expect(runsTeam(undefined, 'x')).toBe(false)
  })
  it('somebody who runs both teams of a match acts for his own team first', () => {
    const own = { owner: 'me', members: ['me'] }
    const vice = { owner: 'x', members: ['x', 'me'], vices: ['me'] }
    expect([sideRun(vice, own, 'me'), sideRun(own, vice, 'me'), sideRun(vice, null, 'me'), sideRun(vice, own, 'z')]).toEqual(['b', 'a', 'a', null])
  })
  it('a new team: only the captain is a member, everybody else is invited', () => {
    expect(rosterChange(['a', 'b', 'c'])).toEqual({ members: ['a'], invites: ['b', 'c'] })
  })
  it('members who stay remain, new players are invited, left-out players and invitations go', () => {
    const team = { members: ['a', 'b', 'c'], invites: ['d', 'e'] }
    expect(rosterChange(['a', 'b', 'd', 'f'], team)).toEqual({ members: ['a', 'b'], invites: ['d', 'f'] })
  })
  it('the captain always stays a member, duplicates count once', () => {
    expect(rosterChange(['a', 'b', 'b'], { members: ['a'] }, 'a')).toEqual({ members: ['a'], invites: ['b'] })
  })
})

describe('flexible teams (2.47.0)', () => {
  it('a team plays any format its roster has enough players for', () => {
    expect(canPlay({ members: ['a', 'b', 'c'] }, 2)).toBe(true)
    expect(canPlay({ members: ['a', 'b', 'c'] }, 3)).toBe(true)
    expect(canPlay({ members: ['a', 'b', 'c'] }, 4)).toBe(false)
    expect(canPlay(null, 2)).toBe(false)
  })
  it('team strength is the average level of its players (roster or lineup); no team rating', () => {
    const r = { a: { rating: 4 }, b: { rating: 3.5 }, c: { rating: 2 } }
    expect(teamLevel({ members: ['a', 'b', 'c'] }, r)).toBe(3.17)
    expect(teamLevel({ members: ['a', 'b', 'c'] }, r, ['a', 'b'])).toBe(3.75)
    expect(teamLevel({ members: ['a', 'x'] }, r)).toBe(3.5)
    expect(teamLevel({ members: [] }, r)).toBeNaN()
  })
  it('the record of a team counts every format', () => {
    expect(teamRecord({ formats: { 2: { played: 2, won: 1, lost: 1 }, 6: { played: 1, won: 1, lost: 0 } } })).toEqual({ played: 3, won: 2, lost: 1 })
    expect(teamRecord(undefined)).toEqual({ played: 0, won: 0, lost: 0 })
  })
})

describe('MVP and pair standings', () => {
  it('the pair with most games won is the MVP of its team; the match MVP comes from the winner', () => {
    // Quatro: sets in order (court 1, court 2) per wave
    let t = make(4)
    const sets = [[6, 2], [4, 6], [6, 3], [5, 7], [6, 1], [6, 6], [6, 4], [2, 6]]
    let k = 0
    t.rounds.forEach((r, ri) => r.matches.forEach((_, ci) => { const [x, y] = sets[k++]; t = setSets(t, ri, ci, x === y ? [[7, 6]] : [[x, y]]) }))
    const s = teamStandings(t)
    expect(teamStatus(t).winner).toBe(0)
    const a = s.sides[0]
    expect(a).toHaveLength(4)
    expect(a[0]).toMatchObject({ players: ['A1', 'A2'], p: 2, w: 2, gf: 12, ga: 3, gd: 9, pts: 12, mvp: true })
    expect(a.filter((x) => x.mvp)).toHaveLength(1)
    expect(s.mvp).toEqual({ side: 0, players: ['A1', 'A2'] })
    expect(s.sides[1].filter((x) => x.mvp)).toHaveLength(1)
    const text = teamResultText(t)
    expect(text).toContain('Champion: Startomic')
    expect(text).toContain('MVP: A1 / A2')
  })
  it('equal games: game difference, then sets won decide', () => {
    let t = make(6)
    t = scoreAll(t, [[6, 4]])
    const s = teamStandings(t)
    expect(s.sides[0].every((x) => x.p === 2 && x.pts === 12)).toBe(true)
    expect(s.sides[0].filter((x) => x.mvp)).toHaveLength(1)
    expect(s.mvp.side).toBe(0)
  })
  it('no MVP before a winner, and no team MVP before a set is played', () => {
    const t = make(3)
    const s = teamStandings(t)
    expect(s.mvp).toBe(null)
    expect(s.sides.flat().some((x) => x.mvp)).toBe(false)
  })
})

describe('team board (live view and poster)', () => {
  it('counts live sets in the totals, marks them live and the MVP so far comes from the team that leads', async () => {
    const { teamBoard } = await import('../src/lib/team.js')
    let t = make(4)
    t = setSets(t, 0, 0, [[6, 2]])
    t = setSets(t, 0, 1, [[4, 6]])
    t.rounds[1].matches[0].live = { winner: null, pointsPlayed: 12, games: [3, 2], sets: [] }
    const b = teamBoard(t)
    expect(b.games).toEqual([13, 10])
    expect(b.finished).toBe(false)
    expect(b.live).toBe(true)
    expect(b.lead).toBe(0)
    expect(b.now).toBe(1)
    expect(b.waves).toBe(4)
    expect(b.courts).toBe(2)
    expect(b.sets[1].matches.map((m) => m.state)).toEqual(['live', 'next'])
    expect(b.sets[1].label).toBe('Set 2')
    expect(b.mvp).toMatchObject({ side: 0, players: ['A1', 'A2'], pts: 6 })
    // pair standings only count finished sets
    expect(b.sides[0].find((x) => x.players.join() === 'A1,A4').p).toBe(0)
  })
  it('the poster data of a finished match', async () => {
    const { posterData } = await import('../src/lib/teamPoster.js')
    const t = scoreAll(make(4), [[6, 3]])
    const d = posterData(t, { date: 'Saturday', time: '19.00' })
    expect(d.winner).toBe(0)
    expect(d.games).toEqual([48, 24])
    expect(d.mvp.side).toBe(0)
    expect(d.sets).toHaveLength(4)
    expect(d.sides[0]).toHaveLength(4)
    expect(d.date).toBe('Saturday')
    expect(d.duo).toBe(false)
  })
  it('the poster of a Duo match has its own layout with the score of every set', async () => {
    const { posterData } = await import('../src/lib/teamPoster.js')
    const d = posterData(scoreAll(make(2), [[6, 3]]), { date: '', time: '' })
    expect(d.duo).toBe(true)
    expect(d.sets.map((s) => s.matches[0].score)).toEqual([[6, 3], [6, 3], [6, 3]])
  })
})

describe('courts of the venue', () => {
  const T = (rounds = []) => ({ id: 't', kind: 'team', rounds, courts: 2 })
  it('shows the real courts, by name when the venue gave one', () => {
    const t = setCourts(T(), [3, 4], ['', '', 'Center'])
    expect([matchCourt(t, 1), matchCourt(t, 2), matchCourts(t)]).toEqual(['Center', 'Court 4', 'Center, Court 4'])
    expect([matchCourt(T(), 2), matchCourts(T())]).toEqual(['Court 2', ''])
    expect(setCourts(t, [3, 4], ['', '', 'Center'])).toBe(t)
  })
  it('a move during the match keeps every score, whichever phone uploads last', () => {
    const m = (score, at) => ({ court: 1, a: ['a', 'b'], b: ['c', 'd'], score, at })
    const before = T([{ matches: [m(null, 0)] }])
    const moved = setCourts(before, [2])
    const scored = { ...setCourts(before, [1]), onCourtsAt: 1, rounds: [{ matches: [m([6, 4], 5)] }] }
    for (const out of [mergeTournament(moved, scored), mergeTournament(scored, moved)]) {
      expect(out.rounds[0].matches[0].score).toEqual([6, 4])
      expect(matchCourts(out)).toBe('Court 2')
    }
    // an older app that does not know the courts does not remove them
    expect(matchCourts(mergeTournament(before, moved))).toBe('Court 2')
  })
})
