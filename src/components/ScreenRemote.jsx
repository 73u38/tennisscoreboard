import { useEffect, useMemo, useState } from 'react'
import { SITE, saveScreen, useAccount, watchScreen } from '../lib/cloud.js'
import { shareText, tap, useBackButton } from '../lib/native.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'
import { useBrands } from '../lib/brands.js'
import { leagueScreen } from '../lib/league.js'
import { _t } from '../lib/i18n.js'

const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => LETTERS[x % LETTERS.length]).join('')
export const tvLink = (code) => `${SITE}#/tv/${code}`

const isLeague = (t) => t.kind === 'league'
const leagueBrand = (t) => (isLeague(t) ? t.brand : t.team?.brand) || ''

/** This season's league table of a city brand, or null. */
function useLeagueTable(id) {
  const brand = useBrands().find((b) => b.id === id)
  const [history] = useShared('matches', [])
  const [teams] = useShared('teams', [])
  return useMemo(() => (brand?.league ? leagueScreen(history, brand, (x) => teams.find((t) => t.id === x)?.name || _t('Team')) : null), [brand, history, teams])
}

const FEED_HOURS = 12
/** Keeps a league table on a TV up to date while the app is open on the phone that put it there. */
export function LeagueFeed() {
  const [feed] = useShared('screen.league', null)
  const fresh = feed && Date.now() - feed.at < FEED_HOURS * 3600000
  return fresh ? <Feed key={feed.code} feed={feed} /> : null
}
function Feed({ feed }) {
  const me = useAccount()
  const league = useLeagueTable(feed.brand)
  const text = league && JSON.stringify(league)
  useEffect(() => {
    const cur = readLocal(`screen:${feed.id}`, null)
    if (!me.user || !text || cur?.view !== 'league' || JSON.stringify(cur.league) === text) return
    const value = { ...cur, league: JSON.parse(text), at: Date.now() }
    writeLocal(`screen:${feed.id}`, value)
    saveScreen(feed.code, value).catch(() => {})
  }, [text, me.user, feed])
  return null
}

/** What the big screen can show, per kind of tournament. */
export function screenViews(t) {
  if (isLeague(t)) return [['league', '🏆', _t('League table')]]
  if (t.kind === 'team') return [['auto', '🎾', _t('Scoreboard')], ...(leagueBrand(t) ? [['league', '🏆', _t('League table')]] : [])]
  return t.kind === 'cup'
    ? [['auto', '🔄', _t('Automatic')], ['courts', '🎾', _t('Courts & live score')], ['groups', '📋', _t('Group tables')], ['bracket', '🌳', _t('Bracket')], ['schedule', '🕒', _t('Schedule')], ['podium', '🏆', _t('Podium')]]
    : [['auto', '🔄', _t('Automatic')], ['courts', '🎾', _t('Courts & live score')], ['standings', '📊', _t('Standings')], ['podium', '🏆', _t('Podium')]]
}

/**
 * The view the big screen shows: chosen on this device (a second window) or from a phone through the screen code.
 * The latest choice wins.
 */
export function useScreen(id, code) {
  const [local] = useShared(`screen:${id}`, null)
  const [remote, setRemote] = useState(null)
  useEffect(() => {
    if (!code) return undefined
    let stop = null
    let gone = false
    watchScreen(code, (s) => !gone && setRemote(s && s.tid === id ? s : null)).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [id, code])
  const pick = [local, remote].filter(Boolean).sort((a, b) => (b.at || 0) - (a.at || 0))[0]
  return pick || { view: 'auto' }
}

/** Organiser's remote control for the TV: code + link for the TV, and buttons for what to show. */
export default function ScreenRemote({ t, onClose }) {
  useBackButton(onClose)
  const me = useAccount()
  const online = !!(t.owner && me.user)
  const [code] = useState(() => {
    const saved = readLocal(`screen.code:${t.id}`)
    if (saved) return saved
    const c = newCode()
    writeLocal(`screen.code:${t.id}`, c)
    return c
  })
  const [cur] = useShared(`screen:${t.id}`, null)
  const league = useLeagueTable(leagueBrand(t))
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  // the league table travels with the code; a league has no tournament for the TV to follow
  const payload = (view) => ({ tid: isLeague(t) ? '' : t.id, view, at: Date.now(), ...(view === 'league' && league ? { league } : {}) })
  const show = async (view) => {
    tap()
    const value = payload(view)
    writeLocal(`screen:${t.id}`, value)
    if (view === 'league') writeLocal('screen.league', { id: t.id, code, brand: leagueBrand(t), at: Date.now() })
    setErr('')
    if (!online) return
    try { await saveScreen(code, value) } catch (e) { setErr(e.message) }
  }
  // connect the code to this tournament; the TV starts in the view chosen last
  useEffect(() => {
    if (online) show(isLeague(t) ? 'league' : cur?.view || 'auto')
  }, [online])
  const share = async () => {
    const r = await shareText(`${t.name} — big screen`, tvLink(code))
    if (r === 'copied') { setMsg(_t('Link copied')); setTimeout(() => setMsg(''), 1800) }
  }
  const view = cur?.view || (isLeague(t) ? 'league' : 'auto')
  return (
    <div className="ovl" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal remote" role="dialog" aria-label={_t('Remote big screen')}>
        <div className="modal-head"><h2>{_t('📺 Remote big screen')}</h2><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        {online ? (
          <div className="remote-pair">
            <div className="muted">{_t('On the TV open')}</div>
            <b className="remote-url">{SITE.replace(/^https?:\/\//, '')}{_t('#/tv')}</b>
            <div className="muted">{_t('and enter the code')}</div>
            <div className="remote-code">{code}</div>
            <div className="row"><button onClick={share}>{msg || _t('🔗 Share TV link')}</button>
              <a className="btn" href={`#/tv/${code}`} target="_blank" rel="noreferrer">{_t('Open here')}</a></div>
          </div>
        ) : (
          <p className="hint">{me.user ? _t('This tournament is not online.') : _t('Log in to control a TV from this phone.')} {_t('The buttons below only change a big screen opened on this device (for example a second window on the laptop connected to the TV).')}</p>
        )}
        <div className="remote-views">
          {screenViews(t).map(([v, icon, label]) => (
            <button key={v} className={v === view ? 'on' : ''} onClick={() => show(v)}><span>{icon}</span>{label}</button>
          ))}
        </div>
        {err && <div className="error">{err}</div>}
        <p className="muted">{leagueBrand(t) ? _t('The TV follows within a second. The league table stays up to date while Viborix is open on this phone.')
          : _t('The TV follows within a second. Automatic switches between courts, tables and bracket by itself.')}</p>
      </div>
    </div>
  )
}