import 'server-only'
import { codeToHtml } from 'shiki'
import { CODE_THEME } from './code-theme'

/** Highlighted code by language and source: the samples are the same on every request, so each is highlighted once per server. */
const done = new Map<string, Promise<string>>()

/** Highlights `code`; with `mark`, the lines it matches also get the class `mark`. */
export function highlight(code: string, lang: string, mark?: RegExp) {
  const source = code.trim()
  const key = `${lang}\n${mark ?? ''}\n${source}`
  let html = done.get(key)
  if (!html) {
    const lines = source.split('\n')
    html = codeToHtml(source, {
      lang,
      theme: CODE_THEME,
      transformers: mark
        ? [{ line(node, n) { if (mark.test(lines[n - 1] ?? '')) this.addClassToHast(node, 'mark') } }]
        : [],
    })
    // A failure isn't kept: the next request tries again.
    html.catch(() => done.delete(key))
    done.set(key, html)
  }
  return html
}
