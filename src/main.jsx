import './lib/compat.js'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import ErrorBoundary, { watchUnhandled } from './components/ErrorBoundary.jsx'
import DialogHost from './components/Dialog.jsx'
import { PushHost } from './components/Push.jsx'
import { ToastHost } from './components/ui.jsx'
import { autoSync, startCloud } from './lib/cloud.js'
import { initNative } from './lib/native.js'
import './styles.css'

const started = Date.now()
// the logo stays a moment on screen (index.html already removed it for overlays and big screens)
const hideBoot = () => {
  const boot = document.getElementById('boot')
  if (!boot) return
  setTimeout(() => { boot.classList.add('done'); setTimeout(() => boot.remove(), 500) }, Math.max(0, 1200 - (Date.now() - started)))
}

watchUnhandled()
initNative().finally(() => {
  const cloud = startCloud().catch(() => {})
  autoSync()
  createRoot(document.getElementById('root')).render(<React.StrictMode><ErrorBoundary><App /><DialogHost /><ToastHost /><PushHost /></ErrorBoundary></React.StrictMode>)
  // wait (briefly) for a saved login, so a logged-in player never sees the welcome page flash
  Promise.race([cloud, new Promise((ok) => setTimeout(ok, 2500))]).then(hideBoot)
})
