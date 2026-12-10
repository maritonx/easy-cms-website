import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { renderRichText } from '@easy-cms/richtext'
import type { Element, ElementContent, Root } from 'hast'
import rehypeParse from 'rehype-parse'
import rehypePrettyCode from 'rehype-pretty-code'
import rehypeSlug from 'rehype-slug'
import rehypeStringify from 'rehype-stringify'
import { unified } from 'unified'
import { visit } from 'unist-util-visit'
import { BLOG_COPY } from './blog-copy'
import type { Locale, Post } from './cms'
import { CODE_THEME } from './code-theme'

export type PostTocItem = { id: string; text: string }
export type RenderedPost = { html: string; toc: PostTocItem[] }

/**
 * A post's body as HTML, wide tables in a scroller: what PostView renders itself in the admin's
 * live preview (a client component, so it keeps its own copy of these three lines).
 */
export function postBodyHtml(body: Post['body']): string {
  return renderRichText(body)
    .replaceAll('<table>', '<div class="table-wrap"><table>')
    .replaceAll('</table>', '</table></div>')
}

/** Width and height from a PNG, GIF, WebP or JPEG header; null for anything else. */
function imageSize(b: Buffer): { width: number; height: number } | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }
  if (b.length > 10 && b.toString('ascii', 0, 3) === 'GIF') return { width: b.readUInt16LE(6), height: b.readUInt16LE(8) }
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const chunk = b.toString('ascii', 12, 16)
    if (chunk === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) }
    if (chunk === 'VP8 ') return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff }
    if (chunk === 'VP8L') {
      const bits = b.readUInt32LE(21)
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 }
    }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++
        continue
      }
      const marker = b[i + 1]
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc)
        return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) }
      i += 2 + b.readUInt16BE(i + 2)
    }
  }
  return null
}

/** The size of an image in public/ (`/images/blog/x.png`); null for uploads and other hosts. */
async function publicImageSize(src: string) {
  if (!src.startsWith('/') || src.startsWith('//') || src.includes('..')) return null
  try {
    return imageSize(await readFile(path.join(process.cwd(), 'public', decodeURI(src.split('?')[0]))))
  } catch {
    return null
  }
}

const textOf = (node: Element): string =>
  node.children.map((child) => (child.type === 'text' ? child.value : child.type === 'element' ? textOf(child) : '')).join('')

/**
 * Headings link to themselves and fill the table of contents; tables and code blocks can be
 * scrolled from the keyboard; images are lazy and keep their space while they load.
 */
function rehypePost(locale: Locale, toc: PostTocItem[]) {
  return () => async (tree: Root) => {
    const images: Element[] = []
    visit(tree, 'element', (node) => {
      if ((node.tagName === 'h2' || node.tagName === 'h3') && typeof node.properties.id === 'string') {
        if (node.tagName === 'h2') toc.push({ id: node.properties.id, text: textOf(node) })
        const link: ElementContent = {
          type: 'element',
          tagName: 'a',
          properties: { className: ['anchor'], href: `#${node.properties.id}` },
          children: node.children,
        }
        node.children = [link]
      }
      if (node.tagName === 'div' && (node.properties.className as string[] | undefined)?.includes('table-wrap')) {
        Object.assign(node.properties, { role: 'region', tabIndex: 0, ariaLabel: BLOG_COPY[locale].scrollTable })
      }
      if (node.tagName === 'pre') node.properties.tabIndex = 0
      if (node.tagName === 'img') images.push(node)
    })
    await Promise.all(
      images.map(async (img) => {
        Object.assign(img.properties, { loading: 'lazy', decoding: 'async' })
        const size = typeof img.properties.src === 'string' ? await publicImageSize(img.properties.src) : null
        if (size && img.properties.width === undefined) Object.assign(img.properties, size)
      }),
    )
  }
}

/**
 * A post as readers see it: the live preview's HTML, with highlighted code (the docs' Shiki
 * theme), heading anchors and the table of contents. Should highlighting fail (a language Shiki
 * doesn't know), the code stays plain rather than the page failing.
 */
export async function renderPost(post: Post, locale: Locale): Promise<RenderedPost> {
  const source = postBodyHtml(post.body)
  const run = async (highlight: boolean) => {
    const toc: PostTocItem[] = []
    const pipeline = unified().use(rehypeParse, { fragment: true })
    if (highlight) pipeline.use(rehypePrettyCode, { theme: CODE_THEME, keepBackground: false, defaultLang: 'txt' })
    const html = await pipeline.use(rehypeSlug).use(rehypePost(locale, toc)).use(rehypeStringify).process(source)
    return { html: String(html), toc }
  }
  try {
    return await run(true)
  } catch {
    return run(false)
  }
}
