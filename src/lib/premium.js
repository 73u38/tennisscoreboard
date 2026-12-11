// Viborix Premium: Plus for players, Club for venues and organisers. Google Play Billing subscriptions; the plan is
// checked by the server (functions/) and saved per account, so it follows the player to every device and the web.
//
// Until the launch (planned March 2027) everything stays behind LAUNCHED: only Viborix administrators see the Premium
// page, the badge and the locked teasers, so they can test with Play license testers. Build with VITE_PREMIUM=1 to launch.
// Nothing that is free today becomes paid: only new features are part of a plan.
import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { PLANS, RANK } from '../../functions/plans.js'
import { accountToken, currentPlan } from '../../functions/entitlement.js'
import { account, useAccount, verifyPurchase, watchEntitlement } from './cloud.js'
import { readLocal, writeLocal } from './store.js'
import { setAdFree } from './ads.js'
import { _t } from './i18n.js'

export { PLANS }
export const LAUNCHED = import.meta.env.VITE_PREMIUM === '1'

/** Which plan a feature needs. Club includes Plus. */
export const FEATURES = {
  adFree: 'plus', stats: 'plus', badge: 'plus',
  sponsor: 'club', wall: 'club', proTools: 'club',
}
export const can = (plan, feature) => RANK[plan] >= RANK[FEATURES[feature]]

/** Premium page, badges and teasers are shown: after the launch, or before it to administrators (test builds). */
export const premiumVisible = (acc = account()) => LAUNCHED || !!acc.admin
export function usePremiumVisible() { return premiumVisible(useAccount()) }

// ---------------------------------------------------------------- plan of the logged-in account
// at start-up the last known plan of the saved login, so a Plus player never sees an ad while the app connects
const saved = readLocal('premium.plan')
let ent = saved && saved.uid && saved.uid === readLocal('account')?.uid ? saved : { uid: null, plan: 'free', until: 0 }
let stop = null
const listeners = new Set()
// ads.js removes the banner and stops requesting ads while 'ads.off' is set
const syncAds = () => { if (!!readLocal('ads.off') !== can(currentPlan(ent), 'adFree')) setAdFree(can(currentPlan(ent), 'adFree')) }
const set = (v) => { ent = v; syncAds(); listeners.forEach((f) => f(v)) }
syncAds()

let watching
function watch(uid) {
  if (watching === uid) return
  watching = uid
  if (stop) { stop(); stop = null }
  const cached = readLocal('premium.plan')
  if (ent.uid !== uid) set(uid && cached?.uid === uid ? cached : { uid, plan: 'free', until: 0 })
  if (!uid) return
  watchEntitlement(uid, (e) => {
    if (watching !== uid) return
    const v = { uid, plan: e?.plan || 'free', until: e?.until || 0 }
    writeLocal('premium.plan', v)
    set(v)
  }).then((f) => { if (watching === uid) stop = f; else f() }, () => {})
}

/** 'free' | 'plus' | 'club' for the logged-in account; an ended period counts as free even before the server notices. */
export const plan = () => (ent.uid && ent.uid === account().user?.uid ? currentPlan(ent) : 'free')

export function usePlan() {
  const { user, ready } = useAccount()
  const uid = user?.uid || null
  const [, setV] = useState(ent)
  // while a saved login is still being checked, keep the cached plan (no ads flashing up for a Plus player)
  useEffect(() => { listeners.add(setV); if (ready) watch(uid); setV(ent); return () => listeners.delete(setV) }, [uid, ready])
  return { plan: ent.uid === uid ? currentPlan(ent) : 'free', until: ent.uid === uid ? ent.until : 0 }
}
export const useCan = (feature) => can(usePlan().plan, feature)

/** Plan someone else shows (badge, Club features), from their public profile (players list). */
export const planOf = (player) => currentPlan(player && !player.deleted ? { plan: player.plan, until: player.planUntil } : null)

// ---------------------------------------------------------------- ads (AdMob)
/** false for Plus and Club: the ad code asks this before it shows anything. */
export const adsAllowed = () => !can(plan(), 'adFree')
export const useAdsAllowed = () => !useCan('adFree')
/** For code outside React (the AdMob banner): called with adsAllowed() whenever the plan changes. Returns an unsubscribe. */
export function onAdsAllowedChange(cb) {
  const f = () => cb(adsAllowed())
  listeners.add(f)
  return () => listeners.delete(f)
}

// ---------------------------------------------------------------- Google Play Billing
/** Subscriptions are sold in the Android app only (Google Play). The web and iOS show the plan but cannot buy it. */
export const canBuy = Capacitor.getPlatform() === 'android'
const store = async () => {
  const m = await import('@capgo/native-purchases')
  return { NP: m.NativePurchases, SUBS: m.PURCHASE_TYPE.SUBS }
}
const mustLogIn = () => { if (!account().user) throw new Error(_t('Log in first: the plan belongs to your Viborix account')) }

/** Prices in the local currency from Google Play: { plus: { monthly: 'Rp 25.000', yearly: … }, club: … } */
export async function prices() {
  if (!canBuy) return null
  const { NP, SUBS } = await store()
  const { products } = await NP.getProducts({ productIdentifiers: Object.values(PLANS).map((p) => p.product), productType: SUBS })
  const out = {}
  for (const [key, p] of Object.entries(PLANS)) {
    out[key] = {}
    for (const [period, base] of Object.entries(p.basePlans)) {
      const x = products.find((y) => y.identifier === base && (!y.planIdentifier || y.planIdentifier === p.product))
      if (x) out[key][period] = x.priceString
    }
  }
  return out
}

/** Opens the Google Play payment sheet, then lets the server check the purchase and save the plan. */
export async function buy(key, period) {
  mustLogIn()
  if (!canBuy) throw new Error(_t('Subscribe in the Viborix app for Android'))
  const { NP, SUBS } = await store()
  const p = PLANS[key]
  let t
  try {
    t = await NP.purchaseProduct({ productIdentifier: p.product, planIdentifier: p.basePlans[period], productType: SUBS,
      appAccountToken: await accountToken(account().user.uid), autoAcknowledgePurchases: false })
  } catch (e) {
    throw new Error(/cancel/i.test(String(e?.message || e)) ? _t('Purchase cancelled') : _t('Google Play: {0}', [e?.message || e]))
  }
  if (!t?.purchaseToken) throw new Error(_t('Google Play did not return the purchase'))
  // the server acknowledges the purchase; if it cannot be reached now, "Restore purchases" tries again (Play refunds after 3 days)
  return verifyPurchase(p.product, t.purchaseToken)
}

/** Sends every Viborix subscription of this Google account to the server again (new phone, or a check that failed). */
export async function restore() {
  mustLogIn()
  if (!canBuy) throw new Error(_t('Restore in the Viborix app for Android'))
  const { NP, SUBS } = await store()
  const { purchases } = await NP.getPurchases({ productType: SUBS })
  const mine = purchases.filter((x) => x.purchaseToken && Object.values(PLANS).some((p) => p.product === x.productIdentifier))
  let last = null
  for (const x of mine) last = await verifyPurchase(x.productIdentifier, x.purchaseToken)
  return { found: mine.length, last }
}

/** Google Play → Subscriptions: change the plan or cancel. */
export async function manage() {
  if (!canBuy) { window.open('https://play.google.com/store/account/subscriptions', '_blank', 'noopener'); return }
  const { NP } = await store()
  await NP.manageSubscriptions()
}
