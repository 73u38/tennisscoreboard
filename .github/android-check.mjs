// Drives the app running on the emulator through the WebView debugging port (debug builds only):
// passes the welcome page, creates a 6-player tournament, scores a point live, and checks that the data reached native storage.
const targets = await (await fetch('http://127.0.0.1:9222/json')).json()
const page = targets.find((t) => t.type === 'page')
if (!page) throw new Error('no WebView page found')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = () => bad(new Error('cannot attach to the WebView')) })
let id = 0
const run = (expression) => new Promise((ok, bad) => {
  const my = ++id
  const timer = setTimeout(() => bad(new Error(`timeout: ${expression.slice(0, 80)}`)), 20000)
  ws.addEventListener('message', function on(e) {
    const m = JSON.parse(e.data)
    if (m.id !== my) return
    ws.removeEventListener('message', on)
    clearTimeout(timer)
    if (m.result?.exceptionDetails) bad(new Error(m.result.exceptionDetails.exception?.description || 'page error'))
    else ok(m.result?.result?.value)
  })
  ws.send(JSON.stringify({ id: my, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
})
const check = (name, value, wanted) => {
  console.log(`${value === wanted ? 'ok  ' : 'FAIL'} ${name}: ${value}`)
  if (value !== wanted) throw new Error(`${name}: got ${value}, expected ${wanted}`)
}

const result = JSON.parse(await run(`(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms))
  const until = async (f) => { for (let i = 0; i < 50; i++) { const v = f(); if (v) return v; await wait(200) } throw new Error('not found: ' + f) }
  const button = (text) => [...document.querySelectorAll('button')].find((b) => b.textContent.includes(text))
  const out = { native: window.Capacitor.isNativePlatform(), platform: window.Capacitor.getPlatform() }
  // a fresh install opens on the welcome page (log in / create account / continue without account)
  ;(await until(() => button('Continue without account'))).click()
  out.welcome = true
  await until(() => document.body.innerText.includes('Match control'))
  location.hash = '#/padel'
  const count = await until(() => [...document.querySelectorAll('label')].find((l) => l.textContent.startsWith('Number of players'))?.querySelector('input'))
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(count, '6')
  count.dispatchEvent(new Event('input', { bubbles: true }))
  await wait(500)
  out.advice = (await until(() => document.querySelector('.court-advice'))).innerText.includes('Book 1 court')
  button('Create tournament').click()
  ;(await until(() => button('Score live'))).click()
  ;(await until(() => document.querySelector('.modal button.point'))).click()
  await wait(500)
  out.points = document.querySelector('.modal .bug-pts').textContent
  const r = await window.Capacitor.Plugins.Preferences.keys()
  out.saved = r.keys.some((k) => k.startsWith('tsb:tournament:'))
  return JSON.stringify(out)
})()`))
check('native platform', result.native, true)
check('platform', result.platform, 'android')
check('welcome page first', result.welcome, true)
check('6 players → 1 court', result.advice, true)
check('live score after one point', result.points, '15')
check('saved in native storage', result.saved, true)
process.exit(0)
