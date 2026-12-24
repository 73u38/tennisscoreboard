import { useMemo, useState } from 'react'
import RatingChart from '../components/RatingChart.jsx'
import { cachedRatings, joinStatus, matchStatus, pendingResults } from '../lib/rating.js'
import { setBlocked, useAccount } from '../lib/cloud.js'
import { useShared } from '../lib/store.js'
import { canSeeDetails, showsRating, teamsOf } from '../lib/social.js'
import { PhotoEdit, ReportDialog, usePhoto } from '../components/Social.jsx'
import { LevelSelect, Status } from './Players.jsx'
import { planOf, useCan, usePremiumVisible } from '../lib/premium.js'
import { advancedStats } from '../lib/stats.js'
import { Locked, PlanBadge } from './Premium.jsx'
import { ask } from '../lib/dialog.js'
import { SOCIAL } from '../lib/social.js'
import { PageState } from '../components/ui.jsx'
import { useTeamMode } from '../lib/venues.js'
import { Votes } from './Confirm.jsx'
import { _t, locale } from '../lib/i18n.js'

const date = (iso) => new Date(iso).toLocaleDateString(locale())
const short = (iso) => new Date(iso).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' })
const signed = (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))
export const initials = (name = '?') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?'

export function Avatar({ name, level, size = '', photo = null }) {
  return (
    <span className={`avatar ${size} ${photo ? 'photo' : ''}`}>
      {photo ? <img src={photo} alt="" /> : <i>{initials(name)}</i>}
      {level !== undefined && <b>{level.toFixed(1)}</b>}
    </span>
  )
}

const RESULT = { W: () => _t('Won'), D: () => _t('Tie'), L: () => _t('Lost') }
const resultName = (h) => (RESULT[h.result] || (() => _t('Not decided yet')))()
const tone = (v) => (v > 0 ? 'up' : v < 0 ? 'down' : '')

/** The four players of a match in the history: this player's pair above, the opponents below. */
function Sides({ h, id, name, level }) {
  const pair = (ids) => <div>{ids.map((x) => <span key={x} className="pf-pl"><Avatar name={name(x)} level={level(x)} /><small>{name(x).split(' ')[0]}</small></span>)}</div>
  return <div className="pf-teams">{pair([id, ...h.partner])}{pair(h.opponents)}</div>
}

/** One match in the history with the change of the level over the whole match. The same two pairs all match long: the pictures
 *  and the score of every set. A team match with changing pairs: the score of the teams and one row per set. */
function MatchCard({ h, id, name, level, waiting = false }) {
  const pairs = new Set(h.parts.map((s) => [...s.partner, '|', ...[...s.opponents].sort()].join())).size
  const first = (ids) => ids.map((x) => name(x).split(' ')[0]).join(' & ')
  const result = (
    <div className="pf-res">{resultName(h)} {h.change !== null && <span className={tone(h.change)}>{waiting ? _t('{0} after confirmation', [signed(h.change)]) : signed(h.change)}</span>}</div>
  )
  const votes = waiting && <Votes s={joinStatus(h.matches.map((m) => matchStatus(m)))} names={Object.fromEntries(h.matches.flatMap((m) => [...m.a, ...m.b]).map((x) => [x, name(x)]))} />
  const row = (i) => <div className="pf-row">{h.sets.map((s, k) => <b key={k} className={s[i] > s[1 - i] ? 'w' : ''}>{s[i]}</b>)}</div>
  if (pairs > 1) {
    return (
      <div className={`pf-match pf-team-match ${h.result || ''}`}>
        <div className="pf-score">
          <div className="muted">{h.event}<br />{short(h.date)}</div>
          {h.games && <div className="pf-total"><b>{h.games[0]}–{h.games[1]}</b><small>{_t('games')} · {_t('Sets {0}–{1}', h.won)}</small></div>}
          {result}
          {votes}
        </div>
        <ul className="pf-parts">
          {h.parts.map((s) => (
            <li key={s.matchId}><span>{_t('with {0}', [first(s.partner)])}<small>{_t('vs')} {first(s.opponents)}</small></span>
              <b className={s.result}>{s.sets.map((x) => x.join('–')).join(', ')}</b></li>
          ))}
        </ul>
      </div>
    )
  }
  return (
    <div className={`pf-match ${h.result || ''}`}>
      <Sides h={h} id={id} name={name} level={level} />
      <div className="pf-score">
        <div className="muted">{waiting && <>{h.event}<br /></>}{short(h.date)}</div>
        {row(0)}
        {result}
        {row(1)}
        {votes}
      </div>
    </div>
  )
}

/** #/me: the logged-in player's own level page. */
export function MyLevel() {
  const me = useAccount()
  if (!me.ready) return <PageState title={_t('Connecting…')} />
  if (!me.user) {
    return (
      <div className="panel mylevel-empty">
        <h2>{_t('Your level')}</h2>
        <p>{_t('Log in to get a level from 0.5 to 7.0 that follows your ranked matches, with your progression, statistics and the players you meet most.')}</p>
        <a className="btn primary" href="#/account">{_t('Log in or create an account')}</a>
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
  const teamMode = useTeamMode()
  const viewer = me.user?.uid
  const account = players.find((p) => p.id === id)
  const photo = usePhoto(account)
  const all = cachedRatings(players, matches)
  const r = all[id]
  const pending = useMemo(() => pendingResults(players, matches, id), [players, matches, id, all])   // all: new when a result starts to count by itself
  if (!r) {
    return (
      <div className="panel">{mine ? <>{_t('Your level appears after your account is synced.')} <a href="#/account">{_t('Account')}</a></>
        : <>{_t('Player not found on this device.')} <a href="#/players">{_t('Back')}</a></>}</div>
    )
  }
  const online = account.online
  const own = mine || (!!viewer && id === viewer)
  // logged-in players can report and block other accounts
  const social = online && !!viewer && !own && !account.deleted
  const isBlocked = social && blocked.includes(id)
  const details = own || (!isBlocked && canSeeDetails(account, viewer))
  const block = async (on) => {
    if (on && !(await ask(_t('Block {0}? They disappear from your search and ratings list, you no longer see their profile, and your teams and theirs cannot challenge each other. They are not told.', [r.name]), { danger: true, ok: _t('Block') }))) return
    try { await setBlocked(id, on); setErr('') } catch (e) { setErr(e.message) }
  }
  const myTeams = details ? teamsOf(teams, id) : []
  const badge = planOf(account)
  const name = (x) => all[x]?.name || players.find((p) => p.id === x)?.name || '?'
  // a private player: no number on the picture in the match history
  const level = (x) => (showsRating(players.find((p) => p.id === x), viewer) ? all[x]?.rating : undefined)
  const waiting = pending.length
  const best = Math.max(r.start, ...r.results.map((h) => h.after))
  const decided = r.won + r.drawn + r.lost
  const rate = decided ? Math.round((100 * r.won) / decided) : 0
  const hist = [...r.results].reverse()
  const latest = hist[0]
  const form = r.results.filter((h) => h.result).slice(-5)
  // who you play with and against most
  const met = {}
  for (const h of r.results) {
    for (const x of h.partner) (met[x] ??= { id: x, with: 0, against: 0 }).with++
    for (const x of h.opponents) (met[x] ??= { id: x, with: 0, against: 0 }).against++
  }
  const mates = Object.values(met).sort((a, b) => b.with + b.against - (a.with + a.against)).slice(0, 8)
  const save = () => {
    const n = edit.name.trim()
    if (!n) return setErr(_t('Enter a name'))
    if (players.some((p) => p.id !== id && p.name.toLowerCase() === n.toLowerCase())) return setErr(_t('{0} is already registered', [n]))
    setPlayers((list) => list.map((p) => (p.id === id ? { ...p, name: n, start: edit.start } : p)))
    setEdit(null)
    return setErr('')
  }
  const remove = async () => {
    if (!(await ask(_t('Delete {0}?', [r.name]), { danger: true, ok: _t('Delete') }))) return
    setPlayers((list) => list.filter((p) => p.id !== id))
    window.location.hash = '/players'
  }
  return (
    <div className="profile">
      {!mine && <a href="#/players">{_t('‹ Ratings')}</a>}
      <section className="pf-head">
        {own && online && SOCIAL.photos
          ? <PhotoEdit has={!!account.photo} compact><Avatar name={r.name} size="big" photo={photo} /></PhotoEdit>
          : <Avatar name={r.name} size="big" photo={isBlocked ? null : photo} />}
        <div className="pf-name"><h1>{r.name} {premium && <PlanBadge plan={badge} />}</h1><div className="muted"><Status r={r} />
          {details && account.city ? <> 📍 {account.city}</> : null}</div>
          {details && account.bio && <p className="pf-bio">{account.bio}</p>}</div>
        {own && online && <a className="btn" href="#/account">{_t('Edit profile')}</a>}
        {social && (
          <div className="row pf-actions">
            <button className="small" onClick={() => setDialog('report')}>{_t('⚑ Report')}</button>
            <button className="small" onClick={() => block(!isBlocked)}>{isBlocked ? _t('Unblock') : _t('⛔ Block')}</button>
          </div>
        )}
        {!online && (
          <div className="row">
            <button onClick={() => setEdit({ name: r.name, start: r.start })}>{_t('Edit')}</button>
            {!r.played && <button className="danger" onClick={remove}>{_t('Delete')}</button>}
          </div>
        )}
      </section>
      {dialog === 'report' && <ReportDialog kind="player" target={id} name={r.name} onClose={() => setDialog(null)} />}
      {err && !edit && <div className="error">{err}</div>}
      {isBlocked && <div className="panel">{_t('You blocked')} {r.name}{_t('. Their profile and matches are hidden for you, they no longer appear in your search and ratings list, and teams with you or them as captain cannot challenge each other. They are not told.')}</div>}
      {!isBlocked && !details && <div className="panel">🔒 {r.name} {_t('keeps their profile private: only the name and photo are visible.')}</div>}
      {details && <>
      <div className="pf-counts">
        <div><b>{r.played}</b><span>{_t('Matches')}</span></div><div><b>{r.won}</b><span>{_t('Won')}</span></div><div><b>{rate}%</b><span>{_t('Win rate')}</span></div>
      </div>
      {edit && (
        <div className="panel">
          <div className="row"><label>{_t('Name')}<input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            {!r.played && <label>{_t('Starting level')}<LevelSelect value={edit.start} onChange={(start) => setEdit({ ...edit, start })} /></label>}</div>
          {err && <div className="error">{err}</div>}
          <div className="row"><button className="primary" onClick={save}>{_t('Save')}</button><button onClick={() => setEdit(null)}>{_t('Cancel')}</button></div>
        </div>
      )}

      <section className="level-card">
        <div className="lc-sport">{_t('Padel')}</div>
        <div className="lc-level">{_t('Level')} <b>{r.rating.toFixed(2)}</b></div>
        {own && account.startWish && <div className="lc-note">{_t('You asked for level {0}: waiting for approval by Viborix.', [account.startWish.toFixed(1)])}</div>}
        {r.calibrating && <div className="lc-note">{_t('Calibrating: this level is still a provisional guess and moves faster. It becomes official once your results confirm it (usually after 3 to 5 matches); a result far from the expectation moves it more.')}</div>}
      </section>

      {waiting > 0 && <div className="hint">{waiting} {_t('result')}{waiting > 1 ? _t('s') : ''} {_t('not counted yet: waiting for confirmation.')} <a href="#/confirm">{_t('Confirm results')}</a></div>}

      <section className="pf-section">
        <h2>{_t('Level progression')}</h2>
        <div className="chips">
          {[[5, _t('5 results')], [10, _t('10 results')], [0, _t('All results')]].map(([n, label]) => (
            <button key={n} className={range === n ? 'active' : ''} onClick={() => setRange(n)}>{label}</button>
          ))}
        </div>
        {latest && (
          <a className="pf-latest" href="#latest" onClick={(e) => e.preventDefault()}>
            <div><b>{latest.event || _t('Ranked match')}</b><span className="muted">{short(latest.date)}</span></div>
            <div className="pf-sets">{latest.sets.map((s, i) => <span key={i}><i>{s[0]}</i><i>{s[1]}</i></span>)}</div>
            <div className={`pf-move ${latest.change > 0 ? 'up' : latest.change < 0 ? 'down' : ''}`}>
              <span>{latest.change > 0 ? _t('Up') : latest.change < 0 ? _t('Down') : _t('Same')}</span><b>{signed(latest.change)}</b></div>
          </a>
        )}
        <div className="panel pf-chart">
          {r.history.length ? <RatingChart player={r} date={date} last={range} /> : <p className="muted">{_t('The chart starts after your first ranked match.')}</p>}
        </div>
      </section>

      <section className="pf-section">
        <div className="pf-title"><h2>{_t('Matches')}</h2>{hist.length > 4 && <button className="link" onClick={() => setAllMatches(!allMatches)}>{allMatches ? _t('Show less') : _t('See all ({0})', [hist.length])}</button>}</div>
        {!hist.length && !waiting && <p className="muted">{_t('No ranked matches yet.')} <a href="#/ranked">{_t('Play a ranked match')}</a></p>}
        {waiting > 0 && (
          <div className="pf-matches pf-waiting">
            {pending.map((h) => <MatchCard key={h.matchId} h={h} id={id} name={name} level={level} waiting />)}
          </div>
        )}
        <div className="pf-matches">
          {(allMatches ? hist : hist.slice(0, 4)).map((h) => <MatchCard key={h.matchId} h={h} id={id} name={name} level={level} />)}
        </div>
      </section>

      <section className="pf-section">
        <h2>{_t('Statistics')}</h2>
        <div className="panel pf-stats">
          <div className="pf-grid">
            <div><b>{r.played}</b><span>{_t('Total')}</span></div><div className="up"><b>{r.won}</b><span>{_t('Won')}</span></div>
            <div className="down"><b>{r.lost}</b><span>{_t('Lost')}</span></div><div><b>{r.drawn}</b><span>{_t('Tie')}</span></div>
            <div><b>{best.toFixed(2)}</b><span>{_t('Best level')}</span></div>
            <div><b className="pf-form">{form.map((h, i) => <i key={i} className={h.result}>{h.result}</i>)}{!form.length && '–'}</b><span>{_t('Last 5')}</span></div>
          </div>
          <div className="ring" style={{ '--p': rate }}><div><b>{rate}%</b><span>{_t('Effectiveness')}</span></div></div>
        </div>
      </section>

      {mine && r.history.length > 0 && (stats ? <AdvancedStats r={r} name={name} />
        : <Locked plan="plus"><b>{_t('Advanced statistics')}</b><p className="muted">{_t('Your trend over 30 and 90 days, streaks, results against stronger pairs and your best partners.')}</p></Locked>)}

      {teamMode && myTeams.length > 0 && (
        <section className="pf-section">
          <h2>{_t('Ranked Team teams')}</h2>
          <div className="pf-teams-list">
            {myTeams.map((t) => (
              <a key={t.id} href="#/team/teams" className="pf-team"><b>{t.name}</b>
                <span className="muted">{t.members.length} {_t('player')}{t.members.length > 1 ? _t('s') : ''}{t.owner === id ? _t(' · captain') : ''}</span></a>
            ))}
          </div>
        </section>
      )}

      {mates.length > 0 && (
        <section className="pf-section">
          <h2>{_t('People you play most with')}</h2>
          <div className="pf-mates">
            {mates.map((m) => (
              <a key={m.id} href={`#/players/${m.id}`} className="pf-mate">
                <Avatar name={name(m.id)} size="mid" />
                <b>{name(m.id)}</b>
                <span>{_t('Level')} {level(m.id)?.toFixed(2) ?? '–'}</span>
                <span className="muted">{m.with ? _t('{0} as partner', [m.with]) : ''}{m.with && m.against ? ' · ' : ''}{m.against ? _t('{0} as opponent', [m.against]) : ''}</span>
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
      <h2>{_t('Advanced statistics')} <span className="plan-badge plus">{_t('Plus')}</span></h2>
      <div className="panel pf-stats">
        <div className="pf-grid">
          <div className={s.d30.change > 0 ? 'up' : s.d30.change < 0 ? 'down' : ''}><b>{s.d30.played ? move(s.d30.change) : '–'}</b><span>{_t('30 days (')}{s.d30.played})</span></div>
          <div className={s.d90.change > 0 ? 'up' : s.d90.change < 0 ? 'down' : ''}><b>{s.d90.played ? move(s.d90.change) : '–'}</b><span>{_t('90 days (')}{s.d90.played})</span></div>
          <div><b>{s.current.n ? `${s.current.n}${s.current.result}` : '–'}</b><span>{_t('Current streak')}</span></div>
          <div><b>{s.bestStreak}</b><span>{_t('Best win streak')}</span></div>
          <div><b>{ratio(s.stronger)}</b><span>{_t('vs stronger pairs')}</span></div>
          <div><b>{ratio(s.weaker)}</b><span>{_t('vs weaker pairs')}</span></div>
        </div>
      </div>
      {s.upset && <p className="muted">{_t('Biggest upset: won with')} {s.upset.chance}{_t('% chance against')} {s.upset.opponents.map(name).join(' & ')} ({short(s.upset.date)}).</p>}
      {s.partners.length > 0 && (
        <div className="panel">
          <b>{_t('Best partners')}</b>
          {s.partners.map((p) => <div key={p.id} className="row pm-partner"><a href={`#/players/${p.id}`}>{name(p.id)}</a><span>{p.rate}{_t('% won of')} {p.played}</span><span className={p.change > 0 ? 'up' : p.change < 0 ? 'down' : ''}>{move(p.change)}</span></div>)}
        </div>
      )}
    </section>
  )
}
