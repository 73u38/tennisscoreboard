// Viborix Premium: Google Play subscriptions are checked here, never in the app. The app only reads the result.
//   entitlements/{uid}  plan ('free' | 'plus' | 'club'), until (end of the paid period), subs (one entry per Play purchase)
//   purchases/{key}     which account a Play purchase belongs to (key = SHA-256 of the purchase token)
//   users/{uid}         public plan + planUntil, for the badge and the Club features other devices show
// Deploy (needs the Blaze plan): firebase deploy --only functions. See docs/PREMIUM.md.
import { createHash } from 'node:crypto'
import { initializeApp } from 'firebase-admin/app'
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore'
import { setGlobalOptions } from 'firebase-functions/v2'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { onMessagePublished } from 'firebase-functions/v2/pubsub'
import { logger } from 'firebase-functions'
import { GoogleAuth } from 'google-auth-library'
import { accountToken, combine, fromPlay } from './entitlement.js'
import { PACKAGE_NAME, planOfProduct } from './plans.js'

setGlobalOptions({ region: 'asia-southeast2', maxInstances: 5 })
initializeApp()
const db = getFirestore()
// Real-time developer notifications from Play Console → Monetization setup → Google Play Billing (Pub/Sub topic)
const TOPIC = 'play-billing'

// The function's service account must be invited in Play Console (Users and permissions) with
// "View financial data, orders and cancellation survey responses" and "Manage orders and subscriptions".
const auth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] })
const API = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${PACKAGE_NAME}/purchases`

async function play(path, method = 'GET') {
  const client = await auth.getClient()
  const res = await client.request({ url: `${API}/${path}`, method, ...(method === 'POST' ? { data: {} } : {}), validateStatus: () => true })
  if (res.status === 404 || res.status === 410) return null
  if (res.status >= 300) throw new Error(`Play API ${res.status}: ${JSON.stringify(res.data).slice(0, 300)}`)
  return res.data
}

const keyOf = (token) => createHash('sha256').update(token).digest('hex')
const ts = (ms) => Timestamp.fromMillis(ms)

/** Reads the purchase from Play and writes what the account gets. Returns the account's plan. */
async function apply(token, uid, product) {
  const sub = await play(`subscriptionsv2/tokens/${encodeURIComponent(token)}`)
  if (!sub) throw new HttpsError('not-found', 'Google Play does not know this purchase')
  const s = fromPlay(sub)
  if (!s.plan) throw new HttpsError('invalid-argument', 'Not a Viborix subscription')
  const key = keyOf(token)
  const result = await db.runTransaction(async (tx) => {
    const pRef = db.doc(`purchases/${key}`)
    const owner = (await tx.get(pRef)).data()?.uid
    const who = owner || uid
    if (!who) return null                                   // a notification for a purchase that was never verified
    if (owner && uid && owner !== uid) throw new HttpsError('permission-denied', 'This purchase belongs to another Viborix account')
    if (!owner && s.account && s.account !== await accountToken(who)) {
      throw new HttpsError('permission-denied', 'This purchase was made for another Viborix account')
    }
    const eRef = db.doc(`entitlements/${who}`)
    const uRef = db.doc(`users/${who}`)
    const [eSnap, uSnap] = await Promise.all([tx.get(eRef), tx.get(uRef)])
    const subs = { ...(eSnap.data()?.subs || {}) }
    // an upgrade / re-subscription replaces the old purchase
    if (s.linked) delete subs[keyOf(s.linked)]
    subs[key] = { plan: s.plan, active: s.active, until: s.until, state: s.state, autoRenew: s.autoRenew,
      product: s.product, basePlan: s.basePlan, test: s.test }
    const now = combine(subs)
    tx.set(pRef, { uid: who, product: s.product, updatedAt: FieldValue.serverTimestamp() })
    tx.set(eRef, { plan: now.plan, until: ts(now.until), subs, updatedAt: FieldValue.serverTimestamp() })
    const before = uSnap.data()
    if (uSnap.exists && !before.deleted && (before.plan !== now.plan || before.planUntil?.toMillis() !== now.until)) {
      tx.update(uRef, { plan: now.plan === 'free' ? FieldValue.delete() : now.plan,
        planUntil: now.plan === 'free' ? FieldValue.delete() : ts(now.until), updatedAt: FieldValue.serverTimestamp() })
    }
    return { who, plan: now.plan, until: now.until }
  })
  // Play refunds a purchase that is not acknowledged within 3 days: acknowledge only after it is saved
  if (result && s.active && !s.acknowledged && s.state !== 'SUBSCRIPTION_STATE_PENDING') {
    await play(`subscriptions/${encodeURIComponent(product || s.product)}/tokens/${encodeURIComponent(token)}:acknowledge`, 'POST')
  }
  return result
}

/** Called by the app right after a purchase and by "Restore purchases". */
export const verifyPurchase = onCall(async (req) => {
  const uid = req.auth?.uid
  const t = req.auth?.token
  if (!uid || !(t.firebase?.sign_in_provider === 'google.com' || t.email_verified === true)) throw new HttpsError('unauthenticated', 'Log in first')
  const { purchaseToken, productId } = req.data || {}
  if (typeof purchaseToken !== 'string' || purchaseToken.length < 10 || purchaseToken.length > 4096) throw new HttpsError('invalid-argument', 'No purchase')
  if (!planOfProduct(productId)) throw new HttpsError('invalid-argument', 'Not a Viborix subscription')
  const r = await apply(purchaseToken, uid, productId)
  return { plan: r.plan, until: r.until }
})

/** Renewals, cancellations, expiry, refunds: Play sends every change to the Pub/Sub topic. */
export const playNotifications = onMessagePublished(TOPIC, async (event) => {
  const msg = event.data.message.json || {}
  if (msg.testNotification) { logger.info('Play test notification received'); return }
  const n = msg.subscriptionNotification
  if (!n?.purchaseToken || msg.packageName !== PACKAGE_NAME) return
  try {
    const r = await apply(n.purchaseToken, null, n.subscriptionId)
    logger.info('subscription updated', { type: n.notificationType, plan: r?.plan ?? 'unknown purchase' })
  } catch (e) {
    // a purchase nobody verified yet is saved when the app calls verifyPurchase; anything else is retried by Pub/Sub
    if (e instanceof HttpsError) { logger.warn(e.message); return }
    throw e
  }
})
