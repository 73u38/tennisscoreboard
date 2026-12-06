import { useEffect, useState } from 'react'
import ScoreBug from '../components/ScoreBug.jsx'
import { applyRemoteParam, useShared } from '../lib/store.js'

// Transparent page for OBS: #/overlay?board=main[&theme=clay][&scale=1.5][&remote=https://…firebaseio.com]
export default function Overlay({ query }) {
  const board = query.board || 'main'
  // before useShared connects: an OBS Browser Source has no settings page, so the remote database can come in the link
  // (only a Firebase Realtime Database, only for this tab and only for the scoreboard)
  useState(() => applyRemoteParam(query.remote))
  const [state] = useShared(`board:${board}`, null)
  const inObs = typeof window !== 'undefined' && !!window.obsstudio
  useEffect(() => {
    document.body.classList.add('transparent')
    return () => document.body.classList.remove('transparent')
  }, [])
  if (state?.match && state.hidden) return null   // hidden from Match control
  if (!state?.match) {
    // OBS keeps the source transparent; in a normal browser say why the page is empty
    if (inObs) return null
    return (
      <div className="panel overlay-hint">
        <b>No match yet</b>
        <p className="muted">This overlay shows the score once a match is started in{' '}
          <a href={`#/control?board=${encodeURIComponent(board)}`}>Match control</a> in this browser. For OBS, use the
          overlay link from Match control: with a remote database set, the link carries it, so the score shows on any device.</p>
      </div>
    )
  }
  return (
    <div className="overlay" style={{ transform: `scale(${Number(query.scale) || 1})` }}>
      <ScoreBug match={state.match} theme={query.theme || state.theme} title={state.title} />
    </div>
  )
}
