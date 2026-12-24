import { PRESETS } from '../lib/scoring.js'
import { _t } from '../lib/i18n.js'

export const PRESET_LABELS = {
  race6: _t('Padel social — race to 6, tiebreak 5-5, Star Point, 1 set'),
  padel: _t('Padel FIP — best of 3, tiebreak 6-6, Star Point'),
  padelSuper: _t('Padel FIP — best of 3, super tiebreak instead of 3rd set'),
  padel1: _t('Padel FIP — 1 set, tiebreak 6-6, Star Point'),
  race6Golden: _t('Padel short — race to 6, tiebreak 5-5, golden point, 1 set'),
  tennis: _t('Tennis — advantage, tiebreak at 6-6'),
}

export const DEUCE_LABELS = {
  0: _t('Advantage — classic, no limit'),
  1: _t('Golden point — straight at 40-40, no deuce'),
  2: _t('1× deuce, then golden point'),
  3: _t('Star Point (FIP) — two advantages, decisive point at the third deuce'),
}

export const DEUCE_HELP = {
  0: _t('At 40-40 a side must win two points in a row. It can go on without limit.'),
  1: _t('At 40-40 the very next point wins the game. Nobody plays advantage.'),
  2: _t('40-40 is played with advantage once. If it comes back to 40-40, the golden point wins the game.'),
  3: _t('40-40 → advantage → 40-40 → advantage → 40-40: now the next point (Star Point) wins the game.'),
}

export function setType(v) {
  if (Number(v.totalGames) > 0) return 'total'
  return v.twoClear ? 'classic' : 'race'
}

/** Scoring rules in one line. */
export function rulesText(r) {
  const type = setType(r)
  const set = type === 'total' ? _t('total {0} games', [r.totalGames]) : type === 'race'
    ? _t('race to {0}, tiebreak {1}-{2}', [r.setGames, r.tiebreakAt, r.tiebreakAt]) : _t('{0}-game sets, tiebreak {1}-{2}', [r.setGames, r.tiebreakAt, r.tiebreakAt])
  const deuce = { 0: _t('advantage'), 1: _t('golden point'), 2: _t('1× deuce then golden point'), 3: _t('Star Point') }[r.starPointAfter] || ''
  const sets = r.bestOf === 1 ? _t('1 set') : r.bestOf === 2 ? (r.finalSet === 'super' ? _t('2 sets + super tiebreak to {0}', [r.superTo || 10]) : _t('2 sets (draw possible)'))
    : `${_t('best of {0}', [r.bestOf])}${r.finalSet === 'super' ? _t(', super tiebreak to {0}', [r.superTo || 10]) : ''}`
  return `${sets} · ${set} · ${deuce}`
}

/** Edits a scoring config (see lib/scoring.js). */
export default function RulesForm({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  const preset = Object.entries(PRESETS).find(([, p]) => Object.entries(p).every(([k, v]) => value[k] === v))?.[0] || ''
  const type = setType(value)
  const n = type === 'total' ? value.totalGames : value.setGames
  const setFormat = (t, num) => {
    const g = Math.max(1, Math.min(20, Math.round(Number(num) || 1)))
    if (t === 'total') set({ totalGames: g, twoClear: false })
    else if (t === 'race') set({ totalGames: 0, twoClear: false, setGames: g, tiebreakAt: Math.max(1, g - 1) })
    else set({ totalGames: 0, twoClear: true, setGames: g, tiebreakAt: g })
  }
  const explain = type === 'total'
    ? _t('Exactly {0} games are played{1}.', [n, n % 2 === 0 ? `; at ${n / 2}-${n / 2} a 7-point tiebreak decides` : ` (e.g. ${Math.ceil(n / 2)}-${Math.floor(n / 2)})`])
    : type === 'race'
      ? _t('First to {0} games wins; at {1}-{2} a 7-point tiebreak decides ({3}-{4}).', [n, n - 1, n - 1, n, n - 1])
      : _t('{0} games with a 2-game lead; at {1}-{2} a 7-point tiebreak ({3}-{4}).', [n, n, n, n + 1, n])
  return (
    <div className="rules">
      <label>{_t('Rules preset')}
        <select value={preset} onChange={(e) => e.target.value && onChange({ ...value, ...PRESETS[e.target.value] })}>
          <option value="">{_t('Custom')}</option>
          {Object.entries(PRESET_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <div className="row">
        <label>{_t('Set format')}
          <select value={type} onChange={(e) => setFormat(e.target.value, e.target.value === 'total' ? (value.totalGames || 5) : value.setGames || 6)}>
            <option value="race">{_t('Race to N games (tiebreak at N-1 all)')}</option>
            <option value="classic">{_t('Classic set — N games, 2 clear (tiebreak at N all)')}</option>
            <option value="total">{_t('Total N games')}</option>
          </select>
        </label>
        <label className="narrow">{_t('N games')}
          <input type="number" min={1} max={20} value={n} onChange={(e) => setFormat(type, e.target.value)} />
        </label>
        <label>{_t('Sets')}
          <select value={value.bestOf} onChange={(e) => set({ bestOf: Number(e.target.value) })}>
            <option value={1}>{_t('1 set')}</option><option value={2}>{_t('2 sets (1-1 = draw or super tiebreak)')}</option>
            <option value={3}>{_t('Best of 3')}</option><option value={5}>{_t('Best of 5')}</option>
          </select>
        </label>
      </div>
      <div className="muted rule-explain">{explain} {_t('Tiebreaks follow the FIP procedure: 2-point lead, serve 1-2-2, change ends every 6 points.')}</div>
      <div className="row">
        <label>{_t('Deuce')}
          <select value={value.starPointAfter} onChange={(e) => set({ starPointAfter: Number(e.target.value) })}>
            {Object.entries(DEUCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {value.bestOf > 1 && (
          <label>{_t('Deciding set')}
            <select value={value.finalSet} onChange={(e) => set({ finalSet: e.target.value })}>
              {value.bestOf === 2 ? <option value="tiebreak">{_t('1-1 is a draw')}</option> : <option value="tiebreak">{_t('Normal set')}</option>}
              <option value="super">{_t('Super tiebreak (instead of the set)')}</option>
              {value.bestOf !== 2 && <option value="advantage">{_t('Advantage set (no tiebreak)')}</option>}
            </select>
          </label>
        )}
        {value.bestOf > 1 && value.finalSet === 'super' && (
          <label className="narrow">{_t('Super tiebreak to')}
            <input type="number" min={7} max={15} value={value.superTo || 10} onChange={(e) => set({ superTo: Number(e.target.value) || 10 })} />
          </label>
        )}
      </div>
      <div className="muted rule-explain">{DEUCE_HELP[value.starPointAfter]}</div>
    </div>
  )
}
