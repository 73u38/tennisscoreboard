import { expect, it } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DataTable, PageHeader, PageState, Tabs } from '../src/components/ui.jsx'
import { onToast, toast } from '../src/lib/toast.js'

it('tabs are a real tab list: one selected and reachable, hidden entries left out', () => {
  const html = renderToStaticMarkup(h(Tabs, { label: 'Tournament', value: 'b', onChange: () => {}, items: [['a', 'Schedule'], false, ['b', 'Bracket']] }))
  expect(html).toContain('role="tablist"')
  expect(html.match(/role="tab"/g)).toHaveLength(2)
  expect(html).toContain('aria-selected="true" tabindex="0" class="active">Bracket')
  expect(html).toContain('aria-selected="false" tabindex="-1" class="">Schedule')
})

it('a wide table scrolls on its own and can be reached with the keyboard', () => {
  const html = renderToStaticMarkup(h(DataTable, { label: 'Ratings' }, h('table')))
  expect(html).toBe('<div class="table-scroll " role="region" aria-label="Ratings" tabindex="0"><table></table></div>')
})

it('page states: loading tells screen readers it is busy, errors are alerts', () => {
  expect(renderToStaticMarkup(h(PageState))).toContain('aria-busy="true"')
  expect(renderToStaticMarkup(h(PageState))).toContain('Loading…')
  expect(renderToStaticMarkup(h(PageState, { kind: 'error' }))).toContain('role="alert"')
  expect(renderToStaticMarkup(h(PageState, { kind: 'empty', title: 'No teams yet' }))).toContain('No teams yet')
  expect(renderToStaticMarkup(h(PageHeader, { title: 'Teams', back: '#/' }))).toContain('href="#/"')
})

it('toast reaches every host', () => {
  const got = []
  const off = onToast((t) => got.push(t))
  toast('Saved', { kind: 'ok' })
  off()
  toast('not seen')
  expect(got).toMatchObject([{ text: 'Saved', kind: 'ok', ms: 3500 }])
})
