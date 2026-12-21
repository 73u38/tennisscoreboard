// The feature switches of the app (config/features), watched once for the whole app and remembered on the device,
// so the menu does not flash features that are off while the app starts.
import { useEffect, useState } from 'react'
import { watchFeatures } from './cloud.js'
import { readLocal, writeLocal } from './store.js'
import { cleanOff } from './features.js'

let off = cleanOff(readLocal('features.off', []))
let started = false
const listeners = new Set()

function start() {
  if (started) return
  started = true
  watchFeatures((list) => {
    off = cleanOff(list)
    writeLocal('features.off', off)
    listeners.forEach((f) => f(off))
  }).catch(() => { started = false })
}

/** Keys of the features that are off for everybody (see FEATURES in features.js). */
export function useFeaturesOff() {
  const [list, setList] = useState(off)
  useEffect(() => { listeners.add(setList); start(); return () => listeners.delete(setList) }, [])
  return list
}
