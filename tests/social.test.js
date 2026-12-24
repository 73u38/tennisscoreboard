import { describe, expect, it } from 'vitest'
import { accountNamed, blockedTeams, canSeeDetails, fold, leaksPrivate, nameScore, pickPlayers, profileGaps, showsRating, showsTeamRating, publicFields, reportBody, searchPlayers, splitProfile, teamsOf, toggleBlock } from '../src/lib/social.js'

const acc = (id, name, extra = {}) => ({ id, name, start: 3, online: true, deleted: false, city: '', visibility: 'public', ...extra })
const players = [
  acc('a', 'Ann Putri', { city: 'Jakarta Selatan' }), acc('b', 'Budi Santoso', { city: 'Bandung' }),
  acc('c', 'Ánna Lee', { city: 'jakarta' }), acc('d', 'Dewi Hidden', { visibility: 'private' }),
  acc('e', 'Eko Gone', { deleted: true }), { id: 'f', name: 'Fani Local', start: 3 },
]
const ratings = { a: { rating: 3.2, played: 5 }, b: { rating: 4.6, played: 9 }, c: { rating: 2.1, played: 1 }, d: { rating: 3, played: 0 } }

describe('player search', () => {
  it('folds accents and case', () => {
    expect(fold('  Ánna   LEE ')).toBe('anna lee')
    expect(nameScore('Ann Putri', 'ann')).toBe(3)
    expect(nameScore('Ann Putri', 'put')).toBe(2)
    expect(nameScore('Ann Putri', 'utr')).toBe(1)
    expect(nameScore('Ann Putri', 'zz')).toBe(0)
  })
  it('lists public accounts only, never the viewer, blocked, private, deleted or device players', () => {
    const ids = searchPlayers(players, ratings, { viewer: 'b', blocked: ['c'] }).map((x) => x.id)
    expect(ids).toEqual(['a'])
  })
  it('matches names, best match first', () => {
    expect(searchPlayers(players, ratings, { query: 'ann' }).map((x) => x.id)).toEqual(['a', 'c'])
    expect(searchPlayers(players, ratings, { query: 'santo' }).map((x) => x.id)).toEqual(['b'])
  })
  it('filters by city and level', () => {
    expect(searchPlayers(players, ratings, { city: 'jakarta' }).map((x) => x.id)).toEqual(['a', 'c'])
    expect(searchPlayers(players, ratings, { min: 3, max: 5 }).map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('closest level first when the names match equally', () => {
    expect(searchPlayers(players, ratings, { near: 2 }).map((x) => x.id)).toEqual(['c', 'a', 'b'])
  })
})

describe('profile, report and block', () => {
  it('trims the public fields', () => {
    expect(publicFields({ city: '  Jakarta  ', bio: 'x'.repeat(200), visibility: 'weird' })).toEqual({ city: 'Jakarta', bio: 'x'.repeat(160), visibility: 'public' })
  })
  it('a private profile shows details only to its owner', () => {
    expect(canSeeDetails(players[3], 'a')).toBe(false)
    expect(canSeeDetails(players[3], 'd')).toBe(true)
    expect(canSeeDetails(players[0], null)).toBe(true)
  })
  it('a private player shows the tier only, and hides the average of the team', () => {
    const byId = { a: { id: 'a' }, d: { id: 'd', visibility: 'private' } }
    expect(showsRating(byId.d, 'a')).toBe(false)
    expect(showsRating(byId.d, 'd')).toBe(true)
    expect(showsTeamRating(['a', 'd'], byId, 'a')).toBe(false)
    expect(showsTeamRating(['a', 'd'], byId, 'd')).toBe(true)
    expect(showsTeamRating(['a', 'unknown'], byId, null)).toBe(true)
  })
  it('a report needs a reason and another target', () => {
    expect(() => reportBody({ kind: 'player', target: 'a', reason: 'spam' }, 'a')).toThrow()
    expect(() => reportBody({ kind: 'player', target: 'b', reason: '' }, 'a')).toThrow()
    expect(reportBody({ kind: 'team', target: 't1', name: ' Smash ', reason: 'abuse', note: ' bad ' }, 'a'))
      .toEqual({ kind: 'team', target: 't1', name: 'Smash', reason: 'abuse', note: 'bad', status: 'open' })
  })
  it('block list adds once and removes', () => {
    expect(toggleBlock(toggleBlock(['x'], 'y', true), 'y', true)).toEqual(['x', 'y'])
    expect(toggleBlock(['x', 'y'], 'x', false)).toEqual(['y'])
  })
  it('teams of a player, without deleted teams', () => {
    const teams = [{ id: 1, members: ['a'], createdAt: 1 }, { id: 2, members: ['a', 'b'], createdAt: 2 }, { id: 3, members: ['a'], deleted: true }]
    expect(teamsOf(teams, 'a').map((t) => t.id)).toEqual([2, 1])
  })
})

describe('private profile storage', () => {
  it('a public profile keeps city and bio in the readable document', () => {
    expect(splitProfile({ city: ' Jakarta ', bio: 'Left', visibility: 'public' })).toEqual({ pub: { city: 'Jakarta', bio: 'Left', visibility: 'public' }, own: null })
  })
  it('a private profile keeps them only in the own copy', () => {
    expect(splitProfile({ city: 'Jakarta', bio: 'Left', visibility: 'private' }))
      .toEqual({ pub: { city: '', bio: '', visibility: 'private' }, own: { city: 'Jakarta', bio: 'Left' } })
  })
  it('finds old private profiles that still leak city or bio', () => {
    expect(leaksPrivate({ visibility: 'private', city: 'Bali', bio: '' })).toBe(true)
    expect(leaksPrivate({ visibility: 'private', city: '', bio: 'x' })).toBe(true)
    expect(leaksPrivate({ visibility: 'private', city: '', bio: '' })).toBe(false)
    expect(leaksPrivate({ visibility: 'public', city: 'Bali' })).toBe(false)
    expect(leaksPrivate(null)).toBe(false)
  })
})

describe('block and teams', () => {
  it('teams whose captain was blocked are left out', () => {
    const teams = [{ id: 't1', owner: 'a' }, { id: 't2', owner: 'b' }, { id: 't3', owner: 'c' }]
    expect([...blockedTeams(teams, ['b', 'z'])]).toEqual(['t2'])
    expect(blockedTeams(teams, []).size).toBe(0)
  })
})

describe('pickPlayers (registered players only, 2.32.0)', () => {
  const pool = [{ id: 'a', name: 'Adi' }, { id: 'b', name: 'Adinda Putri' }, { id: 'c', name: 'Rahadi' }, { id: 'd', name: 'Budi' }, { id: 'e', name: 'Ádi Santoso' }]
  it('finds every account whose name contains the text, best match first', () => {
    expect(pickPlayers(pool, 'adi').map((p) => p.id)).toEqual(['a', 'e', 'b', 'c'])
  })
  it('finds nothing for an empty text and leaves out names already chosen', () => {
    expect(pickPlayers(pool, '  ')).toEqual([])
    expect(pickPlayers(pool, 'adi', { taken: ['adi', 'Rahadi'] }).map((p) => p.id)).toEqual(['e', 'b'])
  })
  it('stops at the limit', () => {
    expect(pickPlayers(pool, 'a', { limit: 2 })).toHaveLength(2)
  })
  it('accountNamed only accepts an exact registered name (case and accents ignored)', () => {
    expect(accountNamed(pool, ' adi ')?.id).toBe('a')
    expect(accountNamed(pool, 'Adi Santoso')?.id).toBe('e')
    expect(accountNamed(pool, 'ad')).toBeUndefined()
    expect(accountNamed(pool, '')).toBeUndefined()
  })
})

describe('complete profile before a match', () => {
  const full = { photo: true, city: 'Surabaya', bio: 'Left side', visibility: 'public' }
  it('needs photo, city and about', () => {
    expect(profileGaps(full)).toEqual([])
    expect(profileGaps({ visibility: 'public' }, true)).toEqual(['photo', 'city', 'bio'])
    expect(profileGaps({ ...full, bio: '  ' })).toEqual(['bio'])
    expect(profileGaps(null)).toEqual([])
  })
  it('of another private player only the photo can be checked, the owner sees everything', () => {
    const p = { photo: true, city: '', bio: '', visibility: 'private' }
    expect(profileGaps(p)).toEqual([])
    expect(profileGaps({ ...p, photo: false })).toEqual(['photo'])
    expect(profileGaps(p, true)).toEqual(['city', 'bio'])
  })
})
