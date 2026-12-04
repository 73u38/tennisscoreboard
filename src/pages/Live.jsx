import { useEffect, useState } from 'react'
import { cancelTournament, publicTournaments, useAccount } from '../lib/cloud.js'
import { roundComplete } from '../lib/padel.js'

/** Online tournaments of everybody, readable without an account. */
export default function Live() {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const me = useAccount()
  const cancel = (t) => async (e) => {
    e.preventDefault()
    if (!window.confirm(`Cancel "${t.name}"? It disappears for everybody, also from the organisers' devices. Confirmed rated matches stay.`)) return
    setErr('')
    try { await cancelTournament(t.id); setList((l) => l.filter((x) => x.id !== t.id)) } catch (x) { setErr(x.message) }
  }
  const load = () => { setErr(''); publicTournaments().then(setList, (e) => setErr(e.message)) }
  useEffect(load, [])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (list || []).filter((t) => words.every((w) => `${t.name} ${t.players.join(' ')}`.toLowerCase().includes(w)))
  return (
    <div>
      <div className="t-head"><h1>Online tournaments</h1><div className="row"><input placeholder="Search name or player" value={q} onChange={(e) => setQ(e.target.value)} /><button onClick={load}>Refresh</button></div></div>
      {err && <div className="error">{err}</div>}
      {!list && !err && <div className="panel">Loading…</div>}
      {list && !shown.length && <div className="panel">No tournaments found.</div>}
      <div className="courts">
        {shown.map((t) => {
          const done = t.rounds.filter(roundComplete).length
          const live = t.rounds.some((r) => r.matches.some((m) => m.live && m.live.winner === null && m.live.pointsPlayed > 0))
          return (
            <a key={t.id} className="tile" href={`#/view/${t.id}`}>
              <h2>{t.name} {t.finished ? <span className="muted">🏁 finished</span> : live && <span className="live">LIVE</span>}</h2>
              <p>{t.format === 'americano' ? 'Americano' : 'Mexicano'} · {t.players.length} players · {done}/{t.plannedRounds} rounds{t.rated ? ' · rated' : ''}</p>
              <p className="muted">{new Date(t.updated).toLocaleString()}</p>
              {me.admin && <button className="link danger" onClick={cancel(t)}>Cancel tournament (admin)</button>}
            </a>
          )
        })}
      </div>
    </div>
  )
}
