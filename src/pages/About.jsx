import { VERSION } from '../lib/changelog.js'
import { PRIVACY_URL, TERMS_URL } from '../lib/cloud.js'

export default function About() {
  return (
    <div className="panel about">
      <img className="hero-logo" src="./logo.png" alt="Viborix — padel app" />
      <h1>About Viborix</h1>
      <p>Keep score from a phone or laptop, show a live score bug in OBS, play ranked matches, casual Americano / Mexicano
        sessions and real tournaments with groups and a knockout bracket. No account needed to keep score — everything runs
        on your device; log in to play ranked matches and share tournaments online.</p>
      <p className="muted">Viborix {VERSION} · © 2026 Kakatoa Network · <a href="#/changelog">Change log</a> ·{' '}
        <a href={PRIVACY_URL} target="_blank" rel="noreferrer">Privacy policy</a> ·{' '}
        <a href={TERMS_URL} target="_blank" rel="noreferrer">Terms of service</a></p>
    </div>
  )
}
