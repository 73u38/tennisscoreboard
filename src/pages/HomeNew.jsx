// Home in the new design (trial "design", Admin panel → Features): first the next team match or the own level, then one
// button to keep score, what waits for this player and the ways to play. Without the trial: HomeClassic in Home.jsx.
import { useBrand } from '../lib/brands.js'
import { useTeamMode } from '../lib/venues.js'
import { MODE_NAME as DEFAULT_MODE } from '../lib/brand.js'
import { VERSION } from '../lib/changelog.js'
import { readLocal, useShared } from '../lib/store.js'
import { isNative } from '../lib/native.js'
import { useAccount } from '../lib/cloud.js'
import { useFeaturesOff } from '../lib/useFeatures.js'
import { startsAt } from '../lib/challenge.js'
import { homeMatch } from '../lib/home.js'
import { cachedRatings } from '../lib/rating.js'
import { PushPanel } from '../components/Push.jsx'
import Icon from '../components/Icon.jsx'
import { LEVEL, useNotifications } from './Notifications.jsx'
import { _t, locale } from '../lib/i18n.js'

const signed = (v) => (v > 0 ? `+${v.toFixed(2)}` : v.toFixed(2))

function NextMatch({ c, lock }) {
  const d = new Date(startsAt(c))
  return (
    <section className="hn-top" aria-label={_t('Next match')}>
      <div className="hn-when"><b>{d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit' })}</b>
        <span>{d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' })}</span></div>
      <h1>{c.names[0]}<i>{_t('against')}</i>{c.names[1]}</h1>
      <p>{c.venue}</p>
      <a className="btn hn-go" href="#/team/challenges">{lock ? _t('Lock lineup') : _t('View match')}</a>
      {lock && <p className="hn-warn">{_t('Not locked at the start counts as a loss.')}</p>}
    </section>
  )
}

function OwnLevel({ r }) {
  const last = r.results[r.results.length - 1]
  return (
    <a className="hn-top hn-level" href="#/me">
      <span>{_t('Your level')}</span><b>{r.calibrating ? '~' : ''}{r.rating.toFixed(2)}</b>
      <small>{r.calibrating ? _t('Still calibrating') : last?.change != null ? _t('{0} in your last match', [signed(last.change)]) : _t('No ranked matches yet.')}</small>
    </a>
  )
}

const Row = ({ href, icon, title, note, tag, level }) => (
  <li><a href={href} target={href.startsWith('#/overlay') ? '_blank' : undefined} rel="noreferrer">
    <Icon name={icon} size={22} /><span><b>{title}</b>{note && <small>{note}</small>}</span>
    {tag && <em className={`level-${level}`}>{tag}</em>}<Icon name="chevron" size={18} className="go" /></a></li>
)

export default function HomeNew() {
  const brand = useBrand()
  const teamMode = useTeamMode()
  const { admin, user } = useAccount()
  const offList = useFeaturesOff()
  const on = (key) => !!admin || !offList.includes(key)
  const [teams] = useShared('teams', [])
  const [challenges] = useShared('challenges', [])
  const [players] = useShared('players', [])
  const [matches] = useShared('matches', [])
  const items = useNotifications()
  const { next, lock, rest } = homeMatch({ uid: user?.uid, teams, challenges: teamMode && on('team') ? challenges : [], items })
  const r = user && on('level') ? cachedRatings(players, matches)[user.uid] : null
  const play = [
    on('ranked') && ['#/ranked', 'swords', _t('Ranked play'), _t('4 players, the result moves your level')],
    teamMode && on('team') && ['#/team', 'shield', brand ? brand.name : DEFAULT_MODE, _t('Team against team')],
    on('casual') && ['#/padel', 'repeat', _t('Casual play'), _t('Americano and Mexicano')],
    on('cup') && ['#/cup', 'trophy', _t('Tournament'), _t('Groups, bracket and schedule')],
  ].filter(Boolean)
  const watch = [
    on('live') && ['#/live', 'live', _t('Live tournaments'), _t('Follow scores as they happen')],
    on('ratings') && ['#/players', 'chart', _t('Players & ratings'), _t('Find players and compare levels')],
    !isNative && on('overlay') && ['#/overlay?board=main', 'monitor', _t('Overlay'), _t('Score on your stream (OBS)')],
  ].filter(Boolean)
  const list = (rows) => <ul className="rows">{rows.map(([href, icon, title, note]) => <Row key={href} href={href} icon={icon} title={title} note={note} />)}</ul>
  return (
    <div className="home-new">
      {next ? <NextMatch c={next} lock={lock} /> : r ? <OwnLevel r={r} /> : null}
      {on('control') && <a className="btn primary hn-score" href="#/control"><Icon name="ball" size={22} /> {_t('Keep score')}</a>}
      <PushPanel home />
      {rest.length > 0 && (
        <section>
          <div className="sec-head"><h2>{_t('Waiting for you')}</h2>{rest.length > 3 && <a href="#/notifications">{_t('See all')}</a>}</div>
          <ul className="rows">{rest.slice(0, 3).map((n) => <Row key={n.id} href={n.href} icon={n.icon} title={n.title} tag={LEVEL[n.level]} level={n.level} />)}</ul>
        </section>
      )}
      {play.length > 0 && <section><div className="sec-head"><h2>{_t('Play')}</h2></div>{list(play)}</section>}
      {watch.length > 0 && <section><div className="sec-head"><h2>{_t('Watch and compare')}</h2></div>{list(watch)}</section>}
      <footer className="credit">{_t('© 2026 Kakatoa Network · Viborix')} {VERSION} · <a href="#/about">{_t('About')}</a> · <a href="#/changelog">{_t('Change log')}</a>
        {readLocal('seenVersion') !== VERSION && <a href="#/changelog" className="tag whats-new">{_t('What’s new')}</a>}</footer>
    </div>
  )
}
