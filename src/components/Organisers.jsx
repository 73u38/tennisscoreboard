import { useEffect, useState } from 'react'
import { createInvite, listOrganisers, organiseLink, removeOrganiser, withdrawInvite } from '../lib/cloud.js'
import { shareText, useBackButton } from '../lib/native.js'
import { readLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'

/** Owner: invitation link for co-organisers and the list of people who run the tournament. */
export default function Organisers({ t, onClose }) {
  useBackButton(onClose)
  const [invite, setInvite] = useState(() => { const x = readLocal(`invite:${t.id}`); return x && x.expires > Date.now() ? x : null })
  const [people, setPeople] = useState(null)
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => listOrganisers(t.id).then(setPeople, (e) => setErr(e.message))
  useEffect(() => { load() }, [])
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const url = invite && organiseLink(t.id, invite.token)
  const text = url && _t('Help me run “{0}” on Viborix: open this link to enter scores (valid until {1}).\n{2}', [t.name, new Date(invite.expires).toLocaleDateString(locale()), url])
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{_t('Organisers')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        <p className="muted">{_t('Co-organisers can enter scores, add rounds and change the settings from their own phone. Only send this link to people you trust: it works for anybody who opens it, for 7 days.')}</p>
        {url ? (
          <>
            <input readOnly value={url} aria-label={_t('Invitation link')} onFocus={(e) => e.target.select()} />
            <div className="row">
              <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">{_t('WhatsApp')}</a>
              <button onClick={async () => { try { await navigator.clipboard.writeText(url); setNote(_t('Copied')) } catch { setNote(_t('Select the link and copy it')) } }}>{note || _t('Copy link')}</button>
              <button onClick={() => shareText(t.name, text)}>{_t('Other apps')}</button>
              <button className="danger" disabled={busy} onClick={() => run(async () => { await withdrawInvite(t); setInvite(null) })}>{_t('Stop link')}</button>
            </div>
          </>
        ) : <button className="primary" disabled={busy} onClick={() => run(async () => setInvite(await createInvite(t)))}>{_t('🔗 Create invitation link')}</button>}
        <h3>{_t('Co-organisers')}</h3>
        {people === null ? <p className="muted">{_t('Loading…')}</p> : !people.length ? <p className="muted">{_t('Nobody yet.')}</p> : (
          <ul className="plain">
            {people.map((p) => (
              <li key={p.uid}>{p.name} <button className="link danger" disabled={busy}
                onClick={async () => (await ask(_t('Remove {0} as organiser?', [p.name]), { danger: true, ok: _t('Remove') })) && run(async () => { await removeOrganiser(t.id, p.uid); await load() })}>{_t('Remove')}</button></li>
            ))}
          </ul>
        )}
        {err && <div className="error">{err}</div>}
      </div>
    </div>
  )
}
