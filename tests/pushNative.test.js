// The real @capacitor/core and @capacitor/push-notifications against a fake Android bridge: a plugin of Capacitor
// answers to every name, also .then(), so handing one through a promise waits for ever (2.57.0 to 2.79.0: no switch).
import { expect, it, vi } from 'vitest'

const store = {}
vi.stubGlobal('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: (k) => { delete store[k] } })
let receive = 'prompt'
const calls = []
const heard = {}
const answer = {
  checkPermissions: () => ({ receive }),
  requestPermissions: () => { receive = 'granted'; return { receive } },
  register: () => { heard.registration({ value: 'phone-token' }) },
}
vi.stubGlobal('window', { dispatchEvent() {} })
vi.stubGlobal('androidBridge', {})
vi.stubGlobal('Capacitor', {
  PluginHeaders: [{ name: 'PushNotifications', methods: [
    ...['checkPermissions', 'requestPermissions', 'register', 'unregister', 'createChannel', 'removeListener'].map((name) => ({ name, rtype: 'promise' })),
    { name: 'addListener', rtype: 'callback' }] }],
  nativePromise: async (_, method, options) => { calls.push([method, options?.id]); return answer[method]?.() },
  nativeCallback: (_, method, options, cb) => { heard[options.eventName] = cb; return options.eventName },
})
const { CHANNELS, listenPush, pushReady, pushState, turnOnPush } = await import('../src/lib/push.js')

it('the switch asks Android, creates the channels and hands over the token of the phone', async () => {
  expect(pushReady).toBe(true)
  const tokens = []
  const opened = []
  await listenPush({ onToken: (t) => tokens.push(t), onMessage() {}, onOpen: (h) => opened.push(h) })
  expect(await pushState()).toBe('ask')
  expect(await turnOnPush()).toBe('on')
  expect(calls.filter(([m]) => m === 'createChannel').map(([, id]) => id)).toEqual(CHANNELS.map(([id]) => id))
  expect(tokens).toEqual(['phone-token'])
  heard.pushNotificationActionPerformed({ notification: { data: { href: '#/team' } } })
  expect(opened).toEqual(['#/team'])
}, 3000)
