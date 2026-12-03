import { useState } from 'react'
import { go } from '../App.jsx'
import { isMine, leaveTeam, queueTournament, saveTeam, useAccount } from '../lib/cloud.js'
import { TEAM_MAX, TEAM_MIN, computeRatings, computeTeamRatings } from '../lib/rating.js'
import { newTeamMatch, teamStatus } from '../lib/team.js'
import { readLocal, removeLocal, useShared, writeLocal } from '../lib/store.js'

const today = () => new Date().toISOString().slice(0, 10)
const lvl = (r) => (r ? r.rating.toFixed(2) : '–')

/** Ranked Team: teams of up to 10 accounts play N vs N (3 … 10) with the official FIP rules; team rating and player ratings. */
export default function RankedTeam() {
  const [list, setList] = useShared('tournaments', [])
  const [accounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  const me = useAccount()
  const uid = me.user?.uid
  const pool = accounts.filter((a) => !a.deleted && a.online)
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
  const ratings = computeRatings(accounts, history)
  const teamRatings = computeTeamRatings(teams, history)
  const live = teams.filter((t) => !t.deleted)
  const mine = live.find((t) => t.members.includes(uid))
  const table = live.map((t) => teamRatings[t.id]).filter(Boolean).sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name))
  const matches = list.filter((x) => x.kind === 'team')
  const remove = (id) => {
    if (!window.confirm('Delete this team match?')) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  return (
    <div className="ranked">
      <section className="mode-hero team-hero">
        <h1>Ranked Team</h1>
        <p>Teams of up to {TEAM_MAX} players play <b>{TEAM_MIN} to {TEAM_MAX} vs the same number</b>. The pairs (1-2, 2-3 … last-1) play one
          official FIP set against the pair with the same numbers: <b>race to 6, 7-5, tiebreak at 6-6, Star Point</b>, and a second round
          repeats it. Every player plays 4 sets. <b>The team with the most games wins</b> (then the most sets, then a super tie-break to 10).
          Every set changes the players’ levels by half a ranked match; the result changes the team rating.</p>
      </section>
      {!me.user && <div className="hint"><a href="#/account"><b>Log in</b></a> to create a team and play team matches. Every player needs their own Viborix account.</div>}
      {me.user && (mine ? <MyTeam team={mine} uid={uid} pool={pool} teams={live} byId={byId} ratings={ratings} tr={teamRatings[mine.id]} />
        : <NewTeam uid={uid} pool={pool} teams={live} ratings={ratings} />)}
      {me.user && mine && mine.owner === uid && (
        <NewMatch mine={mine} teams={live} byId={byId} ratings={ratings} uid={uid}
          onCreate={(t) => {
            writeLocal(`tournament:${t.id}`, t)
            setList([{ id: t.id, name: t.name, format: t.format, kind: 'team', players: t.players.length, createdAt: t.createdAt, owner: t.owner }, ...list])
            queueTournament(t)
            go(`/padel/${t.id}`)
          }} />
      )}
      <div className="panel">
        <h2>Team ranking</h2>
        {!table.length && <p className="muted">No teams yet.</p>}
        {table.length > 0 && (
          <table className="standings">
            <thead><tr><th>#</th><th>Team</th><th>Team rating</th><th>Played</th><th>W</th><th>L</th><th>Players</th></tr></thead>
            <tbody>
              {table.map((r, i) => {
                const t = live.find((x) => x.id === r.id)
                return (
                  <tr key={r.id} className={t.members.includes(uid) ? 'me' : ''}>
                    <td>{i + 1}</td><td><b>{r.name}</b></td><td>{r.rating.toFixed(2)}</td><td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
                    <td>{t.members.length}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
        <p className="muted">The team rating starts at the average level of the roster when the team is created and then only moves with
          team results: K × (result − chance to win), K 0.40 in the first team match down to 0.15 after five.</p>
      </div>
      <div className="panel">
        <h2>Team matches</h2>
        {!matches.length && <p className="muted">None yet.</p>}
        {matches.map((x) => {
          const t = readLocal(`tournament:${x.id}`)
          const s = t?.team ? teamStatus(t) : null
          return (
            <div key={x.id} className="t-item">
              <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
              <span className="muted">{s ? `${t.team.n} vs ${t.team.n} · games ${s.games.join('-')} · ${s.played}/${s.total} sets` : ''}
                {t?.date ? ` · ${t.date}` : ''}{t?.venue ? ` · ${t.venue}` : ''}</span>
              {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>delete</button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

/** Names of accounts that are not in another team (one account plays for one team). */
function free(pool, teams, except = null) {
  const taken = new Set(teams.filter((t) => t.id !== except).flatMap((t) => t.members))
  return pool.filter((a) => !taken.has(a.id))
}

function Roster({ names, setNames, options, ratings, captain }) {
  const set = (i, v) => { const x = [...names]; x[i] = v; setNames(x) }
  return (
    <div className="roster">
      <label>Captain<input value={captain} disabled /></label>
      {names.map((n, i) => {
        const a = options.find((o) => o.name.toLowerCase() === n.trim().toLowerCase())
        return (
          <label key={i}>Player {i + 2}{a && <span className="muted"> · level {lvl(ratings[a.id])}</span>}
            <input list="team-accounts" value={n} placeholder="Viborix account" onChange={(e) => set(i, e.target.value)} />
          </label>
        )
      })}
      {names.length < TEAM_MAX - 1 && <button className="link" onClick={() => setNames([...names, ''])}>+ player</button>}
      <datalist id="team-accounts">{options.filter((o) => !names.includes(o.name)).map((o) => <option key={o.id} value={o.name} />)}</datalist>
    </div>
  )
}

function useRoster(pool, teams, uid, except, initial) {
  const options = free(pool, teams, except).filter((a) => a.id !== uid)
  const [names, setNames] = useState(initial)
  const resolve = () => {
    const filled = names.map((x) => x.trim()).filter(Boolean)
    const missing = filled.filter((x) => !options.some((o) => o.name.toLowerCase() === x.toLowerCase()))
    if (missing.length) throw new Error(`Not available: ${missing.join(', ')} (no account, or already in another team)`)
    const ids = filled.map((x) => options.find((o) => o.name.toLowerCase() === x.toLowerCase()).id)
    if (new Set(ids).size !== ids.length) throw new Error('Every player only once')
    return [uid, ...ids]
  }
  return { options, names, setNames, resolve }
}

function NewTeam({ uid, pool, teams, ratings }) {
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const r = useRoster(pool, teams, uid, null, ['', ''])
  const me = pool.find((a) => a.id === uid)
  const create = async () => {
    setErr(''); setBusy(true)
    try {
      const members = r.resolve()
      const start = members.reduce((s, id) => s + (ratings[id]?.rating ?? 3), 0) / members.length
      await saveTeam({ name, members, start })
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>Create your team</h2>
      <p className="muted">You are the captain. Add up to {TEAM_MAX - 1} more players with their own Viborix account; an account plays for one team only.</p>
      <label>Team name<input value={name} maxLength={30} placeholder="e.g. Startomic" onChange={(e) => setName(e.target.value)} /></label>
      <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={me?.name || 'You'} />
      {err && <div className="error">{err}</div>}
      <button className="primary" disabled={busy} onClick={create}>Create team</button>
    </div>
  )
}

function MyTeam({ team, uid, pool, teams, byId, ratings, tr }) {
  const captain = team.owner === uid
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(team.name)
  const r = useRoster(pool, teams, uid, team.id, team.members.filter((x) => x !== uid).map((x) => byId[x]?.name || ''))
  const save = async () => {
    setErr(''); setBusy(true)
    try { await saveTeam({ id: team.id, name, members: r.resolve() }); setEdit(false) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const leave = async () => {
    if (!window.confirm(captain ? `Delete the team ${team.name}? Its matches and ratings stay.` : `Leave ${team.name}?`)) return
    setErr(''); setBusy(true)
    try { await leaveTeam(team) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{team.name}</h2>
      <div className="row team-stats">
        <div><b>{tr ? tr.rating.toFixed(2) : team.start.toFixed(2)}</b><span>Team rating</span></div>
        <div><b>{tr?.played || 0}</b><span>Played</span></div>
        <div><b>{tr?.won || 0}</b><span>Won</span></div>
        <div><b>{team.members.length}/{TEAM_MAX}</b><span>Players</span></div>
      </div>
      {!edit && (
        <ul className="plain">
          {team.members.map((id) => (
            <li key={id}><a href={`#/players/${id}`}>{byId[id]?.name || '?'}</a> <span className="muted">level {lvl(ratings[id])}{id === team.owner ? ' · captain' : ''}</span></li>
          ))}
        </ul>
      )}
      {edit && (
        <>
          <label>Team name<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
          <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={byId[uid]?.name || 'You'} />
        </>
      )}
      {err && <div className="error">{err}</div>}
      <div className="row">
        {captain && !edit && <button onClick={() => setEdit(true)}>✎ Edit team</button>}
        {captain && edit && <button className="primary" disabled={busy} onClick={save}>Save team</button>}
        {captain && edit && <button className="link" onClick={() => setEdit(false)}>Cancel</button>}
        <button className="link danger" disabled={busy} onClick={leave}>{captain ? 'Delete team' : 'Leave team'}</button>
      </div>
    </div>
  )
}

function NewMatch({ mine, teams, byId, ratings, uid, onCreate }) {
  const others = teams.filter((t) => t.id !== mine.id)
  const [f, setF] = useState({ opp: others[0]?.id || '', n: TEAM_MIN, a: [], b: [], venue: '', date: today(), time: '' })
  const [err, setErr] = useState('')
  const opp = others.find((t) => t.id === f.opp)
  const max = Math.min(mine.members.length, opp?.members.length || 0)
  const n = Math.min(f.n, max)
  const pick = (side, i, v) => { const x = [...f[side]]; x[i] = v; setF({ ...f, [side]: x }) }
  const create = () => {
    try {
      if (!opp) throw new Error('Choose the opposing team')
      if (n < TEAM_MIN) throw new Error(`Both teams need at least ${TEAM_MIN} players`)
      const ids = (side) => Array.from({ length: n }, (_, i) => f[side][i] || '')
      const [la, lb] = [ids('a'), ids('b')]
      if ([...la, ...lb].some((x) => !x)) throw new Error('Choose a player for every place')
      const name = (id) => byId[id]?.name || id
      const profiles = Object.fromEntries([...la, ...lb].map((id) => [name(id), id]))
      const t = newTeamMatch({ teamA: mine, teamB: opp, lineupA: la.map(name), lineupB: lb.map(name), profiles,
        venue: f.venue.trim(), date: f.date, time: f.time })
      t.owner = uid
      onCreate(t)
    } catch (e) { setErr(e.message) }
  }
  const lineup = (team, side) => (
    <div className="versus-team">
      <b>{team.name}</b>
      {Array.from({ length: n }, (_, i) => (
        <label key={i}>{side === 'a' ? 'A' : 'B'}{i + 1}
          <select value={f[side][i] || ''} onChange={(e) => pick(side, i, e.target.value)}>
            <option value="">–</option>
            {team.members.filter((id) => id === f[side][i] || !f[side].slice(0, n).includes(id))
              .map((id) => <option key={id} value={id}>{byId[id]?.name || '?'} · {lvl(ratings[id])}</option>)}
          </select>
        </label>
      ))}
    </div>
  )
  return (
    <div className="panel">
      <h2>New team match</h2>
      {!others.length ? <p className="muted">There is no other team yet. Ask another captain to create one.</p> : (
        <>
          <div className="row">
            <label>Opponent<select value={f.opp} onChange={(e) => setF({ ...f, opp: e.target.value, b: [] })}>
              {others.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.members.length} players)</option>)}</select></label>
            <label className="narrow">Players a team<select value={n} onChange={(e) => setF({ ...f, n: Number(e.target.value) })}>
              {Array.from({ length: Math.max(0, max - TEAM_MIN + 1) }, (_, i) => TEAM_MIN + i).map((x) => <option key={x} value={x}>{x} vs {x}</option>)}</select></label>
          </div>
          {max < TEAM_MIN ? <div className="hint">Both teams need at least {TEAM_MIN} players.</div> : (
            <div className="versus">{lineup(mine, 'a')}<div className="versus-vs">VS</div>{opp && lineup(opp, 'b')}</div>
          )}
          <p className="muted">{n >= TEAM_MIN && `${2 * n} sets on ${n === 3 ? 1 : Math.floor(n / 2)} court(s). `}Pairs: 1-2, 2-3 … {n}-1 against the pair
            with the same numbers. Each player confirms the score of his sets before the levels change.</p>
          <div className="row">
            <label>Club / court<input value={f.venue} placeholder="e.g. Padel Club Surabaya" onChange={(e) => setF({ ...f, venue: e.target.value })} /></label>
            <label className="narrow">Date<input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
            <label className="narrow">Time<input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          </div>
          {err && <div className="error">{err}</div>}
          <button className="primary" onClick={create}>Create team match</button>
        </>
      )}
    </div>
  )
}
