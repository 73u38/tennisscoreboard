import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['rules/*.test.js'], environment: 'node', testTimeout: 20000, fileParallelism: false } })
