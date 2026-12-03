// Ads (Google AdMob) with Google's consent message (UMP), only in the Android / iOS app. The website never shows ads.
//
// Until Kakatoa Network has its own AdMob account the app uses Google's public TEST ids: they always show a "Test Ad"
// and never pay. To go live, replace the ids below AND the AdMob app id in android/app/build.gradle (admobAppId) and
// ios/App/App/Info.plist (GADApplicationIdentifier).
//
// Premium (Viborix Plus, planned) only has to call setAdFree(true): the banner disappears and no ad is requested again.
import { AdMob, AdmobConsentStatus, BannerAdPluginEvents, BannerAdPosition, BannerAdSize, MaxAdContentRating }
  from '@capacitor-community/admob'
import { Capacitor } from '@capacitor/core'
import { useEffect, useState } from 'react'
import { isNative } from './native.js'
import { readLocal, useShared, writeLocal } from './store.js'

const TEST_BANNER = { android: 'ca-app-pub-3940256099942544/6300978111', ios: 'ca-app-pub-3940256099942544/2934735716' }
/** Ad unit ids per platform. Replace with the real ids from AdMob, then set TESTING to false. */
export const AD_UNITS = { banner: TEST_BANNER }
export const TESTING = true

/** Pages that never show a banner: scoring (many taps, accidental clicks), account and confirmation forms. */
const NO_ADS = [/^\/control$/, /^\/account$/, /^\/confirm$/, /^\/welcome$/, /^\/padel\/[^/]+$/]
export const adsAllowedOn = (path) => !NO_ADS.some((re) => re.test(path))

const AD_FREE = 'ads.off'
/** For the premium tier: true removes every ad on this device. */
export function setAdFree(on) { writeLocal(AD_FREE, !!on) }
export const isAdFree = () => !!readLocal(AD_FREE)

// state shared by the hooks below
let ready = null          // promise: true when ads may be requested
let privacyRequired = false
const listeners = new Set()
const emit = () => listeners.forEach((f) => f())

/** Once, at start-up: ask for consent where the law needs it (EEA / UK / some US states), then start the ads SDK. */
export function startAds() {
  if (!isNative || isAdFree()) return Promise.resolve(false)
  ready ||= (async () => {
    try {
      // on iOS the system "Allow tracking?" question comes before the ads SDK starts
      if (Capacitor.getPlatform() === 'ios') {
        const { status } = await AdMob.trackingAuthorizationStatus()
        if (status === 'notDetermined') await AdMob.requestTrackingAuthorization()
      }
      let info = await AdMob.requestConsentInfo()
      if (info.isConsentFormAvailable && info.status === AdmobConsentStatus.REQUIRED) info = await AdMob.showConsentForm()
      privacyRequired = info.privacyOptionsRequirementStatus === 'REQUIRED'
      emit()
      if (!info.canRequestAds) return false
      // the app is for players of 13 and older (terms of service); ads stay suitable for a general sports audience
      await AdMob.initialize({ tagForChildDirectedTreatment: false, maxAdContentRating: MaxAdContentRating.ParentalGuidance })
      return true
    } catch {
      return false // no network or no ad SDK: the app simply runs without ads
    }
  })()
  return ready
}

/** True when the user must be able to change their ad consent (shown as "Ad privacy choices" in About). */
export function usePrivacyOptions() {
  const [need, setNeed] = useState(privacyRequired)
  useEffect(() => {
    const f = () => setNeed(privacyRequired)
    listeners.add(f)
    f()
    return () => { listeners.delete(f) }
  }, [])
  return need
}

export async function showPrivacyOptions() {
  try { await AdMob.showPrivacyOptionsForm() } catch { /* form not available right now */ }
}

/** Banner at the bottom of the screen on pages that allow it; the page gets room for it (CSS variable --ad-h). */
let shown = false
let height = 0
let listening = false
let visible = false
const setRoom = (h) => document.documentElement.style.setProperty('--ad-h', `${h}px`)

export function useBanner(path) {
  const [adFree] = useShared(AD_FREE, false)
  const want = isNative && !adFree && adsAllowedOn(path)
  useEffect(() => {
    if (!isNative) return undefined
    visible = want
    if (!want) {
      setRoom(0)
      if (shown) (adFree ? AdMob.removeBanner() : AdMob.hideBanner()).catch(() => {})
      if (adFree) shown = false
      return undefined
    }
    let alive = true
    startAds().then(async (ok) => {
      if (!ok || !alive) return
      if (shown) {
        await AdMob.resumeBanner().catch(() => {})
        if (alive) setRoom(height)
        else if (!visible) AdMob.hideBanner().catch(() => {})
        return
      }
      shown = true
      if (!listening) {
        listening = true
        AdMob.addListener(BannerAdPluginEvents.SizeChanged, (s) => { height = s.height || 0; if (visible) setRoom(height) })
      }
      await AdMob.showBanner({ adId: AD_UNITS.banner[Capacitor.getPlatform()] || AD_UNITS.banner.android,
        adSize: BannerAdSize.ADAPTIVE_BANNER, position: BannerAdPosition.BOTTOM_CENTER, isTesting: TESTING })
        .catch(() => { shown = false })
      // the page changed while the banner was loading: hide it again
      if (!visible && shown) AdMob.hideBanner().catch(() => {})
    })
    return () => { alive = false }
  }, [want, adFree])
}
