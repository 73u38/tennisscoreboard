// Push notifications on the phone (Android app). The Cloudflare Worker in push/ sends them; this file asks for
// permission, creates the Android channels and hands the messaging token of the phone to saveDevice() in cloud.js.
// Nothing happens on the web, on iOS (needs an Apple Developer account) or in a build without google-services.json.
import { Capacitor } from '@capacitor/core'
import { _t } from './i18n.js'
import { readLocal, writeLocal } from './store.js'

export const pushReady = typeof __PUSH__ !== 'undefined' && __PUSH__ && Capacitor.getPlatform() === 'android'
// The module, never the plugin itself: a Capacitor plugin answers to every name, also .then(), so a promise of it never ends.
const load = () => import('@capacitor/push-notifications')

/** Android channels: the player can switch each kind off or change its sound in the phone settings. Ids = cat in push/events.js. */
export const CHANNELS = [['match', _t('Matches and courts')], ['team', _t('Team invitations')], ['result', _t('Results to confirm')],
  ['venue', _t('Venue panel')], ['admin', _t('Viborix admin')]]

/** Only screens of the app itself may be opened by a message. */
export const pushTarget = (n) => { const h = n?.data?.href; return typeof h === 'string' && /^#\/[\w/?=&-]*$/.test(h) ? h : null }

/** What the switch shows: 'none' (not in this app) | 'ask' | 'on' | 'off' (by the player) | 'denied' (in the phone settings) */
export async function pushState() {
  if (!pushReady) return 'none'
  const { PushNotifications } = await load()
  const { receive } = await PushNotifications.checkPermissions()
  if (receive === 'denied') return 'denied'
  const on = readLocal('push.on')   // true | false | null (never asked; older Android needs no permission, but we still ask)
  return on === false ? 'off' : on && receive === 'granted' ? 'on' : 'ask'
}

let ready = null
/** Listeners, once per app start: onToken(token), onMessage() while the app is open, onOpen(href) after a tap. */
export function listenPush({ onToken, onMessage, onOpen }) {
  if (!pushReady) return Promise.resolve()
  ready ||= load().then(({ PushNotifications: P }) => Promise.all([
    P.addListener('registration', (t) => onToken(t.value)),
    P.addListener('pushNotificationReceived', () => onMessage()),
    P.addListener('pushNotificationActionPerformed', (a) => { const h = pushTarget(a.notification); if (h) onOpen(h) }),
  ]))
  return ready
}

/** Permission is there: create the channels and get the token (it arrives at onToken). */
export async function startPush() {
  if (await pushState() !== 'on') return
  const { PushNotifications: P } = await load()
  for (const [id, name] of CHANNELS) await P.createChannel({ id, name, importance: 4, visibility: 0 })
  await P.register()
}

/** The player turns notifications on: asks Android for permission when needed. Returns the new state. */
export async function turnOnPush() {
  writeLocal('push.on', true)
  const { PushNotifications } = await load()
  await PushNotifications.requestPermissions()
  await startPush()
  return pushState()
}

/** Ends the token of this phone (log out, switched off). */
export function stopPush() {
  if (pushReady) load().then(({ PushNotifications }) => PushNotifications.unregister()).catch(() => {})
}
