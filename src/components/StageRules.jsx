import RulesForm, { rulesText } from './RulesForm.jsx'
import { GROWING, PHASES, phaseName, phasesOf } from '../lib/cup.js'
import { _t } from '../lib/i18n.js'

/** Rules of a tournament: one default, and per part of the tournament its own rules where they differ.
 *  value: { rules, stageRules }; onExample: also takes the match lengths of the example. */
export default function StageRules({ value, onChange, onExample = onChange, phases = PHASES }) {
  const own = value.stageRules || {}
  const setPhase = (p, rules) => {
    const next = { ...own }
    if (rules) next[p] = rules
    else delete next[p]
    onChange({ rules: value.rules, stageRules: next })
  }
  return (
    <div className="stage-rules">
      <h3>{_t('Default rules')}</h3>
      <p className="muted">{_t('Used in every round that has no rules of its own.')}</p>
      <RulesForm value={value.rules} onChange={(rules) => onChange({ rules, stageRules: own })} />
      <h3>{_t('Rules per round')}</h3>
      <p className="muted">{_t('Open a round to give it other rules, e.g. short matches in the groups and full matches from the semi-finals.')}</p>
      <button type="button" onClick={() => onExample(structuredClone(GROWING))}>{_t('Use example: short groups, 1 FIP set to the quarter-finals, then best of 3')}</button>
      {phases.map((p) => (
        <details key={p} className="stage-rule">
          <summary><b>{phaseName(p)}</b><span>{own[p] ? rulesText(own[p]) : _t('Same as the default')}</span></summary>
          <label className="check"><input type="checkbox" checked={!!own[p]} onChange={(e) => setPhase(p, e.target.checked ? { ...value.rules } : null)} />{_t('Other rules for this round')}</label>
          {own[p] && <RulesForm value={own[p]} onChange={(rules) => setPhase(p, rules)} />}
        </details>
      ))}
    </div>
  )
}

/** The rules of every round, for players and organisers. Nothing when all rounds have the same rules. */
export function RulesPerRound({ t }) {
  if (!Object.keys(t.stageRules || {}).length) return null
  return (
    <details className="wz-more">
      <summary>{_t('Match rules')}</summary>
      <dl className="rules-list">{phasesOf(t).map((p) => <div key={p}><dt>{phaseName(p)}</dt><dd>{rulesText(t.stageRules[p] || t.rules)}</dd></div>)}</dl>
    </details>
  )
}
