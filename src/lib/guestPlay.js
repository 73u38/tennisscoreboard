// Casual play without an account (owner 2026-12-24): anybody may play, but only registered players keep a history.
// A tournament made without an account is marked guest in the list of this device. It survives closing the app while it
// is played; it goes when the next one starts, or a day after it was finished. Logging in keeps it (the mark is removed).
// Tournaments from before 2.81.0 have no mark and are never removed here.
import { readLocal, removeLocal, writeLocal } from './store.js'

export const GUEST_KEEP = 24 * 3600000

const kindOf = (x) => x.kind || 'casual'

/** Guest tournaments of this kind that are still on this device (the list rows). */
export const guestRows = (list, kind) => list.filter((x) => x.guest && !x.owner && kindOf(x) === kind)

/** True when a finished guest tournament is old enough to go. t: the tournament (null = already gone). */
export const guestExpired = (t, now = Date.now()) => !t || (!!t.finished && now - Date.parse(t.finished) > GUEST_KEEP)

/** Removes these rows and their tournaments from the device; returns the new list. */
export function dropGuest(rows) {
  const ids = new Set(rows.map((x) => x.id))
  ids.forEach((id) => removeLocal(`tournament:${id}`))
  const list = readLocal('tournaments', []).filter((x) => !ids.has(x.id))
  writeLocal('tournaments', list)
  return list
}

/** At the start of the app and after every login: a player with an account keeps what he played as a guest, a guest
 *  loses what he finished more than a day ago. */
export function tidyGuest(loggedIn, now = Date.now()) {
  const list = readLocal('tournaments', [])
  if (!list.some((x) => x.guest || x.helper)) return
  if (loggedIn) { writeLocal('tournaments', list.map(({ guest, ...x }) => x)); return }   // eslint-disable-line no-unused-vars
  // helper: run through the organiser link of somebody else (2.93.0)
  const old = list.filter((x) => ((x.guest && !x.owner) || x.helper) && guestExpired(readLocal(`tournament:${x.id}`), now))
  if (old.length) dropGuest(old)
}
