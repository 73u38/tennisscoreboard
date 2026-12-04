// Writes version.json next to the built app: the web app compares it with its own version to offer the newest one.
import { readFileSync } from 'node:fs'

export default function versionFile() {
  return {
    name: 'version-file',
    generateBundle() {
      const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version }) })
    },
  }
}
