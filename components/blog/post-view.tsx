'use client'
import { useLivePreview } from '@easy-cms/next/live-preview'
import { renderRichText } from '@easy-cms/richtext'
import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from 'react'
import { DocEnhancer } from '@/components/docs/doc-enhancer'
import { BLOG_COPY } from '@/lib/blog-copy'
import type { Locale, Post } from '@/lib/cms'
import type { RenderedPost } from '@/lib/post-render'
import { ArrowUpIcon, ChevronDownIcon } from '../icons'
import { BackLink } from './back-link'
import { Byline } from './byline'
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
 * The section the reader is in, for the table of contents: the last heading that has passed a line
 * just under the site header (and on narrow screens the reading bar), measured on every scroll
 * frame, so a long jump (a fast wheel, a link, the keyboard) never leaves no section marked. Above
 * the first heading, none is. Also fills the reading bar's line with how far through the article
 * the reader has scrolled.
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
    const prose = document.querySelector<HTMLElement>('.article .prose')
    const bar = document.querySelector<HTMLElement>('.read-progress i')
    let frame = 0
    const update = () => {
      frame = 0
      // Where a heading lands after a link to it (the page's scroll padding), and a little more.
      const line = (parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 92) + 28
      let current: HTMLElement | undefined
      for (const heading of headings) {
        if (heading.getBoundingClientRect().top > line) break
        current = heading
      }
      setActive(current?.id)
      if (prose && bar) {
        const box = prose.getBoundingClientRect()
        // 0 when the text reaches the line, 1 when its end reaches the bottom of the window.
        const span = box.height - window.innerHeight + line
        const read = span <= 0 ? 1 : Math.min(1, Math.max(0, (line - box.top) / span))
        bar.style.transform = `scaleX(${read})`
      }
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
 * a table of contents: on wide screens a list to the left of the text that stays in view and marks
 * the section you're in; on narrow ones a bar under the site header that names that section, shows
 * how far you've read and opens the list. In the admin's live preview it follows the form as you
 * type, unsaved, in plain HTML once the first change arrives; `preview` (opened with a preview
 * token) says readers don't see this version yet.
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
  const at = toc ? toc.findIndex((item) => item.id === active) : -1
  const [barOpen, setBarOpen] = useState(false)
  const barButton = useRef<HTMLButtonElement>(null)
  const closeBar = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || !barOpen) return
    setBarOpen(false)
    barButton.current?.focus()
  }
  const list = (onPick?: () => void) =>
    toc?.map((item, i) => (
      <li key={item.id} className={at > i ? 'done' : undefined}>
        <a href={`#${item.id}`} aria-current={i === at ? 'location' : undefined} onClick={onPick}>
          {item.text}
        </a>
      </li>
    ))
  return (
    <article className={toc ? 'wrap article has-toc' : 'wrap article'}>
      <header className="article-head">
        {preview && (
          <p className="preview-note" role="status">
            {t.preview}
          </p>
        )}
        {/* The way back on the left, who wrote it on the right. */}
        <div className="article-top">
          <BackLink locale={locale} />
          {post.author && <Byline author={post.author} locale={locale} />}
        </div>
        <PostMeta post={post} locale={locale} />
        <h1 tabIndex={-1}>{post.title}</h1>
        {post.excerpt && <p className="excerpt">{post.excerpt}</p>}
      </header>
      {toc && (
        <nav className={barOpen ? 'read-bar open' : 'read-bar'} aria-label={t.onThisPage} onKeyDown={closeBar}>
          <button ref={barButton} type="button" aria-expanded={barOpen} aria-controls="read-bar-list" onClick={() => setBarOpen((open) => !open)}>
            <ChevronDownIcon />
            <span className="now">{at >= 0 ? toc[at].text : t.onThisPage}</span>
            <small>{at >= 0 ? t.sectionOf(at + 1, toc.length) : t.sections(toc.length)}</small>
          </button>
          <span className="read-progress" aria-hidden="true">
            <i />
          </span>
          <ol id="read-bar-list" hidden={!barOpen}>
            {list(() => setBarOpen(false))}
          </ol>
        </nav>
      )}
      {toc && (
        <nav className="post-toc" aria-label={t.onThisPage}>
          <p aria-hidden="true">{t.onThisPage}</p>
          <ol>{list()}</ol>
          <div className="toc-tools">
            <a href="#top" onClick={backToTop}>
              <ArrowUpIcon />
              {t.backToTop}
            </a>
          </div>
        </nav>
      )}
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      {current && <DocEnhancer html={html} root=".article .prose" />}
    </article>
  )
}
