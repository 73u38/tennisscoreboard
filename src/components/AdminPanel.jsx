import { useState } from 'react'
import { backupOnline, resetOnline } from '../lib/cloud.js'

/** Only for administrators (document admins/{uid}, created in the Firebase console; enforced by firestore.rules). */
export default function AdminPanel() {
  const [backup, setBackup] = useState(null)
  const [players, setPlayers] = useState(false)
  const [word, setWord] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = (fn) => async () => {
    setBusy(true)
    try { await fn() } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  const save = run(async () => {
    const data = await backupOnline(setMsg)
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }))
    a.download = `viborix-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`
    a.click()
    setBackup(data)
    setMsg(`Backup: ${data.users.length} players, ${data.tournaments.length} tournaments, ${data.matches.length} matches`)
  })
  const reset = run(async () => {
    if (!window.confirm(`Delete all online tournaments and results${players ? ' AND all player profiles' : ''} for everybody? This cannot be undone.`)) return
    await resetOnline(players, setMsg)
    setWord('')
    setBackup(null)
    setMsg('Online data has been reset.')
  })
  return (
    <details className="admin"><summary className="danger">Administrator: reset after live testing</summary>
      <p className="muted">Deletes every online tournament, rated match and live link. Accounts stay; ratings return to the starting level.</p>
      <div className="row"><button disabled={busy} onClick={save}>1. Download backup</button></div>
      <label className="check"><input type="checkbox" checked={players} onChange={(e) => setPlayers(e.target.checked)} /> Also delete all player profiles (everybody chooses name and level again)</label>
      <label>2. Type RESET<input value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} /></label>
      <button className="danger" disabled={busy || !backup || word !== 'RESET'} onClick={reset}>3. Reset online data</button>
      {msg && <div className="hint">{msg}</div>}
    </details>
  )
}
