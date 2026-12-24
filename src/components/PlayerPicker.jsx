// A player field that only accepts registered Viborix accounts (Ranked, Ranked Team, rated tournaments).
// Typing part of a name lists every account that contains it ("adi" → Adi, Adinda, Rahadi); picking one fills in the
// exact account name. A typed name that is not an account stays marked until a player is picked from the list.
import { useId, useState } from 'react'
import { useAccount } from '../lib/cloud.js'
import { accountNamed, pickPlayers, showsRating } from '../lib/social.js'
import { Level } from './ui.jsx'
import { _t } from '../lib/i18n.js'

export default function PlayerPicker({ value, onChange, pool, taken = [], ratings = {}, placeholder = _t('Search a registered player'), label, disabled = false }) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()
  const chosen = accountNamed(pool, value)
  const list = open && !chosen ? pickPlayers(pool, value, { taken }) : []
  const pick = (p) => { onChange(p.name); setOpen(false); setActive(0) }
  const key = (e) => {
    if (e.key === 'ArrowDown' && list.length) { e.preventDefault(); setOpen(true); setActive((active + 1) % list.length) }
    else if (e.key === 'ArrowUp' && list.length) { e.preventDefault(); setActive((active - 1 + list.length) % list.length) }
    else if (e.key === 'Enter' && list[active]) { e.preventDefault(); pick(list[active]) }
    else if (e.key === 'Escape') setOpen(false)
  }
  const viewer = useAccount().user?.uid
  const level = (p) => ratings[p.id]?.rating
  const where = (p) => (p.visibility !== 'private' && p.city ? p.city : '')
  if (chosen) {
    return (
      <span className="picker picked">
        <span><b>{chosen.name}</b>{level(chosen) && <> <Level value={level(chosen)} tierOnly={!showsRating(chosen, viewer)} /></>}{where(chosen) && <span className="muted"> · {where(chosen)}</span>}</span>
        {!disabled && <button type="button" className="link" aria-label={_t('Change {0}', [chosen.name])} onClick={() => { onChange(''); setOpen(true) }}>{_t('Change')}</button>}
      </span>
    )
  }
  const typed = value.trim()
  return (
    <span className="picker">
      <input type="search" value={value} placeholder={placeholder} aria-label={label} autoComplete="off" disabled={disabled}
        role="combobox" aria-expanded={list.length > 0} aria-controls={`${id}-list`} aria-autocomplete="list"
        aria-invalid={typed ? 'true' : undefined}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(0) }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onKeyDown={key} />
      {list.length > 0 && (
        <span className="picker-list" role="listbox" id={`${id}-list`}>
          {list.map((p, i) => (
            <button type="button" key={p.id} role="option" aria-selected={i === active} className={i === active ? 'on' : ''}
              onMouseDown={(e) => e.preventDefault()} onClick={() => pick(p)}>
              <span><b>{p.name}</b>{where(p) && <span className="muted"> · {where(p)}</span>}</span>{level(p) && <Level value={level(p)} tierOnly={!showsRating(p, viewer)} />}
            </button>
          ))}
        </span>
      )}
      {open && typed && !list.length && <span className="picker-none muted">{_t('No registered player with “')}{typed}{_t('”. They need their own Viborix account first.')}</span>}
      {!open && typed && <span className="picker-none muted">{_t('Pick a player from the list.')}</span>}
    </span>
  )
}
