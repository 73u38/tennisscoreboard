import { useEffect, useState } from 'react'
import { answerJoin, createInvite, listOrganisers, organiseLink, removeOrganiser, watchJoins, withdrawInvite } from '../lib/cloud.js'
import { shareText, useBackButton } from '../lib/native.js'
import { readLocal } from '../lib/store.js'
import HelpLink from './HelpLink.jsx'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'

/** Owner: invitation link for co-organisers, the people who ask for access, and the people who run the tournament. */
export default function Organisers({ t, onClose }) {
  useBackButton(onClose)
  const [invite, setInvite] = useState(() => { const x = readLocal(`invite:${t.id}`); return x && x.expires > Date.now() ? x : null })
  const [people, setPeople] = useState(null)
  const [asking, setAsking] = useState([])
  const [err, setErr] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const load = () => listOrganisers(t.id).then(setPeople, (e) => setErr(e.message))
  useEffect(() => { load() }, [])
  useEffect(() => {
    let stop = null, gone = false
    watchJoins(t.id, (l) => { if (!gone) setAsking(l) }, (e) => setErr(e.message)).then((f) => { if (gone) f(); else stop = f }, (e) => setErr(e.message))
    return () => { gone = true; stop?.() }
  }, [t.id])
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  // casual play: a link without account and approval (owner 2026-12-27); everything that may count for a rating asks for approval
  const casual = (!t.kind || t.kind === 'casual') && !t.rated
  const url = invite && organiseLink(t.id, invite.token)
  const text = url && _t('Help me run “{0}” on Viborix: open this link, log in and ask for access (valid until {1}).\n{2}', [t.name, new Date(invite.expires).toLocaleDateString(locale()), url])
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>{_t('Organisers')}</b><button className="link" onClick={onClose}>{_t('Close')}</button></div>
        {casual ? <HelpLink t={t} /> : <p className="muted">{_t('Co-organisers can enter scores and change the schedule and the settings from their own phone. Send them the link: they log in and ask for access, and you approve each person here. The link alone gives no access.')}</p>}
        {asking.length > 0 && (
          <section className="hint" aria-live="polite">
            <h3>{_t('Waiting for your approval')}</h3>
            <p className="muted">{_t('Only approve people you know.')}</p>
            <ul className="plain asking">
              {asking.map((p) => (
                <li key={p.uid}>
                  <span><b>{p.name}</b> <small className="muted">{new Date(p.at).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</small></span>
                  <span className="row">
                    <button className="primary" disabled={busy} onClick={() => run(async () => { await answerJoin(t.id, p, true); await load() })}>{_t('Approve')}</button>
                    <button disabled={busy} onClick={() => run(() => answerJoin(t.id, p, false))}>{_t('Decline')}</button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {casual ? null : url ? (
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
        {(!casual || people?.length > 0) && <h3>{_t('Co-organisers')}</h3>}
        {casual && !people?.length ? null : people === null ? <p className="muted">{_t('Loading…')}</p> : !people.length ? <p className="muted">{_t('Nobody yet.')}</p> : (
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
