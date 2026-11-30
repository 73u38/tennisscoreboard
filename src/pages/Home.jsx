import { VERSION } from '../lib/changelog.js'
import { isNative } from '../lib/native.js'
import { readLocal } from '../lib/store.js'

export default function Home() {
  return (
    <div className="home">
      <section className="hero">
        <h1>Viborix</h1>
        <p className="tagline">Tennis & padel scoreboard and tournaments</p>
        <p>Keep score from a phone or laptop, show a live score bug in OBS, and run social padel tournaments
          (Americano & Mexicano) with automatic rotation and a live leaderboard. No account, no server — everything runs
          in the browser.</p>
      </section>
      <div className="tiles">
        <a className="tile" href="#/control">
          <h2>🎾 Match control</h2>
          <p>Tennis or padel rules: advantage or golden point, tiebreak at 6-6, super tiebreak or advantage final set,
            undo, server indicator.</p>
        </a>
        {!isNative && <a className="tile" href="#/overlay?board=main" target="_blank" rel="noreferrer">
          <h2>📺 Overlay</h2>
          <p>Transparent score bug for OBS / streaming with 5 themes. Updates instantly from the control panel.</p>
        </a>}
        <a className="tile" href="#/padel">
          <h2>🏆 Padel tournaments</h2>
          <p>Americano (rotating partners) and Mexicano (pairings by ranking) for any number of players and courts,
            fair sit-outs, big-screen leaderboard.</p>
        </a>
        <a className="tile" href="#/live">
          <h2>📡 Live tournaments</h2>
          <p>Watch online tournaments, live scores and standings — no account needed.</p>
        </a>
        <a className="tile" href="#/players">
          <h2>📈 Players & ratings</h2>
          <p>Skill rating from 0.5 to 7.0 with calibration, rating chart and match history for every player.</p>
        </a>
      </div>
      <footer className="credit">© 2026 Kakatoa Network · Viborix {VERSION} · <a href="#/changelog">Change log</a>
        {readLocal('seenVersion') !== VERSION && <a href="#/changelog" className="tag whats-new">What’s new</a>}</footer>
    </div>
  )
}
