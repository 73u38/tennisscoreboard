import { useBrand } from '../lib/brands.js'
import { MODE_NAME as DEFAULT_MODE } from '../lib/brand.js'
import { VERSION } from '../lib/changelog.js'
import { isNative } from '../lib/native.js'
import { readLocal } from '../lib/store.js'

export default function Home() {
  const brand = useBrand()
  const MODE_NAME = brand ? brand.name : DEFAULT_MODE
  return (
    <div className="home">
      <section className="hero">
        <img className="hero-logo" src="./logo.webp" alt="Viborix — padel app" />
        <p className="tagline">Tennis & padel scoreboard and tournaments</p>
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
        <a className="tile mode ranked" href="#/ranked">
          <h2>⚔️ Ranked play</h2>
          <p>Four players, official FIP rules (best of 3, tiebreak 6-6, Star Point). The result moves your level — like
            the competitive matches you know from the big padel apps.</p>
        </a>
        <a className="tile mode ranked" href="#/team">
          <h2>{brand?.logo ? <img className="tile-logo" src={brand.logo} alt="" /> : '🛡️'} {MODE_NAME}</h2>
          <p>Team matches in four formats: Duo, Trio, Quatro and Sextet (2, 3, 4 or 6 a side). Pairs play one FIP set each,
            the team with the most games wins. A team rating per format plus your own level.</p>
        </a>
        <a className="tile mode casual" href="#/padel">
          <h2>🎉 Casual play</h2>
          <p>Americano (rotating partners) and Mexicano (pairings by ranking) for any number of players and courts,
            fair sit-outs, big-screen leaderboard.</p>
        </a>
        <a className="tile mode cup" href="#/cup">
          <h2>🏆 Tournament</h2>
          <p>Group stage and knockout bracket (round of 32 / 16, quarter-finals, semi-finals, final) with schedule,
            venue and match times — bracket on the big screen.</p>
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
      <footer className="credit">© 2026 Kakatoa Network · Viborix {VERSION} · <a href="#/about">About</a> · <a href="#/changelog">Change log</a>
        {readLocal('seenVersion') !== VERSION && <a href="#/changelog" className="tag whats-new">What’s new</a>}</footer>
    </div>
  )
}
