import { useEffect, useState } from 'react'
import { announceUpdate, banAccount, movePrivateProfiles, cancelTournament, clearPublicProfile, loadBans, publicTournaments, unbanAccount, deleteTeam, watchAppConfig, loadVenueBookings, openReports, sync, useAccount } from '../lib/cloud.js'
import { FORMATS, bookingCode, cityKey, hourLabel, liveStatus, monthRecap, venueToday } from '../lib/booking.js'
import { FEE_PER_PLAYER } from '../lib/metrics.js'
import { LAUNCHED } from '../lib/premium.js'
import { useShared } from '../lib/store.js'
import { useVenues } from '../lib/venues.js'
import AdminPanel, { Reports } from '../components/AdminPanel.jsx'
import VenueAdmin from '../components/VenueAdmin.jsx'
import BrandAdmin from '../components/BrandAdmin.jsx'
import { Bookings } from './Partner.jsx'
import { Dashboard } from './Metrics.jsx'
import { PlanBadge } from './Premium.jsx'
import { VERSION } from '../lib/changelog.js'
import { ask, askText } from '../lib/dialog.js'
import { DataTable, PageState, Tabs } from '../components/ui.jsx'

export const ADMIN_TABS = [['overview', 'Overview'], ['venues', 'Venues'], ['brands', 'Brands'], ['bookings', 'Bookings'], ['teams', 'Teams'],
  ['players', 'Players'], ['tournaments', 'Tournaments'], ['reports', 'Reports'], ['metrics', 'Metrics'], ['system', 'System']]
const rp = (n) => `Rp${n.toLocaleString('id-ID')}`
const match = (text, q) => !q || String(text || '').toLowerCase().includes(q.trim().toLowerCase())

/** #/admin: the control panel of the Viborix administrators (document admins/{uid}). Venue admins use #/partner. */
export default function Admin({ query = {} }) {
  const me = useAccount()
  const tab = ADMIN_TABS.some(([k]) => k === query.tab) ? query.tab : 'overview'
  if (!me.ready) return <PageState title="Connecting…" />
  if (!me.user) return <div className="panel"><a href="#/account"><b>Log in</b></a> with a Viborix administrator account.</div>
  if (!me.admin) return <div className="panel"><h2>Admin panel</h2><p className="muted">Only for Viborix administrators. Venue admins: <a href="#/partner">Venue panel</a>.</p></div>
  const open = (k) => () => { window.location.hash = `/admin?tab=${k}` }
  return (
    <div className="ranked admin-page">
      <section className="mode-hero team-hero">
        <h1>Admin panel</h1>
        <p>Everything Viborix runs: partner venues, city brands and exclusive cities, Ranked Team bookings, teams, players, reports, pilot metrics and test tools.</p>
      </section>
      <Tabs label="Admin panel" wrap value={tab} onChange={(k) => open(k)()} items={ADMIN_TABS} />
      {tab === 'overview' && <Overview open={open} />}
      {tab === 'venues' && <VenueAdmin />}
      {tab === 'brands' && <BrandAdmin />}
      {tab === 'bookings' && <PerVenue query={query} render={(v) => <Bookings key={v.id} venue={v} canAct={v.admins.includes(me.user.uid)} />}
        note="Read only, unless you are also an admin of this venue: the venue admin confirms payments and marks matches as played." />}
      {tab === 'teams' && <Teams />}
      {tab === 'players' && <Players />}
      {tab === 'tournaments' && <OnlineTournaments />}
      {tab === 'reports' && <Reports />}
      {tab === 'metrics' && <PerVenue query={query} render={(v) => <Dashboard key={v.id} venue={v} />} />}
      {tab === 'system' && <System />}
    </div>
  )
}

/** Venue chips, then the part of the venue panel for the chosen venue. */
function PerVenue({ query, render, note }) {
  const venues = useVenues()
  const venue = venues.find((v) => v.id === query.venue) || venues[0]
  if (!venue) return <div className="panel"><p className="muted">No partner venues yet. Add one under Venues.</p></div>
  const pick = (id) => () => { window.location.hash = `/admin?${new URLSearchParams({ tab: query.tab, venue: id })}` }
  return (
    <>
      <div className="chips">{venues.map((v) => <button key={v.id} className={v.id === venue.id ? 'active' : ''} onClick={pick(v.id)}>{v.name}{!v.active && ' (inactive)'}</button>)}</div>
      {note && <p className="muted">{note}</p>}
      {render(venue)}
    </>
  )
}

/** Numbers at a glance: this month's bookings over all venues, open reports, players, teams, plans. */
function Overview({ open }) {
  const venues = useVenues()
  const [players] = useShared('players', [])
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
        <h2>This month ({month})</h2>
        <div className="stat-grid">
          {tile(bookings ? pending.length : '…', 'Bookings waiting for the venue', 'bookings')}
          {tile(bookings ? upcoming.length : '…', 'Confirmed, still to play', 'bookings')}
          {tile(bookings ? played.matches : '…', 'Ranked Team matches played', 'metrics')}
          {tile(bookings ? rp(played.players * FEE_PER_PLAYER) : '…', 'Fee so far (all venues)', 'metrics')}
          {tile(reports ?? '…', 'Open reports', 'reports')}
          {tile(venues.filter((v) => v.active).length, 'Active partner venues', 'venues')}
          {tile(people.length, 'Player accounts', 'players')}
          {tile(teams.filter((t) => !t.deleted).length, 'Ranked Team teams', 'teams')}
        </div>
        {err && <div className="error">{err}</div>}
      </div>
      <div className="panel">
        <h2>Needs attention</h2>
        {reports > 0 && <p>⚠️ {reports} open report{reports === 1 ? '' : 's'}: look at them within 24 hours. <button className="link" onClick={open('reports')}>Reports</button></p>}
        {requests.map((v) => <p key={v.id}>🏟️ {v.name} ({v.city}) registered as partner venue and waits for approval. <button className="link" onClick={open('venues')}>Venues</button></p>)}
        {loose.map((v) => <p key={v.id}>⚠️ {v.name} has no venue admin: nobody can confirm its bookings. <button className="link" onClick={open('venues')}>Venues</button></p>)}
        {pending.slice(0, 8).map((b) => (
          <p key={b.id}>⏳ <b>{bookingCode(b.id)}</b> {b.venueName}: {b.date} {hourLabel(b.hour)}, {FORMATS[b.format]?.label}. Lapses if the venue does not confirm by {new Date(b.expiresAt).toLocaleString()}.</p>
        ))}
        {bookings && !pending.length && !loose.length && !requests.length && !reports && <p className="muted">Nothing waiting.</p>}
      </div>
      <div className="panel">
        <h2>Ranked Team cities</h2>
        <p className="muted">Ranked team matches only run at partner venues. In an exclusive city only the exclusive venue takes bookings.</p>
        <DataTable label="Ranked Team cities"><table className="standings"><thead><tr><th>City</th><th>Venues</th><th>Rule</th></tr></thead>
          <tbody>{[...new Set(venues.filter((v) => v.active).map((v) => v.city || '–'))].sort().map((c) => (
            <tr key={c}><td>{c}</td><td>{venues.filter((v) => v.active && (v.city || '–') === c).map((v) => v.name).join(', ')}</td>
              <td>{exclusive.some((x) => cityKey(x) === cityKey(c)) ? 'Exclusive' : 'Open to every partner venue'}</td></tr>
          ))}</tbody>
        </table></DataTable>
      </div>
      <div className="panel">
        <h2>Premium</h2>
        <p>{LAUNCHED ? 'Premium is live in this build.' : 'Premium is hidden until the launch: only administrators see it.'} Active plans: <PlanBadge plan="plus" /> {plans.plus} · <PlanBadge plan="club" /> {plans.club}</p>
        <p className="muted">Prices, refunds and cancellations are handled in Google Play Console. <a href="#/premium">Premium page</a></p>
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
    if (!(await ask(`Remove team ${t.name} for good? Its played matches and ratings stay. The captain is not told by the app.`, { danger: true, ok: 'Remove' }))) return
    setBusy(t.id); setErr('')
    try { await deleteTeam(t.id) } catch (e) { setErr(e.message) } finally { setBusy('') }
  }
  return (
    <div className="panel">
      <div className="row"><h2>Teams ({list.length})</h2><button className="small" onClick={() => sync().catch((e) => setErr(e.message))}>Refresh</button></div>
      <input type="search" value={q} placeholder="Search team or player" onChange={(e) => setQ(e.target.value)} />
      <label className="check"><input type="checkbox" checked={gone} onChange={(e) => setGone(e.target.checked)} /> Also teams closed by their captain</label>
      {err && <div className="error">{err}</div>}
      {list.map((t) => (
        <div key={t.id} className="t-item">
          <b>{t.name}</b>
          <span className="muted">captain {name(t.owner)} · {t.members.length} players: {t.members.map(name).join(', ')}{t.deleted && ' · closed'}
            {t.createdAt && ` · since ${new Date(t.createdAt).toLocaleDateString()}`}</span>
          <button className="link danger" disabled={busy === t.id} onClick={remove(t)}>remove</button>
        </div>
      ))}
      {!list.length && <p className="muted">No teams found.</p>}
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
    if (!(await ask(`Cancel "${t.name}"? It disappears for everybody, also from the organisers' devices. Confirmed rated matches stay.`, { danger: true, ok: 'Yes, cancel', cancel: 'No' }))) return
    setBusy(t.id); setMsg('')
    try { await cancelTournament(t.id); setList((l) => l.filter((x) => x.id !== t.id)); setMsg(`${t.name} cancelled.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const shown = (list || []).filter((t) => match(`${t.name} ${t.players.join(' ')}`, q))
  return (
    <div className="panel">
      <div className="row"><h2>Online tournaments</h2><button className="small" onClick={load}>Refresh</button></div>
      <input type="search" value={q} placeholder="Search name or player" onChange={(e) => setQ(e.target.value)} />
      <p className="muted">The 60 most recently changed. Cancel a tournament or ranked match that is stuck (for example never played): it is removed for
        everybody. Rated matches that all players confirmed keep counting.</p>
      {msg && <div className="hint">{msg}</div>}
      {!list && <p className="muted">Loading…</p>}
      {shown.map((t) => (
        <div key={t.id} className="t-item">
          <b><a href={`#/view/${t.id}`}>{t.name}</a></b>
          <span className="muted">{t.kind === 'ranked' ? 'Ranked match' : t.kind === 'team' ? 'Team match' : 'Tournament'} · {t.players.length} players
            {t.finished ? ' · finished' : ''} · changed {new Date(t.updated).toLocaleString()}</span>
          <button className="link danger" disabled={busy === t.id} onClick={cancel(t)}>Cancel</button>
        </div>
      ))}
    </div>
  )
}

function Players() {
  const [players] = useShared('players', [])
  const venues = useVenues()
  const me = useAccount()
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')
  const [bans, setBans] = useState({})
  useEffect(() => { loadBans().then(setBans, (e) => setMsg(e.message)) }, [])
  const ban = (p) => async () => {
    const reason = await askText(`Ban ${p.name}? The account can no longer play, chat or change anything online.`, { label: 'Reason (shown to the player)', value: 'Breaking the rules of Viborix', danger: true, ok: 'Ban', required: true, maxLength: 200 })
    if (reason === null) return
    setBusy(p.id); setMsg('')
    try { await banAccount(p.id, reason); setBans({ ...bans, [p.id]: { reason } }); setMsg(`${p.name} is banned.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const unban = (p) => async () => {
    if (!(await ask(`Lift the ban of ${p.name}?`))) return
    setBusy(p.id); setMsg('')
    try { await unbanAccount(p.id); const b = { ...bans }; delete b[p.id]; setBans(b); setMsg(`${p.name} can play again.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  const now = Date.now()
  const all = players.filter((p) => p.online && !p.deleted)
  const list = all.filter((p) => match(p.name, q) || match(p.city, q) || p.id === q.trim()).sort((a, b) => a.name.localeCompare(b.name))
  const clear = (p) => async () => {
    if (!(await ask(`Remove the photo, city and text of ${p.name}?`, { danger: true, ok: 'Remove' }))) return
    setBusy(p.id); setMsg('')
    try { await clearPublicProfile(p.id); setMsg(`Profile of ${p.name} cleared.`) } catch (e) { setMsg(e.message) } finally { setBusy('') }
  }
  return (
    <div className="panel">
      <div className="row"><h2>Players ({all.length})</h2><button className="small" onClick={() => sync().catch((e) => setMsg(e.message))}>Refresh</button></div>
      <input type="search" value={q} placeholder="Search name, city or account id" onChange={(e) => setQ(e.target.value)} />
      <p className="muted">E-mail addresses are not stored in the app: find an account by e-mail in Firebase Authentication. A venue admin is chosen under Venues.
        A banned account can still log in but cannot read or change anything online until the ban is lifted.</p>
      {msg && <div className="hint">{msg}</div>}
      {list.slice(0, 100).map((p) => {
        const runs = venues.filter((v) => v.admins.includes(p.id)).map((v) => v.name)
        return (
          <div key={p.id} className="t-item">
            <b><a href={`#/players/${p.id}`}>{p.name}</a> {p.planUntil > now && <PlanBadge plan={p.plan} />}</b>
            <span className="muted">level {p.start}{p.city && ` · ${p.city}`}{p.visibility === 'private' && ' · private'}{runs.length > 0 && ` · venue admin: ${runs.join(', ')}`} · id {p.id}</span>
            {bans[p.id] && <span className="tag status-rejected">banned{bans[p.id].reason ? `: ${bans[p.id].reason}` : ''}</span>}
            <span className="row">
              {(p.photo || p.city || p.bio) && <button className="link danger" disabled={busy === p.id} onClick={clear(p)}>clear photo and text</button>}
              {p.id !== me.user?.uid && (bans[p.id]
                ? <button className="link" disabled={busy === p.id} onClick={unban(p)}>lift ban</button>
                : <button className="link danger" disabled={busy === p.id} onClick={ban(p)}>ban account</button>)}
            </span>
          </div>
        )
      })}
      {list.length > 100 && <p className="muted">{list.length - 100} more: search to narrow the list.</p>}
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
    if (!/^\d+\.\d+\.\d+$/.test(f.latest.trim())) { setMsg('Version like 2.24.0'); return }
    try { await announceUpdate(f.latest.trim(), f.notes); setMsg('Sent: Android apps older than this show the update screen.') } catch (e) { setMsg(e.message) }
  }
  return (
    <div className="panel">
      <h2>App update</h2>
      <p className="muted">The website updates itself and shows "Update available" to open browsers. For Android: once a version is live in the Play
        Store (production, or the testing track your testers use), announce it here; older apps then show a full screen "Update available" with a
        button to Google Play. Now announced: <b>{cfg?.latest || 'nothing'}</b>. This app: {VERSION}.</p>
      <div className="row">
        <label className="narrow">Version in the Play Store<input value={f.latest} onChange={(e) => setF({ ...f, latest: e.target.value })} /></label>
        <label>Short note (optional)<input value={f.notes} maxLength={300} placeholder="e.g. Register your venue, 10-player teams" onChange={(e) => setF({ ...f, notes: e.target.value })} /></label>
      </div>
      <button className="primary" onClick={send}>Announce update</button>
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
    try { const n = await movePrivateProfiles(setMsg); setMsg(n ? `Done: ${n} private profile${n > 1 ? 's' : ''} moved.` : 'Nothing to move: every private profile is clean.') }
    catch (e) { setMsg(e.message) } finally { setBusy(false) }
  }
  return (
    <div className="panel">
      <h2>Private profiles</h2>
      <p className="muted">Since 2.29.0 the city and bio of a private profile are kept only in the owner's own copy. Profiles made private
        before still have them where other players can read them; each owner's app moves them at the next login. This button moves all of
        them now (nothing is lost).</p>
      <button disabled={busy} onClick={run}>Move private city and bio</button>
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
        <h2>Done outside the app</h2>
        <ul className="muted">
          <li>Add or remove a Viborix administrator: Firebase console → Firestore → collection <code>admins</code>, document id = account id.</li>
          <li>Close an account or look one up by e-mail: Firebase console → Authentication.</li>
          <li>Security rules: published automatically from GitHub when <code>firestore.rules</code> changes on main.</li>
          <li>Premium prices, subscriptions and refunds: Google Play Console.</li>
        </ul>
      </div>
      <AdminPanel />
    </>
  )
}
