import { useState } from 'react'
import { LevelSelect } from '../pages/Players.jsx'

/** Shown when a rated tournament contains names that are not registered yet. */
export default function RegisterMissing({ names, onRegister }) {
  const [levels, setLevels] = useState({})
  return (
    <div className="hint">
      <p>Every player of a rated tournament needs a player profile. Not registered yet:</p>
      {names.map((n) => (
        <div key={n} className="row"><b className="reg-name">{n}</b>
          <LevelSelect value={levels[n] ?? 2.5} onChange={(v) => setLevels({ ...levels, [n]: v })} /></div>
      ))}
      <button className="primary small" onClick={() => onRegister(names.map((n) => [n, levels[n] ?? 2.5]))}>Register {names.length} player{names.length > 1 ? 's' : ''}</button>
    </div>
  )
}
