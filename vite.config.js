import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import legalPages from './scripts/legal-pages.js'

// base './' so the build works from any folder (Firebase Hosting, the Android / iOS app, a sub-folder)
export default defineConfig({
  plugins: [react(), legalPages()],
  base: './',
  test: { environment: 'node', include: ['tests/*.test.js'] },
})
