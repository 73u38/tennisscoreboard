import { defineConfig } from 'vitest/config'

// Backup/restore tests against the Firestore + Auth emulators (npm run test:backup). Never touches online projects.
export default defineConfig({ test: { include: ['tests/emulator/*.test.js'], environment: 'node', testTimeout: 120000, hookTimeout: 120000, fileParallelism: false } })
