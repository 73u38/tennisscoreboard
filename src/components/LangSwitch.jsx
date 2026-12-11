import { LANGS, lang, setLang, _t } from '../lib/i18n.js'

/** Two buttons to switch the app language (Bahasa Indonesia / English); the app reloads in the new language. */
export default function LangSwitch({ compact = false }) {
  const now = lang()
  return (
    <div className={`lang-switch${compact ? ' compact' : ''}`} role="group" aria-label={_t('Language')}>
      {!compact && <span className="lang-label">{_t('Language')}</span>}
      {LANGS.map(([k, name]) => (
        <button key={k} type="button" lang={k} className={k === now ? 'active' : ''} aria-pressed={k === now}
          onClick={() => setLang(k)}>{compact ? k.toUpperCase() : name}</button>
      ))}
    </div>
  )
}
