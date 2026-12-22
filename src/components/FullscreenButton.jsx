import { useEffect, useRef, useState } from 'react'
import { canFullscreen, enterFullscreen, isFullscreen, onFullscreen } from '../lib/fullscreen.js'
import { isNative } from '../lib/native.js'
import Icon from './Icon.jsx'
import { _t } from '../lib/i18n.js'

const SHOW_MS = 10000

/** Big screen: a button that hides the browser's bars. It goes away by itself so it never covers the scores, and comes
 *  back when the pointer moves or a key of the TV remote is pressed; it has the focus, so OK on the remote is enough. */
export default function FullscreenButton() {
  const [full, setFull] = useState(isFullscreen)
  const [awake, setAwake] = useState(true)
  const ref = useRef(null)
  useEffect(() => onFullscreen(() => setFull(isFullscreen())), [])
  useEffect(() => {
    let timer
    const wake = () => { setAwake(true); clearTimeout(timer); timer = setTimeout(() => setAwake(false), SHOW_MS) }
    const events = ['mousemove', 'touchstart', 'keydown']
    wake()
    events.forEach((e) => window.addEventListener(e, wake))
    return () => { clearTimeout(timer); events.forEach((e) => window.removeEventListener(e, wake)) }
  }, [])
  const shown = awake && !full && !isNative && canFullscreen()
  useEffect(() => { if (shown && document.activeElement === document.body) ref.current?.focus({ preventScroll: true }) }, [shown])
  if (!shown) return null
  return <button ref={ref} type="button" className="fs-button" onClick={enterFullscreen}><Icon name="monitor" size={24} />{_t('Full screen')}</button>
}
