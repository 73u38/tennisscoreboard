import { useEffect, useState } from 'react'
import { backupOnline, clearPublicProfile, closeReport, openReports, resetOnline } from '../lib/cloud.js'
import { REPORT_REASONS } from '../lib/social.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'

const REASON = Object.fromEntries(REPORT_REASONS)

/** Administrators: open reports of players and teams. */
export function Reports() {
  const [list, setList] = useState(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = (fn) => async () => {
    setBusy(true); setMsg('')
    try { await fn() } catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  const load = run(async () => setList(await openReports()))
  useEffect(() => { load() }, [])   // eslint-disable-line react-hooks/exhaustive-deps
  const close = (r, status) => run(async () => { await closeReport(r.id, status); setList((l) => l.filter((x) => x.id !== r.id)) })
  const clear = (r) => run(async () => {
    if (!(await ask(_t('Remove the photo, city and text of {0}?', [r.name]), { danger: true, ok: _t('Remove') }))) return
    await clearPublicProfile(r.target)
    await closeReport(r.id, 'done')
    setList((l) => l.filter((x) => x.id !== r.id))
  })
  return (
    <div className="panel">
      <h2>{_t('Open reports')}{list ? ` (${list.length})` : ''}</h2>
      <p className="muted">{_t('Players and teams reported in the app. Look at a report within 24 hours. A team with an offensive name can be removed under Teams; an account is closed in the Firebase console.')}</p>
      <button className="small" disabled={busy} onClick={load}>{_t('Refresh')}</button>
      {list && !list.length && <p className="muted">{_t('No open reports.')}</p>}
      {list?.map((r) => (
        <div key={r.id} className="report-item">
          <div><b>{r.kind === 'team' ? _t('Team') : _t('Player')}: {r.kind === 'player' ? <a href={`#/players/${r.target}`}>{r.name || r.target}</a> : (r.name || r.target)}</b>
            <span className="muted"> · {REASON[r.reason] || r.reason} · {new Date(r.createdAt).toLocaleString(locale())}</span></div>
          {r.note && <p>{r.note}</p>}
          <div className="muted">{_t('id')} {r.target} {_t('· reported by')} {r.by}</div>
          <div className="row">
            {r.kind === 'player' && <button className="small danger" disabled={busy} onClick={clear(r)}>{_t('Remove photo and text')}</button>}
            <button className="small" disabled={busy} onClick={close(r, 'done')}>{_t('Handled')}</button>
            <button className="small" disabled={busy} onClick={close(r, 'dismissed')}>{_t('Dismiss')}</button>
          </div>
        </div>
      ))}
      {msg && <div className="error">{msg}</div>}
    </div>
  )
}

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
    setMsg(_t('Backup: {0} players, {1} tournaments, {2} matches', [data.users.length, data.tournaments.length, data.matches.length]))
  })
  const reset = run(async () => {
    if (!(await ask(_t('Delete all online tournaments and results{0} for everybody? This cannot be undone.', [players ? ' AND all player profiles' : '']), { danger: true, ok: _t('Delete') }))) return
    await resetOnline(players, setMsg)
    setWord('')
    setBackup(null)
    setMsg(_t('Online data has been reset.'))
  })
  return (
    <details className="panel admin"><summary className="danger">{_t('Reset after live testing')}</summary>
      <p className="muted">{_t('Deletes every online tournament, rated match and live link. Accounts stay; ratings return to the starting level.')}</p>
      <div className="row"><button disabled={busy} onClick={save}>{_t('1. Download backup')}</button></div>
      <label className="check"><input type="checkbox" checked={players} onChange={(e) => setPlayers(e.target.checked)} /> {_t('Also delete all player profiles (everybody chooses name and level again)')}</label>
      <label>{_t('2. Type RESET')}<input value={word} autoComplete="off" onChange={(e) => setWord(e.target.value)} /></label>
      <button className="danger" disabled={busy || !backup || word !== 'RESET'} onClick={reset}>{_t('3. Reset online data')}</button>
      {msg && <div className="hint">{msg}</div>}
    </details>
  )
}
