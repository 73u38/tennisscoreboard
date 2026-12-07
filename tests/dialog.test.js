import { afterEach, expect, it } from 'vitest'
import { createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { answerDialog, ask, askText, currentDialog, onDialog, resetDialogs } from '../src/lib/dialog.js'
import { Dialog } from '../src/components/Dialog.jsx'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

afterEach(() => resetDialogs())

it('ask resolves true on OK and false on Cancel, one dialog after another', async () => {
  const seen = []
  const off = onDialog((d) => seen.push(d && d.message))
  const a = ask('Delete this match?', { danger: true, ok: 'Delete' })
  const b = ask('Second?')
  expect(currentDialog()).toMatchObject({ kind: 'confirm', message: 'Delete this match?', ok: 'Delete', cancel: 'Cancel', danger: true })
  answerDialog(true)
  expect(currentDialog().message).toBe('Second?')
  answerDialog(false)
  expect(await a).toBe(true)
  expect(await b).toBe(false)
  expect(currentDialog()).toBe(null)
  expect(seen).toEqual(['Delete this match?', 'Second?', null])
  off()
})

it('askText resolves the text, or null when cancelled', async () => {
  const a = askText('Ban Ann?', { value: 'Breaking the rules' })
  expect(currentDialog()).toMatchObject({ kind: 'prompt', value: 'Breaking the rules' })
  answerDialog('Spam')
  expect(await a).toBe('Spam')
  const b = askText('Ban Bob?')
  answerDialog(null)
  expect(await b).toBe(null)
})

it('draws an accessible dialog with the message and both buttons', () => {
  const html = renderToStaticMarkup(h(Dialog, { d: { id: 'x', kind: 'confirm', message: 'Delete Ann?', ok: 'Delete', cancel: 'Cancel', danger: true } }))
  expect(html).toContain('role="alertdialog"')
  expect(html).toContain('aria-modal="true"')
  expect(html).toContain('Delete Ann?')
  expect(html).toContain('danger-fill')
  expect(renderToStaticMarkup(h(Dialog, { d: { id: 'y', kind: 'prompt', message: 'Reason?', ok: 'OK', cancel: 'Cancel', value: 'x' } }))).toContain('value="x"')
})

it('the app no longer uses the browser confirm / prompt / alert boxes', () => {
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
  const bad = walk('src').filter((f) => /\.jsx?$/.test(f) && !f.endsWith('dialog.js'))
    .filter((f) => /window\.(confirm|prompt|alert)\(/.test(readFileSync(f, 'utf8')))
  expect(bad).toEqual([])
})
