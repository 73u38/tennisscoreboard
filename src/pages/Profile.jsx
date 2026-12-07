import { useState } from 'react'
import RatingChart from '../components/RatingChart.jsx'
import { CALIBRATION, computeRatings, counts, levelName } from '../lib/rating.js'
import { setBlocked, useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { canSeeDetails, teamsOf } from '../lib/social.js'
import { PhotoEdit, ReportDialog, usePhoto } from '../components/Social.jsx'
import { LevelSelect, Status } from './Players.jsx'
import { planOf, useCan, usePremiumVisible } from '../lib/premium.js'
import { advancedStats } from '../lib/stats.js'
import { Locked, PlanBadge } from './Premium.jsx'
import { ask } from '../lib/dialog.js'
import { SOCIAL } from '../lib/social.js'
import { PageState } from '../components/ui.jsx'

const date = (iso) => new Date(iso).toLocaleDateString()
const short = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const signed = (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))
export const initials = (name = '?') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

/** How much the level can be trusted: low while calibrating, high after many confirmed matches. */
export function reliability(r) {
  const steps = r.steps ?? r.played
  const pct = steps < CALIBRATION ? Math.round((steps / CALIBRATION) * 45) : Math.min(100, 45 + (steps - CALIBRATION) * 5)
  return { pct, label: pct < 40 ? 'Low' : pct < 75 ? 'Medium' : 'High' }
}

export function Avatar({ name, level, size = '', photo = null }) {
  return (
    <span className={`avatar ${size} ${photo ? 'photo' : ''}`}>
      {photo ? <img src={photo} alt="" /> : <i>{initials(name)}</i>}
      {level !== undefined && <b>{level.toFixed(1)}</b>}
    </span>
  )
}

/** #/me: the logged-in player's own level page. */
export function MyLevel() {
  const me = useAccount()
  if (!me.ready) return <PageState title="Connecting…" />
  if (!me.user) {
    return (
      <div className="panel mylevel-empty">
        <h2>Your level</h2>
        <p>Log in to get a level from 0.5 to 7.0 that follows your ranked matches, with your progression, statistics and the
          players you meet most.</p>
        <a className="btn primary" href="#/account">Log in or create an account</a>
      </div>
    )
  }
  return <Player id={me.user.uid} mine />
}

export function Player({ id, mine }) {
  const premium = usePremiumVisible()
  const stats = useCan('stats')
  const [players, setPlayers] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [edit, setEdit] = useState(null)
  const [err, setErr] = useState('')
  const [range, setRange] = useState(5)
  const [allMatches, setAllMatches] = useState(false)
  const [teams] = useShared('teams', [])
  const [blocked] = useShared('blocks', [])
  const [dialog, setDialog] = useState(null)
  const me = useAccount()
  const viewer = me.user?.uid
  const account = players.find((p) => p.id === id)
  const photo = usePhoto(account)
  const all = computeRatings(players, matches)
  const r = all[id]
  if (!r) {
    return (
      <div className="panel">{mine ? <>Your level appears after your account is synced. <a href="#/account">Account</a></>
        : <>Player not found on this device. <a href="#/players">Back</a></>}</div>
    )
  }
  const online = account.online
  const own = mine || (!!viewer && id === viewer)
  // logged-in players can report and block other accounts
  const social = online && !!viewer && !own && !account.deleted
  const isBlocked = social && blocked.includes(id)
  const details = own || (!isBlocked && canSeeDetails(account, viewer))
  const block = async (on) => {
    if (on && !(await ask(`Block ${r.name}? They disappear from your search and ratings list, you no longer see their profile, and your teams and theirs cannot challenge each other. They are not told.`, { danger: true, ok: 'Block' }))) return
    try { await setBlocked(id, on); setErr('') } catch (e) { setErr(e.message) }
  }
  const myTeams = details ? teamsOf(teams, id) : []
  const badge = planOf(account)
  const name = (x) => all[x]?.name || players.find((p) => p.id === x)?.name || '?'
  const level = (x) => all[x]?.rating
  const waiting = matches.filter((m) => [...m.a, ...m.b].includes(id) && !counts(m)).length
  const best = Math.max(r.start, ...r.history.map((h) => h.after))
  const rate = r.played ? Math.round((100 * r.won) / r.played) : 0
  const rel = reliability(r)
  const hist = [...r.history].reverse()
  const latest = hist[0]
  const form = r.history.slice(-5)
  // who you play with and against most
  const met = {}
  for (const h of r.history) {
    for (const x of h.partner) (met[x] ??= { id: x, with: 0, against: 0 }).with++
    for (const x of h.opponents) (met[x] ??= { id: x, with: 0, against: 0 }).against++
  }
  const mates = Object.values(met).sort((a, b) => b.with + b.against - (a.with + a.against)).slice(0, 8)
  const save = () => {
    const n = edit.name.trim()
    if (!n) return setErr('Enter a name')
    if (players.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase())) return setErr(`${n} is already registered`)
    setPlayers((list) => list.map((p) => (p.id === id ? { ...p, name: n, start: edit.start } : p)))
    setEdit(null)
    return setErr('')
  }
  const remove = async () => {
    if (!(await ask(`Delete ${r.name}?`, { danger: true, ok: 'Delete' }))) return
    setPlayers((list) => list.filter((p) => p.id !== id))
    window.location.hash = '/players'
  }
  return (
    <div className="profile">
      {!mine && <a href="#/players">‹ Ratings</a>}
      <section className="pf-head">
        {own && online && SOCIAL.photos
          ? <PhotoEdit has={!!account.photo} compact><Avatar name={r.name} size="big" photo={photo} /></PhotoEdit>
          : <Avatar name={r.name} size="big" photo={details && !isBlocked ? photo : null} />}
        <div className="pf-name"><h1>{r.name} {premium && <PlanBadge plan={badge} />}</h1><div className="muted">{levelName(r.rating)} <Status r={r} />
          {!details && <> · Level {r.rating.toFixed(2)}</>}{details && account.city ? <> · 📍 {account.city}</> : null}</div>
          {details && account.bio && <p className="pf-bio">{account.bio}</p>}</div>
        {own && online && <a className="btn" href="#/account">Edit profile</a>}
        {social && (
          <div className="row pf-actions">
            <button className="small" onClick={() => setDialog('report')}>⚑ Report</button>
            <button className="small" onClick={() => block(!isBlocked)}>{isBlocked ? 'Unblock' : '⛔ Block'}</button>
          </div>
        )}
        {!online && (
          <div className="row">
            <button onClick={() => setEdit({ name: r.name, start: r.start })}>Edit</button>
            {!r.played && <button className="danger" onClick={remove}>Delete</button>}
          </div>
        )}
      </section>
      {dialog === 'report' && <ReportDialog kind="player" target={id} name={r.name} onClose={() => setDialog(null)} />}
      {err && !edit && <div className="error">{err}</div>}
      {isBlocked && <div className="panel">You blocked {r.name}. Their profile and matches are hidden for you, they no longer appear in your
        search and ratings list, and teams with you or them as captain cannot challenge each other. They are not told.</div>}
      {!isBlocked && !details && <div className="panel">🔒 {r.name} keeps their profile private: only the name and level are visible.</div>}
      {details && <>
      <div className="pf-counts">
        <div><b>{r.played}</b><span>Matches</span></div><div><b>{r.won}</b><span>Won</span></div><div><b>{rate}%</b><span>Win rate</span></div>
      </div>
      {edit && (
        <div className="panel">
          <div className="row"><label>Name<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            {!r.played && <label>Starting level<LevelSelect value={edit.start} onChange={(start) => setEdit({ ...edit, start })} /></label>}</div>
          {err && <div className="error">{err}</div>}
          <div className="row"><button className="primary" onClick={save}>Save</button><button onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}

      <section className="level-card">
        <div className="lc-sport">Padel</div>
        <div className="lc-level">Level <b>{r.rating.toFixed(2)}</b></div>
        <div className="lc-rel">Level reliability: {rel.pct}% <span className={`lc-pill ${rel.label.toLowerCase()}`}>{rel.label}</span></div>
        <div className="lc-meter"><i style={{ width: `${rel.pct}%` }} /></div>
        {r.calibrating && <div className="lc-note">Calibrating: {r.steps ?? r.played} of {CALIBRATION} matches. Your level moves faster until then.</div>}
      </section>

      {waiting > 0 && <div className="hint">{waiting} result{waiting > 1 ? 's' : ''} not counted yet: waiting for the confirmation of all players. <a href="#/confirm">Confirm results</a></div>}

      <section className="pf-section">
        <h2>Level progression</h2>
        <div className="chips">
          {[[5, '5 results'], [10, '10 results'], [0, 'All results']].map(([n, label]) => (
            <button key={n} className={range === n ? 'active' : ''} onClick={() => setRange(n)}>{label}</button>
          ))}
        </div>
        {latest && (
          <a className="pf-latest" href="#latest" onClick={(e) => e.preventDefault()}>
            <div><b>{latest.event || 'Ranked match'}</b><span className="muted">{short(latest.date)}</span></div>
            <div className="pf-sets">{latest.sets.map((s, i) => <span key={i}><i>{s[0]}</i><i>{s[1]}</i></span>)}</div>
            <div className={`pf-move ${latest.change > 0 ? 'up' : latest.change < 0 ? 'down' : ''}`}>
              <span>{latest.change > 0 ? 'Up' : latest.change < 0 ? 'Down' : 'Same'}</span><b>{signed(latest.change)}</b></div>
          </a>
        )}
        <div className="panel pf-chart">
          {r.history.length ? <RatingChart player={r} date={date} last={range} /> : <p className="muted">The chart starts after your first ranked match.</p>}
        </div>
      </section>

      <section className="pf-section">
        <div className="pf-title"><h2>Matches</h2>{hist.length > 4 && <button className="link" onClick={() => setAllMatches(!allMatches)}>{allMatches ? 'Show less' : `See all (${hist.length})`}</button>}</div>
        {!hist.length && <p className="muted">No ranked matches yet. <a href="#/ranked">Play a ranked match</a></p>}
        <div className="pf-matches">
          {(allMatches ? hist : hist.slice(0, 4)).map((h) => (
            <div key={h.matchId} className={`pf-match ${h.result}`}>
              <div className="pf-teams">
                <div>{[id, ...h.partner].map((x) => <span key={x} className="pf-pl"><Avatar name={name(x)} level={level(x)} /><small>{name(x).split(' ')[0]}</small></span>)}</div>
                <div>{h.opponents.map((x) => <span key={x} className="pf-pl"><Avatar name={name(x)} level={level(x)} /><small>{name(x).split(' ')[0]}</small></span>)}</div>
              </div>
              <div className="pf-score">
                <div className="muted">{short(h.date)}</div>
                <div className="pf-row">{h.sets.map((s, i) => <b key={i} className={s[0] > s[1] ? 'w' : ''}>{s[0]}</b>)}</div>
                <div className="pf-res">{{ W: 'Won', D: 'Tie', L: 'Lost' }[h.result]} <span className={h.change > 0 ? 'up' : h.change < 0 ? 'down' : ''}>{signed(h.change)}</span></div>
                <div className="pf-row">{h.sets.map((s, i) => <b key={i} className={s[1] > s[0] ? 'w' : ''}>{s[1]}</b>)}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="pf-section">
        <h2>Statistics</h2>
        <div className="panel pf-stats">
          <div className="pf-grid">
            <div><b>{r.played}</b><span>Total</span></div><div className="up"><b>{r.won}</b><span>Won</span></div>
            <div className="down"><b>{r.lost}</b><span>Lost</span></div><div><b>{r.drawn}</b><span>Tie</span></div>
            <div><b>{best.toFixed(2)}</b><span>Best level</span></div>
            <div><b className="pf-form">{form.map((h, i) => <i key={i} className={h.result}>{h.result}</i>)}{!form.length && '–'}</b><span>Last 5</span></div>
          </div>
          <div className="ring" style={{ '--p': rate }}><div><b>{rate}%</b><span>Effectiveness</span></div></div>
        </div>
      </section>

      {mine && r.history.length > 0 && (stats ? <AdvancedStats r={r} name={name} />
        : <Locked plan="plus"><b>Advanced statistics</b><p className="muted">Your trend over 30 and 90 days, streaks, results against stronger pairs and your best partners.</p></Locked>)}

      {myTeams.length > 0 && (
        <section className="pf-section">
          <h2>Ranked Team teams</h2>
          <div className="pf-teams-list">
            {myTeams.map((t) => (
              <a key={t.id} href="#/team" className="pf-team"><b>{t.name}</b>
                <span className="muted">{t.members.length} player{t.members.length > 1 ? 's' : ''}{t.owner === id ? ' · captain' : ''}</span></a>
            ))}
          </div>
        </section>
      )}

      {mates.length > 0 && (
        <section className="pf-section">
          <h2>People you play most with</h2>
          <div className="pf-mates">
            {mates.map((m) => (
              <a key={m.id} href={`#/players/${m.id}`} className="pf-mate">
                <Avatar name={name(m.id)} size="mid" />
                <b>{name(m.id)}</b>
                <span>Level {level(m.id)?.toFixed(2) ?? '–'}</span>
                <span className="muted">{m.with ? `${m.with} as partner` : ''}{m.with && m.against ? ' · ' : ''}{m.against ? `${m.against} as opponent` : ''}</span>
              </a>
            ))}
          </div>
        </section>
      )}
      </>}
    </div>
  )
}
const move = (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))
const ratio = (x) => (x.played ? `${x.rate}% (${x.won}/${x.played})` : '–')

/** Viborix Plus: more about the player's own results. */
function AdvancedStats({ r, name }) {
  const s = advancedStats(r)
  return (
    <section className="pf-section">
      <h2>Advanced statistics <span className="plan-badge plus">Plus</span></h2>
      <div className="panel pf-stats">
        <div className="pf-grid">
          <div className={s.d30.change > 0 ? 'up' : s.d30.change < 0 ? 'down' : ''}><b>{s.d30.played ? move(s.d30.change) : '–'}</b><span>30 days ({s.d30.played})</span></div>
          <div className={s.d90.change > 0 ? 'up' : s.d90.change < 0 ? 'down' : ''}><b>{s.d90.played ? move(s.d90.change) : '–'}</b><span>90 days ({s.d90.played})</span></div>
          <div><b>{s.current.n ? `${s.current.n}${s.current.result}` : '–'}</b><span>Current streak</span></div>
          <div><b>{s.bestStreak}</b><span>Best win streak</span></div>
          <div><b>{ratio(s.stronger)}</b><span>vs stronger pairs</span></div>
          <div><b>{ratio(s.weaker)}</b><span>vs weaker pairs</span></div>
        </div>
      </div>
      {s.upset && <p className="muted">Biggest upset: won with {s.upset.chance}% chance against {s.upset.opponents.map(name).join(' & ')} ({short(s.upset.date)}).</p>}
      {s.partners.length > 0 && (
        <div className="panel">
          <b>Best partners</b>
          {s.partners.map((p) => <div key={p.id} className="row pm-partner"><a href={`#/players/${p.id}`}>{name(p.id)}</a><span>{p.rate}% won of {p.played}</span><span className={p.change > 0 ? 'up' : p.change < 0 ? 'down' : ''}>{move(p.change)}</span></div>)}
        </div>
      )}
    </section>
  )
}
