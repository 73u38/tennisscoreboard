import { roundComplete } from './padel.js'
import { matchRounds } from './team.js'
import { _t } from './i18n.js'

/** What an online tournament is, for the list on the Live page: "Tournament", "Team match", "Americano" … */
export function kindLabel(t) {
  if (t.kind === 'cup') return _t('Tournament')
  if (t.kind === 'team') return _t('Team match')
  if (t.kind === 'ranked') return _t('Ranked match')
  return t.format === 'americano' ? _t('Americano') : _t('Mexicano')
}

/** The line under the name in that list: what it is, how many play and how far it is. A tournament with groups and bracket
 *  counts pairs and matches (its categories have their own rounds), everything else players and rounds. */
export function liveSummary(t) {
  if (t.kind === 'cup') {
    const matches = t.rounds.flatMap((r) => r.matches).filter((m) => !m.bye)
    return [kindLabel(t), _t('{0} pairs', [t.teams.length]), _t('{0} of {1} matches played', [matches.filter((m) => m.score).length, matches.length])].join(' · ')
  }
  const rounds = matchRounds(t)
  return `${kindLabel(t)} · ${t.players.length} ${_t('players ·')} ${rounds.filter(roundComplete).length}/${t.plannedRounds - (t.rounds.length - rounds.length)} ${_t('rounds')}${t.rated ? _t(' · rated') : ''}`
}
