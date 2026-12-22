import { defineConfig } from 'vite'
import { existsSync } from 'node:fs'
import react from '@vitejs/plugin-react'
import legalPages from './scripts/legal-pages.js'
import versionFile from './scripts/version-file.js'

// base './' so the build works from any folder (Firebase Hosting, the Android / iOS app, a sub-folder)
export default defineConfig({
  plugins: [react(), legalPages(), versionFile()],
  base: './',
  // push notifications need the Firebase file of the Android app; without it the app never asks for them (docs/PUSH.md)
  define: { __PUSH__: JSON.stringify(existsSync(new URL('./android/app/google-services.json', import.meta.url))) },
  test: { environment: 'node', include: ['tests/*.test.js'] },
})
