import { useLayoutEffect, useRef } from 'react'
import { matchCourt, matchCourts, teamBoard } from '../lib/team.js'
import DuoBoard from './DuoBoard.jsx'
import { useBrands } from '../lib/brands.js'
import { paletteClass, paletteOf, paletteStyle } from '../lib/palettes.js'
import { _t, locale } from '../lib/i18n.js'

const sign = (x) => (x > 0 ? `+${x}` : String(x))
const initials = (name) => String(name || '?').split(/\s+/).filter(Boolean).map((w) => w[0]).join('').slice(0, 2).toUpperCase()
const firstNames = (pair) => pair.map((p) => String(p).split(/\s+/)[0]).join(' / ')

/** Day and time of a team match: the booked date and time, else when it was created. */
export function teamWhen(t) {
  const d = t.date ? new Date(`${t.date}T00:00`) : new Date(t.createdAt || Date.now())
  const time = t.time || (t.date ? '' : `${String(d.getHours()).padStart(2, '0')}.${String(d.getMinutes()).padStart(2, '0')}`)
  return { date: d.toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' }), time: time.replace(':', '.') }
}

/** Team match (Startomic / Ranked Team) as a scoreboard: totals, MVP, the sets per court and the pair standings.
 *  Live while sets are played; the same look as the results poster. tv: two columns for the big screen. */
/** The brand of a team match (not of the viewer): its palette colours the board, big screen and poster. */
export function useMatchBrand(t) {
  const list = useBrands()
  const id = t?.team?.brand
  return id ? list.find((x) => x.id === id) || null : null
}

export default function TeamBoard({ t, tv = false, logo = false }) {
  const brand = useMatchBrand(t)
  const b = teamBoard(t)
  const names = t.team.names
  const when = teamWhen(t)
  const state = b.finished ? null : b.live ? 'live' : b.played ? 'on' : 'soon'
  const board = (
    <div className="tb-score" role="table" aria-label={_t('Score')}>
      <div className="tb-row tb-head" role="row"><span /><span /><span role="columnheader">{_t('SETS')}</span><span role="columnheader">{_t('GAMES')}</span></div>
      {[0, 1].map((side) => (
        <div key={side} role="row" className={`tb-row ${b.lead === side ? 'lead' : ''}`}>
          <span className="tb-crest" aria-hidden="true">{initials(names[side])}</span>
          <span className="tb-name">{names[side]}{b.lead === side && <em className="tb-tag">{b.finished ? _t('WINNER') : _t('LEADS')}</em>}</span>
          <span className="tb-sets">{b.won[side]}</span>
          <span className="tb-games">{b.games[side]}</span>
        </div>
      ))}
    </div>
  )
  const mvp = b.mvp && (
    <div className="tb-mvp">
      <span className="tb-medal" aria-hidden="true"><svg viewBox="0 0 24 24" width="60%" height="60%"><path fill="currentColor" d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" /></svg></span>
      <div><small>{b.finished ? _t('MATCH MVP') : _t('MVP · SO FAR')}</small><b>{b.mvp.players.join(' & ')}</b>
        <span>{_t('{0} games · difference {1} · won {2} of {3} sets', [b.mvp.pts, sign(b.mvp.gd), b.mvp.w, b.mvp.p])}</span></div>
    </div>
  )
  const sets = (
    <section>
      <h3 className="tb-h">{_t('Results per set')}</h3>
      <div className="tb-setlist" style={{ '--courts': b.courts }}>
        {b.courts > 1 && <div className="tb-set tb-set-head" aria-hidden="true"><span />{Array.from({ length: b.courts }, (_, c) => <span key={c}>{matchCourt(t, c + 1)}</span>)}</div>}
        {b.sets.map((x, i) => (
          <div key={i} className="tb-set">
            <b className="tb-setno">{x.label}</b>
            {x.matches.map((m, k) => {
              const [ga, gb] = m.score || []
              return (
                <div key={k} className={`tb-m ${m.state}`}>
                  <span className={m.state === 'done' && ga > gb ? 'w' : ''}>{firstNames(m.a)}</span>
                  <em>{m.state === 'next' ? (tv && b.courts > 1 ? '–' : _t('not played yet')) : <>{m.state === 'live' && <i className="tb-live">● {_t('LIVE')}</i>}<i className={m.state === 'done' && ga > gb ? 'w' : ''}>{ga}</i>–<i className={m.state === 'done' && gb > ga ? 'w' : ''}>{gb}</i></>}</em>
                  <span className={`r ${m.state === 'done' && gb > ga ? 'w' : ''}`}>{firstNames(m.b)}</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
    </section>
  )
  const pairs = (
    <section>
      <h3 className="tb-h">{b.finished ? _t('Pair standings') : _t('Pair standings (so far)')}</h3>
      <div className="tb-pairs">
        {[0, 1].map((side) => (
          <div key={side} className="tb-card">
            <h4><span className="tb-crest s" aria-hidden="true">{initials(names[side])}</span>{names[side]}</h4>
            <table className="tb-table">
              <thead><tr><th scope="col">#</th><th scope="col" className="pl">{_t('Pair')}</th>
                <th scope="col" title={_t('Sets played')}>P</th><th scope="col" title={_t('Sets won')}>W</th>
                <th scope="col" title={_t('Game difference')}>GD</th><th scope="col" title={_t('Games won')}>Pts</th></tr></thead>
              <tbody>
                {b.sides[side].map((x, i) => (
                  <tr key={x.players.join('|')} className={x.mvp ? 'top' : ''}>
                    <td className="n">{i + 1}</td>
                    <td className="pl">{x.players.map((p) => <span key={p}>{p}</span>)}{x.mvp && <b className="tb-star" aria-label={_t('team MVP')}>★</b>}</td>
                    <td>{x.p}</td><td>{x.w}</td><td>{sign(x.gd)}</td><td className="pts">{x.pts}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
      <p className="tb-legend">{_t('P sets played · W sets won · GD game difference · Pts games won · ★ team MVP (most games, then difference, then sets won)')}{!b.finished && _t(' · a set counts once it is finished')}</p>
    </section>
  )
  return (
    <div className={`tb ${tv ? `tb-tv courts-${Math.min(b.courts, 3)} ${t.team.n === 2 ? 'tb-duo' : ''}` : ''} ${paletteClass(brand)}`} style={paletteStyle(paletteOf(brand))}>
      <div className="tb-top">
        {logo && <img className="tb-logo" src="./logo.png" alt="Viborix" />}
        {state && <div className="tb-state">
          {state === 'live' ? <span className="tb-pill"><i />{_t('LIVE')}</span> : <span className="tb-pill soft">{state === 'on' ? _t('In play') : _t('Not started')}</span>}
          {b.now >= 0 && <small>{b.sets[b.now].decider ? _t('Super tie-break') : _t('Set {0} of {1}', [b.now + 1, b.waves])}</small>}
        </div>}
        <div className="tb-when"><b>{when.date}</b>{when.time && <span>{when.time}</span>}</div>
      </div>
      {t.team.n === 2 ? <DuoBoard b={b} names={names} /> : tv ? (
        <div className="tb-cols"><div className="tb-col">{board}{mvp}{sets}</div><div className="tb-col">{pairs}</div></div>
      ) : <>{board}{mvp}{sets}{pairs}</>}
    </div>
  )
}

/** Narrowest page (CSS px) the two columns still look good on, by courts played at the same time (sets table). */
const MIN_WIDTH = [1240, 1520, 1720]
/**
 * Scales the page so that the whole board fills the TV without scrolling, whatever the window (browser bars, zoom) and the
 * number of pairs: the largest scale whose content still fits. Upright and small screens (phones) scroll as usual.
 */
function useFit(courts, duo) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const el = ref.current
    const fit = () => {
      const w = window.innerWidth
      const h = window.innerHeight
      el.style.cssText = ''
      // a phone, or a screen held upright: no scaling, the page scrolls and gets the .narrow sizes
      el.classList.toggle('narrow', w < 900 || w < h)
      if (w < h || (w < 900 && !duo)) return
      el.classList.remove('narrow')
      const max = Math.min(1.8, w / (MIN_WIDTH[courts - 1] || MIN_WIDTH[2]))
      for (let s = Math.max(max, 0.5); ; s -= 0.04) {
        const last = s - 0.04 < 0.45
        el.style.cssText = `width:${w / s}px;min-height:${h / s}px;transform:scale(${s});transform-origin:0 0;position:absolute;left:0;top:0`
        if (el.scrollHeight <= h / s + 1) return
        if (last) { el.style.cssText = ''; el.classList.toggle('narrow', w < 900); return }      // far too much for this window: normal size, scrolling
      }
    }
    fit()
    window.addEventListener('resize', fit)
    let gone = false
    document.fonts?.ready?.then(() => { if (!gone) fit() })
    return () => { gone = true; window.removeEventListener('resize', fit) }
  })
  return ref
}

/** Big screen / TV of a team match: the board in two columns on a light page. */
export function TeamScreen({ t, back = null, link = '' }) {
  const ref = useFit(Math.max(...t.rounds.map((r) => r.matches.length)), t.team.n === 2)
  const brand = useMatchBrand(t)
  return (
    <div className={`tb-page ${paletteClass(brand)}`} style={paletteStyle(paletteOf(brand))}>
    <div className="tb-screen" ref={ref}>
      {back}
      <TeamBoard t={t} tv logo />
      <footer className="tb-screen-foot"><span><b>{t.name}</b>{t.venue ? ` · ${t.venue}` : ''}{matchCourts(t) && ` · ${matchCourts(t)}`}</span><span>{link ? <>{_t('Follow live:')} <b>{link}</b></> : 'viborix.kakatoa.my.id'}</span></footer>
    </div>
    </div>
  )
}

/** Big screen / TV with the league table of the season, sent by the phone that shows it (see ScreenRemote). */
export function LeagueScreen({ league }) {
  return (
    <div className="tb-screen lg-screen">
      <header className="lg-head"><img className="tb-logo" src="./logo.png" alt="Viborix" />
        <div><h1>{_t('{0} league', [league.brand])}</h1><span>{league.label}</span></div></header>
      {!league.rows.length ? <p className="lg-empty">{_t('No league matches yet this season.')}</p> : (
        <table className="tb-table lg-table" style={{ '--rows': Math.max(league.rows.length, 8) }}>
          <thead><tr><th scope="col">#</th><th scope="col" className="pl">{_t('Team')}</th><th scope="col">{_t('Points')}</th><th scope="col">{_t('Played')}</th>
            <th scope="col">W</th><th scope="col">L</th><th scope="col">{_t('Games')}</th></tr></thead>
          <tbody>{league.rows.map(([name, points, played, won, lost, gf, ga], i) => (
            <tr key={i} className={i === 0 ? 'top' : ''}><td className="n">{i + 1}</td><td className="pl">{name}</td><td className="pts">{points}</td><td>{played}</td><td>{won}</td><td>{lost}</td><td>{gf}-{ga}</td></tr>
          ))}</tbody>
        </table>
      )}
      <footer className="tb-screen-foot"><span>{league.total > league.rows.length ? _t('Top {0} of {1} teams', [league.rows.length, league.total]) : ''}</span><span>viborix.kakatoa.my.id</span></footer>
    </div>
  )
}
