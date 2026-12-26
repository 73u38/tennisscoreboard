import { useEffect, useState } from 'react'
import ResultCard from '../components/ResultCard.jsx'
import { matchCard } from '../lib/card.js'
import ShareLink from '../components/ShareLink.jsx'
import { boardLink, saveBoard, useAccount } from '../lib/cloud.js'
import { newId } from '../lib/padel.js'
import RulesForm from '../components/RulesForm.jsx'
import ScoreBug, { THEMES } from '../components/ScoreBug.jsx'
import ScorePad from '../components/ScorePad.jsx'
import Icon from '../components/Icon.jsx'
import { PRESETS, decisivePoint, newMatch, point, setsWon } from '../lib/scoring.js'
import { isNative, tap, useKeepAwake } from '../lib/native.js'
import { useShared } from '../lib/store.js'
import { ask } from '../lib/dialog.js'
import { _t } from '../lib/i18n.js'
import { useFeaturesOff, useNewDesign } from '../lib/useFeatures.js'

export default function Control({ query }) {
  const fresh = useNewDesign()
  const board = query.board || 'main'
  const [state, setState] = useShared(`board:${board}`, null)
  const [setup, setSetup] = useState(() => ({ names: [_t('Player 1'), _t('Player 2')], ...PRESETS.tennis, superTo: 10 }))
  const [copied, setCopied] = useState(false)
  const match = state?.match
  useKeepAwake()
  const overlayUrl = `${window.location.origin}${window.location.pathname}#/overlay?board=${encodeURIComponent(board)}`

  const me = useAccount()
  // overlay turned off in Admin panel → Features: no overlay link or OBS help (administrators still see them)
  const featuresOff = useFeaturesOff()
  const overlayOn = !!me.admin || !featuresOff.includes('overlay')
  const [link, setLink] = useState(null)
  const [shareErr, setShareErr] = useState('')
  const [card, setCard] = useState(null)
  const shareId = state?.shareId
  useEffect(() => {
    if (!shareId || !me.user || !state.match) return undefined
    const t = setTimeout(() => saveBoard(shareId, state).then(() => setShareErr(''), () => setShareErr(_t('The shared score is not updated: no connection'))), 400)
    return () => clearTimeout(t)
  }, [shareId, me.user, state])
  const share = async () => {
    if (!me.user) { setShareErr(_t('Log in to share a link')); return }
    const id = shareId || newId('b')
    if (!shareId && !(await ask(_t('Create a public link? Anyone with the link can see the names and the score.')))) return
    try { await saveBoard(id, state); patch({ shareId: id }); setLink(boardLink(id)); setShareErr('') } catch (e) { setShareErr(e.message) }
  }
  const start = () => {
    const { names, ...config } = setup
    setState({ match: newMatch(config, names), history: [], theme: state?.theme || (config.sport === 'padel' ? 'padel' : 'grass'),
      title: state?.title || '', hidden: false })
    if (fresh) window.scrollTo(0, 0)   // the form is below the score buttons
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
    if (match.winner === null && match.pointsPlayed > 0 && !(await ask(_t('Delete this match? The score is not finished.'), { danger: true, ok: _t('Delete') }))) return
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
  const showCard = () => setCard(matchCard({ title: state.title || _t('Match result'), subtitle: match.config.sport === 'padel' ? _t('Padel') : _t('Tennis'), a: [match.names[0]], b: [match.names[1]],
              sets: match.sets.map((x) => (x.super && x.tb ? x.tb : x.games)), result: match.winner }))
  // the overlay settings: below the buttons, or folded away in the new design
  const overlayPart = match && (
    <>
      <h3>{_t('Overlay')}</h3>
      <div className="row">
        <label>{_t('Theme')}
          <select value={state.theme} onChange={(e) => patch({ theme: e.target.value })}>
            {Object.entries(THEMES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>{_t('Title (optional)')}<input value={state.title} onChange={(e) => patch({ title: e.target.value })} placeholder={_t('Club final · Court 1')} /></label>
      </div>
      <div className="row">
        <button onClick={() => patch({ hidden: !state.hidden })}>{state.hidden ? _t('👁 Show overlay') : _t('🙈 Hide overlay')}</button>
        <button className="danger" onClick={clear}>{_t('🗑 Delete match & overlay')}</button>
        {state.hidden && <span className="muted">{_t('The overlay is hidden on the stream.')}</span>}
      </div>
      {!isNative && overlayOn && <div className="row">
        <input readOnly value={overlayUrl} onFocus={(e) => e.target.select()} />
        <button onClick={() => { navigator.clipboard?.writeText(overlayUrl); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>{copied ? _t('Copied') : _t('Copy URL')}</button>
        <a className="btn" href={overlayUrl} target="_blank" rel="noreferrer">{_t('Open')}</a>
      </div>}
      {overlayOn && <p className="muted">{isNative ? _t('To show this score on a stream, set the same remote database below and in the web version, then add the web overlay to OBS.') : <>{_t('In OBS add this URL as a')} <b>{_t('Browser Source')}</b> {_t('(transparent background). To control from the same PC, open this control page as an OBS')} <b>{_t('Custom Browser Dock')}</b> {_t('— both share the same storage. For a phone or a second computer, set a remote database below: the overlay URL then includes it, so the OBS source syncs on its own.')}</>}</p>}
    </>
  )
  return (
    <div className="control">
      {match && fresh ? (
        <div className="score-page">
          <ScorePad match={match} title={state.title} onPoint={score} />
          {decisivePoint(match) && <p className="sp-note">{_t('Decisive point — the receiving side chooses the side to receive.')}</p>}
          {match.changeEnds && <p className="sp-note">{_t('Change ends.')}</p>}
          <div className="sp-actions">
            <button onClick={undo} disabled={!state.history.length}><Icon name="undo" /> {_t('Undo point')}</button>
            {match.winner !== null ? <button className="primary" onClick={showCard}><Icon name="image" /> {_t('Result card')}</button>
              : <button onClick={share}><Icon name="share" /> {_t('Share')}</button>}
          </div>
          {match.pointsPlayed === 0 && <button className="sp-server" onClick={() => patch({ match: { ...match, server: 1 - match.server } })}><Icon name="repeat" /> {_t('Switch first server')}</button>}
          {shareErr && <p className="error">{shareErr}</p>}
          <p className="muted keys">{_t('Keys: A / ← point left · L / → point right · Z undo')}</p>
          <details className="sp-more">
            <summary>{_t('Overlay and more')}</summary>
            <div className="row">
              {match.winner !== null && <button onClick={share}><Icon name="share" /> {_t('Share')}</button>}
              {match.winner === null && match.sets.length > 0 && <button onClick={showCard}><Icon name="image" /> {_t('Result card')}</button>}
            </div>
            <div className="preview"><ScoreBug match={match} theme={state.theme} title={state.title} /></div>
            {overlayPart}
          </details>
        </div>
      ) : match ? (
        <div className="panel">
          <div className="preview"><ScoreBug match={match} theme={state.theme} title={state.title} /></div>
          {decisivePoint(match) && <div className="hint">{_t('Decisive point — the receiving side chooses the side to receive.')}</div>}
          {match.changeEnds && <div className="hint">{_t('Change ends.')}</div>}
          <div className="big-buttons">
            {[0, 1].map((p) => (
              <button key={p} className="point" disabled={match.winner !== null} onClick={() => score(p)}>
                <small>{_t('Point')}</small>{match.names[p]}<small>{_t('sets')} {w[p]}</small>
              </button>
            ))}
          </div>
          <div className="row">
            <button onClick={undo} disabled={!state.history.length}>{_t('↶ Undo')}</button>
            <button onClick={share}>{_t('🔗 Share live score')}</button>
            {match.sets.length > 0 && <button onClick={showCard}>{_t('🖼 Result card')}</button>}
            {shareErr && <span className="error">{shareErr}</span>}
            <button disabled={match.pointsPlayed > 0} onClick={() => patch({ match: { ...match, server: 1 - match.server } })}>{_t('Switch first server')}</button>
            <span className="muted keys">{_t('Keys: A / ← point left · L / → point right · Z undo')}</span>
          </div>
          {overlayPart}
        </div>
      ) : <div className="panel muted">{_t('Set the names and rules, then press')} <b>{_t('Start match')}</b>.</div>}

      <details className="panel setup" open={!match}>
        <summary><b>{_t('New match')}</b></summary>
        <div className="row">
          {[0, 1].map((p) => (
            <label key={p}>{p === 0 ? _t('Side A') : _t('Side B')}
              <input value={setup.names[p]} onChange={(e) => { const n = [...setup.names]; n[p] = e.target.value; setSetup({ ...setup, names: n }) }} />
            </label>
          ))}
        </div>
        <RulesForm value={setup} onChange={(v) => setSetup({ ...v, names: setup.names })} />
        <button className="primary" onClick={async () => (!match || match.winner !== null || await ask(_t('Start a new match? The current score is replaced.'), { ok: _t('New match') })) && start()}>
          {_t('Start match')}
        </button>
      </details>

      {card && <ResultCard data={card} url={shareId ? boardLink(shareId) : null} onClose={() => setCard(null)} />}
      {link && <ShareLink title={state.title || `${match.names[0]} vs ${match.names[1]}`} url={link} onClose={() => setLink(null)} />}
    </div>
  )
}
