// Cities for the dropdowns (profile city, player search, venues): the larger Indonesian padel cities, plus every city that
// a venue, a city brand or a player already uses. The profile city also picks the city brand (e.g. Surabaya → Startomic).
import { cityKey, cleanCity } from './booking.js'

export const CITIES = ['Bali', 'Balikpapan', 'Bandung', 'Banjarmasin', 'Batam', 'Bekasi', 'Bogor', 'Denpasar', 'Depok', 'Jakarta',
  'Jakarta Barat', 'Jakarta Pusat', 'Jakarta Selatan', 'Jakarta Timur', 'Jakarta Utara', 'Makassar', 'Malang', 'Manado', 'Medan',
  'Palembang', 'Pekanbaru', 'Semarang', 'Sidoarjo', 'Solo', 'Surabaya', 'Tangerang', 'Tangerang Selatan', 'Yogyakarta']

const title = (c) => cleanCity(c).replace(/\b\p{L}/gu, (x) => x.toUpperCase())

/** Sorted list of city names without doubles (case-insensitive): the fixed list plus the extra names given. */
export function cityOptions(...extra) {
  const out = new Map(CITIES.map((c) => [cityKey(c), c]))
  for (const c of extra.flat()) if (cityKey(c) && !out.has(cityKey(c))) out.set(cityKey(c), title(c))
  return [...out.values()].sort((a, b) => a.localeCompare(b))
}

/** Cities where public players live, with how many: [[city, count], …], most players first. */
export function playerCities(players) {
  const n = new Map()
  for (const p of players) {
    if (p.deleted || p.visibility === 'private' || !cityKey(p.city)) continue
    const k = cityKey(p.city)
    n.set(k, [n.get(k)?.[0] || title(p.city), (n.get(k)?.[1] || 0) + 1])
  }
  return [...n.values()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}
