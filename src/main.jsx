import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import { autoSync, startCloud } from './lib/cloud.js'
import { initNative } from './lib/native.js'
import './styles.css'

initNative().finally(() => {
  startCloud().catch(() => {})
  autoSync()
  createRoot(document.getElementById('root')).render(<React.StrictMode><App /></React.StrictMode>)
})
