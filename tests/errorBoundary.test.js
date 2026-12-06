import { afterEach, expect, it, vi } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import ErrorBoundary, { SCREEN_RETRY_MS, watchUnhandled } from '../src/components/ErrorBoundary.jsx'

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

const failed = (props) => {
  const b = new ErrorBoundary(props)
  b.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'))
  return b
}

it('draws the children while nothing failed', () => {
  expect(renderToStaticMarkup(h(ErrorBoundary, null, h('b', null, 'score')))).toBe('<b>score</b>')
})

it('a failed page shows a message with Try again and Home, never a blank screen', () => {
  const html = renderToStaticMarkup(failed({}).render())
  expect(html).toContain('Something went wrong on this page')
  expect(html).toContain('Try again')
  expect(html).toContain('href="#/"')
  expect(html).toContain('role="alert"')
})

it('a failed OBS overlay draws nothing, so the stream stays transparent', () => {
  expect(failed({ mode: 'overlay' }).render()).toBe(null)
})

it('a failed big screen shows a quiet screen and tries again after 30 seconds', () => {
  vi.useFakeTimers()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const b = failed({ mode: 'screen' })
  b.setState = vi.fn()
  expect(renderToStaticMarkup(b.render())).toContain('Reconnecting')
  b.componentDidCatch(new Error('boom'), {})
  vi.advanceTimersByTime(SCREEN_RETRY_MS - 1)
  expect(b.setState).not.toHaveBeenCalled()
  vi.advanceTimersByTime(1)
  expect(b.setState).toHaveBeenCalledWith({ error: null })
  b.componentWillUnmount()
})

it('another route clears the error', () => {
  const b = failed({ resetKey: '/ranked' })
  b.setState = vi.fn()
  b.props = { resetKey: '/players' }
  b.componentDidUpdate({ resetKey: '/ranked' })
  expect(b.setState).toHaveBeenCalledWith({ error: null })
})

it('errors outside React are logged, not thrown', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const handlers = {}
  const target = { addEventListener: (k, f) => { handlers[k] = f }, removeEventListener: (k) => { delete handlers[k] } }
  const stop = watchUnhandled(target)
  handlers.unhandledrejection({ reason: new Error('offline') })
  expect(warn).toHaveBeenCalled()
  stop()
  expect(handlers).toEqual({})
})
