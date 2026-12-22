import { useEffect, useState } from 'react'
import { watchScreen, watchTournament } from '../lib/cloud.js'
import { enterFullscreen } from '../lib/fullscreen.js'
import { useKeepAwake } from '../lib/native.js'
import { mergeTournament } from '../lib/padel.js'
import { readLocal, writeLocal } from '../lib/store.js'
import Display from './Display.jsx'
import { LeagueScreen } from '../components/TeamBoard.jsx'
import { _t } from '../lib/i18n.js'

const clean = (s) => s.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)

/** #/tv: the TV asks for the 6-character code shown in the organiser's app. */
export function TvCode() {
  const [code, setCode] = useState('')
  return (
    <div className="dx tv-pair">
      <img src="./logo-light.webp" alt={_t('Viborix')} />
      <form onSubmit={(e) => { e.preventDefault(); if (code.length === 6) { enterFullscreen(); window.location.hash = `/tv/${code}` } }}>
        <label>{_t('Screen code')}<input autoFocus value={code} onChange={(e) => setCode(clean(e.target.value))} placeholder={_t('ABC123')} autoComplete="off" /></label>
        <button className="primary" disabled={code.length !== 6}>{_t('Show')}</button>
      </form>
      <p>{_t('In the Viborix app: open the match, the tournament or the league → 🎮 Remote screen.')}</p>
    </div>
  )
}

/** #/tv/CODE: shows the tournament the organiser's phone connected to this code, in the view the phone chooses. */
export default function Tv({ code }) {
  useKeepAwake()
  const [screen, setScreen] = useState(undefined)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let stop = null
    let gone = false
    watchScreen(code, (s) => !gone && setScreen(s)).then((f) => { if (gone) f(); else stop = f }, () => setScreen(null))
    return () => { gone = true; if (stop) stop() }
  }, [code])
  const tid = screen?.tid
  useEffect(() => {
    if (!tid) return undefined
    let stop = null
    let gone = false
    setReady(!!readLocal(`tournament:${tid}`))
    // online tournaments can be read without an account: keep a local copy for the big screen
    watchTournament(tid, (t) => {
      if (gone || !t) return
      writeLocal(`tournament:${tid}`, mergeTournament(readLocal(`tournament:${tid}`), t))
      setReady(true)
    }).then((f) => { if (gone) f(); else stop = f }, () => {})
    return () => { gone = true; if (stop) stop() }
  }, [tid])
  if (!tid && screen?.view === 'league' && screen.league) return <LeagueScreen league={screen.league} />
  if (tid && ready) return <Display key={tid} id={tid} code={code} />
  return (
    <div className="dx tv-pair">
      <img src="./logo-light.webp" alt={_t('Viborix')} />
      <div className="remote-code">{code}</div>
      <p>{screen === undefined || tid ? _t('Connecting…') : _t('Waiting for the phone: in the Viborix app open the match, the tournament or the league → 🎮 Remote screen.')}</p>
      <a href="#/tv">{_t('Other code')}</a>
    </div>
  )
}