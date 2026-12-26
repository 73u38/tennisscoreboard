// What the new Home shows on top (pages/HomeNew.jsx): the next team match of this player and what still waits.
import { upcomingMatches } from './challenge.js'
import { runsTeam } from './team.js'

/** items: notifications() of this player. Returns { next: the soonest match of his teams or null, lock: true when he still has
 *  to lock a lineup for it, rest: the notifications without that one (it has its own button) }. */
export function homeMatch({ uid, teams = [], challenges = [], items = [], now = Date.now() }) {
  const mine = Object.fromEntries(teams.filter((t) => uid && !t.deleted && t.members.includes(uid)).map((t) => [t.id, t]))
  const next = upcomingMatches(challenges, now).find((c) => mine[c.a] || mine[c.b]) || null
  const todo = next && ['a', 'b'].filter((s) => runsTeam(mine[next[s]], uid)).map((s) => items.find((n) => n.id === `${next.id}:${s}` && n.icon === 'lock')).find(Boolean)
  return { next, lock: !!todo, rest: todo ? items.filter((n) => n !== todo) : items }
}
