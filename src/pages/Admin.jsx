import { useEffect, useState } from 'react'
import { announceUpdate, banAccount, movePrivateProfiles, cancelTournament, clearPublicProfile, decideStart, loadBans, publicTournaments, unbanAccount, deleteTeam, watchAppConfig, loadVenueBookings, openReports, sync, useAccount } from '../lib/cloud.js'
import { FORMATS, bookingCode, cityKey, hourLabel, liveStatus, monthRecap, venueToday } from '../lib/booking.js'
import { FEE_PER_PLAYER } from '../lib/metrics.js'
import { LAUNCHED } from '../lib/premium.js'
import { CLIMB_WINDOW, START_MAX, cachedRatings, levelName } from '../lib/rating.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import AdminPanel, { Reports } from '../components/AdminPanel.jsx'
import VenueAdmin from '../components/VenueAdmin.jsx'
import BrandAdmin from '../components/BrandAdmin.jsx'
import AnnouncementAdmin from '../components/AnnouncementAdmin.jsx'
import { PosterAdmin } from '../components/MatchPosters.jsx'
import FeatureAdmin from '../components/FeatureAdmin.jsx'
import { Bookings } from './Partner.jsx'
import { Dashboard } from './Metrics.jsx'
import { PlanBadge } from './Premium.jsx'
import { VERSION } from '../lib/changelog.js'
import { ask, askText } from '../lib/dialog.js'
import { DataTable, PageState, Tabs } from '../components/ui.jsx'
import { _t, locale } from '../lib/i18n.js'

export const ADMIN_TABS = [['overview', _t('Overview')], ['venues', _t('Venues')], ['brands', _t('Brands')], ['bookings', _t('Bookings')], ['posters', _t('Posters')], ['teams', _t('Teams')],
  ['players', _t('Players')], ['tournaments', _t('Tournaments')], ['reports', _t('Reports')], ['announce', _t('Announcements')], ['features', _t('Features')], ['metrics', _t('Metrics')], ['system', _t('System')]]
const rp = (n) => _t('Rp{0}', [n.toLocaleString('id-ID')])
const match = (text, q) => !q || String(text || '').toLowerCase().includes(q.trim().toLowerCase())

/** #/admin: the control panel of the Viborix administrators (document admins/{uid}). Venue admins use #/partner. */
export default function Admin({ query = {} }) {
  const me = useAccount()
  const tab = ADMIN_TABS.some(([k]) => k === query.tab) ? query.tab : 'overview'
  if (!me.ready) return <PageState title={_t('Connecting…')} />
  if (!me.user) return <div className="panel"><a href="#/account"><b>{_t('Log in')}</b></a> {_t('with a Viborix administrator account.')}</div>
  if (!me.admin) return <div className="panel"><h2>{_t('Admin panel')}</h2><p className="muted">{_t('Only for Viborix administrators. Venue admins:')} <a href="#/partner">{_t('Venue panel')}</a>.</p></div>
  const open = (k) => () => { window.location.hash = `/admin?tab=${k}` }
  return (
    <div className="ranked admin-page">
      <section className="mode-hero team-hero">
        <h1>{_t('Admin panel')}</h1>
        <p>{_t('Everything Viborix runs: partner venues, city brands and exclusive cities, Ranked Team bookings, teams, players, reports, pilot metrics and test tools.')}</p>
      </section>
      <Tabs label={_t('Admin panel')} wrap value={tab} onChange={(k) => open(k)()} items={ADMIN_TABS} />
      {tab === 'overview' && <Overview open={open} />}
      {tab === 'venues' && <VenueAdmin />}
      {tab === 'brands' && <BrandAdmin />}
      {tab === 'bookings' && <PerVenue query={query} render={(v) => <Bookings key={v.id} venue={v} canAct={v.admins.includes(me.user.uid)} />}
        note={_t('Read only, unless you are also an admin of this venue: the venue admin confirms payments and marks matches as played.')} />}
      {tab === 'posters' && <PosterAdmin />}
      {tab === 'teams' && <Teams />}
      {tab === 'players' && <Players />}
      {tab === 'tournaments' && <OnlineTournaments />}
      {tab === 'reports' && <Reports />}
      {tab === 'features' && <FeatureAdmin />}
      {tab === 'metrics' && <PerVenue query={query} render={(v) => <Dashboard key={v.id} venue={v} />} />}
      {tab === 'announce' && <AnnouncementAdmin />}
      {tab === 'system' && <System />}
    </div>
  )
}

/** Venue chips, then the part of the venue panel for the chosen venue. */
function PerVenue({ query, render, note }) {
  const venues = useVenues()
  const venue = venues.find((v) => v.id === query.venue) || venues[0]
  if (!venue) return <div className="panel"><p className="muted">{_t('No partner venues yet. Add one under Venues.')}</p></div>
  const pick = (id) => () => { window.location.hash = `/admin?${new URLSearchParams({ tab: query.tab, venue: id })}` }
  return (
    <>
      <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={pick(v.id)}>{v.name}{!v.active && _t(' (inactive)')}</button>)}</div>
      {note && <p className="muted">{note}</p>}
      {render(venue)}
    </>
  )
}

/** Numbers at a glance: this month's bookings over all venues, open reports, players, teams, plans. */
function Overview({ open }) {
  const venues = useVenues()
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  const [bookings, setBookings] = useState(null)
  const [reports, setReports] = useState(null)
  const [err, setErr] = useState('')
  const month = venueToday(7).slice(0, 7)
  const ids = venues.map((v) => v.id).join(',')
  useEffect(() => {
    let live = true
    Promise.all(venues.map((v) => loadVenueBookings(v.id, [month]).then((l) => l.map((b) => ({ ...b, venueName: v.name })))))
      .then((all) => live && setBookings(all.flat()), (e) => live && setErr(e.message))
    openReports().then((l) => live && setReports(l.length), () => live && setReports('?'))
    return () => { live = false }
  }, [ids, month])   // eslint-disable-line react-hooks/exhaustive-deps
  const now = Date.now()
  const people = players.filter((p) => !p.deleted)
  const ratings = cachedRatings(players, matches)
  const flagged = people.filter((p) => ratings[p.id]?.flagged)
  const wishes = people.filter((p) => p.online && p.startWish)
  const pending = (bookings || []).filter((b) => liveStatus(b, now) === 'pending').sort((a, b) => a.start - b.start)
  const upcoming = (bookings || []).filter((b) => b.status === 'confirmed' && b.start > now)
  const played = monthRecap(bookings || []).total
  const exclusive = [...new Set(venues.filter((v) => v.active && v.exclusive && v.city).map((v) => v.city))]
  const loose = venues.filter((v) => v.active && !v.admins.length)
  const requests = venues.filter((v) => v.pending)
  const plans = { plus: people.filter((p) => p.plan === 'plus' && p.planUntil > now).length, club: people.filter((p) => p.plan === 'club' && p.planUntil > now).length }
  const tile = (value, label, tab) => <button className="stat-tile" onClick={open(tab)}><b>{value}</b><span>{label}</span></button>
  return (
    <>
      <div className="panel">
        <h2>{_t('This month (')}{month})</h2>
        <div className="stat-grid">
          {tile(bookings ? pending.length : '…', _t('Bookings waiting for the venue'), 'bookings')}
          {tile(bookings ? upcoming.length : '…', _t('Confirmed, still to play'), 'bookings')}
          {tile(bookings ? played.matches : '…', _t('Ranked Team matches played'), 'metrics')}
          {tile(bookings ? rp(played.players * FEE_PER_PLAYER) : '…', _t('Fee so far (all venues)'), 'metrics')}
          {tile(reports ?? '…', _t('Open reports'), 'reports')}
          {tile(venues.filter((v) => v.active).length, _t('Active partner venues'), 'venues')}
          {tile(people.length, _t('Player accounts'), 'players')}
          {tile(teams.filter((t) => !t.deleted).length, _t('Ranked Team teams'), 'teams')}
        </div>
        {err && <div className="error">{err}</div>}
      </div>
      <div className="panel">
        <h2>{_t('Needs attention')}</h2>
        {reports > 0 && <p>⚠️ {reports} {_t('open report')}{reports === 1 ? '' : _t('s')}{_t(': look at them within 24 hours.')} <button className="link" onClick={open('reports')}>{_t('Reports')}</button></p>}
        {flagged.length > 0 && <p>🚩 {_t('{0} account(s) flagged by the smurf check: the level climbed or fell very fast, or the player won big several times in a row against much stronger pairs.', [flagged.length])} <button className="link" onClick={open('players')}>{_t('Players')}</button></p>}
        {wishes.length > 0 && <p>🎚️ {_t('{0} player(s) asked for a starting level above {1}.', [wishes.length, START_MAX.toFixed(1)])} <button className="link" onClick={open('players')}>{_t('Players')}</button></p>}
        {requests.map((v) => <p key={v.id}>🏟️ {v.name} ({v.city}{_t(') registered as partner venue and waits for approval.')} <button className="link" onClick={open('venues')}>{_t('Venues')}</button></p>)}
        {loose.map((v) => <p key={v.id}>⚠️ {v.name} {_t('has no venue admin: nobody can confirm its bookings.')} <button className="link" onClick={open('venues')}>{_t('Venues')}</button></p>)}
        {pending.slice(0, 8).map((b) => (
          <p key={b.id}>⏳ <b>{bookingCode(b.id)}</b> {b.venueName}: {b.date} {hourLabel(b.hour)}, {FORMATS[b.format]?.label}{_t('. Lapses if the venue does not confirm by')} {new Date(b.expiresAt).toLocaleString(locale())}.</p>
        ))}
        {bookings && !pending.length && !loose.length && !requests.length && !reports && !flagged.length && !wishes.length && <p className="muted">{_t('Nothing waiting.')}</p>}
      </div>
      <div className="panel">
        <h2>{_t('Ranked Team cities')}</h2>
        <p className="muted">{_t('Ranked team matches only run at partner venues. In an exclusive city only the exclusive venue takes bookings.')}</p>
        <DataTable label={_t('Ranked Team cities')}><table className="standings"><thead><tr><th>{_t('City')}</th><th>{_t('Venues')}</th><th>{_t('Rule')}</th></tr></thead>
          <tbody>{[...new Set(venues.filter((v) => v.active).map((v) => v.city || '–'))].sort().map((c) => (
            <tr key={c}><td>{c}</td><td>{venues.filter((v) => v.active && (v.city || '–') === c).map((v) => v.name).join(', ')}</td>
              <td>{exclusive.some((x) => cityKey(x) === cityKey(c)) ? _t('Exclusive') : _t('Open to every partner venue')}</td></tr>
          ))}</tbody>
        </table></DataTable>
      </div>
      <div className="panel">
        <h2>{_t('Premium')}</h2>
        <p>{LAUNCHED ? _t('Premium is live in this build.') : _t('Premium is hidden until the launch: only administrators see it.')} {_t('Active plans:')} <PlanBadge plan="plus" /> {plans.plus} · <PlanBadge plan="club" /> {plans.club}</p>
        <p className="muted">{_t('Prices, refunds and cancellations are handled in Google Play Console.')} <a href="#/premium">{_t('Premium page')}</a></p>
      </div>
    </>
  )
}

/** All Startomic teams with captain and roster; an administrator can remove a team. */
function Teams() {
  const [teams] = useShared('teams', [])
  const [players] = useShared('players', [])
  const [q, setQ] = useState('')
  const [gone, setGone] = useState(false)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const name = (id) => players.find((p) => p.id === id)?.name || '?'
  const list = teams.filter((t) => (gone || !t.deleted) && (match(t.name, q) || t.members.some((m) => match(name(m), q))))
    .sort((a, b) => a.name.localeCompare(b.name))
  const remove = (t) => async () => {
    if (!(await ask(_t('Remove team {0} for good? Its played matches and ratings stay. The captain is not told by the app.', [t.name]), { danger: true, ok: _t('Remove') }))) return
    setBusy(t.id); setErr('')
    try { await deleteTeam(t.id) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  return (
    <div className="panel">
      <div className="row"><h2>{_t('Teams (')}{list.length})</h2><button className="small" onClick={() => sync().catch((e) => setErr(e.message))}>{_t('Refresh')}</button></div>
      <input type="search" value={q} placeholder={_t('Search team or player')} onChange={(e) => setQ(e.target.value)} />
      <label className="check"><input type="checkbox" checked={gone} onChange={(e) => setGone(e.target.checked)} /> {_t('Also teams closed by their captain')}</label>
      {err && <div className="error">{err}</div>}
      {list.map((t) => (
        <div key={t.id} className="t-item">
          <b>{t.name}</b>
          <span className="muted">{_t('captain')} {name(t.owner)} · {t.members.length} {_t('players:')} {t.members.map(name).join(', ')}{t.deleted && _t(' · closed')}
            {t.createdAt && _t(' · since {0}', [new Date(t.createdAt).toLocaleDateString(locale())])}</span>
          <button className="link danger" disabled={busy === t.id} onClick={remove(t)}>{_t('remove')}</button>
        </div>
      ))}
      {!list.length && <p className="muted">{_t('No teams found.')}</p>}
    </div>
  )
}

/** Player accounts: search, profile, plan, venue admin role; clear photo and text of an abusive profile. */
/** Online tournaments and ranked matches of everybody: cancel one that is stuck (only here, never on public pages). */
function OnlineTournaments() {
  const [list, setList] = useState(null)
  const [q, setQ] = useState('')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState('')
  const load = () => publicTournaments().then(setList, (e) => setMsg(e.message))
  useEffect(() => { load() }, [])
  const cancel = (t) => async () => {
    if (!(await ask(_t('Cancel "{0}"? It disappears for everybody, also from the organisers\' devices. Confirmed rated matches stay.', [t.name]), { danger: true, ok: _t('Yes, cancel'), cancel: _t('No') }))) return
    setBusy(t.id); setMsg('')
    try { await cancelTournament(t.id); setList((l) => l.filter((x) => x.id !== t.id)); setMsg(`${t.name} cancelled.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const shown = (list || []).filter((t) => match(`${t.name} ${t.players.join(' ')}`, q))
  return (
    <div className="panel">
      <div className="row"><h2>{_t('Online tournaments')}</h2><button className="small" onClick={load}>{_t('Refresh')}</button></div>
      <input type="search" value={q} placeholder={_t('Search name or player')} onChange={(e) => setQ(e.target.value)} />
      <p className="muted">{_t('The 60 most recently changed. Cancel a tournament or ranked match that is stuck (for example never played): it is removed for everybody. Rated matches that all players confirmed keep counting.')}</p>
      {msg && <div className="hint">{msg}</div>}
      {!list && <p className="muted">{_t('Loading…')}</p>}
      {shown.map((t) => (
        <div key={t.id} className="t-item">
          <b><a href={`#/view/${t.id}`}>{t.name}</a></b>
          <span className="muted">{t.kind === 'ranked' ? _t('Ranked match') : t.kind === 'team' ? _t('Team match') : _t('Tournament')} · {t.players.length} {_t('players')}
            {t.finished ? _t(' · finished') : ''} {_t('· changed')} {new Date(t.updated).toLocaleString(locale())}</span>
          <button className="link danger" disabled={busy === t.id} onClick={cancel(t)}>{_t('Cancel')}</button>
        </div>
      ))}
    </div>
  )
}

/** Why the smurf check flagged a player, in words (newest first). */
const flagText = (f) => (f.kind === 'drop'
  ? _t('−{0} level within {1} matches ({2})', [f.value.toFixed(2), CLIMB_WINDOW, f.date.slice(0, 10)]) : f.kind === 'climb'
  ? _t('+{0} level within {1} matches ({2})', [f.value.toFixed(2), CLIMB_WINDOW, f.date.slice(0, 10)])
  : _t('{0} big wins in a row against much stronger pairs ({1})', [f.value, f.date.slice(0, 10)]))

function Players() {
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const venues = useVenues()
  const me = useAccount()
  const [q, setQ] = useState('')
  const [onlyFlagged, setOnlyFlagged] = useState(false)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [bans, setBans] = useState({})
  useEffect(() => { loadBans().then(setBans, (e) => setMsg(e.message)) }, [])
  const ban = (p) => async () => {
    const reason = await askText(_t('Ban {0}? The account can no longer play, chat or change anything online.', [p.name]), { label: _t('Reason (shown to the player)'), value: _t('Breaking the rules of Viborix'), danger: true, ok: _t('Ban'), required: true, maxLength: 200 })
    if (reason === null) return
    setBusy(p.id); setMsg('')
    try { await banAccount(p.id, reason); setBans({ ...bans, [p.id]: { reason } }); setMsg(`${p.name} is banned.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const unban = (p) => async () => {
    if (!(await ask(_t('Lift the ban of {0}?', [p.name])))) return
    setBusy(p.id); setMsg('')
    try { await unbanAccount(p.id); const b = { ...bans }; delete b[p.id]; setBans(b); setMsg(_t('{0} can play again.', [p.name])) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const now = Date.now()
  const all = players.filter((p) => p.online && !p.deleted)
  const ratings = cachedRatings(players, matches)
  const flaggedCount = all.filter((p) => ratings[p.id]?.flagged).length
  const list = all.filter((p) => (match(p.name, q) || match(p.city, q) || p.id === q.trim()) && (!onlyFlagged || ratings[p.id]?.flagged))
    .sort((a, b) => a.name.localeCompare(b.name))
  const wishes = all.filter((p) => p.startWish).sort((a, b) => a.name.localeCompare(b.name))
  const decide = (p, approve) => async () => {
    const wish = p.startWish.toFixed(1)
    if (!(await ask(approve ? _t('Give {0} the starting level {1}? Matches already played are recalculated, also for the other players.', [p.name, wish])
      : _t('Decline level {0} for {1}? The player keeps the starting level {2} and cannot ask again.', [wish, p.name, p.start.toFixed(1)]), { ok: approve ? _t('Approve') : _t('Decline'), danger: !approve }))) return
    setBusy(p.id); setMsg('')
    try { await decideStart(p.id, p.startWish, approve); setMsg(approve ? _t('{0} now starts at level {1}.', [p.name, wish]) : _t('Declined: {0} keeps level {1}.', [p.name, p.start.toFixed(1)])) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const clear = (p) => async () => {
    if (!(await ask(_t('Remove the photo, city and text of {0}?', [p.name]), { danger: true, ok: _t('Remove') }))) return
    setBusy(p.id); setMsg('')
    try { await clearPublicProfile(p.id); setMsg(_t('Profile of {0} cleared.', [p.name])) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  return (
    <div className="panel">
      <div className="row"><h2>{_t('Players (')}{all.length})</h2><button className="small" onClick={() => sync().catch((e) => setMsg(e.message))}>{_t('Refresh')}</button></div>
      <input type="search" value={q} placeholder={_t('Search name, city or account id')} onChange={(e) => setQ(e.target.value)} />
      <label className="check"><input type="checkbox" checked={onlyFlagged} onChange={(e) => setOnlyFlagged(e.target.checked)} /> {_t('Only accounts flagged by the smurf check ({0})', [flaggedCount])}</label>
      <p className="muted">{_t('Smurf check: an account is flagged when its level climbs or falls a full level within 5 matches, or after 3 big wins in a row against pairs it had at most a 25% chance to beat. The flag stays for 10 matches and keeps the account out of level-limited events; it is not shown to players. Look at the match history before you act.')}</p>
      <p className="muted">{_t('E-mail addresses are not stored in the app: find an account by e-mail in Firebase Authentication. A venue admin is chosen under Venues. A banned account can still log in but cannot read or change anything online until the ban is lifted.')}</p>
      {msg && <div className="hint">{msg}</div>}
      {wishes.length > 0 && (
        <>
          <h3>{_t('Starting level to approve ({0})', [wishes.length])}</h3>
          <p className="muted">{_t('These players chose a starting level above {0}. They play from level {0} until you decide.', [START_MAX.toFixed(1)])}</p>
          {wishes.map((p) => (
            <div key={p.id} className="t-item">
              <b><a href={`#/players/${p.id}`}>{p.name}</a></b>
              <span className="muted">{_t('asks for level {0} · now {1} · {2} matches', [`${p.startWish.toFixed(1)} (${levelName(p.startWish)})`, (ratings[p.id]?.rating ?? p.start).toFixed(2), ratings[p.id]?.played ?? 0])}</span>
              <span className="row">
                <button className="small primary" disabled={busy === p.id} onClick={decide(p, true)}>{_t('Approve')}</button>
                <button className="small" disabled={busy === p.id} onClick={decide(p, false)}>{_t('Decline')}</button>
              </span>
            </div>
          ))}
          <h3>{_t('All players')}</h3>
        </>
      )}
      {list.slice(0, 100).map((p) => {
        const runs = venues.filter((v) => v.admins.includes(p.id)).map((v) => v.name)
        const r = ratings[p.id]
        return (
          <div key={p.id} className="t-item">
            <b><a href={`#/players/${p.id}`}>{p.name}</a> {p.planUntil > now && <PlanBadge plan={p.plan} />}</b>
            <span className="muted">{_t('level')} {r ? `${r.rating.toFixed(2)} (${_t('start')} ${p.start})` : p.start}{r?.calibrating ? _t(' · calibrating') : ''}{p.city && ` · ${p.city}`}{p.visibility === 'private' && _t(' · private')}{runs.length > 0 && _t(' · venue admin: {0}', [runs.join(', ')])} {_t('· id')} {p.id}</span>
            {r?.flagged && <span className="tag status-rejected">🚩 {_t('smurf check')}: {[...r.flags].reverse().slice(0, 2).map(flagText).join('; ')}</span>}
            {bans[p.id] && <span className="tag status-rejected">{_t('banned')}{bans[p.id].reason ? `: ${bans[p.id].reason}` : ''}</span>}
            <span className="row">
              {(p.photo || p.city || p.bio) && <button className="link danger" disabled={busy === p.id} onClick={clear(p)}>{_t('clear photo and text')}</button>}
              {p.id !== me.user?.uid && (bans[p.id]
                ? <button className="link" disabled={busy === p.id} onClick={unban(p)}>{_t('lift ban')}</button>
                : <button className="link danger" disabled={busy === p.id} onClick={ban(p)}>{_t('ban account')}</button>)}
            </span>
          </div>
        )
      })}
      {list.length > 100 && <p className="muted">{list.length - 100} {_t('more: search to narrow the list.')}</p>}
    </div>
  )
}

/** Tell the Android apps that a version is in the Play Store: they show "Update available" with a button to the store. */
function AnnounceUpdate() {
  const [cfg, setCfg] = useState(null)
  const [f, setF] = useState({ latest: VERSION, notes: '' })
  const [msg, setMsg] = useState('')
  useEffect(() => {
    let off = () => {}
    let live = true
    watchAppConfig(setCfg).then((u) => { if (live) off = u; else u() }, () => {})
    return () => { live = false; off() }
  }, [])
  const send = async () => {
    setMsg('')
    if (!/^\d+\.\d+\.\d+$/.test(f.latest.trim())) { setMsg(_t('Version like 2.24.0')); return }
    try { await announceUpdate(f.latest.trim(), f.notes); setMsg(_t('Sent: Android apps older than this show the update screen.')) } catch (e) { setMsg(e.message) }
  }
  return (
    <div className="panel">
      <h2>{_t('App update')}</h2>
      <p className="muted">{_t('The website updates itself and shows "Update available" to open browsers. For Android: once a version is live in the Play Store (production, or the testing track your testers use), announce it here; older apps then show a full screen "Update available" with a button to Google Play. Now announced:')} <b>{cfg?.latest || 'nothing'}</b>{_t('. This app:')} {VERSION}.</p>
      <div className="row">
        <label className="narrow">{_t('Version in the Play Store')}<input value={f.latest} onChange={(e) => setF({ ...f, latest: e.target.value })} /></label>
        <label>{_t('Short note (optional)')}<input value={f.notes} maxLength={300} placeholder={_t('e.g. Register your venue, 10-player teams')} onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      </div>
      <button className="primary" onClick={send}>{_t('Announce update')}</button>
      {msg && <div className="hint">{msg}</div>}
    </div>
  )
}

/** Once after 2.29.0: private profiles from before still had city and bio where every player could read them. */
function PrivateProfiles() {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true); setMsg('')
    try { const n = await movePrivateProfiles(setMsg); setMsg(n ? _t('Done: {0} private profile{1} moved.', [n, n > 1 ? _t('s') : '']) : _t('Nothing to move: every private profile is clean.')) }
    catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>{_t('Private profiles')}</h2>
      <p className="muted">{_t('Since 2.29.0 the city and bio of a private profile are kept only in the owner\'s own copy. Profiles made private before still have them where other players can read them; each owner\'s app moves them at the next login. This button moves all of them now (nothing is lost).')}</p>
      <button disabled={busy} onClick={run}>{_t('Move private city and bio')}</button>
      {msg && <div className="hint">{msg}</div>}
    </div>
  )
}

function System() {
  return (
    <>
      <AnnounceUpdate />
      <PrivateProfiles />
      <div className="panel">
        <h2>{_t('Done outside the app')}</h2>
        <ul className="muted">
          <li>{_t('Add or remove a Viborix administrator: Firebase console → Firestore → collection')} <code>{_t('admins')}</code>{_t(', document id = account id.')}</li>
          <li>{_t('Close an account or look one up by e-mail: Firebase console → Authentication.')}</li>
          <li>{_t('Security rules: published automatically from GitHub when')} <code>{_t('firestore.rules')}</code> {_t('changes on main.')}</li>
          <li>{_t('Premium prices, subscriptions and refunds: Google Play Console.')}</li>
        </ul>
      </div>
      <AdminPanel />
    </>
  )
}
