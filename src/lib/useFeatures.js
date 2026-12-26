// The feature switches of the app (config/features), watched once for the whole app and remembered on the device,
// so the menu does not flash features that are off while the app starts.
import { useEffect, useState } from 'react'
import { useAccount, watchFeatures } from './cloud.js'
import { readLocal, writeLocal } from './store.js'
import { cleanOff, cleanOn, trialOn } from './features.js'

let state = { off: cleanOff(readLocal('features.off', [])), on: cleanOn(readLocal('features.on', [])) }
let started = false
const listeners = new Set()

function start() {
  if (started) return
  started = true
  watchFeatures(({ off, on }) => {
    state = { off: cleanOff(off), on: cleanOn(on) }
    writeLocal('features.off', state.off)
    writeLocal('features.on', state.on)
    listeners.forEach((f) => f(state))
  }).catch(() => { started = false })
}

function useFeatureState() {
  const [s, setS] = useState(state)
  useEffect(() => { setS(state); listeners.add(setS); start(); return () => listeners.delete(setS) }, [])
  return s
}

/** Keys of the features that are off for everybody (see FEATURES in features.js). */
export const useFeaturesOff = () => useFeatureState().off

/** Keys of the trials that are on for everybody (see TRIALS in features.js). */
export const useTrialsOn = () => useFeatureState().on

/** The new design (trial "design"): on for everybody, or this viewer is an administrator. */
export function useNewDesign() {
  const on = useTrialsOn()
  const { admin } = useAccount()
  return trialOn('design', on, !!admin)
}
