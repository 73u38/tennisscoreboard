import { useEffect, useState } from 'react'
import { publicTournaments } from '../lib/cloud.js'
import { roundComplete } from '../lib/padel.js'
import { PageState } from '../components/ui.jsx'
import { matchRounds } from '../lib/team.js'
import { _t, locale } from '../lib/i18n.js'

/** Online tournaments of everybody, readable without an account. */
export default function Live() {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [err, setErr] = useState('')
  const load = () => { setErr(''); publicTournaments().then(setList, (e) => setErr(e.message)) }
  useEffect(load, [])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = (list || []).filter((t) => words.every((w) => `${t.name} ${t.players.join(' ')}`.toLowerCase().includes(w)))
  return (
    <div>
      <div className="t-head"><h1>{_t('Online tournaments')}</h1><div className="row"><input placeholder={_t('Search name or player')} value={q} onChange={(e) => setQ(e.target.value)} /><button onClick={load}>{_t('Refresh')}</button></div></div>
      {err && <div className="error">{err}</div>}
      {!list && !err && <PageState />}
      {list && !shown.length && <div className="panel">{_t('No tournaments found.')}</div>}
      <div className="courts">
        {shown.map((t) => {
          const rounds = matchRounds(t)
          const done = rounds.filter(roundComplete).length
          const live = t.rounds.some((r) => r.matches.some((m) => m.live && m.live.winner === null && m.live.pointsPlayed > 0))
          return (
            <a key={t.id} className="tile" href={`#/view/${t.id}`}>
              <h2>{t.name} {t.finished ? <span className="muted">{_t('🏁 finished')}</span> : live && <span className="live">{_t('LIVE')}</span>}</h2>
              <p>{t.format === 'americano' ? _t('Americano') : _t('Mexicano')} · {t.players.length} {_t('players ·')} {done}/{t.plannedRounds - (t.rounds.length - rounds.length)} {_t('rounds')}{t.rated ? _t(' · rated') : ''}</p>
              <p className="muted">{new Date(t.updated).toLocaleString(locale())}</p>
            </a>
          )
        })}
      </div>
    </div>
  )
}
