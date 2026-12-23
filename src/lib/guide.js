// "Getting ready" (2.49.0): a guide that leads a player step by step to a team match (Startomic / Ranked Team), or an
// organiser to a running tournament. Worked out from data the app already has, so a step ticks itself off; no extra
// reads. A guide is { steps, done, total, now, ready }, a step { key, state, title, text }:
//   'done' · 'now' (the next thing this person does) · 'wait' (the next thing, but somebody else does it) · 'todo'
import { challengeState } from './challenge.js'
import { liveStatus } from './booking.js'
import { runsTeam } from './team.js'
import { cupChecks } from './cup.js'
import { _t } from './i18n.js'

/** steps: [{ key, done, wait, title, text }] in order; the first one that is not done is the current one. */
function guide(list) {
  const first = list.findIndex((s) => !s.done)
  const steps = list.map(({ done, wait, ...s }, i) => ({ ...s, state: done ? 'done' : i !== first ? 'todo' : wait ? 'wait' : 'now' }))
  return { steps, done: list.filter((s) => s.done).length, total: list.length, now: steps[first] || null, ready: first === -1 }
}

const PLAY_HOURS = 3   // a match counts as "being prepared" until this long after its start

/** The match a team is preparing: the furthest one, then the soonest. */
function nextMatch(team, challenges, now) {
  const rank = { revealed: 3, accepted: 2, sent: 1, open: 0 }
  return challenges.filter((c) => c.a === team.id || c.b === team.id)
    .map((c) => ({ c, ...challengeState(c, { a: c.locks[0], b: c.locks[1] }, now) }))
    .filter((x) => x.phase in rank && now < x.start + PLAY_HOURS * 3600000)
    .sort((x, y) => rank[y.phase] - rank[x.phase] || x.start - y.start)[0] || null
}

function teamSteps({ uid, team, invitations, bookings, challenges, picks, min, now }) {
  const owner = !team || team.owner === uid
  const captain = owner || runsTeam(team, uid)   // a vice-captain prepares matches, only the captain invites players
  const m = team && nextMatch(team, challenges, now)
  const side = m && (m.c.a === team.id ? 0 : 1)
  const booking = team && (m ? bookings.find((b) => b.id === m.c.booking)
    : bookings.filter((b) => b.team === team.id && !b.opponent && b.start > now && ['pending', 'confirmed'].includes(liveStatus(b, now)))
      .sort((x, y) => x.start - y.start)[0])
  const pending = !!booking && liveStatus(booking, now) === 'pending'
  const found = !!m && ['accepted', 'revealed'].includes(m.phase)
  const locked = found && (m.phase === 'revealed' || m.c.locks[side])
  const invited = team?.invites?.length || 0
  const other = m?.c.names[1 - side]
  const list = [
    { key: 'account', done: !!uid, title: _t('Log in'), text: _t('Every player needs their own Viborix account.') },
    { key: 'team', done: !!team, title: _t('Create or join a team'),
      text: invitations.length ? _t('{0} invited you: tap Join, or create your own team.', [invitations[0].name])
        : _t('Tap + New team: you become the captain. Or ask a captain to invite you.') },
    { key: 'players', done: !!m || (team?.members.length || 0) >= min, wait: !owner || invited > 0, title: _t('Complete your team'),
      text: !owner ? _t('Your captain invites the players.')
        : invited ? _t('{0} invited: they join once they accept in their own app.', [invited])
          : _t('At least {0} players. Invite them with Edit team; they accept in their own app.', [min]) },
    { key: 'court', done: !!m || !!booking, wait: !captain, title: _t('Book a court'),
      text: captain ? _t('Choose a partner court, format and time. Or skip this: take an open match under Find an opponent.')
        : _t('Your captain books the court.') },
    { key: 'opponent', done: found, wait: !captain || (!!m && !(m.phase === 'sent' && side === 1)), title: _t('Find an opponent'),
      text: !captain ? _t('Your captain looks for an opponent.')
        : m?.phase === 'sent' ? (side === 1 ? _t('{0} challenged you: accept or decline.', [other]) : _t('Waiting for the answer of {0}.', [other]))
          : m ? _t('Your match is on the board, waiting for a team that takes it.')
            : _t('Challenge a team by its name, or post your match so any team can take it.') },
    captain
      ? { key: 'lineup', done: locked, title: _t('Lock your lineup'), text: _t('Pick your players, let them tap “I play”, then lock before the start.') }
      : { key: 'lineup', done: locked || (found && !!picks[m.c.id]), title: _t('Tap “I play”'), text: _t('If your captain picked you, open the match and tap “I play”.') },
  ]
  return { ...guide(list), team: team || null, match: found ? m.c : null, start: found ? m.start : null, pending }
}

/**
 * Startomic / Ranked Team: from an account to a match with a locked lineup. With several teams it follows the one that is
 * furthest (then the one this player leads). After the match it starts again at the court.
 * teams, challenges, bookings: synced lists; picks: { [challenge id]: side } this player said "I play" to; min: players of
 * the smallest format.
 */
export function teamGuide({ uid, teams = [], bookings = [], challenges = [], picks = {}, min = 2, now = Date.now() }) {
  const live = teams.filter((t) => !t.deleted)
  const mine = uid ? live.filter((t) => t.members.includes(uid)) : []
  const invitations = uid ? live.filter((t) => (t.invites || []).includes(uid)) : []
  const of = (team) => teamSteps({ uid, team, invitations, bookings, challenges, picks, min, now })
  if (!mine.length) return of(null)
  const mineFirst = (g) => (g.team.owner === uid ? 1 : 0)
  return mine.map(of).sort((x, y) => y.done - x.done || mineFirst(y) - mineFirst(x) || (x.start ?? Infinity) - (y.start ?? Infinity))[0]
}

/** Tournament (t, created in the four steps of CupWizard): from the details to the first score. */
export function cupGuide({ t, loggedIn = false }) {
  const matches = t.rounds.flatMap((r) => r.matches).filter((m) => !m.bye)
  return guide([
    { key: 'details', done: !!(String(t.name || '').trim() && t.date && String(t.venue || '').trim()), title: _t('Name, date and venue'),
      text: _t('So the players know when and where to come.') },
    { key: 'pairs', done: true, title: _t('Add the pairs'), text: '' },
    { key: 'draw', done: true, title: _t('Draw the groups'), text: '' },
    { key: 'schedule', done: matches.every((m) => m.time && m.court) && !cupChecks(t).length, title: _t('Make the schedule'),
      text: _t('Some matches have no time or overlap. Change them below, or let the app plan all times again.') },
    { key: 'online', done: !!t.owner, title: _t('Put it online'),
      text: loggedIn ? _t('Share the link: everybody can follow the schedule, scores and bracket.') : _t('Log in, then share the link with the players.') },
    { key: 'play', done: matches.some((m) => m.score || m.live), title: _t('Score the first match'), text: _t('In the schedule: type the score or tap Score live.') },
  ])
}
