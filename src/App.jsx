import { useEffect, useState } from 'react'
import Home from './pages/Home.jsx'
import Changelog from './pages/Changelog.jsx'
import Account from './pages/Account.jsx'
import Confirm, { waitingFor } from './pages/Confirm.jsx'
import Live from './pages/Live.jsx'
import { useShared } from './lib/store.js'
import Control from './pages/Control.jsx'
import Overlay from './pages/Overlay.jsx'
import Tournaments from './pages/Tournaments.jsx'
import Tournament from './pages/Tournament.jsx'
import { ViewBoard, ViewTournament } from './pages/View.jsx'
import { useAccount } from './lib/cloud.js'
import Display from './pages/Display.jsx'
import Players, { Player } from './pages/Players.jsx'
import Organise from './pages/Organise.jsx'
import Ranked from './pages/Ranked.jsx'
import Cups from './pages/Cups.jsx'
import Cup from './pages/Cup.jsx'
import { readLocal } from './lib/store.js'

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

export function Nav() {
  const { path } = useRoute()
  const { user, profile } = useAccount()
  const [matches] = useShared('matches', [])
  const open = user ? waitingFor(matches, user.uid).length : 0
  // a tournament page belongs to the menu of its kind (ranked match, casual, tournament)
  const id = path.match(/^\/padel\/([^/]+)/)?.[1]
  const kind = id ? readLocal(`tournament:${id}`)?.kind || 'casual' : null
  const section = kind === 'ranked' ? '/ranked' : kind === 'cup' ? '/cup' : kind ? '/padel' : null
  const link = (to, label) => <a href={`#${to}`} className={path === to || section === to || (!section && to !== '/' && path.startsWith(to)) ? 'active' : ''}>{label}</a>
  return (
    <header className="nav">
      <a href="#/" className="logo"><img src="./favicon.svg" alt="" /> Viborix</a>
      <nav>{link('/', 'Home')}{link('/control', 'Match control')}{link('/ranked', 'Ranked')}{link('/padel', 'Casual')}{link('/cup', 'Tournament')}{link('/live', 'Live')}{link('/players', 'Ratings')}{open > 0 && <a href="#/confirm" className="todo">Confirm ({open})</a>}{link('/account', profile ? profile.name : user ? 'Account' : 'Log in')}</nav>
    </header>
  )
}

export default function App() {
  const { path, query } = useRoute()
  if (path === '/overlay') return <Overlay query={query} />
  const m = path.match(/^\/padel\/([^/]+)(\/display)?$/)
  if (m && m[2]) return <Display id={m[1]} />
  const v = path.match(/^\/view\/([A-Za-z0-9]+)(?:\/(\d+)\/(\d+))?$/)
  const lv = path.match(/^\/live\/([A-Za-z0-9]+)$/)
  const pl = path.match(/^\/players\/([^/]+)$/)
  const og = path.match(/^\/organise\/([A-Za-z0-9]+)\/([a-f0-9]{32})$/)
  return (
    <>
      <Nav />
      <main className="page" key={path}>
        {path === '/control' ? <Control query={query} />
          : path === '/confirm' ? <Confirm /> : path === '/live' ? <Live />
          : path === '/account' ? <Account /> : v ? <ViewTournament key={path} id={v[1]} r={v[2]} c={v[3]} /> : lv ? <ViewBoard key={lv[1]} id={lv[1]} />
          : path === '/changelog' ? <Changelog /> : og ? <Organise key={path} id={og[1]} token={og[2]} />
          : path === '/players' ? <Players /> : pl ? <Player key={pl[1]} id={pl[1]} />
          : path === '/padel' ? <Tournaments /> : path === '/ranked' ? <Ranked /> : path === '/cup' ? <Cups />
            : m ? (readLocal(`tournament:${m[1]}`)?.kind === 'cup' ? <Cup key={m[1]} id={m[1]} /> : <Tournament key={m[1]} id={m[1]} />)
              : <Home />}
      </main>
    </>
  )
}
