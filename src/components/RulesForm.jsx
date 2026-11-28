import { PRESETS } from '../lib/scoring.js'

export const PRESET_LABELS = {
  race6: 'Padel tournament — race to 6, star point, tiebreak 5-5',
  padel: 'Padel — golden point, super tiebreak decider',
  tennis: 'Tennis — advantage, tiebreak at 6-6',
}

/** Edits a scoring config (see lib/scoring.js). */
export default function RulesForm({ value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  const preset = Object.entries(PRESETS).find(([, p]) => Object.entries(p).every(([k, v]) => value[k] === v))?.[0] || ''
  return (
    <div className="rules">
      <label>Rules preset
        <select value={preset} onChange={(e) => e.target.value && onChange({ ...value, ...PRESETS[e.target.value] })}>
          <option value="">Custom</option>
          {Object.entries(PRESET_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <div className="row">
        <label>Sets
          <select value={value.bestOf} onChange={(e) => set({ bestOf: Number(e.target.value) })}>
            <option value={1}>1 set</option><option value={2}>2 sets (1-1 = draw or decider)</option>
            <option value={3}>Best of 3</option><option value={5}>Best of 5</option>
          </select>
        </label>
        <label>Set format
          <select value={`${value.setGames}-${value.tiebreakAt}-${value.twoClear}`}
                  onChange={(e) => { const [g, tb, two] = e.target.value.split('-'); set({ setGames: Number(g), tiebreakAt: Number(tb), twoClear: two === 'true' }) }}>
            <option value="6-5-false">Race to 6 — tiebreak at 5-5</option>
            <option value="6-6-true">Classic 6 games — tiebreak at 6-6</option>
            <option value="4-4-true">Short set 4 games — tiebreak at 4-4</option>
            <option value="4-3-false">Race to 4 — tiebreak at 3-3</option>
          </select>
        </label>
        <label>Deuce
          <select value={value.starPointAfter} onChange={(e) => set({ starPointAfter: Number(e.target.value) })}>
            <option value={0}>Advantage (classic)</option><option value={1}>Golden point at 40-40</option>
            <option value={2}>Double deuce + star point</option><option value={3}>Third deuce + star point</option>
          </select>
        </label>
        {value.bestOf > 1 && (
          <label>Deciding set
            <select value={value.finalSet} onChange={(e) => set({ finalSet: e.target.value })}>
              {value.bestOf === 2 ? <option value="tiebreak">1-1 is a draw</option> : <option value="tiebreak">Normal set</option>}
              <option value="super">Super tiebreak to {value.superTo || 10}</option>
              {value.bestOf !== 2 && <option value="advantage">Advantage set (no tiebreak)</option>}
            </select>
          </label>
        )}
      </div>
    </div>
  )
}
