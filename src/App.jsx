import { useEffect, useState } from 'react'
import Home from './pages/Home.jsx'
import Control from './pages/Control.jsx'
import Overlay from './pages/Overlay.jsx'
import Tournaments from './pages/Tournaments.jsx'
import Tournament from './pages/Tournament.jsx'
import Display from './pages/Display.jsx'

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
  const link = (to, label) => <a href={`#${to}`} className={path === to || (to !== '/' && path.startsWith(to)) ? 'active' : ''}>{label}</a>
  return (
    <header className="nav">
      <a href="#/" className="logo"><img src="./favicon.svg" alt="" /> Scoreboard</a>
      <nav>{link('/', 'Home')}{link('/control', 'Match control')}{link('/padel', 'Padel tournaments')}</nav>
    </header>
  )
}

export default function App() {
  const { path, query } = useRoute()
  if (path === '/overlay') return <Overlay query={query} />
  const m = path.match(/^\/padel\/([^/]+)(\/display)?$/)
  if (m && m[2]) return <Display id={m[1]} />
  return (
    <>
      <Nav />
      <main className="page">
        {path === '/control' ? <Control query={query} />
          : path === '/padel' ? <Tournaments />
            : m ? <Tournament id={m[1]} />
              : <Home />}
      </main>
    </>
  )
}
