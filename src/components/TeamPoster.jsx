import { useEffect, useRef, useState } from 'react'
import { drawTeamPoster, posterBlob, posterData } from '../lib/teamPoster.js'
import { shareImage, useBackButton } from '../lib/native.js'
import { useBrands } from '../lib/brands.js'
import { paletteOf } from '../lib/palettes.js'
import { teamWhen } from './TeamBoard.jsx'
import { Tabs } from './ui.jsx'
import { _t } from '../lib/i18n.js'

const image = (src) => new Promise((ok) => {
  const img = new Image()
  img.onload = () => ok(img)
  img.onerror = () => ok(null)
  img.src = src
})
let logoPromise = null
const loadLogo = () => (logoPromise ||= image('./logo.png'))

/** Results poster of a finished team match: preview, then share or save (feed 4:5 or story 9:16). */
export default function TeamPoster({ t, onClose }) {
  useBackButton(onClose)
  const ref = useRef(null)
  const [kind, setKind] = useState('feed')
  const [msg, setMsg] = useState('')
  // the brand of the match, not of the viewer (as on the result card)
  const brand = useBrands().find((b) => b.id === t.team.brand)
  const brandSrc = brand?.logo || ''
  const palette = paletteOf(brand)
  useEffect(() => {
    let live = true
    const data = posterData(t, teamWhen(t))
    Promise.all([loadLogo(), brandSrc ? image(brandSrc) : null]).then(([logo, brandLogo]) => { if (live && ref.current) drawTeamPoster(ref.current, data, kind, logo, brandLogo, palette) })
    return () => { live = false }
  }, [t, kind, brandSrc, palette])
  const file = `viborix-${String(t.name || 'match').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${kind}.png`
  const share = async (how) => {
    try {
      const res = await shareImage(await posterBlob(ref.current), file, t.name, how)
      setMsg({ saved: _t('Poster saved: find it in your downloads or gallery.'), shared: '', cancelled: '' }[res])
    } catch (e) { setMsg(e.message) }
  }
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{_t('Results poster')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        <div className="tb-size"><Tabs label={_t('Poster size')} value={kind} onChange={setKind} items={[['feed', _t('Feed 4:5')], ['story', _t('Story 9:16')]]} /></div>
        <canvas ref={ref} className="card-canvas" role="img" aria-label={_t('Results poster: {0}', [t.name])} />
        <div className="row">
          <button className="primary" onClick={() => share('save')}>{_t('⬇ Download poster')}</button>
          <button onClick={() => share('share')}>{_t('↗ Share')}</button>
        </div>
        {msg && <div className="hint">{msg}</div>}
      </div>
    </div>
  )
}
