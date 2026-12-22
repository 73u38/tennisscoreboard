// Small stand-ins for older TV browsers (Samsung / LG sets up to 2023 run Chromium 85-94). Without structuredClone the big
// screen drew the first score and then stopped following. Imported first in main.jsx; a browser that has them keeps its own.

/** Copy of plain data (objects, arrays, dates, undefined values), as the app uses structuredClone. */
export function clonePlain(v) {
  if (v === null || typeof v !== 'object') return v
  if (v instanceof Date) return new Date(v.getTime())
  if (Array.isArray(v)) return v.map(clonePlain)
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clonePlain(x)]))
}

function at(i) {
  const n = Math.trunc(i) || 0
  return this[n < 0 ? this.length + n : n]
}
const add = (obj, name, value) => { if (!obj[name]) Object.defineProperty(obj, name, { value, writable: true, configurable: true }) }

export function patch({ root = globalThis, arr = Array.prototype, str = String.prototype, obj = Object } = {}) {
  add(root, 'structuredClone', clonePlain)
  add(arr, 'at', at)
  add(str, 'at', at)
  add(str, 'replaceAll', function replaceAll(from, to) { return from instanceof RegExp ? this.replace(from, to) : this.split(from).join(to) })
  add(obj, 'hasOwn', (o, k) => Object.prototype.hasOwnProperty.call(o, k))
}
patch()
