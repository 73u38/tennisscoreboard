import { useEffect } from 'react'
import ScoreBug from '../components/ScoreBug.jsx'
import { useShared } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

// Transparent page for OBS: #/overlay?board=main[&theme=clay][&scale=1.5]
export default function Overlay({ query }) {
  const board = query.board || 'main'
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
        <b>{_t('No match yet')}</b>
        <p className="muted">{_t('This overlay shows the score once a match is started in')}{' '}
          <a href={`#/control?board=${encodeURIComponent(board)}`}>{_t('Match control')}</a> {_t('in this browser. For OBS, add Match control as a Custom Browser Dock in the same OBS, so both share the score.')}</p>
      </div>
    )
  }
  return (
    <div className="overlay" style={{ transform: `scale(${Number(query.scale) || 1})` }}>
      <ScoreBug match={state.match} theme={query.theme || state.theme} title={state.title} />
    </div>
  )
}
