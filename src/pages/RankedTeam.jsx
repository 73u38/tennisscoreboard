import { useEffect, useState } from 'react'
import { answerInvite, createBooking, isMine, leaveTeam, queueTournament, saveTeam, setBookingStatus, setVice, takenSlots, useAccount, watchTeamBookings } from '../lib/cloud.js'
import { ALL_FORMATS, STATUS, bookingCode, courtList, freeStarts, hourLabel, liveStatus, newBooking, safeLink, teamVenues, venueToday, whatsappLink } from '../lib/booking.js'
import { useVenues } from '../lib/venues.js'
import { brandSizeName, formatName, sizeName } from '../lib/brand.js'
import { useBookingFormat, useBrand, useBrands, useModeName } from '../lib/brands.js'
import { WIN_BY, brandVenues, formatInfo, venueBrand, venueFormats, visibleBrands } from '../lib/brandRules.js'
import { ROSTER_MAX, cachedRatings, computeTeamRatings, teamUsage } from '../lib/rating.js'
import { canPlay, runsTeam, teamLevel, teamRecord, teamStatus, vicesOf } from '../lib/team.js'
import { leagueSeasons, seasonOf } from '../lib/league.js'
import ScreenRemote from '../components/ScreenRemote.jsx'
import { upcomingMatches } from '../lib/challenge.js'
import { teamGuide } from '../lib/guide.js'
import { Board, Challenges, NewChallenge, Upcoming, challengesWaiting } from './Matchmaking.jsx'
import { readLocal, removeLocal, useShared } from '../lib/store.js'
import { ReportDialog, ProfileNeeded } from '../components/Social.jsx'
import { accountNamed, blockedTeams, showsRating, showsTeamRating } from '../lib/social.js'
import { ask } from '../lib/dialog.js'
import { DataTable } from '../components/ui.jsx'
import PlayerPicker from '../components/PlayerPicker.jsx'
import Icon from '../components/Icon.jsx'
import { MatchPosters } from '../components/MatchPosters.jsx'
import GettingReady from '../components/GettingReady.jsx'
import { _t, locale } from '../lib/i18n.js'

const lvl = (r) => (r ? r.rating.toFixed(2) : '–')

/** The formats of this device's brand (or 2vs2 … 10vs10 without one), the sizes they use and a short name per size. */
/** A section that opens and closes on its title, so the page stays short. */
function Fold({ id, title, note, open = false, children }) {
  return (
    <details className="panel fold" id={id} open={open}>
      <summary><span className="fold-title"><h2>{title}</h2>{note && <span className="muted">{note}</span>}</span></summary>
      <div className="fold-body">{children}</div>
    </details>
  )
}

/** The sections of the team mode, each on its own screen: #/team/<id>. [id, label, icon] */
const SECTIONS = [['teams', 'Teams', 'shield'], ['challenges', 'Challenges', 'swords'], ['booking', 'Booking', 'clock'],
  ['ranking', 'Ranking', 'chart'], ['league', 'League', 'trophy'], ['matches', 'Matches', 'repeat']]

/** Open a screen of the team mode without reloading. A screen opened from the overview remembers it in the browser
 *  history, so "‹ back" (and the phone's back button) return to the overview instead of adding a new step. */
function openScreen(hash, { replace = false, fromOverview } = {}) {
  const state = fromOverview === undefined ? window.history.state : { ...(window.history.state || {}), rtFrom: fromOverview ? 'overview' : '' }
  if (replace) window.history.replaceState(state, '', hash)
  else window.history.pushState(state, '', hash)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Overview: one tile per section with what waits there; a tap opens the section on its own screen. */
function SectionMenu({ items }) {
  return (
    <nav className="rt-menu" aria-label={_t('Sections')}>
      {items.map(([id, label, icon, note, n]) => (
        <a key={id} href={`#/team/${id}`} onClick={(e) => { e.preventDefault(); openScreen(`#/team/${id}`, { fromOverview: true }) }}>
          <span className="rt-menu-icon"><Icon name={icon} size={22} /></span>
          <span className="rt-menu-text"><b>{label}{n > 0 && <span className="count-badge">{n}</span>}</b>{note && <small>{note}</small>}</span>
          <Icon name="chevron" size={18} className="rt-menu-go" />
        </a>
      ))}
    </nav>
  )
}

/** Top of a section screen: back to the overview, and a row of the other sections (switching does not add history steps). */
function SectionBar({ name, current, items }) {
  const back = (e) => {
    e.preventDefault()
    if (window.history.state?.rtFrom === 'overview') window.history.back()
    else openScreen('#/team', { replace: true })
  }
  return (
    <div className="rt-bar">
      <a className="page-back" href="#/team" onClick={back}>‹ {name}</a>
      <nav className="jump-bar" aria-label={_t('Sections')}>
        {items.map(([id, label, , , n]) => (
          <a key={id} href={`#/team/${id}`} className={id === current ? 'active' : ''} aria-current={id === current ? 'page' : undefined}
            onClick={(e) => { e.preventDefault(); if (id !== current) openScreen(`#/team/${id}`, { replace: true }) }}>
            {label}{n > 0 && <span className="count-badge">{n}</span>}</a>
        ))}
      </nav>
    </div>
  )
}

/** Where each step of the "Getting ready" guide is done: [section, button text]. */
const GUIDE_GO = { team: ['teams', () => _t('Open Teams')], players: ['teams', () => _t('Open Teams')], court: ['booking', () => _t('Open Booking')],
  opponent: ['challenges', () => _t('Open Challenges')], lineup: ['challenges', () => _t('Open Challenges')] }

/** "Getting ready": the steps from an account to a match, open on the overview and one line on the section screens. */
function TeamGuide({ guide, current, played, several }) {
  const { match, start, pending, ready, team } = guide
  const when = start && new Date(start).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  const note = match ? `${match.names.join(' vs ')} · ${when}${match.venue ? ` · ${match.venue}` : ''}${pending ? ` · ${_t('the venue still has to confirm the court')}` : ''}`
    : several && team ? _t('Team: {0}', [team.name]) : ''
  const action = (s) => {
    if (s.key === 'account') return { label: _t('Log in'), href: '#/account' }
    const [section, label] = GUIDE_GO[s.key]
    if (section === current) return null   // already on the right screen
    const href = `#/team/${section}`
    return { label: label(), href, onClick: (e) => { e.preventDefault(); openScreen(href, current ? { replace: true } : { fromOverview: true }) } }
  }
  return <GettingReady key={current || 'overview'} id="team" guide={guide} action={action} note={note} startOpen={!current && !played}
    title={ready && !pending ? _t('Ready to play') : _t('Getting ready')} />
}

function useFormats() {
  const brand = useBrand()
  const ids = brand ? brand.formats : ALL_FORMATS
  const list = ids.map((k) => formatInfo(k, brand)).filter(Boolean)
  const sizes = [...new Set(list.map((x) => x.size))].sort((a, b) => a - b)
  const own = (n) => brand?.formatRules?.[list.find((x) => x.size === n)?.id]?.name
  return { brand, list, sizes, sizeLabel: (n) => own(n) || (brand ? brandSizeName(n) : sizeName(n)) }
}

/** Startomic: teams of up to 10 accounts (an account may be in several teams) play Duo, Trio, Quatro or Sextet with the
 *  official FIP rules. A team has no format and no rating of its own (2.47.0): the format is chosen per match, the
 *  captain picks that many players, and the team is as strong as the average level of its players. */
export default function RankedTeam({ section }) {
  const MODE_NAME = useModeName()
  const [list, setList] = useShared('tournaments', [])
  const [accounts] = useShared('players', [])
  const [history] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  const [challenges] = useShared('challenges', [])
  const me = useAccount()
  const uid = me.user?.uid
  const [adding, setAdding] = useState(false)     // the new-team form is open
  const [reporting, setReporting] = useState(null)
  const [moreMatches, setMoreMatches] = useState(false)
  const formats = useFormats()
  const [blocked] = useShared('blocks', [])
  const [picks] = useShared('challenge.picks', {})
  // blocked players are not offered for a roster
  const pool = accounts.filter((a) => !a.deleted && a.online && !blocked.includes(a.id))
  const byId = Object.fromEntries(accounts.map((a) => [a.id, a]))
  // a private player in the team: no average level
  const secret = (id) => !showsTeamRating(teams.find((t) => t.id === id)?.members || [], byId, uid)
  const ratings = cachedRatings(accounts, history)
  const teamRatings = computeTeamRatings(teams, history)
  const live = teams.filter((t) => !t.deleted)
  // teams whose captain this player blocked: no challenges with them, no invitations from them
  const hidden = blockedTeams(live, blocked)
  const open = live.filter((t) => !hidden.has(t.id))
  const invitations = open.filter((t) => (t.invites || []).includes(uid))
  // no team rating (owner 2026-12-21): a team is as strong as the average level of its players
  const rate = (id) => { const v = teamLevel(teams.find((t) => t.id === id), ratings); return Number.isFinite(v) ? v : 3 }
  const mine = live.filter((t) => t.members.includes(uid))
  // teams this player prepares matches for: his own first, then those he is vice-captain of
  const captainOf = mine.filter((t) => runsTeam(t, uid)).sort((x, y) => (y.owner === uid ? 1 : 0) - (x.owner === uid ? 1 : 0))
  const table = live.map((t) => ({ t, level: rate(t.id), f: teamRecord(teamRatings[t.id]) }))
    .sort((x, y) => (y.f.played ? 1 : 0) - (x.f.played ? 1 : 0) || y.level - x.level || x.t.name.localeCompare(y.t.name))
  const matches = list.filter((x) => x.kind === 'team')
  const venues = useVenues(!!uid)
  const [bookings, setBookings] = useState([])
  const myIds = mine.map((t) => t.id).sort().join(',')
  useEffect(() => {
    const ids = myIds ? myIds.split(',') : []
    const per = {}
    const offs = []
    let alive = true
    setBookings([])
    for (const id of ids) {
      watchTeamBookings(id, (list) => {
        per[id] = list
        setBookings([...new Map(Object.values(per).flat().map((b) => [b.id, b])).values()].sort((a, b) => b.start - a.start))
      }).then((u) => { if (alive) offs.push(u); else u() }, () => {})
    }
    return () => { alive = false; offs.forEach((u) => u()) }
  }, [myIds])
  const remove = async (id) => {
    if (!(await ask(_t('Delete this team match?'), { danger: true, ok: _t('Delete') }))) return
    const t = readLocal(`tournament:${id}`)
    removeLocal(`tournament:${id}`)
    if (t) queueTournament(t)
    setList(list.filter((x) => x.id !== id))
  }
  const waiting = me.user ? challengesWaiting(challenges, live, uid) : 0
  const upcoming = upcomingMatches(challenges).length
  const coming = bookings.filter((b) => ['pending', 'confirmed'].includes(liveStatus(b))).length
  const label = { teams: _t('Teams'), challenges: _t('Challenges'), booking: _t('Booking'), ranking: _t('Ranking'), league: _t('League'), matches: _t('Matches') }
  const note = {
    teams: !me.user ? _t('Log in to create a team') : mine.length ? _t('{0} teams', [mine.length]) : _t('Create your team'),
    challenges: waiting ? _t('{0} waiting for you', [waiting]) : _t('Challenge a team or find an opponent'),
    booking: coming ? _t('{0} coming', [coming]) : _t('Book a partner court'),
    ranking: _t('Teams by average player level'),
    league: formats.brand ? _t('{0} league · points per season', [formats.brand.name]) : '',
    matches: upcoming ? _t('{0} upcoming · who vs who', [upcoming]) : matches.length ? _t('{0} matches', [matches.length]) : _t('Team matches and numbers per month'),
  }
  const badge = { teams: invitations.length, challenges: waiting }
  // [id, label, icon, note, count]; League only with a city brand
  const items = SECTIONS.filter(([id]) => id !== 'league' || formats.brand).map(([id, , icon]) => [id, label[id], icon, note[id], badge[id] || 0])
  const current = items.some(([id]) => id === section) ? section : null
  const guide = teamGuide({ uid, teams: live.filter((t) => t.members.includes(uid) || !hidden.has(t.id)), bookings, challenges, picks, min: Math.min(...formats.sizes) })
  const guideCard = me.ready && <TeamGuide guide={guide} current={current} several={mine.length > 1}
    played={mine.some((t) => teamRecord(teamRatings[t.id]).played > 0)} />
  // a new screen starts at its top
  useEffect(() => { window.scrollTo(0, 0) }, [current])
  const login = <div className="hint"><a href="#/account"><b>{_t('Log in')}</b></a> {_t('to create a team and play team matches. Every player needs their own Viborix account.')}</div>
  if (!current) {
    return (
      <div className="ranked">
        <section className="mode-hero team-hero">
          <h1>{formats.brand?.logo && <img className="page-logo" src={formats.brand.logo} alt="" />}{MODE_NAME}</h1>
          <p className="hero-formats">{formats.list.map((x) => <span key={x.id}>{x.label} {x.size}{_t('vs')}{x.size}</span>)}</p>
          <details className="hero-more">
            <summary>{_t('How team matches work')}</summary>
            <p>{_t('Formats:')} {formats.list.map((x, i) => <span key={x.id}>{i ? ', ' : ''}<b>{x.label} {x.size} {_t('vs')} {x.size}</b>{x.legs === 1 ? _t(' (1 round)') : ''}{x.bestOf ? _t(' (best of {0})', [x.bestOf]) : x.winBy === 'sets' ? _t(' (most sets wins)') : ''}</span>)}{_t('. The pairs (1-2, 2-3 … last-1) play one official FIP set against the pair with the same numbers (Quatro: 1 and 3 play left, 2 and 4 right, every pair is one left and one right player, the opponents change in sets 3 and 4, and after one deuce comes the Star Point):')} <b>{_t('race to 6, 7-5, tiebreak at 6-6, Star Point')}</b>{_t(', and a second round repeats it (every player plays 4 sets; Duo is best of 3: the first pair to win 2 sets wins, a third set is only played at 1-1).')} <b>{_t('The team with the most games wins')}</b> {_t('(then the most sets, then a super tie-break to 10), unless the format says otherwise. Every set changes the players’ own levels by half a ranked match. A team has no rating of its own: it is as strong as the average level of its players.')}</p>
            <p><b>{_t('Played only at partner courts:')}</b> {_t('the home captain books a court here, pays the venue directly, and the match can start once the venue has confirmed the booking.')}</p>
          </details>
        </section>
        {!me.user && login}
        {me.user && <MatchPosters challenges={challenges} />}
        {guideCard}
        <ProfileNeeded />
        {me.user && <Invitations teams={invitations} byId={byId} />}
        <SectionMenu items={me.user ? items : items.filter(([id]) => !['teams', 'challenges', 'booking'].includes(id))} />
      </div>
    )
  }
  const needsLogin = ['teams', 'challenges', 'booking'].includes(current) && !me.user
  return (
    <div className="ranked rt-screen">
      <SectionBar name={MODE_NAME} current={current} items={me.user ? items : items.filter(([id]) => !['teams', 'challenges', 'booking'].includes(id))} />
      {needsLogin && login}
      {me.user && ['teams', 'challenges', 'booking'].includes(current) && guideCard}
      {current === 'teams' && me.user && <>
        <Invitations teams={invitations} byId={byId} />
        <MyTeams mine={mine} adding={adding} setAdding={setAdding} uid={uid} pool={pool} byId={byId} ratings={ratings} teamRatings={teamRatings} />
      </>}
      {current === 'challenges' && me.user && <>
        {mine.length > 0 ? <Challenges challenges={challenges} teams={live} uid={uid} byId={byId} ratings={ratings} rate={rate} secret={secret} bookings={bookings} venues={venues} />
          : <div className="hint">{_t('Create your team under Teams first: then you can challenge other teams.')}</div>}
        {captainOf.length > 0 && <NewChallenge captainOf={captainOf} teams={open} rate={rate} secret={secret} byId={byId} challenges={challenges} venues={venues}
          bookings={bookings.filter((b) => ['pending', 'confirmed'].includes(liveStatus(b)) && captainOf.some((t) => t.id === b.team))} />}
        <Board challenges={challenges.filter((c) => !hidden.has(c.a))} captainOf={captainOf} rate={rate} secret={secret} />
      </>}
      {current === 'booking' && me.user && <>
        {mine.length > 0 && <TeamBookings bookings={bookings} mine={mine} teams={teams} venues={venues} uid={uid} />}
        {captainOf.length > 0 ? <BookCourt mineList={captainOf} teams={live} venues={venues} id="rt-book" startOpen={!bookings.length} />
          : <BookingHowTo venues={venues} id="rt-book" />}
      </>}
      {current === 'ranking' && <div className="panel" id="rt-ranking">
        <h2>{_t('Team ranking')}</h2>
        {!table.length && <p className="muted">{_t('No teams yet.')}</p>}
        {table.length > 0 && (
          <DataTable label={_t('Team ranking')}><table className="standings">
            <thead><tr><th>#</th><th>{_t('Team')}</th><th>{_t('Avg. level')}</th><th>{_t('Played')}</th><th>W</th><th>L</th><th>{_t('Players')}</th>{me.user && <th aria-label={_t('Report')} />}</tr></thead>
            <tbody>
              {table.map(({ t, level, f }, i) => (
                <tr key={t.id} className={t.members.includes(uid) ? 'me' : ''}>
                  <td>{i + 1}</td><td><b>{t.name}</b></td><td>{secret(t.id) ? <span className="muted">{_t('private')}</span> : level.toFixed(2)}</td><td>{f.played}</td><td>{f.won}</td><td>{f.lost}</td>
                  <td>{t.members.length}</td>
                  {me.user && <td>{!t.members.includes(uid) && <button className="link muted" title={_t('Report {0}', [t.name])} aria-label={_t('Report {0}', [t.name])} onClick={() => setReporting(t)}>⚑</button>}</td>}
                </tr>
              ))}
            </tbody>
          </table></DataTable>
        )}
        {reporting && <ReportDialog kind="team" target={reporting.id} name={reporting.name} onClose={() => setReporting(null)} />}
        <details className="small-help"><summary>{_t('How team strength works')}</summary>
          <p className="muted">{_t('A team has no rating of its own. Its strength is the average level of its players, and in a match the average of the lineup. Every set of a team match changes the levels of the players who played it, so the team gets stronger as its players do. A team plays any format its roster has enough players for: the captain picks the players per match.')}</p></details>
      </div>}
      {current === 'league' && formats.brand && <League brand={formats.brand} history={history} teams={teams} />}
      {current === 'matches' && <>
        {me.user && <Upcoming challenges={challenges} teams={live} byId={byId} ratings={ratings} sizeLabel={formats.sizeLabel} />}
        <div className="panel" id="rt-matches">
          <h2>{_t('Team matches')} {matches.length > 0 && <span className="muted">· {matches.length}</span>}</h2>
          {!matches.length && <p className="muted">{_t('None yet.')}</p>}
          {[...matches].reverse().slice(0, moreMatches ? undefined : 10).map((x) => {
            const t = readLocal(`tournament:${x.id}`)
            const s = t?.team ? teamStatus(t) : null
            return (
              <div key={x.id} className="t-item">
                <a href={`#/padel/${x.id}`}><b>{x.name}</b></a>
                <span className="muted">{s ? _t('{0} · games {1} · {2}/{3} sets', [t.team.label || formatName(t.team.n), s.games.join('-'), s.played, s.total]) : ''}
                  {t?.date ? ` · ${t.date}` : ''}{t?.venue ? ` · ${t.venue}` : ''}</span>
                {isMine(x) && <button className="link danger" onClick={() => remove(x.id)}>{_t('delete')}</button>}
              </div>
            )
          })}
          {!moreMatches && matches.length > 10 && <button className="link" onClick={() => setMoreMatches(true)}>{_t('Show all')} {matches.length}</button>}
        </div>
        <Usage history={history} teams={teams} byId={byId} />
      </>}
    </div>
  )
}

/** League of the city brand: points per season from the team matches at its venues. */
function League({ brand, history, teams }) {
  const name = (id) => teams.find((t) => t.id === id)?.name || _t('Team')
  const seasons = leagueSeasons(history, brand, name)
  const now = seasonOf(new Date().toISOString().slice(0, 10), brand.league.season)
  const [key, setKey] = useState('')
  const list = seasons.some((x) => x.key === now.key) ? seasons : [{ ...now, rows: [] }, ...seasons]
  const season = list.find((x) => x.key === key) || list[0]
  const me = useAccount()
  const [remote, setRemote] = useState(false)
  return (
    <div className="panel" id="rt-league">
      <h2>{brand.name} {_t('league ·')} {season.label}</h2>
      {me.user && <div className="row"><button className="small" onClick={() => setRemote(true)}>{_t('🎮 Remote screen')}</button></div>}
      {remote && <ScreenRemote t={{ id: `league:${brand.id}`, kind: 'league', brand: brand.id, name: _t('{0} league', [brand.name]), owner: me.user.uid }} onClose={() => setRemote(false)} />}
      {list.length > 1 && <div className="row">{list.slice(0, 12).map((x) => (
        <button key={x.key} className={x.key === season.key ? 'primary small' : 'small'} onClick={() => setKey(x.key)}>{x.label}</button>))}</div>}
      {!season.rows.length ? <p className="muted">{_t('No league matches yet this season. Every team match at a')} {brand.name} {_t('venue counts once all sets are confirmed, or after 24 hours when nobody disputes them.')}</p> : (
        <DataTable label={_t('League table')}><table className="standings">
          <thead><tr><th>#</th><th>{_t('Team')}</th><th>{_t('Points')}</th><th>{_t('Played')}</th><th>W</th><th>L</th><th>{_t('Games')}</th></tr></thead>
          <tbody>{season.rows.map((r, i) => (
            <tr key={r.team}><td>{i + 1}</td><td>{r.name}</td><td><b>{r.points}</b></td><td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td>
              <td>{r.gamesFor}-{r.gamesAgainst}</td></tr>
          ))}</tbody>
        </table></DataTable>
      )}
      <p className="muted">{brand.league.pointsWin} {_t('point')}{brand.league.pointsWin === 1 ? '' : _t('s')} {_t('for a win,')} {brand.league.pointsLoss} {_t('for a loss; equal points: game difference, then wins. Seasons:')} {brand.league.season}{_t('. Team ratings under Ranking stay across seasons.')}</p>
    </div>
  )
}

/** How often the team mode was used per month: team matches, player places, by court, team and player. */
function Usage({ history, teams, byId }) {
  const MODE_NAME = useModeName()
  const usage = teamUsage(history)
  const [month, setMonth] = useState('')
  const u = usage.find((x) => x.month === month) || usage[0]
  const teamName = Object.fromEntries(teams.map((t) => [t.id, t.name]))
  const top = (obj, name) => Object.entries(obj).sort((a, b) => b[1] - a[1] || name(a[0]).localeCompare(name(b[0])))
  return (
    <Fold id="rt-usage" title={`${MODE_NAME} ${_t('per month')}`} note={u ? _t('{0} matches in {1}', [u.matches, u.month]) : _t('No team matches yet.')}>
      {!u ? <p className="muted">{_t('No team matches yet.')}</p> : (
        <>
          <label className="narrow">{_t('Month')}<select value={u.month} onChange={(e) => setMonth(e.target.value)}>
            {usage.map((x) => <option key={x.month} value={x.month}>{x.month}</option>)}</select></label>
          <div className="row team-stats">
            <div><b>{u.matches}</b><span>{_t('Matches')}</span></div>
            <div><b>{u.players}</b><span>{_t('Player places')}</span></div>
          </div>
          <h3>{_t('By court')}</h3>
          <ul className="plain">{top(u.byVenue, (x) => x).map(([v, c]) => <li key={v}>{v} <span className="muted">· {c}×</span></li>)}</ul>
          <h3>{_t('By team')}</h3>
          <ul className="plain">{top(u.byTeam, (x) => teamName[x] || '?').map(([t, c]) => <li key={t}>{teamName[t] || '?'} <span className="muted">· {c}×</span></li>)}</ul>
          <h3>{_t('By player')}</h3>
          <ul className="plain">{top(u.byPlayer, (x) => byId[x]?.name || '?').map(([p, c]) => <li key={p}><a href={`#/players/${p}`}>{byId[p]?.name || '?'}</a> <span className="muted">· {c}×</span></li>)}</ul>
          <p className="muted">{_t('A team match counts in the month of its date as soon as one of its sets is uploaded.')}</p>
        </>
      )}
    </Fold>
  )
}

/** My teams: one line each (name, average level, players) that opens to the roster and the captain's buttons, and one
 *  button to create a team. A team has no format: the format and the players are chosen per match (2.47.0). */
function MyTeams({ mine, adding, setAdding, uid, pool, byId, ratings, teamRatings }) {
  const list = [...mine].sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="panel" id="rt-teams">
      <h2>{_t('Your teams')} {mine.length > 0 && <span className="muted">· {mine.length}</span>}</h2>
      {!mine.length && <p className="muted">{_t('Create your team and invite your players: you become its captain. The team plays every format; you pick the players per match.')}</p>}
      {list.map((t) => {
        const level = teamLevel(t, ratings)
        const shown = showsTeamRating(t.members, byId, uid)
        const rec = teamRecord(teamRatings[t.id])
        return (
          <details key={t.id} className="team-row">
            <summary>
              <span className="team-name"><b>{t.name}</b>
                <span className="muted">{t.owner === uid ? _t('captain') : runsTeam(t, uid) ? _t('vice-captain') : _t('player')} · {t.members.length} {_t('players')}{(t.invites || []).length && t.owner === uid ? ` · ${_t('{0} invited', [t.invites.length])}` : ''}</span></span>
              {Number.isFinite(level) && (shown || rec.played > 0) && <span className="team-rating">{shown && <b>{level.toFixed(2)}</b>}<small>{rec.played ? `${rec.won}-${rec.lost}` : _t('avg. level')}</small></span>}
            </summary>
            <MyTeam team={t} uid={uid} pool={pool} byId={byId} ratings={ratings} rec={rec} />
          </details>
        )
      })}
      {adding ? <NewTeam uid={uid} pool={pool} ratings={ratings} onDone={() => setAdding(false)} /> : (
        <div className="new-team-row"><button className="small" onClick={() => setAdding(true)}>{_t('+ New team')}</button></div>
      )}
    </div>
  )
}

/** Teams that invited this player: join (becomes a member) or decline. Nobody is put in a roster without saying yes. */
function Invitations({ teams, byId }) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const answer = async (t, yes) => {
    setErr(''); setBusy(true)
    try { await answerInvite(t, yes) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  // the answered invitation leaves the list at once; this stays mounted to show the error if the server refuses the answer
  if (!teams.length && !err) return null
  return (
    <div className="panel">
      <h2>{_t('Team invitations')}</h2>
      {teams.map((t) => (
        <div key={t.id} className="t-item">
          <b>{t.name}</b><span className="muted">{_t('· captain')} {byId[t.owner]?.name || '?'} · {t.members.length} {_t('player')}{t.members.length > 1 ? _t('s') : ''}</span>
          <button className="primary small" disabled={busy} onClick={() => answer(t, true)}>{_t('Join')}</button>
          <button className="small" disabled={busy} onClick={() => answer(t, false)}>{_t('Decline')}</button>
        </div>
      ))}
      {err && <div className="error">{err}</div>}
    </div>
  )
}

/** The players of a team as fields. role(account): what stands under a chosen player (vice-captain, when editing). */
function Roster({ names, setNames, options, ratings, captain, max = ROSTER_MAX, role = null }) {
  const set = (i, v) => { const x = [...names]; x[i] = v; setNames(x) }
  return (
    <div className="roster">
      <label>{_t('Captain')}<input value={captain} disabled /></label>
      {names.map((n, i) => (
        <div key={i} className="field">{_t('Player')} {i + 2}
          <PlayerPicker value={n} label={_t('Player {0}', [i + 2])} pool={options} ratings={ratings}
            taken={[captain, ...names.filter((_, j) => j !== i)]} onChange={(v) => set(i, v)} />
          {role && accountNamed(options, n) && role(accountNamed(options, n))}
        </div>
      ))}
      {names.length < max - 1 && <button className="link" onClick={() => setNames([...names, ''])}>{_t('+ player')}</button>}
    </div>
  )
}

function useRoster(pool, uid, initial) {
  const options = pool.filter((a) => a.id !== uid)
  const [names, setNames] = useState(initial)
  const resolve = () => {
    const filled = names.map((x) => x.trim()).filter(Boolean)
    const missing = filled.filter((x) => !accountNamed(options, x))
    if (missing.length) throw new Error(_t('Not available: {0} (no Viborix account, or blocked)', [missing.join(', ')]))
    const ids = filled.map((x) => accountNamed(options, x).id)
    if (new Set(ids).size !== ids.length) throw new Error(_t('Every player only once'))
    return [uid, ...ids]
  }
  return { options, names, setNames, resolve }
}

/** Most players in one team: the city brand's limit (Startomic 8), else 10. */
const useRosterMax = () => ROSTER_MAX   // no limit per brand any more (owner 2026-12-21)

function NewTeam({ uid, pool, ratings, onDone }) {
  const max = useRosterMax()
  const [name, setName] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const r = useRoster(pool, uid, [''])
  const me = pool.find((a) => a.id === uid)
  const create = async () => {
    setErr(''); setBusy(true)
    try {
      const members = r.resolve()
      const start = members.reduce((s, id) => s + (ratings[id]?.rating ?? 3), 0) / members.length
      await saveTeam({ name, members, start, max })
      onDone()
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="team-card">
      <h3>{_t('New team')}</h3>
      <p className="muted">{_t('You are the captain. The team has no fixed format: for every match you choose the format (for example 6 vs 6) and pick that many players of your roster. Invite as many players as you like with their own Viborix account: they join once they accept in their own app. A player may be in several teams, and the captain can change the roster at any time.')}</p>
      <label>{_t('Team name')}<input value={name} maxLength={30} placeholder={_t('e.g. Startomic')} onChange={(e) => setName(e.target.value)} /></label>
      <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={me?.name || _t('You')} max={max} />
      {err && <div className="error">{err}</div>}
      <div className="row">
        <button className="primary" disabled={busy} onClick={create}>{_t('Create team')}</button>
        <button className="link" onClick={onDone}>{_t('Cancel')}</button>
      </div>
    </div>
  )
}

function MyTeam({ team, uid, pool, byId, ratings, rec }) {
  const max = useRosterMax()
  const captain = team.owner === uid
  const [edit, setEdit] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [name, setName] = useState(team.name)
  const invited = team.invites || []
  const r = useRoster(pool, uid, [...team.members, ...invited].filter((x) => x !== uid).map((x) => byId[x]?.name || ''))
  const save = async () => {
    setErr(''); setBusy(true)
    try { await saveTeam({ id: team.id, name, members: r.resolve(), max, vices: picked }); setEdit(false) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const vices = vicesOf(team)
  const [picked, setPicked] = useState([])   // vice-captains ticked in the edit form, saved with the team
  // only members: an invited player first has to say yes
  const role = (a) => (team.members.includes(a.id) ? (
    <label className="check"><input type="checkbox" checked={picked.includes(a.id)} aria-label={`${_t('Vice-captain')}: ${a.name}`}
      onChange={(e) => setPicked(e.target.checked ? [...picked, a.id] : picked.filter((x) => x !== a.id))} /> {_t('Vice-captain')}</label>
  ) : <span className="muted">{_t('Can become vice-captain after accepting your invitation.')}</span>)
  const vice = (id, on) => async () => {
    setErr(''); setBusy(true)
    try { await setVice(team, id, on) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const leave = async () => {
    if (!(await ask(captain ? _t('Delete the team {0}? Its matches and ratings stay.', [team.name]) : _t('Leave {0}?', [team.name]), { danger: true, ok: captain ? _t('Delete team') : _t('Leave') }))) return
    setErr(''); setBusy(true)
    try { await leaveTeam(team) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="team-card">
      <h3>{team.name}</h3>
      <div className="row team-stats">
        {team.members.length > 0 && <div><b>{showsTeamRating(team.members, byId, uid) ? teamLevel(team, ratings).toFixed(2) : _t('private')}</b><span>{_t('Avg. level')}{rec.played ? ` · ${rec.won}-${rec.lost}` : ''}</span></div>}
        <div><b>{team.members.length}</b><span>{_t('Players')}</span></div>
      </div>
      {team.members.length > max && <div className="hint">{_t('A team here has at most')} {max} {_t('players.')}{captain ? _t(' Remove players before you change the team.') : ''}</div>}
      {!edit && (
        <ul className="plain">
          {team.members.map((id) => (
            <li key={id} className="roster-row"><span><a href={`#/players/${id}`}>{byId[id]?.name || '?'}</a> <span className="muted">{_t('level')} {showsRating(byId[id], uid) ? lvl(ratings[id]) : _t('private')}{id === team.owner ? _t(' · captain') : vices.includes(id) ? _t(' · vice-captain') : ''}</span></span>
              {captain && id !== uid && <button className="small" disabled={busy} onClick={vice(id, !vices.includes(id))}
                aria-label={`${vices.includes(id) ? _t('Remove as vice-captain') : _t('Make vice-captain')}: ${byId[id]?.name || '?'}`}>
                {vices.includes(id) ? _t('Remove as vice-captain') : _t('Make vice-captain')}</button>}</li>
          ))}
          {captain && invited.map((id) => (
            <li key={id} className="muted">{byId[id]?.name || '?'} {_t('· invited, not answered yet')}. {_t('Can become vice-captain after accepting your invitation.')}</li>
          ))}
        </ul>
      )}
      {captain && team.members.length + invited.length > 1 && <p className="muted">{_t('Vice-captains can prepare matches like you: book a court, challenge or accept, pick and lock the lineup. Only you change the team and its players.')}</p>}
      {edit && (
        <>
          <label>{_t('Team name')}<input value={name} maxLength={30} onChange={(e) => setName(e.target.value)} /></label>
          <Roster names={r.names} setNames={r.setNames} options={r.options} ratings={ratings} captain={byId[uid]?.name || _t('You')} max={max} role={role} />
        </>
      )}
      {err && <div className="error">{err}</div>}
      <div className="row">
        {captain && !edit && <button onClick={() => { setPicked(vices); setEdit(true) }}>{_t('✎ Edit team')}</button>}
        {captain && edit && <button className="primary" disabled={busy} onClick={save}>{_t('Save team')}</button>}
        {captain && edit && <button className="link" onClick={() => setEdit(false)}>{_t('Cancel')}</button>}
        <button className="link danger" disabled={busy} onClick={leave}>{captain ? _t('Delete team') : _t('Leave team')}</button>
      </div>
    </div>
  )
}

/** The home captain books a partner court: the format decides courts and hours; payment goes to the venue outside the app. */
function BookCourt({ mineList, teams, venues, id, startOpen = false }) {
  const formats = useFormats()
  // only the exclusive partner venues; with a city brand (Startomic) only those of that city
  const active = brandVenues(teamVenues(venues), formats.brand)
  const [f, setF] = useState({ team: '', format: '', venue: '', date: '', opp: '' })
  // the format is chosen per match; only formats the roster has enough players for
  const ready = mineList
  const mine = ready.find((t) => t.id === f.team) || ready[0]
  const own = formats.list.filter((x) => canPlay(mine, x.size))
  const format = own.some((x) => x.id === f.format) ? f.format : own[0]?.id
  const [free, setFree] = useState(null)
  const [hour, setHour] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [again, setAgain] = useState(0)
  const me = useAccount()
  const all = useBrands()
  const shown = visibleBrands(all, me.admin)
  const offered = active.filter((v) => venueFormats(v, shown).includes(format))
  const venue = offered.find((v) => v.id === f.venue) || offered[0]
  const date = f.date || (venue ? venueToday(venue.tz) : '')
  // the rules of the brand of the venue's city decide name, rounds and so the hours
  const fmt = formatInfo(format, venue ? venueBrand(venue, all.filter((b) => b.status !== 'draft')) : formats.brand) || formatInfo('trio')
  useEffect(() => {
    setFree(null); setHour(null)
    if (!venue || !date) return undefined
    let alive = true
    takenSlots(venue.id, date).then((taken) => alive && setFree(freeStarts(venue, format, date, taken, Date.now(), fmt.legs)), (e) => alive && setErr(e.message))
    return () => { alive = false }
  }, [venue?.id, date, format, fmt.legs, again])
  const book = async () => {
    setErr(''); setBusy(true)
    try {
      const pick = free?.find((x) => x.hour === hour)
      if (!pick) throw new Error(_t('Choose a start time'))
      const b = newBooking({ venue, format, date, hour, courts: pick.courts, team: mine.id, captain: me.user.uid, opponent: '', legs: fmt.legs, label: fmt.label })
      const id = await createBooking(b)
      setDone({ ...b, id })
      setAgain((x) => x + 1)
    } catch (e) { setErr(e.message); setAgain((x) => x + 1) } finally { setBusy(false) }
  }
  if (!active.length) return <Fold id={id} title={_t('Book a partner court')}><p className="muted">{_t('There are no partner courts')}{formats.brand ? _t(' for {0}', [formats.brand.name]) : ''} {_t('yet.')}</p></Fold>
  if (!mine || !own.length) return <Fold id={id} title={_t('Book a partner court')}><p className="muted">{!mine ? _t('Create your team first.') : _t('{0} needs more players: invite them under Teams (at least {1} for {2}).', [mine.name, formats.list[0]?.size || 2, formats.list[0]?.label || ''])}</p></Fold>
  return (
    <Fold id={id} title={_t('Book a partner court')} note={_t('Courts and free times for your team')} open={startOpen || !!done}>
      <div className="row">
        {ready.length > 1 && (
          <label>{_t('Your team')}<select value={mine.id} onChange={(e) => setF({ ...f, team: e.target.value, format: '' })}>
            {ready.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.members.length} {_t('players')}</option>)}</select></label>
        )}
        {own.length > 1 && (
          <label>{_t('Format')}<select value={format} onChange={(e) => setF({ ...f, format: e.target.value })}>
            {own.map((x) => <option key={x.id} value={x.id}>{x.label}{x.label.includes(`${x.size}vs${x.size}`) ? '' : _t(' · {0}vs{1}', [x.size, x.size])}</option>)}</select></label>
        )}
      </div>
      <p className="muted">{fmt.label}: <b>{fmt.courts} {_t('court')}{fmt.courts > 1 ? _t('s') : ''} {_t('for')} {fmt.hours} {_t('hours')}</b>, {fmt.bestOf ? _t('best of {0}: the first with {1} sets wins, set 3 only at 1-1.', [fmt.bestOf, 2]) : <>{fmt.size === 2 ? _t('{0} sets', [fmt.sets]) : fmt.legs === 1 ? _t('1 round') : _t('2 rounds')}, {WIN_BY.find(([k]) => k === fmt.winBy)[1].toLowerCase()} {_t('wins.')}</>}</p>
      {!offered.length ? <div className="hint">{_t('No partner court offers')} {fmt.label} {_t('yet.')}</div> : (
        <>
          <div className="row">
            <label>{_t('Court')}<select value={venue.id} onChange={(e) => setF({ ...f, venue: e.target.value })}>
              {offered.map((v) => <option key={v.id} value={v.id}>{v.name}{v.city ? ` · ${v.city}` : ''}</option>)}</select></label>
            <label className="narrow">{_t('Date')}<input type="date" value={date} min={venueToday(venue.tz)} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          </div>
          {(venue.address || venue.priceNote) && <p className="muted">{venue.address}{safeLink(venue.maps) && <> · <a href={safeLink(venue.maps)} target="_blank" rel="noreferrer">{_t('map')}</a></>}{venue.priceNote && <><br />{venue.priceNote}</>}</p>}
          {free === null ? <p className="muted">{_t('Looking for free courts…')}</p> : !free.length ? <div className="hint">{_t('No free time for')} {fmt.label} {_t('on')} {date}{_t('. Try another date.')}</div> : (
            <div className="chips">
              {free.map((x) => <button key={x.hour} className={hour === x.hour ? 'active' : ''} onClick={() => setHour(x.hour)}>{hourLabel(x.hour)}-{hourLabel(x.hour + fmt.hours)}</button>)}
            </div>
          )}
          {err && <div className="error">{err}</div>}
          <button className="primary" disabled={busy || hour === null} onClick={book}>{_t('Book')} {fmt.courts > 1 ? _t('{0} courts', [fmt.courts]) : _t('the court')}</button>
          <p className="muted">{_t('You pay the venue directly. The venue confirms within 12 hours (at the latest 3 hours before the start), otherwise the booking lapses.')}</p>
        </>
      )}
      {done && (
        <div className="hint">
          {_t('Booked')} <b>{bookingCode(done.id)}</b>: {done.date} {hourLabel(done.hour)}-{hourLabel(done.hour + done.hours)}{_t('. Now send the code to the venue to pay.')}
          {' '}<a className="btn" href={whatsappLink(venues.find((v) => v.id === done.venue) || venue, done, teams.find((t) => t.id === done.team)?.name || '')} target="_blank" rel="noreferrer">{_t('Pay via WhatsApp')}</a>
        </div>
      )}
    </Fold>
  )
}

/** Without an own team: where the partner courts are and that the captain books, so the booking is never just missing. */
function BookingHowTo({ venues, id }) {
  const formats = useFormats()
  const list = brandVenues(teamVenues(venues), formats.brand)
  return (
    <Fold id={id} title={_t('Book a partner court')} note={_t('Only a captain or vice-captain can book')} open>
      <p className="muted">{_t('Only a team captain or vice-captain can book. Create your team under Teams, or ask your captain to make you vice-captain: then this form appears here.')}</p>
      {!list.length ? <p className="muted">{_t('There are no partner courts')}{formats.brand ? _t(' for {0}', [formats.brand.name]) : ''} {_t('yet.')}</p> : (
        <ul className="plain">{list.map((v) => <li key={v.id}><b>{v.name}</b>{v.city && <span className="muted"> · {v.city}</span>}{v.address && <span className="muted"> · {v.address}</span>}</li>)}</ul>
      )}
    </Fold>
  )
}

/** Bookings of my team (home or as opponent). The captain can still cancel before the venue confirms. */
function TeamBookings({ bookings, mine, teams, venues, uid }) {
  const [err, setErr] = useState('')
  const [more, setMore] = useState(false)
  const fmtOf = useBookingFormat(venues)
  if (!bookings.length) return null
  const now = Date.now()
  const team = (id) => teams.find((t) => t.id === id)?.name || 'team'
  const cancel = (b) => async () => {
    if (!(await ask(_t('Cancel booking {0}?', [bookingCode(b.id)]), { danger: true, ok: _t('Yes, cancel'), cancel: _t('No') }))) return
    setErr('')
    try { await setBookingStatus(b, 'cancelled') } catch (e) { setErr(e.message) }
  }
  // coming bookings first (soonest on top), then the past ones; three until "Show all"
  const coming = (b) => ['pending', 'confirmed'].includes(liveStatus(b, now))
  const list = [...bookings].sort((x, y) => (coming(y) ? 1 : 0) - (coming(x) ? 1 : 0) || (coming(x) ? x.start - y.start : y.start - x.start))
  const shown = more ? list : list.slice(0, 3)
  return (
    <div className="panel" id="rt-booking">
      <h2>{_t('Court bookings')} <span className="muted">· {bookings.filter(coming).length} {_t('coming')}</span></h2>
      {shown.map((b) => {
        const v = venues.find((x) => x.id === b.venue)
        const s = liveStatus(b, now)
        const home = mine.find((t) => t.id === b.team)
        const mineHome = !!home
        return (
          <div key={b.id} className="t-item booking">
            <b>{bookingCode(b.id)}</b>
            <span>{fmtOf(b)?.label} · {b.date} {hourLabel(b.hour)}-{hourLabel(b.hour + b.hours)} · {v?.name || ''} · {courtList(v, b.courts)}</span>
            <span className="muted">{team(mineHome ? b.team : b.opponent)} · {mineHome ? (b.opponent ? `vs ${team(b.opponent)}` : _t('opponent not chosen')) : _t('away at {0}', [team(b.team)])}</span>
            <span className={`tag status-${s}`}>{s === 'expired' ? _t('Expired: the venue did not confirm in time') : STATUS[s]}{b.reason ? `: ${b.reason}` : ''}</span>
            {s === 'pending' && runsTeam(home, uid) && v && <a className="btn" href={whatsappLink(v, b, team(b.team))} target="_blank" rel="noreferrer">{_t('Pay via WhatsApp')}</a>}
            {s === 'pending' && runsTeam(home, uid) && <button className="link danger" onClick={cancel(b)}>{_t('cancel')}</button>}
          </div>
        )
      })}
      {!more && list.length > 3 && <button className="link" onClick={() => setMore(true)}>{_t('Show all')} {list.length}</button>}
      {err && <div className="error">{err}</div>}
    </div>
  )
}
