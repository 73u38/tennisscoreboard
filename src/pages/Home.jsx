import { useBrand } from '../lib/brands.js'
import { useTeamMode } from '../lib/venues.js'
import { MODE_NAME as DEFAULT_MODE } from '../lib/brand.js'
import { VERSION } from '../lib/changelog.js'
import { isNative } from '../lib/native.js'
import { readLocal } from '../lib/store.js'
import { PushPanel } from '../components/Push.jsx'
import Icon from '../components/Icon.jsx'
import { NeedsYou } from './Notifications.jsx'
import { _t } from '../lib/i18n.js'
import { useAccount } from '../lib/cloud.js'
import { useFeaturesOff, useNewDesign } from '../lib/useFeatures.js'
import HomeNew from './HomeNew.jsx'

// tile title with its icon in a soft badge (UI/UX Pro Max: SVG icons, not emoji)
const T = ({ icon, children }) => <h2><span className="tile-icon">{icon}</span>{children}</h2>

export default function Home() {
  return useNewDesign() ? <HomeNew /> : <HomeClassic />
}

function HomeClassic() {
  const brand = useBrand()
  const MODE_NAME = brand ? brand.name : DEFAULT_MODE
  const teamMode = useTeamMode()
  // features turned off in Admin panel → Features have no tile (administrators still see them)
  const { admin } = useAccount()
  const offList = useFeaturesOff()
  const on = (key) => !!admin || !offList.includes(key)
  return (
    <div className="home">
      <section className="hero">
        <img className="hero-logo" src="./logo.webp" alt={_t('Viborix — padel app')} />
        <p className="tagline">{_t('Tennis & padel scoreboard and tournaments')}</p>
      </section>
      <PushPanel home />
      <NeedsYou />
      <div className="tiles">
        {on('control') && <a className="tile" href="#/control">
          <T icon={<Icon name="ball" size={22} />}>{_t('Match control')}</T>
          <p>{_t('Tennis or padel rules: advantage or golden point, tiebreak at 6-6, super tiebreak or advantage final set, undo, server indicator.')}</p>
        </a>}
        {!isNative && on('overlay') && <a className="tile" href="#/overlay?board=main" target="_blank" rel="noreferrer">
          <T icon={<Icon name="monitor" size={22} />}>{_t('Overlay')}</T>
          <p>{_t('Transparent score bug for OBS / streaming with 5 themes. Updates instantly from the control panel.')}</p>
        </a>}
        {on('ranked') && <a className="tile mode ranked" href="#/ranked">
          <T icon={<Icon name="swords" size={22} />}>{_t('Ranked play')}</T>
          <p>{_t('Four players, official FIP rules (best of 3, tiebreak 6-6, Star Point). The result moves your level — like the competitive matches you know from the big padel apps.')}</p>
        </a>}
        {teamMode && on('team') && <a className="tile mode ranked" href="#/team">
          <T icon={brand?.logo ? <img className="tile-logo" src={brand.logo} alt="" /> : <Icon name="shield" size={22} />}>{MODE_NAME}</T>
          <p>{_t('Team matches in four formats: Duo, Trio, Quatro and Sextet (2, 3, 4 or 6 a side). Pairs play one FIP set each, the team with the most games wins; Duo is best of 3. One team for every format: the captain picks the players per match, and every set moves your own level.')}</p>
        </a>}
        {on('casual') && <a className="tile mode casual" href="#/padel">
          <T icon={<Icon name="repeat" size={22} />}>{_t('Casual play')}</T>
          <p>{_t('Americano (rotating partners) and Mexicano (pairings by ranking) for any number of players and courts, fair sit-outs, big-screen leaderboard.')}</p>
        </a>}
        {on('cup') && <a className="tile mode cup" href="#/cup">
          <T icon={<Icon name="trophy" size={22} />}>{_t('Tournament')}</T>
          <p>{_t('Group stage and knockout bracket (round of 32 / 16, quarter-finals, semi-finals, final) with schedule, venue and match times — bracket on the big screen.')}</p>
        </a>}
        {on('live') && <a className="tile" href="#/live">
          <T icon={<Icon name="live" size={22} />}>{_t('Live tournaments')}</T>
          <p>{_t('Watch online tournaments, live scores and standings — no account needed.')}</p>
        </a>}
        {on('ratings') && <a className="tile" href="#/players">
          <T icon={<Icon name="chart" size={22} />}>{_t('Players & ratings')}</T>
          <p>{_t('Skill rating from 0.5 to 7.0 with calibration, rating chart and match history for every player.')}</p>
        </a>}
      </div>
      <footer className="credit">{_t('© 2026 Kakatoa Network · Viborix')} {VERSION} · <a href="#/about">{_t('About')}</a> · <a href="#/changelog">{_t('Change log')}</a>
        {readLocal('seenVersion') !== VERSION && <a href="#/changelog" className="tag whats-new">{_t('What’s new')}</a>}</footer>
    </div>
  )
}
