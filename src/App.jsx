import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Home from './pages/Home.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { LeagueFeed } from './components/ScreenRemote.jsx'
import UpdateSplash from './components/UpdateSplash.jsx'
import Announcements from './components/Announcements.jsx'
import Account from './pages/Account.jsx'
import Confirm from './pages/Confirm.jsx'
import Notifications, { useNotifications } from './pages/Notifications.jsx'
import Icon from './components/Icon.jsx'
import { useShared } from './lib/store.js'
import Control from './pages/Control.jsx'
import Overlay from './pages/Overlay.jsx'
import Tournaments from './pages/Tournaments.jsx'
import Tournament from './pages/Tournament.jsx'
import { ViewBoard, ViewTournament } from './pages/View.jsx'
import { useAccount } from './lib/cloud.js'
import Display from './pages/Display.jsx'
import FullscreenButton from './components/FullscreenButton.jsx'
import Players from './pages/Players.jsx'
import { MyLevel, Player } from './pages/Profile.jsx'
import Ranked from './pages/Ranked.jsx'
import { useTeamMode, useVenues } from './lib/venues.js'
import { useBrand } from './lib/brands.js'
import { MODE_NAME as DEFAULT_MODE } from './lib/brand.js'
import { brandTitle } from './lib/brandRules.js'
import { PALETTES, paletteClass, paletteOf, paletteStyle } from './lib/palettes.js'
import Cup from './pages/Cup.jsx'
import { readLocal, writeLocal } from './lib/store.js'
import { isNative, useBackButton } from './lib/native.js'
import Premium from './pages/Premium.jsx'
import { usePlan, usePremiumVisible } from './lib/premium.js'
import { useBanner } from './lib/ads.js'
import { useOwnPhoto } from './components/Social.jsx'
import { PageState } from './components/ui.jsx'
import { GUEST_CASUAL, guestLocked } from './lib/guest.js'
import { tidyGuest } from './lib/guestPlay.js'
import { featureClosed, featureLabel, featureOfPath, visibleItems } from './lib/features.js'
import { useFeaturesOff, useNewDesign } from './lib/useFeatures.js'
import { _t } from './lib/i18n.js'
import LangSwitch from './components/LangSwitch.jsx'

// pages most players rarely open load on demand, so the app starts faster (a failed download after an update reloads once)
const later = (load) => lazy(() => load().catch((e) => {
  if (!sessionStorage.getItem('tsb:chunk-reload')) { sessionStorage.setItem('tsb:chunk-reload', '1'); window.location.reload() }
  throw e
}))
const Admin = later(() => import('./pages/Admin.jsx'))
const Partner = later(() => import('./pages/Partner.jsx'))
const Metrics = later(() => import('./pages/Metrics.jsx'))
const Wall = later(() => import('./pages/Wall.jsx'))
const Signup = later(() => import('./pages/Signup.jsx'))
const Join = later(() => import('./pages/Join.jsx'))
const Help = later(() => import('./pages/Help.jsx'))
const Cups = later(() => import('./pages/Cups.jsx'))
const RankedTeam = later(() => import('./pages/RankedTeam.jsx'))
const Live = later(() => import('./pages/Live.jsx'))
const Changelog = later(() => import('./pages/Changelog.jsx'))
const About = later(() => import('./pages/About.jsx'))
const Organise = later(() => import('./pages/Organise.jsx'))
const Tv = later(() => import('./pages/Tv.jsx'))
const TvCode = later(() => import('./pages/Tv.jsx').then((m) => ({ default: m.TvCode })))

// Minimal hash router: #/path?query
export function useRoute() {
  const parse = () => {
    const [path, q = ''] = (window.location.hash.slice(1) || '/').split('?')
    return { path, query: Object.fromEntries(new URLSearchParams(q)) }
  }
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => setRoute(parse())
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const go = (to) => { window.location.hash = to }

/** Colours of the city brand on this device (CSS variables); plain Viborix colours when there is none. A brand with a
 *  ready-made palette (palettes.js) sets the whole palette and the class pal-<id> on the page. */
const THEME_VARS = ['--accent', '--lime', '--nav', ...new Set(Object.values(PALETTES).flatMap((p) => Object.keys(p.css)))]
function useBrandTheme(brand) {
  const key = brand ? `${brand.id}:${brand.colors.primary}:${brand.colors.accent}:${brand.colors.nav}:${brand.colors.palette || ''}` : ''
  useEffect(() => {
    const root = document.documentElement
    const st = root.style
    THEME_VARS.forEach((k) => st.removeProperty(k))
    root.className = root.className.split(' ').filter((c) => c && !c.startsWith('pal-')).join(' ')
    if (!brand) return
    const pal = paletteOf(brand)
    if (pal) {
      Object.entries(paletteStyle(pal)).forEach(([k, v]) => st.setProperty(k, v))
      root.classList.add(paletteClass(brand))
      return
    }
    st.setProperty('--accent', brand.colors.primary)
    st.setProperty('--lime', brand.colors.accent)
    st.setProperty('--nav', brand.colors.nav)
  }, [key])   // eslint-disable-line react-hooks/exhaustive-deps
}

// The menu bar stays at the top while the page scrolls. Its height (one or more rows, city brand, status bar) goes to
// --nav-h, so that the bars of a page stick right below it.
function useBarHeight(ref) {
  useLayoutEffect(() => {
    const root = document.documentElement
    const set = () => root.style.setProperty('--nav-h', `${ref.current?.offsetHeight || 0}px`)
    set()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(set)
    ro?.observe(ref.current, { box: 'border-box' })   // with the border of a city brand
    window.addEventListener('resize', set)
    return () => { ro?.disconnect(); window.removeEventListener('resize', set); root.style.removeProperty('--nav-h') }
  }, [ref])
}

export function Nav() {
  const { path } = useRoute()
  const { user, profile, unverified, admin } = useAccount()
  const venues = useVenues(!!user)
  const brand = useBrand()
  useBrandTheme(brand)
  const MODE_NAME = brand ? brand.name : DEFAULT_MODE
  const partner = !!user && venues.some((v) => v.admins.includes(user.uid))
  // everything that needs this player (results to confirm, invitations, challenges, lineups to lock)
  const open = useNotifications().length
  // a tournament page belongs to the menu of its kind (ranked match, casual, tournament)
  const id = path.match(/^\/padel\/([^/]+)/)?.[1]
  const kind = id ? readLocal(`tournament:${id}`)?.kind || 'casual' : null
  const section = kind === 'ranked' ? '/ranked' : kind === 'team' ? '/team' : kind === 'cup' || path.startsWith('/signup/') ? '/cup' : kind || path.startsWith('/join/') ? '/padel' : null
  const active = (to) => path === to || section === to || (!section && to !== '/' && path.startsWith(to))
  const [menu, setMenu] = useState(false)
  useEffect(() => setMenu(false), [path])
  const ownPhoto = useOwnPhoto()
  // keeps the plan of the account up to date (ads, badges) while the app is open
  const { plan } = usePlan()
  const premium = usePremiumVisible()
  // Ranked Team / Startomic only where the home city has an exclusive partner venue (admins always)
  const teamMode = useTeamMode()
  // [route, icon (name in components/Icon.jsx, or an image), label]
  const features = useFeaturesOff()
  const all = [['/', 'home', _t('Home')], ['/control', 'ball', _t('Match control')], ['/ranked', 'swords', _t('Ranked')], ...(teamMode ? [['/team', brand?.logo ? <img className="menu-icon" src={brand.logo} alt="" /> : 'shield', MODE_NAME]] : []), ['/padel', 'repeat', _t('Casual')],
    ...(partner ? [['/partner', 'pin', _t('Venue panel')]] : []),
    ...(admin ? [['/admin', 'wrench', _t('Admin')]] : []),
    ['/cup', 'trophy', _t('Tournament')], ['/live', 'live', _t('Live')], ['/me', 'star', _t('My level')], ['/players', 'chart', _t('Ratings')],
    ...(premium ? [['/premium', 'gem', plan === 'free' ? _t('Premium') : plan === 'club' ? _t('Club') : _t('Plus')]] : []), ['/about', 'info', _t('About')],
    ...(user ? [['/notifications', 'bell', open > 0 ? _t('Notifications ({0})', [open]) : _t('Notifications')]] : []),
    ['/account', ownPhoto ? <img className="menu-icon menu-photo" src={ownPhoto} alt="" /> : 'user', profile ? profile.name : user ? _t('Account') : unverified ? _t('Confirm e-mail') : _t('Log in')]]
  // website without an account: only Home, casual play, Live and Log in (the other pages need an account)
  if (!isNative && !user) all.splice(0, all.length, ['/', 'home', _t('Home')], ...(GUEST_CASUAL ? [['/padel', 'repeat', _t('Casual')], ['/control', 'ball', _t('Match control')]] : []), ['/live', 'live', _t('Live')], ['/account', 'user', unverified ? _t('Confirm e-mail') : _t('Log in')])
  // features turned off in Admin panel → Features are not in the menu (administrators still see them)
  const items = visibleItems(all, features, !!admin)
  const current = items.find(([to]) => active(to) && to !== '/') || items[0]
  const fresh = useNewDesign()
  // the class switches the styles of the new design (styles.css: .design-new)
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('design-new', fresh)
    return () => document.documentElement.classList.remove('design-new')
  }, [fresh])
  const bar = useRef(null)
  useBarHeight(bar)
  return (
    <>
    <header className="nav" ref={bar}>
      {brand
        ? <a href="#/" className="logo brand-logo" title={brandTitle(brand)}>{brand.logo ? <img src={brand.logo} alt="" /> : <img src="./icon-light-192.png" alt="" />}
          <span>{brand.name}{brand.poweredBy && <small>{_t('powered by Viborix')}</small>}</span>{brand.status === 'beta' && <i className="beta-tag">{_t('beta')}</i>}</a>
        : <a href="#/" className="logo"><img src="./icon-light-192.png" alt="" /> {_t('Viborix')}</a>}
      <nav>{items.filter(([to]) => to !== '/notifications').map(([to, , label]) => <a key={to} href={`#${to}`} className={active(to) ? 'active' : ''} aria-current={active(to) ? 'page' : undefined}>
        {to === '/account' && ownPhoto && <img className="nav-photo" src={ownPhoto} alt="" />}{label}</a>)}</nav>
      {user && (
        <a href="#/notifications" className={`bell ${active('/notifications') ? 'active' : ''} ${open > 0 ? 'has' : ''}`}
          aria-label={open > 0 ? _t('Notifications: {0} waiting for you', [open]) : _t('Notifications: nothing waiting')}>
          <Icon name="bell" size={22} />{open > 0 && <span className="bell-count" aria-hidden="true">{open > 9 ? '9+' : open}</span>}
        </a>
      )}
      <LangSwitch compact />
      <button className="menu-btn" aria-label={_t('Menu')} aria-expanded={menu} onClick={() => setMenu(true)}>
        <span className="menu-now">{current[2]}</span><span className="burger"><b /><b /><b /></span>
      </button>
    </header>
    {fresh && user && <TabBar active={active} off={features} admin={!!admin} team={teamMode && MODE_NAME} />}
    {/* outside the frozen bar: inside it the window could not cover the messages above the page */}
    {menu && <MenuSheet items={items} active={active} open={open} onClose={() => setMenu(false)} />}
    </>
  )
}

// new design, phones: the five pages used most stay at the bottom of the screen; everything else is in the menu
function TabBar({ active, off, admin, team }) {
  const tabs = [['/', 'home', _t('Home')], ['/control', 'ball', _t('Score')], team ? ['/team', 'shield', team] : ['/cup', 'trophy', _t('Tournament')],
    ['/players', 'chart', _t('Ratings')], ['/me', 'user', _t('Level')]].filter(([to]) => !featureClosed(to, off, admin))
  return (
    <nav className="tabbar" aria-label={_t('Main pages')} style={{ '--tabs': tabs.length }}>
      {tabs.map(([to, icon, label]) => (
        <a key={to} href={`#${to}`} className={active(to) ? 'active' : ''} aria-current={active(to) ? 'page' : undefined}><Icon name={icon} size={24} /><span>{label}</span></a>
      ))}
    </nav>
  )
}

// phones: the menu opens as a window with big tiles instead of a row of links
function MenuSheet({ items, active, onClose, open = 0 }) {
  useBackButton(onClose)
  return (
    <div className="ovl menu-ovl" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal menu-sheet" role="dialog" aria-label={_t('Menu')}>
        <div className="modal-head"><img className="menu-logo" src="./logo.webp" alt={_t('Viborix')} /><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        <div className="menu-grid">
          {items.map(([to, icon, label], i) => (
            <a key={to} href={`#${to}`} className={`${active(to) ? 'active' : ''} ${to === '/notifications' && open > 0 ? 'todo' : ''}`}
              aria-current={active(to) ? 'page' : undefined} style={{ animationDelay: `${i * 30}ms` }} onClick={onClose}>
              <span className="menu-glyph">{typeof icon === 'string' ? <Icon name={icon} size={26} /> : icon}</span>{label}</a>
          ))}
        </div>
        <LangSwitch />
      </div>
    </div>
  )
}

// the app opens on its own page to log in or create an account (once skipped, the app opens on Home)
function Welcome() {
  const [tab, setTab] = useState(null)
  const { user, profile, unverified } = useAccount()
  // opened as #/welcome: back to Home once logged in
  useEffect(() => { if (user && profile && window.location.hash === '#/welcome') go('/') }, [user, profile])
  // a new e-mail account goes straight to "Confirm your e-mail"
  if (tab || unverified) {
    return (
      <main className="page welcome-form">
        {!unverified && <button className="link" onClick={() => setTab(null)}>{_t('‹ Back')}</button>}
        <Account key={tab} initialTab={tab || 'login'} />
      </main>
    )
  }
  return (
    <main className="welcome">
      <img className="welcome-logo" src="./logo-light.webp" alt={_t('Viborix — padel app')} />
      <p>{_t('Live scores, ranked matches, Americano and real tournaments — all in your pocket.')}</p>
      <div className="welcome-actions">
        <button className="primary" onClick={() => setTab('login')}>{_t('Log in')}</button>
        <button onClick={() => setTab('register')}>{_t('Create account')}</button>
        <button className="link" onClick={() => { writeLocal('welcome.skip', true); go('/') }}>{_t('Continue without account')}</button>
      </div>
      <LangSwitch />
    </main>
  )
}

// Ranked Team / Startomic opened by a link in a city without an exclusive partner venue: the mode is hidden there
function TeamModeClosed() {
  const { user, ready } = useAccount()
  if (!ready && readLocal('account')) return <PageState />
  return (
    <div className="panel">
      <h1>{_t('Team matches are not available in your city yet')}</h1>
      <p>{_t('Team matches are only played in cities with an exclusive partner venue. Your home city decides it.')}</p>
      <div className="row">
        {user && <a className="btn" href="#/account">{_t('Change your home city')}</a>}
        <a className="btn primary" href="#/">{_t('Go to Home')}</a>
      </div>
    </div>
  )
}

// a page of a feature that an administrator turned off (Admin panel → Features)
function FeatureOff({ path }) {
  return (
    <div className="panel">
      <h1>{_t('{0} is not available right now', [featureLabel(featureOfPath(path))])}</h1>
      <p>{_t('Viborix has turned this part of the app off for now. Please try again later.')}</p>
      <div className="row"><a className="btn primary" href="#/">{_t('Go to Home')}</a></div>
    </div>
  )
}

// website without an account: a locked page says why and links to log in / create an account
function GuestGate({ home }) {
  const off = useFeaturesOff()
  const live = !off.includes('live')
  const open = (key) => GUEST_CASUAL && !off.includes(key)
  return (
    <div className="guest-gate">
      <div className="panel">
        <h1>{!home && <Icon name="lock" size={24} className="h-icon" />}{home ? _t('Welcome to Viborix') : _t('Log in first')}</h1>
        <p>{home ? _t('Live scores, ranked matches, Americano and real tournaments.') : _t('This part of Viborix needs an account.')}{' '}
          {GUEST_CASUAL ? _t('Log in or create a free account to use Ranked, Ranked Team, Tournament, My level and Ratings, and to keep your history. Without an account you can play casual matches and watch live tournaments.')
            : _t('Log in or create a free account to use Match control, Ranked, Ranked Team, Casual, Tournament, My level and Ratings. Without an account you can still watch live tournaments.')}</p>
        <div className="row">
          <a className="btn primary" href="#/account">{_t('Log in')}</a>
          <a className="btn" href="#/account?tab=register">{_t('Create account')}</a>
          {open('casual') && <a className="btn" href="#/padel"><Icon name="repeat" size={18} /> {_t('Casual play')}</a>}
          {open('control') && <a className="btn" href="#/control"><Icon name="ball" size={18} /> {_t('Match control')}</a>}
          {!home && live && <a className="btn" href="#/live"><Icon name="live" size={18} /> {_t('Watch live tournaments')}</a>}
        </div>
      </div>
      {home && live && <Live />}
    </div>
  )
}

export default function App() {
  const { path, query } = useRoute()
  const account = useAccount()
  // casual tournaments of a guest: kept after logging in, otherwise gone a day after they were finished
  useEffect(() => { if (account.ready && (account.user || !readLocal('account'))) tidyGuest(!!account.user) }, [account.ready, account.user?.uid])   // eslint-disable-line react-hooks/exhaustive-deps
  const teamMode = useTeamMode()
  const features = useFeaturesOff()
  const off = featureClosed(path, features, !!account.admin)
  // #/team = overview, #/team/<section> = one section of the team mode on its own screen
  const team = path.match(/^\/team(?:\/([a-z]+))?$/)
  const [skipped] = useShared('welcome.skip', false)
  const skip = skipped && readLocal('welcome.skip')
  // full-screen views (overlay, big screen, TV) and the welcome page return early below and count as pages without ads
  const fullScreen = path === '/overlay' || /^\/padel\/[^/]+\/display$/.test(path) || /^\/tv(\/|$)/.test(path)
  const welcome = path === '/welcome' || (isNative && path === '/' && !(account.user && account.profile) && !skip)
  useBanner(fullScreen || welcome ? '/welcome' : path)
  // a page that fails to draw shows a message (or stays transparent / retries on screens) instead of a blank app
  // overlay turned off: the OBS source stays transparent
  if (path === '/overlay' && off) return null
  if (path === '/overlay') return <ErrorBoundary mode="overlay" resetKey={path}><Overlay query={query} /></ErrorBoundary>
  const m = path.match(/^\/padel\/([^/]+)(\/display)?$/)
  if (m && m[2]) return <ErrorBoundary mode="screen" resetKey={path}><Display id={m[1]} code={query.remote} /><FullscreenButton /></ErrorBoundary>
  if (path === '/tv') return <ErrorBoundary mode="screen" resetKey={path}><Suspense fallback={<div className="dx" />}><TvCode /></Suspense></ErrorBoundary>
  const wall = path.match(/^\/wall\/([a-f0-9]{16,})$/)
  if (wall) return <ErrorBoundary mode="screen" resetKey={path}><Suspense fallback={<div className="dx" />}><Wall key={wall[1]} id={wall[1]} /></Suspense></ErrorBoundary>
  const tv = path.match(/^\/tv\/([A-Z0-9]{6})$/)
  if (tv) return <ErrorBoundary mode="screen" resetKey={path}><Suspense fallback={<div className="dx" />}><Tv key={tv[1]} code={tv[1]} /><FullscreenButton /></Suspense></ErrorBoundary>
  const v = path.match(/^\/view\/([A-Za-z0-9]+)(?:\/(\d+)\/(\d+))?$/)
  const lv = path.match(/^\/live\/([A-Za-z0-9]+)$/)
  const pl = path.match(/^\/players\/([^/]+)$/)
  const su = path.match(/^\/signup\/([A-Za-z0-9]+)$/)
  const og = path.match(/^\/organise\/([A-Za-z0-9]+)\/([a-f0-9]{32})$/)
  const jn = path.match(/^\/join\/([A-Za-z0-9]+)$/)
  const hp = path.match(/^\/help\/([A-Za-z0-9]+)\/([a-f0-9]{32})$/)
  if (path === '/welcome') return <ErrorBoundary resetKey={path}><Welcome /></ErrorBoundary>
  if (isNative && path === '/' && !(account.user && account.profile) && !skip) {
    // a saved login is still being checked: keep the screen empty (the logo screen covers it)
    if (!account.ready && readLocal('account')) return null
    return <><UpdateSplash /><ErrorBoundary resetKey={path}><Welcome /></ErrorBoundary></>
  }
  // website: pages other than live tournaments and log in need an account (a saved login is still being checked first)
  const locked = guestLocked({ native: isNative, user: account.user, path, helping: Object.keys(readLocal('helping', {})) })
  const checking = locked && !account.ready && readLocal('account')
  return (
    <>
      <UpdateSplash />
      <ErrorBoundary mode="overlay" resetKey="feed"><LeagueFeed /></ErrorBoundary>
      <ErrorBoundary mode="overlay" resetKey="ann"><Announcements hidden={!account.user || checking || path === '/admin'} /></ErrorBoundary>
      <ErrorBoundary resetKey={path}><Nav /></ErrorBoundary>
      {account.banned && <div className="hint warn banned">{_t('⛔ This account is banned by Viborix:')} {account.banned}{_t('. Questions: viborix@kakatoa.my.id')}</div>}
      <main className="page" key={path}>
        <ErrorBoundary resetKey={path}>
        <Suspense fallback={<PageState />}>
        {checking ? <PageState /> : locked ? <GuestGate home={path === '/'} /> : off ? <FeatureOff path={path} />
          : path === '/control' ? <Control query={query} />
          : path === '/confirm' ? <Confirm /> : path === '/notifications' ? <Notifications /> : path === '/live' ? <Live />
          : path === '/account' ? <Account key={query.tab} initialTab={query.tab === 'register' ? 'register' : 'login'} /> : v ? <ViewTournament key={path} id={v[1]} r={v[2]} c={v[3]} /> : lv ? <ViewBoard key={lv[1]} id={lv[1]} />
          : jn ? <Join key={jn[1]} id={jn[1]} /> : hp ? <Help key={path} id={hp[1]} token={hp[2]} />
          : su ? <Signup key={su[1]} id={su[1]} /> : path === '/changelog' ? <Changelog /> : path === '/about' ? <About /> : og ? <Organise key={path} id={og[1]} token={og[2]} />
          : path === '/premium' ? <Premium />
          : path === '/me' ? <MyLevel /> : path === '/players' ? <Players /> : pl ? <Player key={pl[1]} id={pl[1]} />
          : path === '/padel' ? <Tournaments /> : path === '/ranked' ? <Ranked /> : team ? (teamMode ? <RankedTeam section={team[1]} /> : <TeamModeClosed />) : path === '/partner' ? <Partner query={query} /> : path === '/admin' ? <Admin query={query} /> : path === '/metrics' ? <Metrics /> : path === '/cup' ? <Cups />
            : m ? (readLocal(`tournament:${m[1]}`)?.kind === 'cup' ? <Cup key={m[1]} id={m[1]} /> : <Tournament key={m[1]} id={m[1]} />)
              : <Home />}
        </Suspense>
        </ErrorBoundary>
      </main>
    </>
  )
}
