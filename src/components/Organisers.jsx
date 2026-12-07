import { useEffect, useState } from 'react'
import { createInvite, listOrganisers, organiseLink, removeOrganiser, withdrawInvite } from '../lib/cloud.js'
import { shareText, useBackButton } from '../lib/native.js'
import { readLocal } from '../lib/store.js'
import { ask } from '../lib/dialog.js'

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
  const text = url && `Help me run “${t.name}” on Viborix: open this link to enter scores (valid until ${new Date(invite.expires).toLocaleDateString()}).\n${url}`
  return (
    <div className="ovl" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-head"><b>Organisers</b><button className="link" onClick={onClose}>Close</button></div>
        <p className="muted">Co-organisers can enter scores, add rounds and change the settings from their own phone. Only send this link to
          people you trust: it works for anybody who opens it, for 7 days.</p>
        {url ? (
          <>
            <input readOnly value={url} aria-label="Invitation link" onFocus={(e) => e.target.select()} />
            <div className="row">
              <a className="btn primary" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">WhatsApp</a>
              <button onClick={async () => { try { await navigator.clipboard.writeText(url); setNote('Copied') } catch { setNote('Select the link and copy it') } }}>{note || 'Copy link'}</button>
              <button onClick={() => shareText(t.name, text)}>Other apps</button>
              <button className="danger" disabled={busy} onClick={() => run(async () => { await withdrawInvite(t); setInvite(null) })}>Stop link</button>
            </div>
          </>
        ) : <button className="primary" disabled={busy} onClick={() => run(async () => setInvite(await createInvite(t)))}>🔗 Create invitation link</button>}
        <h3>Co-organisers</h3>
        {people === null ? <p className="muted">Loading…</p> : !people.length ? <p className="muted">Nobody yet.</p> : (
          <ul className="plain">
            {people.map((p) => (
              <li key={p.uid}>{p.name} <button className="link danger" disabled={busy}
                onClick={async () => (await ask(`Remove ${p.name} as organiser?`, { danger: true, ok: 'Remove' })) && run(async () => { await removeOrganiser(t.id, p.uid); await load() })}>Remove</button></li>
            ))}
          </ul>
        )}
        {err && <div className="error">{err}</div>}
      </div>
    </div>
  )
}
