// Partner venues, watched once for the whole app (anybody can read them, no account needed).
import { useEffect, useState } from 'react'
import { watchVenues } from './cloud.js'
import { readLocal, writeLocal } from './store.js'

let venues = readLocal('venues', [])
let started = false
const listeners = new Set()

function start() {
  if (started) return
  started = true
  watchVenues((list) => {
    venues = list
    writeLocal('venues', list)
    listeners.forEach((f) => f(list))
  }).catch(() => { started = false })
}

/** All partner venues (also inactive ones; filter with v.active). enabled false: only the saved copy, no download. */
export function useVenues(enabled = true) {
  const [list, setList] = useState(venues)
  useEffect(() => {
    listeners.add(setList)
    if (enabled) start()
    return () => listeners.delete(setList)
  }, [enabled])
  return list
}
