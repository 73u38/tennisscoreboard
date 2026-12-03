// Demo only: every player (also the bots) confirms the scores entered so far, so the ratings move at once.
// Talks only to the local emulator started by `npm run demo`. Run in a second window: npm run demo:confirm
import { readFileSync } from 'node:fs'
import { initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, getDocs, serverTimestamp, updateDoc } from 'firebase/firestore'
import { signature } from '../src/lib/rating.js'

const env = await initializeTestEnvironment({ projectId: 'demo-viborix',
  firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'), host: '127.0.0.1', port: 8085 } })
let n = 0
await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore()
  for (const s of (await getDocs(collection(db, 'matches'))).docs) {
    const d = s.data()
    if (d.deleted) continue
    const vote = `ok:${signature(JSON.parse(d.json))}`
    if (d.players.every((p) => d.votes?.[p] === vote)) continue
    await updateDoc(s.ref, { votes: Object.fromEntries(d.players.map((p) => [p, vote])), updatedAt: serverTimestamp() })
    n++
  }
})
await env.cleanup()
console.log(`${n} set(s) confirmed by all players. Pull down / reopen the app to sync.`)
