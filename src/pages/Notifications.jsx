// Notifications (2.38.0): one list of what needs this player now (lib/notifications.js), the bell in the menu bar and
// the "Needs you" block on Home. Built from synced data only; an item disappears once it is done.
import { useEffect, useState } from 'react'
import { useAccount } from '../lib/cloud.js'
import { readLocal, useShared } from '../lib/store.js'
import { notifications } from '../lib/notifications.js'
import { useTeamMode } from '../lib/venues.js'
import { waitingFor } from './Confirm.jsx'
import { PushPanel } from '../components/Push.jsx'
import Icon from '../components/Icon.jsx'
import { PageHeader, PageState } from '../components/ui.jsx'
import { _t } from '../lib/i18n.js'

/** The current notifications of the logged-in player (re-checked every minute for the time left). */
export function useNotifications() {
  const { user } = useAccount()
  const [teams] = useShared('teams', [])
  const [challenges] = useShared('challenges', [])
  const [matches] = useShared('matches', [])
  const [joins] = useShared('cloud.joins', [])
  const [entries] = useShared('cloud.entries', [])
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(t) }, [])
  const uid = user?.uid
  // no team invitations or challenges where Ranked Team is hidden (home city without an exclusive partner venue)
  const teamMode = useTeamMode()
  // only tournaments that are still on this device (a deleted one needs no answer)
  const asking = joins.map((j) => ({ ...j, title: readLocal(`tournament:${j.tournament}`)?.name })).filter((j) => j.title)
  return notifications({ uid, joins: asking, entries, teams: teamMode ? teams : [], challenges: teamMode ? challenges : [], confirm: uid ? waitingFor(matches, uid).length : 0, now })
}

export const LEVEL = { late: _t('Time is up'), soon: _t('Urgent'), today: _t('Today') }

export function NoticeList({ items }) {
  return (
    <ul className="notices">
      {items.map((n) => (
        <li key={n.id}>
          <a className={`notice level-${n.level}`} href={n.href}>
            <span className="notice-icon"><Icon name={n.icon} size={22} /></span>
            <span className="notice-body">
              <b>{n.title}</b>
              <span>{n.text}</span>
            </span>
            {LEVEL[n.level] && <span className="notice-level">{LEVEL[n.level]}</span>}
            <Icon name="chevron" size={18} className="notice-go" />
          </a>
        </li>
      ))}
    </ul>
  )
}

/** Home: the first few things that need the player, with a link to all of them. */
export function NeedsYou() {
  const items = useNotifications()
  if (!items.length) return null
  return (
    <section className="panel needs-you" aria-labelledby="needs-you-title">
      <div className="needs-you-head">
        <h2 id="needs-you-title"><Icon name="bell" /> {_t('Needs you (')}{items.length})</h2>
        {items.length > 3 && <a href="#/notifications">{_t('See all')}</a>}
      </div>
      <NoticeList items={items.slice(0, 3)} />
    </section>
  )
}

export default function Notifications() {
  const { user } = useAccount()
  const items = useNotifications()
  if (!user) return <PageState kind="empty" title={_t('Log in to see your notifications')} action={<a className="btn primary" href="#/account">{_t('Log in')}</a>} />
  return (
    <div className="notifications-page">
      <PageHeader title={_t('Notifications')} />
      {items.length ? <NoticeList items={items} />
        : <PageState kind="empty" title={_t('Nothing needs you right now')}>{_t('Results to confirm, team invitations, challenges and lineups to lock show up here.')}</PageState>}
      <PushPanel />
      <p className="muted">{_t('The list updates every few minutes while Viborix is open. Done items disappear by themselves.')}</p>
    </div>
  )
}
