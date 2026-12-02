import { useLayoutEffect, useRef } from 'react'

export const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/**
 * FLIP animation for lists that re-order (standings): children with data-k slide from their old place to the new one.
 * Returns a ref for the list element and, per key, how many places it moved since the last re-order (+ = up).
 */
export function useFlip(order) {
  const ref = useRef(null)
  const tops = useRef(new Map())
  const ranks = useRef(new Map())
  const moved = useRef(new Map())
  const sig = order.join('\u0001')
  const last = useRef(sig)
  if (last.current !== sig) {
    const now = new Map(order.map((k, i) => [k, i]))
    const m = new Map()
    for (const [k, i] of now) if (ranks.current.has(k) && ranks.current.get(k) !== i) m.set(k, ranks.current.get(k) - i)
    moved.current = m
    ranks.current = now
    last.current = sig
  } else if (!ranks.current.size) ranks.current = new Map(order.map((k, i) => [k, i]))
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const next = new Map()
    for (const c of el.querySelectorAll('[data-k]')) next.set(c.dataset.k, c.getBoundingClientRect().top)
    if (!reducedMotion()) {
      for (const c of el.querySelectorAll('[data-k]')) {
        const before = tops.current.get(c.dataset.k)
        const dy = before === undefined ? 0 : before - next.get(c.dataset.k)
        if (Math.abs(dy) < 1) continue
        c.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }],
          { duration: 700, easing: 'cubic-bezier(.2,.8,.2,1)' })
      }
    }
    tops.current = next
  }, [sig])
  return [ref, moved.current]
}
