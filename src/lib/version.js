/** true when version a is newer than b ('2.24.0' > '2.23.1'). */
export function newer(a, b) {
  const p = (v) => String(v || '').split('.').map((x) => parseInt(x, 10) || 0)
  const [x, y] = [p(a), p(b)]
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0)
  return false
}
