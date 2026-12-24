// Advanced statistics of one player (Viborix Plus), from the rating history of computeRatings.
const DAY = 86400000
const pct = (won, played) => (played ? Math.round((100 * won) / played) : null)

/**
 * @param r  one player of computeRatings (history and results: oldest first)
 * @returns trend over 30 / 90 days, streaks, results against stronger / weaker pairs, biggest upset, best partners
 */
export function advancedStats(r, now = Date.now()) {
  const h = r.history                    // every set: the pairs of a team match change between sets
  const games = r.results || r.history   // every match, all sets of a team match together
  const since = (days) => games.filter((x) => now - Date.parse(x.date) <= days * DAY)
  const trend = (days) => { const x = since(days); return { played: x.length, change: Math.round(x.reduce((s, y) => s + y.change, 0) * 100) / 100 } }
  // streaks: a tie ends a streak
  let best = 0
  let run = 0
  for (const x of games) { run = x.result === 'W' ? run + 1 : 0; best = Math.max(best, run) }
  let current = { result: null, n: 0 }
  for (let i = games.length - 1; i >= 0; i--) {
    if (current.result && games[i].result !== current.result) break
    current = { result: games[i].result, n: current.n + 1 }
  }
  // the pair across the net was stronger when the expected score was below one half
  const split = (stronger) => {
    const x = h.filter((y) => typeof y.expected === 'number' && (stronger ? y.expected < 0.5 : y.expected >= 0.5))
    const won = x.filter((y) => y.result === 'W').length
    return { played: x.length, won, rate: pct(won, x.length) }
  }
  const wins = h.filter((x) => x.result === 'W' && typeof x.expected === 'number')
  const upset = wins.length ? wins.reduce((a, b) => (b.expected < a.expected ? b : a)) : null
  const by = {}
  for (const x of h) {
    for (const p of x.partner) {
      const s = (by[p] ??= { id: p, played: 0, won: 0, change: 0 })
      s.played++
      if (x.result === 'W') s.won++
      s.change += x.change
    }
  }
  const partners = Object.values(by).filter((s) => s.played >= 2)
    .map((s) => ({ ...s, rate: pct(s.won, s.played), change: Math.round(s.change * 100) / 100 }))
    .sort((a, b) => b.rate - a.rate || b.played - a.played).slice(0, 3)
  return {
    d30: trend(30), d90: trend(90), bestStreak: best, current,
    stronger: split(true), weaker: split(false),
    upset: upset ? { matchId: upset.matchId, date: upset.date, chance: Math.round(upset.expected * 100), opponents: upset.opponents, partner: upset.partner } : null,
    partners,
  }
}
