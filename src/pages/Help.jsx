import { useEffect, useState } from 'react'
import { go } from '../App.jsx'
import { PageState } from '../components/ui.jsx'
import { checkHelpLink, startCloud, startHelping } from '../lib/cloud.js'
import { _t } from '../lib/i18n.js'

/** Organiser link of a casual tournament: whoever opens it can run the tournament, also without an account. */
export default function Help({ id, token }) {
  const [found, setFound] = useState(null)
  const [err, setErr] = useState('')
  useEffect(() => {
    let gone = false
    startCloud(true).then(() => checkHelpLink(id, token)).then((x) => !gone && setFound(x), (e) => !gone && setErr(e.message))
    return () => { gone = true }
  }, [id, token])
  if (!found) return <PageState kind={err ? 'error' : 'loading'}>{err}</PageState>
  return (
    <div className="panel">
      <h1>{_t('Help run “{0}”', [found.t.name])}</h1>
      {found.t.finished ? <><p>{_t('This tournament is finished. The scores can only be watched.')}</p><a className="btn primary su-wide" href={`#/view/${id}`}>{_t('See matches and scores')}</a></> : <>
        <p>{_t('You can enter scores and change the players, the rounds and the settings from this phone. No account needed.')}</p>
        <p className="muted">{_t('Everybody with this link can do the same, so only pass it on to people who help.')}</p>
        <button className="primary su-wide" onClick={() => { startHelping(found, token); go(`/padel/${id}`) }}>{_t('Start helping')}</button></>}
    </div>
  )
}
