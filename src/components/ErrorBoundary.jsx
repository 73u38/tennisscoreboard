import { Component, createElement as h } from 'react'
import { _t } from '../lib/i18n.js'

/** How long a big screen / TV waits before it tries to draw again after an error. */
export const SCREEN_RETRY_MS = 30000

/**
 * Catches an error while a part of the app is drawn, so one broken page never leaves the whole app blank.
 * mode 'page': a message with Try again and Home (the menu above stays usable) · 'overlay': nothing (the OBS source stays
 * transparent, a stream never shows an error) · 'screen': a quiet dark screen that tries again every 30 seconds.
 * The data on the device is never touched. Changing resetKey (e.g. the route) clears the error.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
    this.timer = null
    this.retry = () => this.setState({ error: null })
  }

  static getDerivedStateFromError(error) { return { error } }

  componentDidCatch(error, info) {
    console.error('Viborix: a page failed to draw', error, info?.componentStack || '')
    if (this.props.mode === 'screen') {
      clearTimeout(this.timer)
      this.timer = setTimeout(this.retry, SCREEN_RETRY_MS)
    }
  }

  componentDidUpdate(prev) {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.retry()
  }

  componentWillUnmount() { clearTimeout(this.timer) }

  render() {
    if (!this.state.error) return this.props.children ?? null
    const mode = this.props.mode || 'page'
    if (mode === 'overlay') return null
    if (mode === 'screen') {
      return h('div', { className: 'dx error-screen', role: 'alert' },
        h('p', { className: 'dx-empty' }, _t('Reconnecting…')))
    }
    return h('div', { className: 'panel error-page', role: 'alert' },
      h('h2', null, _t('Something went wrong on this page')),
      h('p', { className: 'muted' }, _t('Your scores and tournaments on this device are safe. Try again, or go back to Home.')),
      h('div', { className: 'row' },
        h('button', { className: 'primary', onClick: this.retry }, _t('Try again')),
        h('a', { className: 'btn', href: '#/', onClick: this.retry }, _t('Home'))))
  }
}

/** Errors outside React (a promise nobody waited for): written to the console, the app keeps running. */
export function watchUnhandled(target = window) {
  const on = (e) => console.warn('Viborix: unhandled error', e?.reason ?? e?.error ?? e)
  target.addEventListener('unhandledrejection', on)
  target.addEventListener('error', on)
  return () => { target.removeEventListener('unhandledrejection', on); target.removeEventListener('error', on) }
}
