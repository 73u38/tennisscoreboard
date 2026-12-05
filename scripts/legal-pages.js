// Vite plugin: writes the public legal pages next to the app (Firebase Hosting serves them as /privacy and /delete-account).
// The privacy policy and terms of service are made from PRIVACY.md and TERMS.md, so the repository files stay the single source.
import { readFileSync } from 'node:fs'

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inline = (s) => esc(s)
  .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
  .replace(/\*(.+?)\*/g, '<i>$1</i>')
  .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>')
  .replace(/(^|[\s(])(https:\/\/[^\s<)]+[^\s<).,])/g, '$1<a href="$2">$2</a>')

/** Small Markdown subset used by PRIVACY.md and TERMS.md: # headings (optional "{#id}" anchor), paragraphs,
 *  "- " lists with indented continuation lines. */
export function markdown(md) {
  const out = []
  let list = null; let para = null
  const flush = () => {
    if (para) out.push(`<p>${inline(para)}</p>`)
    if (list) out.push(`<ul>${list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`)
    para = null; list = null
  }
  for (const line of md.split(/\r?\n/)) {
    if (!line.trim()) { flush(); continue }
    const h = line.match(/^(#{1,3})\s+(.*)$/)
    if (h) {
      flush()
      const [, text, id] = h[2].match(/^(.*?)(?:\s+\{#([\w-]+)\})?$/)
      out.push(`<h${h[1].length}${id ? ` id="${id}"` : ''}>${inline(text)}</h${h[1].length}>`)
      continue
    }
    const li = line.match(/^-\s+(.*)$/)
    if (li) { if (para) flush(); (list ||= []).push(li[1]); continue }
    if (list && /^\s/.test(line)) { list[list.length - 1] += ` ${line.trim()}`; continue }
    if (list) flush()
    para = para ? `${para} ${line.trim()}` : line.trim()
  }
  flush()
  return out.join('\n')
}

const page = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><link rel="icon" href="./favicon.png" type="image/png">
<style>body{margin:0;background:#f4f6f9;color:#132d46;font:16px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
main{max-width:760px;margin:0 auto;padding:24px 16px 48px}h1{font-size:1.6rem;margin:.2em 0 .6em}a{color:#1d6fd1}
li{margin:.35em 0}.card{background:#fff;border-radius:12px;padding:16px 20px;margin:16px 0;box-shadow:0 1px 3px rgba(0,0,0,.08)}
@media (prefers-color-scheme:dark){body{background:#0e1f31;color:#e6edf5}.card{background:#16304a}a{color:#8cc2ff}}</style>
</head><body><main>${body}
<p><a href="./">Open Viborix</a> · <a href="./privacy">Privacy policy</a> · <a href="./terms">Terms of service</a> · <a href="./delete-account">Delete an account</a></p></main></body></html>
`

const DELETE = `<h1>Delete your Viborix account</h1>
<p>Viborix by Kakatoa Network. You can delete your account and its data yourself, from the app or from this website.</p>
<div class="card"><h2>Steps</h2><ol>
<li>Open the Viborix app, or open <a href="./#/account">viborix.kakatoa.my.id/#/account</a> in any browser.</li>
<li>Log in with the same account (e-mail and password, or Google).</li>
<li>Go to <b>Account → Delete account</b>, enter your password if asked and press <b>Delete my account</b>.</li>
</ol></div>
<div class="card"><h2>What is deleted</h2><ul>
<li>Deleted at once: your e-mail address, login and player name, and your profile.</li>
<li>Kept: results of rated matches stay in the rating data without your name, so that other players' ratings stay correct.
Tournaments run by other organisers may still show the name you were entered with.</li>
<li>Data stored only on your device is removed when you uninstall the app or clear the browser data.</li>
</ul></div>
<p>Can't log in any more? Ask for the deletion by e-mail to <a href="mailto:viborix@kakatoa.my.id">viborix@kakatoa.my.id</a> from the address of the account; we delete the account within 30 days.</p>`

export default function legalPages() {
  return {
    name: 'viborix-legal-pages',
    generateBundle() {
      const privacy = markdown(readFileSync(new URL('../PRIVACY.md', import.meta.url), 'utf8'))
      this.emitFile({ type: 'asset', fileName: 'privacy.html', source: page('Viborix — Privacy policy', privacy) })
      const terms = markdown(readFileSync(new URL('../TERMS.md', import.meta.url), 'utf8'))
      this.emitFile({ type: 'asset', fileName: 'terms.html', source: page('Viborix — Terms of service', terms) })
      this.emitFile({ type: 'asset', fileName: 'delete-account.html', source: page('Viborix — Delete your account', DELETE) })
    },
  }
}
