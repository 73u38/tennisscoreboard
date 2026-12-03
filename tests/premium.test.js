import { describe, expect, it } from 'vitest'
import { accountToken, combine, currentPlan, fromPlay } from '../functions/entitlement.js'
import { PLANS, planOfProduct } from '../functions/plans.js'
import { advancedStats } from '../src/lib/stats.js'

const NOW = Date.parse('2027-03-10T00:00:00Z')
const day = 86400000
const sub = (productId, days, state = 'SUBSCRIPTION_STATE_ACTIVE', extra = {}) => ({
  subscriptionState: state, acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING',
  lineItems: [{ productId, expiryTime: new Date(NOW + days * day).toISOString(), autoRenewingPlan: { autoRenewEnabled: true }, offerDetails: { basePlanId: 'plus-monthly' } }],
  ...extra,
})

describe('Play subscription → entitlement', () => {
  it('maps products to plans', () => {
    expect(planOfProduct(PLANS.plus.product)).toBe('plus')
    expect(planOfProduct(PLANS.club.product)).toBe('club')
    expect(planOfProduct('other')).toBe(null)
  })
  it('active, grace period and cancelled-but-paid give access; expired, on hold and pending do not', () => {
    expect(fromPlay(sub('viborix_plus', 10), NOW)).toMatchObject({ plan: 'plus', active: true, autoRenew: true, basePlan: 'plus-monthly' })
    expect(fromPlay(sub('viborix_plus', 2, 'SUBSCRIPTION_STATE_IN_GRACE_PERIOD'), NOW).active).toBe(true)
    expect(fromPlay(sub('viborix_plus', 5, 'SUBSCRIPTION_STATE_CANCELED'), NOW)).toMatchObject({ active: true, autoRenew: false })
    expect(fromPlay(sub('viborix_plus', -1, 'SUBSCRIPTION_STATE_EXPIRED'), NOW).active).toBe(false)
    expect(fromPlay(sub('viborix_plus', 5, 'SUBSCRIPTION_STATE_ON_HOLD'), NOW).active).toBe(false)
    expect(fromPlay(sub('viborix_plus', 5, 'SUBSCRIPTION_STATE_PENDING'), NOW).active).toBe(false)
    expect(fromPlay(sub('viborix_plus', -1), NOW).active).toBe(false)
    expect(fromPlay(sub('someone_else', 10), NOW).plan).toBe(null)
  })
  it('reads the account id, the test flag and the linked purchase', () => {
    const s = fromPlay(sub('viborix_club', 10, undefined, { testPurchase: {}, linkedPurchaseToken: 'old',
      externalAccountIdentifiers: { obfuscatedExternalAccountId: 'abc' }, acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' }), NOW)
    expect(s).toMatchObject({ plan: 'club', test: true, linked: 'old', account: 'abc', acknowledged: true })
  })
  it('the best running plan wins; an ended plan counts as free', () => {
    const plus = { plan: 'plus', active: true, until: NOW + 30 * day }
    const club = { plan: 'club', active: true, until: NOW + 5 * day }
    expect(combine({ a: plus, b: club }, NOW)).toEqual({ plan: 'club', until: NOW + 5 * day })
    expect(combine({ a: plus, b: { ...club, active: false } }, NOW)).toEqual({ plan: 'plus', until: NOW + 30 * day })
    expect(combine({}, NOW)).toEqual({ plan: 'free', until: 0 })
    expect(currentPlan({ plan: 'club', until: NOW + 1 }, NOW)).toBe('club')
    expect(currentPlan({ plan: 'club', until: NOW - 1 }, NOW)).toBe('free')
    expect(currentPlan({ plan: 'gold', until: NOW + day }, NOW)).toBe('free')
    expect(currentPlan(null, NOW)).toBe('free')
  })
  it('the account token is a fixed 64-character hash of the user id', async () => {
    const a = await accountToken('uid1')
    expect(a).toMatch(/^[0-9a-f]{64}$/)
    expect(await accountToken('uid1')).toBe(a)
    expect(await accountToken('uid2')).not.toBe(a)
  })
})

describe('advanced statistics', () => {
  const h = (daysAgo, result, change, expected, partner = ['p']) => ({ matchId: `m${daysAgo}`, date: new Date(NOW - daysAgo * day).toISOString(),
    result, change, expected, partner, opponents: ['x', 'y'] })
  const r = { history: [h(100, 'L', -0.1, 0.6, ['q']), h(60, 'W', 0.2, 0.3), h(20, 'W', 0.1, 0.5), h(10, 'W', 0.05, 0.7, ['q']), h(5, 'L', -0.1, 0.4), h(1, 'L', -0.08, 0.55)] }
  it('trend, streaks, stronger / weaker pairs, upset and partners', () => {
    const s = advancedStats(r, NOW)
    expect(s.d30).toEqual({ played: 4, change: -0.03 })
    expect(s.d90).toEqual({ played: 5, change: 0.17 })
    expect(s.bestStreak).toBe(3)
    expect(s.current).toEqual({ result: 'L', n: 2 })
    expect(s.stronger).toEqual({ played: 2, won: 1, rate: 50 })
    expect(s.weaker).toEqual({ played: 4, won: 2, rate: 50 })
    expect(s.upset).toMatchObject({ matchId: 'm60', chance: 30 })
    expect(s.partners.map((p) => [p.id, p.rate, p.played])).toEqual([['p', 50, 4], ['q', 50, 2]])
  })
  it('works without matches', () => {
    expect(advancedStats({ history: [] }, NOW)).toMatchObject({ bestStreak: 0, current: { n: 0 }, upset: null, partners: [] })
  })
})
