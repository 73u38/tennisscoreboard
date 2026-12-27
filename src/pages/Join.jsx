import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import Icon from '../components/Icon.jsx'
import ShareLink from '../components/ShareLink.jsx'
import { PageState } from '../components/ui.jsx'
import { joinProblem, playState, uniqueNames } from '../lib/casualInvite.js'
import { dropPlay, leavePlace, playLink, removePlace, savePlay, startCloud, takePlace, useAccount, watchPlay } from '../lib/cloud.js'
import { ask } from '../lib/dialog.js'
import { _t, locale } from '../lib/i18n.js'
import { readLocal, useShared, writeLocal } from '../lib/store.js'

export const playTime = (ms) => new Date(ms).toLocaleString(locale(), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })

/** Invitation for casual play, opened from its link: anybody types a name and says yes; the organiser runs the list. */
export default function Join({ id }) {
  const me = useAccount()
  const [x, setX] = useState(null)             // { play, players } from watchPlay
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [typed, setTyped] = useState(null)
  const [link, setLink] = useState(false)
  // the places taken from this phone: { [invitation]: [{ nr, name, secret }] }
  const [mineAll, setMineAll] = useShared('casual.places', {})
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20000); return () => clearInterval(t) }, [])
  useEffect(() => {
    let stop = null, gone = false
    startCloud(true).then(() => watchPlay(id, (v) => !gone && setX(v), (e) => !gone && setErr(e.message))).then((f) => { if (gone) f(); else stop = f }, (e) => !gone && setErr(e.message))
    return () => { gone = true; stop?.() }
  }, [id])
  if (!x) return <PageState kind={err ? 'error' : 'loading'}>{err}</PageState>
  const { play, players } = x
  if (!play) return <PageState kind="empty" title={_t('This invitation does not exist any more')}>{_t('Ask the organiser for a new link.')}</PageState>
  const state = playState(play, now)
  const owner = !!me.user && me.user.uid === play.owner
  const run = async (fn) => {
    setBusy(true); setErr('')
    try { await fn() } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  // the organiser may have removed the name meanwhile
  const mine = (mineAll[id] || []).filter((m) => players.some((p) => p.nr === m.nr && p.name === m.name))
  const keep = (list) => setMineAll((all) => ({ ...all, [id]: list }))
  const name = typed ?? (owner || mine.length ? '' : me.profile?.name || '')
  const problem = joinProblem(play, players, name)
  const accept = (e) => {
    e.preventDefault()
    if (problem) { setErr(problem); return }
    run(async () => { const p = await takePlace(play, players, name); if (!owner) keep([...mine, p]); setTyped('') })
  }
  const leave = async (m) => { if (await ask(_t('Take {0} off the list?', [m.name]), { danger: true, ok: _t('Take off'), cancel: _t('Back') })) run(async () => { await leavePlace(id, m); keep(mine.filter((p) => p !== m)) }) }
  const remove = async (p) => { if (await ask(_t('Take {0} off the list?', [p.name]), { danger: true, ok: _t('Take off'), cancel: _t('Back') })) run(() => removePlace(id, p.nr)) }
  const start = async () => {
    if (state === 'open') await savePlay(id, { open: false })
    writeLocal('casual.draft', { play: id, name: play.name, names: uniqueNames(players) })
    go('/padel')
  }
  const drop = async () => { if (await ask(_t('Delete this invitation and the names in it?'), { danger: true, ok: _t('Delete') })) run(async () => { await dropPlay(id); go('/padel') }) }
  const canAdd = state === 'open' || (owner && state === 'closed')
  return (
    <div className="signup join">
      <section className="mode-hero cup-hero"><h1>{play.name}</h1></section>
      <section className="panel su-info">
        <p><Icon name="clock" size={18} /><span>{playTime(play.start)}</span></p>
        {play.venue && <p><Icon name="pin" size={18} /><span>{play.venue}</span></p>}
        <p><Icon name="users" size={18} /><span>{_t('{0} of {1} players', [players.length, play.max])}</span></p>
        {state === 'ready' && <><p>{_t('The matches are ready.')}</p>
          <a className="btn primary su-wide" href={`#/${owner && readLocal(`tournament:${play.tournament}`) ? 'padel' : 'view'}/${play.tournament}`}>{_t('See matches and scores')}</a></>}
        {owner && state === 'open' && <button className="primary su-wide" onClick={() => setLink(true)}>{_t('Send the link to the players')}</button>}
      </section>
      {mine.length > 0 && state !== 'ready' && (
        <section className="panel"><h2>{_t('You are on the list')}</h2>
          {mine.map((m) => <div key={m.nr} className="su-row"><div className="su-grow"><b>{m.name}</b></div>
            {m.secret && <button className="link danger" disabled={busy} onClick={() => leave(m)}>{_t('I can not come')}</button>}</div>)}
          {mine.some((m) => !m.secret) && <p className="muted">{_t('Can you not come? Tell the organiser.')}</p>}
        </section>
      )}
      {state === 'closed' && !owner && <section className="panel"><p>{_t('The organiser takes no more players.')}</p></section>}
      {canAdd && (
        <form className="panel" onSubmit={accept}>
          <h2>{owner ? _t('Add a player yourself') : mine.length ? _t('Bring somebody along') : _t('Do you play?')}</h2>
          <label>{owner || mine.length ? _t('Name of the player') : _t('Your name')}<input value={name} maxLength={30} autoComplete={owner || mine.length ? 'off' : 'name'} onChange={(e) => { setTyped(e.target.value); setErr('') }} /></label>
          {!owner && <p className="muted">{_t('No account needed. Everybody with this link sees your name. This is casual play: nothing counts for your level or history.')}</p>}
          <button className={`su-wide ${owner ? '' : 'primary'}`} disabled={busy}>{busy ? _t('Sending…') : owner || mine.length ? _t('Put on the list') : _t('Yes, I play')}</button>
        </form>
      )}
      {err && <div className="error" role="alert">{err}</div>}
      <section className="panel"><h2>{_t('Players')}</h2>
        {!players.length && <p className="muted">{_t('Nobody yet.')}</p>}
        <ul className="plain su-list">{players.map((p) => <li key={p.nr} className="su-row"><div className="su-grow">{p.name}</div>
          {owner && state !== 'ready' && <button className="wz-icon danger" disabled={busy} aria-label={_t('Remove {0}', [p.name])} onClick={() => remove(p)}><Icon name="close" size={18} /></button>}</li>)}</ul>
      </section>
      {owner && (
        <section className="panel"><h2>{_t('Organiser')}</h2>
          {state !== 'ready' && <>
            <button className="primary su-wide" disabled={busy || players.length < 4} onClick={() => run(start)}>{_t('Create the tournament with these names')}</button>
            {players.length < 4 && <p className="muted">{_t('At least 4 players are needed.')}</p>}
            {play.start > now && <button className="su-wide" disabled={busy} onClick={() => run(() => savePlay(id, { open: !play.open }))}>{play.open ? _t('Take no more players') : _t('Open the invitation again')}</button>}
          </>}
          <button className="link danger" disabled={busy} onClick={drop}>{_t('Delete invitation')}</button>
        </section>
      )}
      {link && <ShareLink title={_t('{0}, {1}. Do you play?', [play.name, playTime(play.start)])} url={playLink(id)} onClose={() => setLink(false)}
        note={_t('Everybody with this link sees the list and says yes with a name, without an account.')} />}
    </div>
  )
}
