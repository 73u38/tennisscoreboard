import { useEffect, useState } from 'react'
import { createHelpLink, currentHelpLink, helpLink, stopHelpLink } from '../lib/cloud.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'
import { shareText } from '../lib/native.js'

/** Owner of a casual tournament: the link that lets anybody help to run it, without an account and without approval. */
export default function HelpLink({ t }) {
  const [link, setLink] = useState(undefined)      // undefined = still looking
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { let gone = false; currentHelpLink(t.id).then((x) => !gone && setLink(x)); return () => { gone = true } }, [t.id])
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const url = link && helpLink(t.id, link.token)
  const until = link && new Date(link.expires).toLocaleDateString(locale())
  const text = url && _t('Help me run “{0}” on Viborix: open this link, no account needed (valid until {1}).\n{2}', [t.name, until, url])
  const stop = async () => { if (await ask(_t('Stop this link? Everybody who helps through it can only watch then.'), { danger: true, ok: _t('Stop link') })) run(async () => { await stopHelpLink(t.id); setLink(null) }) }
  return (
    <>
      <p className="muted">{_t('Whoever opens this link can enter scores and change the players, the rounds and the settings, without an account. Only send it to people who help you. To let people watch, use “Share link”.')}</p>
      {url ? (
        <>
          <input readOnly value={url} aria-label={_t('Organiser link')} onFocus={(e) => e.target.select()} />
          <p className="muted">{_t('Works until {0}.', [until])}</p>
          <div className="row">
            <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{_t('WhatsApp')}</a>
            <button onClick={async () => { try { await navigator.clipboard.writeText(url); setNote(_t('Copied')) } catch { setNote(_t('Select the link and copy it')) } }}>{note || _t('Copy link')}</button>
            <button onClick={() => shareText(t.name, text)}>{_t('Other apps')}</button>
            <button className="danger" disabled={busy} onClick={stop}>{_t('Stop link')}</button>
          </div>
        </>
      ) : <button className="primary" disabled={busy || link === undefined} onClick={() => run(async () => setLink(await createHelpLink(t)))}>{_t('Create organiser link')}</button>}
      {err && <div className="error" role="alert">{err}</div>}
    </>
  )
}
