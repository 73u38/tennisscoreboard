// League of a city brand: team matches played at the brand's venues give league points (win / loss, set in Admin → Brands)
// per season (month, quarter or year). Only team matches that are complete and confirmed by every player count.
import { counts, teamResult } from './rating.js'
import { locale } from './i18n.js'

/** Season of a date 'YYYY-MM-DD': { key, label }. */
export function seasonOf(date, season = 'monthly') {
  const [y, m] = String(date || '').split('-').map(Number)
  if (!y || !m) return null
  if (season === 'yearly') return { key: `${y}`, label: `${y}` }
  if (season === 'quarterly') { const q = Math.ceil(m / 3); return { key: `${y}-Q${q}`, label: `Q${q} ${y}` } }
  const label = new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString(locale() || 'en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  return { key: `${y}-${String(m).padStart(2, '0')}`, label }
}

/**
 * League tables of a brand. matches: the synced rated matches (sets of team matches carry team.brand); names(teamId) gives a
 * team name. Returns [{ key, label, rows: [{ team, name, played, won, lost, points, gamesFor, gamesAgainst }] }], newest first.
 */
export function leagueSeasons(matches, brand, names = (x) => x) {
  if (!brand) return []
  const groups = {}
  for (const m of matches) if (m.group && m.team?.brand === brand.id) (groups[m.group] ||= []).push(m)
  const seasons = {}
  // the brand may count only the first matches between the same two teams in a month (0 = all)
  const pairs = {}
  const dayOf = (list) => list[0].day || list.map((m) => m.date).sort().at(-1).slice(0, 10)
  const ordered = Object.values(groups).sort((x, y) => dayOf(x).localeCompare(dayOf(y)))
  for (const list of ordered) {
    const { a, b, n, legs, winBy, bestOf } = list[0].team
    const sets = list.filter((m) => !m.decider)
    const decider = list.find((m) => m.decider) || null
    if (!sets.every(counts) || (decider && !counts(decider))) continue
    const res = teamResult(sets, n, decider, { legs, winBy, bestOf })
    if (res.winner === null) continue
    const day = dayOf(list)
    const s = seasonOf(day, brand.league.season)
    if (!s) continue
    const pair = `${day.slice(0, 7)}|${[a, b].sort().join('|')}`
    pairs[pair] = (pairs[pair] || 0) + 1
    if (brand.maxVsSameTeam > 0 && pairs[pair] > brand.maxVsSameTeam) continue
    const season = (seasons[s.key] ||= { ...s, table: {} })
    ;[a, b].forEach((id, side) => {
      const r = (season.table[id] ||= { team: id, name: names(id), played: 0, won: 0, lost: 0, points: 0, gamesFor: 0, gamesAgainst: 0 })
      const won = res.winner === side
      r.played++
      if (won) r.won++
      else r.lost++
      r.points += won ? brand.league.pointsWin : brand.league.pointsLoss
      r.gamesFor += res.games[side]
      r.gamesAgainst += res.games[1 - side]
    })
  }
  return Object.values(seasons).sort((x, y) => y.key.localeCompare(x.key)).map(({ key, label, table }) => ({
    key, label,
    rows: Object.values(table).sort((x, y) => y.points - x.points || (y.gamesFor - y.gamesAgainst) - (x.gamesFor - x.gamesAgainst)
      || y.won - x.won || x.name.localeCompare(y.name)),
  }))
}

/** This season's table as the TV shows it (sent with the screen code: the TV has no account and cannot read the matches). */
export function leagueScreen(matches, brand, names, today = new Date().toISOString().slice(0, 10)) {
  const now = seasonOf(today, brand.league.season)
  const rows = leagueSeasons(matches, brand, names).find((x) => x.key === now.key)?.rows || []
  return { brand: brand.name, label: now.label, total: rows.length,
    rows: rows.slice(0, 16).map((r) => [r.name, r.points, r.played, r.won, r.lost, r.gamesFor, r.gamesAgainst]) }
}
