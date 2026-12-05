// Viborix Premium catalogue, shared by the Cloud Functions and the app (src/lib/premium.js imports this file).
// The ids are placeholders until the subscriptions exist in Play Console: change them here only.
//   Play Console → Monetize → Products → Subscriptions: one subscription per plan, two base plans each.
export const PACKAGE_NAME = 'com.kakatoanetwork.viborix'

export const PLANS = {
  plus: { product: 'viborix_plus', basePlans: { monthly: 'plus-monthly', yearly: 'plus-yearly' } },
  club: { product: 'viborix_club', basePlans: { monthly: 'club-monthly', yearly: 'club-yearly' } },
}

/** Plan name of a Play subscription product id, or null for an unknown product. */
export const planOfProduct = (productId) => Object.keys(PLANS).find((k) => PLANS[k].product === productId) || null

// Club includes everything in Plus for the account that pays for it.
export const RANK = { free: 0, plus: 1, club: 2 }
