import { useEffect, useState } from 'react'
import ScoreBug from '../components/ScoreBug.jsx'
import { watchBoard, watchWall } from '../lib/cloud.js'
import { useKeepAwake } from '../lib/native.js'

function useLive(watch, id) {
  const [v, setV] = useState(undefined)
  useEffect(() => {
    let stop = null
    let gone = false
    watch(id, (x) => !gone && setV(x)).then((f) => { if (gone) f(); else stop = f }, () => !gone && setV(null))
    return () => { gone = true; if (stop) stop() }
  }, [watch, id])
  return v
}

function Tile({ id, n }) {
  const b = useLive(watchBoard, id)
  return (
    <div className="dx-court wall-tile">
      <div className="dx-court-head"><span>{b?.title || `Court ${n}`}</span></div>
      {b?.match ? <ScoreBug match={b.match} theme={b.theme} /> : <div className="muted">{b === undefined ? 'Connecting…' : 'No match yet'}</div>}
    </div>
  )
}

/** #/wall/ID: score wall of a Club venue, several courts on one TV (no account needed to watch). */
export default function Wall({ id }) {
  useKeepAwake()
  const w = useLive(watchWall, id)
  if (!w) return <div className="dx"><div className="dx-empty">{w === undefined ? 'Connecting…' : 'This score wall is not available'}</div></div>
  const n = w.boards.length
  return (
    <div className="dx wall">
      <header className="dx-top">
        <img className="dx-logo" src="./icon-light-192.png" alt="" />
        <div className="dx-title"><h1>{w.title}</h1></div>
      </header>
      <main className="wall-grid" style={{ '--cols': n <= 1 ? 1 : n <= 4 ? 2 : 3 }}>
        {w.boards.map((b, i) => <Tile key={b} id={b} n={i + 1} />)}
      </main>
      {w.sponsor && <footer className="dx-foot"><span className="dx-sponsor">Supported by <img src={w.sponsor} alt="Sponsor" /></span><span>Viborix</span></footer>}
    </div>
  )
}
