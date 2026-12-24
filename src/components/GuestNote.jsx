import { useAccount } from '../lib/cloud.js'
import { ask } from '../lib/dialog.js'
import { dropGuest, guestRows } from '../lib/guestPlay.js'
import { readLocal, useShared } from '../lib/store.js'
import { _t } from '../lib/i18n.js'

/** Casual play without an account: says that nothing is kept. id: only on the page of a tournament made as a guest. */
export default function GuestNote({ id = null }) {
  const { user } = useAccount()
  const [list] = useShared('tournaments', [])
  if (user || (id && !list.some((x) => x.id === id && x.guest))) return null
  return (
    <div className="hint guest-note">{_t('You play without an account: only the current tournament stays on this device, there is no history.')}{' '}
      <a href="#/account?tab=register"><b>{_t('Create account')}</b></a> {_t('or')} <a href="#/account"><b>{_t('log in')}</b></a> {_t('to keep your results.')}</div>
  )
}

/** Before a guest starts a new tournament the previous one of that kind goes. Resolves to false when he keeps it. */
export async function replaceGuest(kind) {
  const rows = guestRows(readLocal('tournaments', []), kind)
  if (!rows.length) return true
  const running = rows.find((x) => !readLocal(`tournament:${x.id}`)?.finished)
  if (running && !(await ask(_t('Without an account only one tournament is kept. Start a new one and delete “{0}”?', [running.name]), { danger: true, ok: _t('Start new') }))) return false
  dropGuest(rows)
  return true
}
