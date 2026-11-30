import { PRESETS } from '../lib/scoring.js'

export const PRESET_LABELS = {
  race6: 'Padel social — race to 6, tiebreak 5-5, Star Point, 1 set',
  padel: 'Padel FIP — best of 3, tiebreak 6-6, Star Point',
  padelSuper: 'Padel FIP — best of 3, super tiebreak instead of 3rd set',
  tennis: 'Tennis — advantage, tiebreak at 6-6',
}

export const DEUCE_LABELS = {
  0: 'Advantage — classic, no limit',
  1: 'Golden point — straight at 40-40, no deuce',
  2: 'One advantage — decisive point at the second deuce',
  3: 'Star Point (FIP) — two advantages, decisive point at the third deuce',
}

export const DEUCE_HELP = {
  0: 'At 40-40 a side must win two points in a row. It can go on without limit.',
  1: 'At 40-40 the very next point wins the game. Nobody plays advantage.',
  2: '40-40 → advantage. If it is lost and the score is 40-40 again, the next point wins the game.',
  3: '40-40 → advantage → 40-40 → advantage → 40-40: now the next point (Star Point) wins the game.',
}

export function setType(v) {
  if (Number(v.totalGames) > 0) return 'total'
  return v.twoClear ? 'classic' : 'race'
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
    ? `Exactly ${n} games are played${n % 2 === 0 ? `; at ${n / 2}-${n / 2} a 7-point tiebreak decides` : ` (e.g. ${Math.ceil(n / 2)}-${Math.floor(n / 2)})`}.`
    : type === 'race'
      ? `First to ${n} games wins; at ${n - 1}-${n - 1} a 7-point tiebreak decides (${n}-${n - 1}).`
      : `${n} games with a 2-game lead; at ${n}-${n} a 7-point tiebreak (${n + 1}-${n}).`
  return (
    <div className="rules">
      <label>Rules preset
        <select value={preset} onChange={(e) => e.target.value && onChange({ ...value, ...PRESETS[e.target.value] })}>
          <option value="">Custom</option>
          {Object.entries(PRESET_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <div className="row">
        <label>Set format
          <select value={type} onChange={(e) => setFormat(e.target.value, e.target.value === 'total' ? (value.totalGames || 5) : value.setGames || 6)}>
            <option value="race">Race to N games (tiebreak at N-1 all)</option>
            <option value="classic">Classic set — N games, 2 clear (tiebreak at N all)</option>
            <option value="total">Total N games</option>
          </select>
        </label>
        <label className="narrow">N games
          <input type="number" min={1} max={20} value={n} onChange={(e) => setFormat(type, e.target.value)} />
        </label>
        <label>Sets
          <select value={value.bestOf} onChange={(e) => set({ bestOf: Number(e.target.value) })}>
            <option value={1}>1 set</option><option value={2}>2 sets (1-1 = draw or super tiebreak)</option>
            <option value={3}>Best of 3</option><option value={5}>Best of 5</option>
          </select>
        </label>
      </div>
      <div className="muted rule-explain">{explain} Tiebreaks follow the FIP procedure: 2-point lead, serve 1-2-2, change ends every 6 points.</div>
      <div className="row">
        <label>Deuce
          <select value={value.starPointAfter} onChange={(e) => set({ starPointAfter: Number(e.target.value) })}>
            {Object.entries(DEUCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        {value.bestOf > 1 && (
          <label>Deciding set
            <select value={value.finalSet} onChange={(e) => set({ finalSet: e.target.value })}>
              {value.bestOf === 2 ? <option value="tiebreak">1-1 is a draw</option> : <option value="tiebreak">Normal set</option>}
              <option value="super">Super tiebreak (instead of the set)</option>
              {value.bestOf !== 2 && <option value="advantage">Advantage set (no tiebreak)</option>}
            </select>
          </label>
        )}
        {value.bestOf > 1 && value.finalSet === 'super' && (
          <label className="narrow">Super tiebreak to
            <input type="number" min={7} max={15} value={value.superTo || 10} onChange={(e) => set({ superTo: Number(e.target.value) || 10 })} />
          </label>
        )}
      </div>
      <div className="muted rule-explain">{DEUCE_HELP[value.starPointAfter]}</div>
    </div>
  )
}
