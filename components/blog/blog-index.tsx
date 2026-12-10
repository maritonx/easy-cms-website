import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { PostCard, PostCover } from '@/components/post-card'
import { BLOG_COPY } from '@/lib/blog-copy'
import { getBlogPage, type Locale, POST_CATEGORIES, type PostCategory, postHref } from '@/lib/cms'
import { PostMeta } from './post-meta'

type SearchParams = Record<string, string | string[] | undefined>
type BlogQuery = { category: PostCategory | null; page: number }

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/**
 * `?category=guide&page=2` from the address. An unknown category shows every post; a page that
 * isn't a whole number from 1 is not found.
 */
export function blogQuery(params: SearchParams): BlogQuery {
  const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)
  const category = POST_CATEGORIES.find((c) => c.toLowerCase() === one(params.category)?.toLowerCase()) ?? null
  const raw = one(params.page)
  if (raw !== undefined && !/^[1-9]\d{0,4}$/.test(raw)) notFound()
  return { category, page: raw ? Number(raw) : 1 }
}

/** The address of a page of the blog, page 1 and "all" left out. */
export function blogHref(locale: Locale, { category, page }: BlogQuery) {
  const params = new URLSearchParams()
  if (category) params.set('category', category.toLowerCase())
  if (page > 1) params.set('page', String(page))
  const query = params.toString()
  return `${locale === 'th' ? '/th' : ''}/blog${query ? `?${query}` : ''}`
}

/** Each page of the blog is its own canonical page, and says which page it is in its title. */
export function blogMetadata(locale: Locale, query: BlogQuery): Metadata {
  const t = BLOG_COPY[locale]
  const parts = [t.meta.title, query.category && t.categories[query.category], query.page > 1 && t.page(query.page)]
  return {
    ...t.meta,
    title: parts.filter(Boolean).join(' · '),
    alternates: {
      canonical: blogHref(locale, query),
      languages: { en: '/blog', th: '/th/blog', 'x-default': '/blog' },
    },
  }
}

/**
 * /blog (posts in English) and /th/blog (posts in Thai): category links, the featured post on the
 * first page, then the page's posts and links to the pages before and after. Everything is
 * filtered and paged on the server, so every page is a link that can be shared and crawled.
 */
export async function BlogIndex({ locale, query }: { locale: Locale; query: BlogQuery }) {
  const t = BLOG_COPY[locale]
  const { featured, posts, totalPages, categories } = await getBlogPage({ language: locale, ...query })
  if (query.page > totalPages) notFound()
  const href = (q: Partial<BlogQuery>) => blogHref(locale, { ...query, page: 1, ...q })
  const empty = !featured && posts.length === 0
  // Links to another page land on the list (#posts), not where the last page was scrolled to.

  return (
    <>
      <div className="page-head">
        <div className="wrap">
          <span className="eyebrow">{t.eyebrow}</span>
          <h1>{t.title}</h1>
          <p>{t.lede}</p>
          <Link className="other-lang" href={t.other.href}>
            {t.other.label}
          </Link>
        </div>
      </div>
      <div className="wrap blog-body" id="posts">
        {categories.length > 0 && (
          <nav className="filters" aria-label={t.filters}>
            {[null, ...categories].map((c) => (
              <Link
                key={c ?? 'all'}
                href={href({ category: c })}
                aria-current={query.category === c ? 'page' : undefined}
                scroll={false}
              >
                {t.categories[c ?? 'all']}
              </Link>
            ))}
          </nav>
        )}
        {featured && (
          <Link className="featured" href={postHref(featured)}>
            <PostCover post={featured} large />
            <div className="featured-copy">
              <PostMeta post={featured} locale={locale} />
              <h2>{featured.title}</h2>
              {featured.excerpt && <p>{featured.excerpt}</p>}
              {featured.author && (
                <div className="author">
                  <span className="avatar" aria-hidden="true">{initials(featured.author)}</span>
                  <span>{featured.author}<small>{t.maintainer}</small></span>
                </div>
              )}
            </div>
          </Link>
        )}
        {posts.length > 0 && (
          <div className="post-grid">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
        {empty && <p className="empty">{t.empty}</p>}
        {totalPages > 1 && (
          <nav className="pager" aria-label={t.pages}>
            {query.page > 1 ? (
              <Link rel="prev" href={`${href({ page: query.page - 1 })}#posts`}>
                <span aria-hidden="true">←</span>
                {t.newer}
              </Link>
            ) : (
              <span />
            )}
            <span className="pager-at" aria-current="page">{t.pageOf(query.page, totalPages)}</span>
            {query.page < totalPages ? (
              <Link rel="next" href={`${href({ page: query.page + 1 })}#posts`}>
                {t.older}
                <span aria-hidden="true">→</span>
              </Link>
            ) : (
              <span />
            )}
          </nav>
        )}
      </div>
    </>
  )
}
