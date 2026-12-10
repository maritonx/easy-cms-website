'use client'
import { useLivePreview } from '@easy-cms/next/live-preview'
import { renderRichText } from '@easy-cms/richtext'
import Link from 'next/link'
import { useEffect } from 'react'
import { DocEnhancer } from '@/components/docs/doc-enhancer'
import { BLOG_COPY } from '@/lib/blog-copy'
import type { Locale, Post } from '@/lib/cms'
import type { RenderedPost } from '@/lib/post-render'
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
  return (
    <article className="wrap article">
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
      {current && current.toc.length >= 4 && (
        <nav className="post-toc" aria-label={t.onThisPage}>
          <p aria-hidden="true">{t.onThisPage}</p>
          <ol>
            {current.toc.map((item) => (
              <li key={item.id}>
                <a href={`#${item.id}`}>{item.text}</a>
              </li>
            ))}
          </ol>
        </nav>
      )}
      <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      {current && <DocEnhancer html={html} root=".article .prose" />}
    </article>
  )
}
