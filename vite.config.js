import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' so the build also works from a sub-folder (e.g. GitHub Pages /tennisscoreboard/)
export default defineConfig({
  plugins: [react()],
  base: './',
  test: { environment: 'node' },
})
