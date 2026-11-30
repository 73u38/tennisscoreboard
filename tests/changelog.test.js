import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { CHANGELOG, VERSION } from '../src/lib/changelog.js'

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')

it('the newest change log entry is the version of the web, Android and iOS app', () => {
  expect(JSON.parse(read('package.json')).version).toBe(VERSION)
  expect(read('android/app/build.gradle')).toContain(`versionName "${VERSION}"`)
  expect(read('ios/App/App.xcodeproj/project.pbxproj').match(/MARKETING_VERSION = ([^;]+);/g).every((x) => x.includes(VERSION))).toBe(true)
  expect(CHANGELOG.every((v) => v.changes.length && v.changes.every(([k]) => ['new', 'better', 'fixed'].includes(k)))).toBe(true)
})
