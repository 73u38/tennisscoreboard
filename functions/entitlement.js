// Pure entitlement logic (no Firebase, no network), so the app tests can run it too.
import { RANK, planOfProduct } from './plans.js'

// A subscription that was cancelled keeps its benefits until the paid period ends; grace period = Play is still retrying the payment.
const ACCESS = new Set(['SUBSCRIPTION_STATE_ACTIVE', 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD', 'SUBSCRIPTION_STATE_CANCELED'])

/**
 * One Play subscription (purchases.subscriptionsv2.get) → what it gives.
 * @returns {{ plan: 'plus'|'club'|null, active: boolean, until: number, state: string, autoRenew: boolean,
 *   product: string|null, basePlan: string|null, test: boolean, account: string|null, acknowledged: boolean, linked: string|null }}
 */
export function fromPlay(sub, now = Date.now()) {
  const items = (sub?.lineItems || []).map((li) => ({ product: li.productId, until: Date.parse(li.expiryTime) || 0,
    basePlan: li.offerDetails?.basePlanId || null, autoRenew: !!li.autoRenewingPlan?.autoRenewEnabled }))
    .filter((li) => planOfProduct(li.product))
  // the best plan that still runs; otherwise the one that ended last
  const best = [...items].sort((a, b) => (RANK[planOfProduct(b.product)] - RANK[planOfProduct(a.product)]) || b.until - a.until)
  const item = best.find((li) => li.until > now) || [...items].sort((a, b) => b.until - a.until)[0] || null
  const state = sub?.subscriptionState || 'SUBSCRIPTION_STATE_UNSPECIFIED'
  const active = !!item && ACCESS.has(state) && item.until > now
  return {
    plan: item ? planOfProduct(item.product) : null, active, until: item ? item.until : 0, state,
    autoRenew: !!item?.autoRenew && state !== 'SUBSCRIPTION_STATE_CANCELED', product: item?.product || null, basePlan: item?.basePlan || null,
    test: !!sub?.testPurchase, account: sub?.externalAccountIdentifiers?.obfuscatedExternalAccountId || null,
    acknowledged: sub?.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', linked: sub?.linkedPurchaseToken || null,
  }
}

/**
 * All subscriptions of one account → the plan it has now. `subs` maps a token key to the result of fromPlay.
 * @returns {{ plan: 'free'|'plus'|'club', until: number }} until = end of the paid period of that plan (0 for free)
 */
export function combine(subs, now = Date.now()) {
  let plan = 'free'
  let until = 0
  for (const s of Object.values(subs || {})) {
    if (!s || !s.active || !s.plan || s.until <= now) continue
    if (RANK[s.plan] > RANK[plan] || (s.plan === plan && s.until > until)) { plan = s.plan; until = s.until }
  }
  return { plan, until }
}

/** Plan an account has, from its entitlement / public profile fields; expired = free even if no notification came. */
export function currentPlan(doc, now = Date.now()) {
  const until = typeof doc?.until === 'number' ? doc.until : doc?.until?.toMillis ? doc.until.toMillis() : 0
  return doc && RANK[doc.plan] && until > now ? doc.plan : 'free'
}

/** Account id sent to Play with the purchase (obfuscatedAccountId, at most 64 characters): SHA-256 of the user id, never the e-mail. */
export async function accountToken(uid) {
  const bytes = new TextEncoder().encode(`viborix:${uid}`)
  const hash = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
