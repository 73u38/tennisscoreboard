// Notifications (2.38.0): what needs this player now, worked out on the phone from data the app already syncs (results
// to confirm, team invitations, challenges and lineup locks). No extra reads, no push messages; an item disappears
// once it is done. Every item: { id, icon, title, text, href, at (deadline or time, ms), level: 'soon' | 'today' | 'ok' }
import { challengeState, timeLeft, urgency } from './challenge.js'
import { runsTeam } from './team.js'
import { _t, locale } from './i18n.js'

const when = (ms) => new Date(ms).toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const ORDER = { late: 0, soon: 1, today: 2, ok: 3 }

/** uid: the player; teams, challenges: synced lists; joins: people who ask to run one of his tournaments
 *  ({ tournament, title, uid, name, at }); entries: own registrations for tournaments (signup.js); confirm: number of results waiting for this player's confirmation. */
export function notifications({ uid, teams = [], challenges = [], joins = [], entries = [], confirm = 0, now = Date.now() }) {
  if (!uid) return []
  const out = []
  if (confirm > 0) {
    out.push({ id: 'confirm', icon: 'checkCircle', href: '#/confirm', at: now, level: 'today',
      title: confirm === 1 ? '1 result to confirm' : _t('{0} results to confirm', [confirm]),
      text: _t('Check the score of your match. Ratings change once every player confirmed; team matches also after 24 hours if nobody disputes the score.') })
  }
  for (const j of joins) {
    out.push({ id: `join:${j.tournament}:${j.uid}`, icon: 'users', href: `#/padel/${j.tournament}`, at: j.at || now, level: 'today',
      title: _t('{0} wants to help run {1}', [j.name, j.title]), text: _t('Open Organisers in the tournament to approve or decline.') })
  }
  for (const e of entries.filter((x) => x.status === 'invited' && x.players[1] === uid)) {
    out.push({ id: `entry:${e.id}`, icon: 'trophy', href: `#/signup/${e.signup}`, at: e.created || now, level: 'today',
      title: _t('Partner invitation: {0}', [e.title]), text: _t('A player registered with you as partner. Accept or decline.') })
  }
  const live = teams.filter((t) => !t.deleted)
  for (const t of live.filter((x) => (x.invites || []).includes(uid))) {
    out.push({ id: `invite:${t.id}`, icon: 'mail', href: '#/team', at: t.createdAt || now, level: 'ok',
      title: _t('{0} invited you to the team', [t.name]), text: _t('Accept or decline the invitation on the team page.') })
  }
  const byId = Object.fromEntries(live.map((t) => [t.id, t]))
  for (const c of challenges) {
    const sides = ['a', 'b'].filter((s) => byId[c[s]]?.members.includes(uid))
    if (!sides.length) continue
    const st = challengeState(c, { a: c.locks[0], b: c.locks[1] }, now)
    const match = `${c.names[0]} vs ${c.names[1] || '…'}`
    for (const side of sides) {
      const captain = runsTeam(byId[c[side]], uid)
      const mine = c.locks[side === 'a' ? 0 : 1]
      const id = `${c.id}:${side}`
      if (st.phase === 'sent' && side === 'b' && captain) {
        const by = Math.min(st.answerBy, st.start)
        out.push({ id, icon: 'swords', href: '#/team/challenges', at: by, level: urgency(by, now),
          title: _t('{0} challenged {1}', [c.names[0], c.names[1]]), text: _t('Accept or decline by {0} ({1}).', [when(by), timeLeft(by, now)]) })
      } else if (st.phase === 'accepted' && !mine) {
        out.push({ id, icon: 'lock', href: '#/team/challenges', at: st.lockBy, level: urgency(st.lockBy, now),
          title: captain ? _t('Lock your lineup: {0}', [match]) : _t('Lineup for {0}', [match]),
          text: captain
            ? _t('Pick your players, let them tap “I play”, then tap Lock lineup before {0} ({1}). Not locked at the start = walkover.', [when(st.lockBy), timeLeft(st.lockBy, now)])
            : _t('If your captain picked you, open the match and tap “I play”, so the lineup can be locked before {0} ({1}).', [when(st.lockBy), timeLeft(st.lockBy, now)]) })
      } else if (st.phase === 'accepted' && c.locks[0] && c.locks[1] && captain) {
        out.push({ id, icon: 'eye', href: '#/team/challenges', at: st.start, level: urgency(st.start, now),
          title: _t('Both lineups locked: {0}', [match]), text: _t('Reveal the lineups and start the team match (the venue must have confirmed the court).') })
      } else if (st.late && captain) {
        out.push({ id, icon: 'clock', href: '#/team/challenges', at: st.lateUntil, level: urgency(st.lateUntil, now),
          title: _t('Played {0}?', [match]), text: _t('Both captains can still lock the lineups and enter the scores until {0}.', [when(st.lateUntil)]) })
      }
    }
  }
  return out.sort((x, y) => ORDER[x.level] - ORDER[y.level] || x.at - y.at)
}
