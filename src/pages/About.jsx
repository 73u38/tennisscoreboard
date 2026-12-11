import { VERSION } from '../lib/changelog.js'
import { PRIVACY_URL, TERMS_URL } from '../lib/cloud.js'
import { showPrivacyOptions, usePrivacyOptions } from '../lib/ads.js'
import { _t } from '../lib/i18n.js'
import LangSwitch from '../components/LangSwitch.jsx'

export default function About() {
  const adChoices = usePrivacyOptions()
  return (
    <div className="panel about">
      <img className="hero-logo" src="./logo.webp" alt={_t('Viborix — padel app')} />
      <h1>{_t('About Viborix')}</h1>
      <p>{_t('Keep score from a phone or laptop, show a live score bug in OBS, play ranked matches, casual Americano / Mexicano sessions and real tournaments with groups and a knockout bracket. No account needed to keep score — everything runs on your device; log in to play ranked matches and share tournaments online.')}</p>
      <p className="muted">{_t('Viborix')} {VERSION} {_t('· © 2026 Kakatoa Network ·')} <a href="#/changelog">{_t('Change log')}</a> ·{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">{_t('Privacy policy')}</a> ·{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">{_t('Terms of service')}</a></p>
      <p className="muted">{_t('The free app shows ads from Google AdMob. Scoring screens, big screens and the overlay never show ads.')}
        {adChoices && <>{' '}<button className="link" onClick={showPrivacyOptions}>{_t('Ad privacy choices')}</button></>}</p>
      <LangSwitch />
    </div>
  )
}
