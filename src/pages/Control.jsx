import { useEffect, useState } from 'react'
import ResultCard from '../components/ResultCard.jsx'
import { matchCard } from '../lib/card.js'
import ShareLink from '../components/ShareLink.jsx'
import { boardLink, saveBoard, useAccount } from '../lib/cloud.js'
import { newId } from '../lib/padel.js'
import RulesForm from '../components/RulesForm.jsx'
import ScoreBug, { THEMES } from '../components/ScoreBug.jsx'
import { PRESETS, decisivePoint, newMatch, point, setsWon } from '../lib/scoring.js'
import { isNative, tap, useKeepAwake } from '../lib/native.js'
import { remoteUrl, saveRemoteUrl, useShared } from '../lib/store.js'
import { ask } from '../lib/dialog.js'

export default function Control({ query }) {
  const board = query.board || 'main'
  const [state, setState] = useShared(`board:${board}`, null)
  const [setup, setSetup] = useState(() => ({ names: ['Player 1', 'Player 2'], ...PRESETS.tennis, superTo: 10 }))
  const savedRemote = remoteUrl()
  const [remote, setRemote] = useState(savedRemote)
  const [remoteErr, setRemoteErr] = useState('')
  const [copied, setCopied] = useState(false)
  const match = state?.match
  useKeepAwake()
  const overlayUrl = `${window.location.origin}${window.location.pathname}#/overlay?board=${encodeURIComponent(board)}`
    + (savedRemote ? `&remote=${encodeURIComponent(savedRemote)}` : '')

  const me = useAccount()
  const [link, setLink] = useState(null)
  const [shareErr, setShareErr] = useState('')
  const [card, setCard] = useState(null)
  const shareId = state?.shareId
  useEffect(() => {
    if (!shareId || !me.user || !state.match) return undefined
    const t = setTimeout(() => saveBoard(shareId, state).then(() => setShareErr(''), () => setShareErr('The shared score is not updated: no connection')), 400)
    return () => clearTimeout(t)
  }, [shareId, me.user, state])
  const share = async () => {
    if (!me.user) { setShareErr('Log in to share a link'); return }
    const id = shareId || newId('b')
    if (!shareId && !(await ask('Create a public link? Anyone with the link can see the names and the score.'))) return
    try { await saveBoard(id, state); patch({ shareId: id }); setLink(boardLink(id)); setShareErr('') } catch (e) { setShareErr(e.message) }
  }
  const start = () => {
    const { names, ...config } = setup
    setState({ match: newMatch(config, names), history: [], theme: state?.theme || (config.sport === 'padel' ? 'padel' : 'grass'),
      title: state?.title || '', hidden: false })
  }
  const score = (p) => {
    tap()
    setState((s) => (s && s.match.winner === null
      ? { ...s, match: point(s.match, p), history: [...s.history.slice(-300), s.match] } : s))
  }
  const undo = () => setState((s) => (s && s.history.length ? { ...s, match: s.history[s.history.length - 1], history: s.history.slice(0, -1) } : s))
  const patch = (p) => setState((s) => ({ ...s, ...p }))
  // remove the match from this board: the overlay (OBS) becomes empty and transparent again
  const clear = async () => {
    if (match.winner === null && match.pointsPlayed > 0 && !(await ask('Delete this match? The score is not finished.', { danger: true, ok: 'Delete' }))) return
    setState((s) => ({ match: null, history: [], theme: s?.theme, title: s?.title || '' })); setCard(null); setLink(null)
  }

  useEffect(() => {
    const k = (e) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') score(0)
      else if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'l') score(1)
      else if (e.key === 'Backspace' || e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })

  const w = match ? setsWon(match) : [0, 0]
  return (
    <div className="control">
      {match ? (
        <div className="panel">
          <div className="preview"><ScoreBug match={match} theme={state.theme} title={state.title} /></div>
          {decisivePoint(match) && <div className="hint">Decisive point — the receiving side chooses the side to receive.</div>}
          {match.changeEnds && <div className="hint">Change ends.</div>}
          <div className="big-buttons">
            {[0, 1].map((p) => (
              <button key={p} className="point" disabled={match.winner !== null} onClick={() => score(p)}>
                <small>Point</small>{match.names[p]}<small>sets {w[p]}</small>
              </button>
            ))}
          </div>
          <div className="row">
            <button onClick={undo} disabled={!state.history.length}>↶ Undo</button>
            <button onClick={share}>🔗 Share live score</button>
            {match.sets.length > 0 && <button onClick={() => setCard(matchCard({ title: state.title || 'Match result', subtitle: match.config.sport === 'padel' ? 'Padel' : 'Tennis', a: [match.names[0]], b: [match.names[1]],
              sets: match.sets.map((x) => (x.super && x.tb ? x.tb : x.games)), result: match.winner }))}>🖼 Result card</button>}
            {shareErr && <span className="error">{shareErr}</span>}
            <button disabled={match.pointsPlayed > 0} onClick={() => patch({ match: { ...match, server: 1 - match.server } })}>Switch first server</button>
            <span className="muted keys">Keys: A / ← point left · L / → point right · Z undo</span>
          </div>
          <h3>Overlay</h3>
          <div className="row">
            <label>Theme
              <select value={state.theme} onChange={(e) => patch({ theme: e.target.value })}>
                {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label>Title (optional)<input value={state.title} onChange={(e) => patch({ title: e.target.value })} placeholder="Club final · Court 1" /></label>
          </div>
          <div className="row">
            <button onClick={() => patch({ hidden: !state.hidden })}>{state.hidden ? '👁 Show overlay' : '🙈 Hide overlay'}</button>
            <button className="danger" onClick={clear}>🗑 Delete match &amp; overlay</button>
            {state.hidden && <span className="muted">The overlay is hidden on the stream.</span>}
          </div>
          {!isNative && <div className="row">
            <input readOnly value={overlayUrl} onFocus={(e) => e.target.select()} />
            <button onClick={() => { navigator.clipboard?.writeText(overlayUrl); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? 'Copied' : 'Copy URL'}</button>
            <a className="btn" href={overlayUrl} target="_blank" rel="noreferrer">Open</a>
          </div>}
          <p className="muted">{isNative ? 'To show this score on a stream, set the same remote database below and in the web version, then add the web overlay to OBS.' : <>In OBS add this URL as a <b>Browser Source</b> (transparent background). To control from the same PC,
            open this control page as an OBS <b>Custom Browser Dock</b> — both share the same storage. For a phone or a second
            computer, set a remote database below: the overlay URL then includes it, so the OBS source syncs on its own.</>}</p>
        </div>
      ) : <div className="panel muted">Set the names and rules, then press <b>Start match</b>.</div>}

      <details className="panel setup" open={!match}>
        <summary><b>New match</b></summary>
        <div className="row">
          {[0, 1].map((p) => (
            <label key={p}>{p === 0 ? 'Side A' : 'Side B'}
              <input value={setup.names[p]} onChange={(e) => { const n = [...setup.names]; n[p] = e.target.value; setSetup({ ...setup, names: n }) }} />
            </label>
          ))}
        </div>
        <RulesForm value={setup} onChange={(v) => setSetup({ ...v, names: setup.names })} />
        <button className="primary" onClick={async () => (!match || match.winner !== null || await ask('Start a new match? The current score is replaced.', { ok: 'New match' })) && start()}>
          Start match
        </button>
      </details>

      {card && <ResultCard data={card} url={shareId ? boardLink(shareId) : null} onClose={() => setCard(null)} />}
      {link && <ShareLink title={state.title || `${match.names[0]} vs ${match.names[1]}`} url={link} onClose={() => setLink(null)} />}
      <details className="panel">
        <summary>Remote sync (optional)</summary>
        <p className="muted">Paste a Firebase Realtime Database URL (e.g. <code>https://your-project-default-rtdb.firebaseio.com</code>).
          The score of Match control and the overlay then sync through it, on any device; nothing else is sent there. Use database
          rules that limit writes — anyone with the URL can otherwise change the score.</p>
        {savedRemote && <p className="muted">Connected to <b>{savedRemote}</b></p>}
        <div className="row">
          <input value={remote} onChange={(e) => { setRemote(e.target.value); setRemoteErr('') }} placeholder="https://…firebaseio.com" />
          <button onClick={() => {
            if (remote.trim() && !saveRemoteUrl(remote)) { setRemoteErr('Only a Firebase Realtime Database address (…firebaseio.com or …firebasedatabase.app) can be used'); return }
            if (!remote.trim()) saveRemoteUrl('')
            window.location.reload()
          }}>Save & reload</button>
          {savedRemote && <button onClick={() => { saveRemoteUrl(''); window.location.reload() }}>Disconnect</button>}
        </div>
        {remoteErr && <div className="error">{remoteErr}</div>}
      </details>
    </div>
  )
}
