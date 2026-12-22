// City brands, watched once for the whole app, and the brand of this device (home city of the account, or an
// administrator's preview). The look of the app follows it: logo, colours and the name of the team mode.
import { useEffect, useState } from 'react'
import { useAccount, watchBrands } from './cloud.js'
import { readLocal, writeLocal } from './store.js'
import { MODE_NAME } from './brand.js'
import { brandFor, formatInfo, venueBrand } from './brandRules.js'
import { bookingLegs } from './booking.js'
import { teamBestOf, teamSets } from './rating.js'

let brands = readLocal('brands', [])
let started = false
const listeners = new Set()
let preview = readLocal('brand.preview', '')
const previewers = new Set()

function start() {
  if (started) return
  started = true
  watchBrands((list) => {
    brands = list
    writeLocal('brands', list)
    listeners.forEach((f) => f(list))
  }).catch(() => { started = false })
}

/** All brands (also drafts; the Admin panel shows them all). */
export function useBrands() {
  const [list, setList] = useState(brands)
  useEffect(() => { listeners.add(setList); start(); return () => listeners.delete(setList) }, [])
  return list
}

/** Administrators: look at the app as a player of this brand would ('' = off). Only on this device. */
export function setBrandPreview(id) {
  preview = id || ''
  writeLocal('brand.preview', preview)
  previewers.forEach((f) => f(preview))
}
export function useBrandPreview() {
  const [p, setP] = useState(preview)
  useEffect(() => { previewers.add(setP); return () => previewers.delete(setP) }, [])
  return p
}

/** The brand of this device, or null (plain Viborix). */
export function useBrand() {
  const list = useBrands()
  const me = useAccount()
  const p = useBrandPreview()
  return brandFor(list, me.profile?.city, { admin: me.admin, preview: p })
}

/** Name of the team mode on this device: the brand's name, else Startomic. */
export function useModeName() {
  const b = useBrand()
  return b ? b.name : MODE_NAME
}

/** How a booking is played: the format as named and ruled by the brand of the venue's city (draft brands do not count),
 *  with the rounds that were booked. Returns (booking) => format info (see formatInfo) or null. */
export function useBookingFormat(venues) {
  const ruling = useBrands().filter((b) => b.status !== 'draft')
  return (b) => {
    if (!b) return null
    const brand = venueBrand(venues.find((v) => v.id === b.venue), ruling)
    const info = formatInfo(b.format, brand)
    if (!info) return null
    const legs = bookingLegs(b)
    return { ...info, legs, hours: b.hours, sets: teamSets(info.size, legs), bestOf: teamBestOf(info.size, legs), brand: brand?.id || '' }
  }
}
