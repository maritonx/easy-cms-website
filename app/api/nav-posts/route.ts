import { BLOG_COPY, categoryLabel } from '@/lib/blog-copy'
import { getPosts, mediaURL, postHref } from '@/lib/cms'
import type { NavPost } from '@/lib/nav-menu'
import { readingTime } from '@/lib/posts'
import { formatDate } from '@/lib/site'

// The header's Blog panel: the four newest posts in one language, without their bodies. The
// header fetches it when the menu is first pointed at, so pages built ahead of time still show
// today's posts.
export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const locale = new URL(req.url).searchParams.get('lang') === 'th' ? 'th' : 'en'
  // getPosts reads as a visitor: published posts only.
  const posts: NavPost[] = (await getPosts(4, locale)).map((post) => ({
    href: postHref(post),
    title: post.title,
    date: formatDate(post.publishedAt, locale),
    read: BLOG_COPY[locale].minShort(readingTime(post)),
    cover: mediaURL(post.cover),
    coverText: post.coverText || post.category || '',
    coverLabel: categoryLabel(post.category, locale),
  }))
  return Response.json(posts, { headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' } })
}
