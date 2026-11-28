import { useEffect } from 'react'
import ScoreBug from '../components/ScoreBug.jsx'
import { useShared } from '../lib/store.js'

// Transparent page for OBS: #/overlay?board=main[&theme=clay][&scale=1.5]
export default function Overlay({ query }) {
  const [state] = useShared(`board:${query.board || 'main'}`, null)
  useEffect(() => {
    document.body.classList.add('transparent')
    return () => document.body.classList.remove('transparent')
  }, [])
  if (!state?.match) return null
  return (
    <div className="overlay" style={{ transform: `scale(${Number(query.scale) || 1})` }}>
      <ScoreBug match={state.match} theme={query.theme || state.theme} title={state.title} />
    </div>
  )
}
