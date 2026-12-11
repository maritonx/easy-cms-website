'use client'
import { useLivePreview } from '@easy-cms/next/live-preview'
import { renderRichText } from '@easy-cms/richtext'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { DocEnhancer } from '@/components/docs/doc-enhancer'
import { BLOG_COPY } from '@/lib/blog-copy'
import type { Locale, Post } from '@/lib/cms'
import type { RenderedPost } from '@/lib/post-render'
import { ArrowUpIcon } from '../icons'
import { PostMeta } from './post-meta'

/** A post's HTML, for the live preview; wide tables scroll in a box of their own. */
function postHtml(body: Post['body']): string {
  return renderRichText(body)
    .replaceAll('<table>', '<div class="table-wrap"><table>')
    .replaceAll('</table>', '</table></div>')
}

/**
 * Code blocks and tables that are wider than the column fade at the edge still hidden, so it's
 * clear they scroll sideways.
 */
function useScrollCues(html: string) {
  useEffect(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('.article .prose pre, .article .prose .table-wrap')]
    const update = (box: HTMLElement) => {
      box.toggleAttribute('data-scrolls', box.scrollWidth > box.clientWidth + 1)
      box.toggleAttribute('data-at-end', box.scrollLeft + box.clientWidth >= box.scrollWidth - 1)
    }
    const listeners = boxes.map((box) => {
      const onScroll = () => update(box)
      box.addEventListener('scroll', onScroll, { passive: true })
      update(box)
      return () => box.removeEventListener('scroll', onScroll)
    })
    const observer = new ResizeObserver(() => boxes.forEach(update))
    boxes.forEach((box) => observer.observe(box))
    return () => {
      listeners.forEach((off) => off())
      observer.disconnect()
    }
  }, [html])
}

/**
 * The section the reader is in, for the table of contents beside the article on wide screens:
 * the highest of its headings in the band under the site header, kept until another enters it.
 */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState<string | undefined>(undefined)
  const key = ids.join(' ')
  useEffect(() => {
    const headings = key
      .split(' ')
      .map((id) => document.getElementById(id))
      .filter((h): h is HTMLElement => h !== null)
    if (headings.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)
        if (visible[0]) setActive(visible[0].target.id)
      },
      { rootMargin: '-88px 0px -70% 0px' },
    )
    headings.forEach((h) => observer.observe(h))
    return () => observer.disconnect()
  }, [key])
  return active
}

/**
 * The article. Readers get `rendered`: highlighted code, heading anchors and, from four sections,
 * a table of contents. In the admin's live preview it follows the form as you type, unsaved, in
 * plain HTML once the first change arrives; `preview` (opened with a preview token) says readers
 * don't see this version yet.
 */
export function PostView({
  post: initial,
  locale,
  preview,
  rendered,
}: {
  post: Post
  locale: Locale
  preview: boolean
  rendered?: RenderedPost
}) {
  const post = useLivePreview(initial)
  const t = BLOG_COPY[locale]
  const current = rendered && post === initial ? rendered : null
  const html = current ? current.html : postHtml(post.body)
  useScrollCues(html)
  const toc = current && current.toc.length >= 4 ? current.toc : null
  const active = useActiveHeading(toc ? toc.map((item) => item.id) : [])
  return (
    <article className={toc ? 'wrap article has-toc' : 'wrap article'}>
      <header className="article-head">
        {preview && (
          <p className="preview-note" role="status">
            {t.preview}
          </p>
        )}
        <Link className="back-link" href={locale === 'th' ? '/th/blog' : '/blog'}>{t.back}</Link>
        <PostMeta post={post} locale={locale} author />
        <h1>{post.title}</h1>
        {post.excerpt && <p className="excerpt">{post.excerpt}</p>}
      </header>
      {toc && (
        <nav className="post-toc" aria-label={t.onThisPage}>
          <p aria-hidden="true">{t.onThisPage}</p>
          <ol>
            {toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} aria-current={item.id === active ? 'location' : undefined}>
                  {item.text}
                </a>
              </li>
            ))}
          </ol>
          {/* "#top" is the top of the page in every browser, without an element to point at. */}
          <a className="to-top" href="#top">
            <ArrowUpIcon />
            {t.backToTop}
          </a>
        </nav>
      )}
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      {current && <DocEnhancer html={html} root=".article .prose" />}
    </article>
  )
}
