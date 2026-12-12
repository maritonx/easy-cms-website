import { BLOG_COPY, categoryLabel } from '@/lib/blog-copy'
import type { Locale, Post } from '@/lib/cms'
import { postViews, readingTime } from '@/lib/posts'
import { formatDate } from '@/lib/site'
import { ClockIcon, EyeIcon } from '../icons'

/**
 * The line over a post's title: category, date, minutes to read and views (from VIEWS_MIN), and
 * the author on the post's own page. Icons instead of "·" between them, so a line that wraps
 * doesn't start with a dot; screen readers hear the words ("2 min read", "1.2K views").
 */
export function PostMeta({
  post,
  locale,
  author,
  category = true,
  date = true,
}: {
  post: Post
  locale: Locale
  author?: boolean
  /** Left out where the list around it already says them. */
  category?: boolean
  date?: boolean
}) {
  const t = BLOG_COPY[locale]
  const minutes = readingTime(post)
  const views = postViews(post)
  const short = views === null ? null : new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(views)
  return (
    <div className="meta">
      {category && <span className="cat">{categoryLabel(post.category, locale)}</span>}
      {date && <span>{formatDate(post.publishedAt, locale)}</span>}
      <span className="stat">
        <ClockIcon />
        <span aria-hidden="true">{t.minShort(minutes)}</span>
        <span className="sr-only">{t.minRead(minutes)}</span>
      </span>
      {views !== null && short !== null && (
        <span className="stat" title={t.views(new Intl.NumberFormat(locale).format(views))}>
          <EyeIcon />
          <span aria-hidden="true">{short}</span>
          <span className="sr-only">{t.views(short)}</span>
        </span>
      )}
      {author && post.author && <span>{t.by(post.author)}</span>}
    </div>
  )
}
