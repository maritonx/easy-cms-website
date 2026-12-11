'use client'
import { useLivePreview } from '@easy-cms/next/live-preview'
import { renderRichText } from '@easy-cms/richtext'
import Link from 'next/link'
import { type MouseEvent, useEffect, useState } from 'react'
import { DocEnhancer } from '@/components/docs/doc-enhancer'
import { BLOG_COPY } from '@/lib/blog-copy'
import type { Locale, Post } from '@/lib/cms'
import type { RenderedPost } from '@/lib/post-render'
import { ArrowUpIcon, ChevronDownIcon } from '../icons'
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
 * The section the reader is in, for the table of contents beside the article on wide screens: the
 * last heading that has passed a line just under the site header, measured on every scroll frame,
 * so a long jump (a fast wheel, a link, the keyboard) never leaves no section marked. Above the
 * first heading, none is.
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
    // The header's height and the scroll padding (88px), and a little more.
    const line = 120
    let frame = 0
    const update = () => {
      frame = 0
      let current: HTMLElement | undefined
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > line) break
        current = heading
      }
      setActive(current?.id)
    }
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onScroll)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onScroll)
      cancelAnimationFrame(frame)
    }
  }, [key])
  return active
}

/**
 * Back to the title: scrolls the window to the top itself (smoothly, unless the reader asked for
 * less motion) and moves focus to the title, so the keyboard carries on from there. The address
 * keeps no "#top"; without JavaScript the link still goes to the top.
 */
function backToTop(event: MouseEvent<HTMLAnchorElement>) {
  event.preventDefault()
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' })
  document.querySelector<HTMLElement>('.article-head h1')?.focus({ preventScroll: true })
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
  // Narrow screens fold the table of contents, so the text starts on the first screen.
  const [tocOpen, setTocOpen] = useState(false)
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
        <h1 tabIndex={-1}>{post.title}</h1>
        {post.excerpt && <p className="excerpt">{post.excerpt}</p>}
      </header>
      {toc && (
        <nav className={tocOpen ? 'post-toc open' : 'post-toc'} aria-label={t.onThisPage}>
          <p aria-hidden="true">{t.onThisPage}</p>
          <button type="button" className="toc-toggle" aria-expanded={tocOpen} aria-controls="post-toc-list" onClick={() => setTocOpen((open) => !open)}>
            <span>{t.onThisPage}</span>{' '}
            <span className="toc-count">{t.sections(toc.length)}</span>
            <ChevronDownIcon />
          </button>
          <ol id="post-toc-list">
            {toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`} aria-current={item.id === active ? 'location' : undefined}>
                  {item.text}
                </a>
              </li>
            ))}
          </ol>
          <a className="to-top" href="#top" onClick={backToTop}>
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
