import 'server-only'
import type { CollectionDocument, Where } from '@easy-cms/core'
import { getEasyCMS } from '@easy-cms/next'
import config from '@/easy-cms.config'
import { postLanguage } from './posts'

export type Post = CollectionDocument<typeof config, 'posts'>
export type Release = CollectionDocument<typeof config, 'releases'>
export type ShowcaseSite = CollectionDocument<typeof config, 'showcase'>
export type RoadmapLevel = CollectionDocument<typeof config, 'roadmap-levels'>

export const cms = () => getEasyCMS(config)

export type Locale = 'en' | 'th'

/** Published posts, newest first: those in one language, or all of them. */
export async function getPosts(limit = 50, language?: Locale) {
  const { docs } = await (await cms()).find('posts', {
    sort: '-publishedAt',
    limit,
    depth: 1,
    ...(language ? { where: { language: { equals: language } } } : {}),
  })
  return docs
}

export { postLanguage } from './posts'

/** The categories of posts, in the order the blog's filter shows them. */
export const POST_CATEGORIES = ['Release', 'Guide', 'Engineering', 'Community'] as const
export type PostCategory = (typeof POST_CATEGORIES)[number]

/** Cards per page of /blog, under the featured post: six rows of three. */
export const BLOG_PAGE_SIZE = 18

/**
 * What one page of /blog shows: the featured post (the newest one marked featured, else the
 * newest) on the first page when it is in the chosen category, the page's other posts, how many
 * pages there are, and the categories that have posts in this language.
 */
export async function getBlogPage({
  language,
  category,
  page,
}: {
  language: Locale
  category: PostCategory | null
  page: number
}) {
  const db = await cms()
  const inLanguage = { language: { equals: language } }
  const newest = async (where: Where) =>
    (await db.find('posts', { where, sort: '-publishedAt', limit: 1, depth: 1, count: false })).docs[0]
  const top = (await newest({ ...inLanguage, featured: { equals: true } })) ?? (await newest(inLanguage))
  const [list, ...counts] = await Promise.all([
    db.find('posts', {
      where: {
        ...inLanguage,
        ...(category ? { category: { equals: category } } : {}),
        ...(top ? { id: { not_equals: top.id } } : {}),
      },
      sort: '-publishedAt',
      limit: BLOG_PAGE_SIZE,
      page,
      depth: 1,
    }),
    ...POST_CATEGORIES.map((c) =>
      db.find('posts', { where: { ...inLanguage, category: { equals: c } }, limit: 1, count: false }),
    ),
  ])
  const featured = top && page === 1 && (!category || top.category === category) ? top : null
  return {
    featured,
    posts: list.docs,
    totalPages: Math.max(1, list.totalPages),
    categories: POST_CATEGORIES.filter((_, i) => counts[i].docs.length > 0),
  }
}

/**
 * The posts published just before and just after this one in its language, for the links at the
 * end of a post. Either is null at the ends of the blog.
 */
export async function getNeighbours(post: Post) {
  const db = await cms()
  const at = post.publishedAt
  if (!at) return { newer: null, older: null }
  const inLanguage = { language: { equals: postLanguage(post) }, id: { not_equals: post.id } }
  const one = async (where: Where, sort: string) =>
    (await db.find('posts', { where, sort, limit: 1, depth: 1, count: false })).docs[0] ?? null
  const [newer, older] = await Promise.all([
    one({ ...inLanguage, publishedAt: { gt: at } }, 'publishedAt'),
    one({ ...inLanguage, publishedAt: { lt: at } }, '-publishedAt'),
  ])
  return { newer, older }
}

/** Where a post is read: /blog/<slug>, or /th/blog/<slug> for a Thai post. */
export const postHref = (post: Post) => `${postLanguage(post) === 'th' ? '/th' : ''}/blog/${post.slug}`

export async function getPost(slug: string) {
  const { docs } = await (await cms()).find('posts', {
    where: { slug: { equals: slug } },
    limit: 1,
    depth: 1,
  })
  return docs[0] ?? null
}

/**
 * Newest version first; several releases can share a date, so the version decides. A
 * prerelease (1.0.0-rc.0) comes just below its release (1.0.0), newest prerelease first.
 */
export async function getReleases() {
  const { docs } = await (await cms()).find('releases', { limit: 500 })
  return docs.sort((a, b) => compareVersions(b.version, a.version))
}

/** Semver order: by major, minor and patch, then a release above its prereleases. */
export function compareVersions(a: string, b: string): number {
  const [coreA, preA = ''] = a.split('-', 2) as [string, string?]
  const [coreB, preB = ''] = b.split('-', 2) as [string, string?]
  const [x, y] = [coreA.split('.').map(Number), coreB.split('.').map(Number)]
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0)
  if (preA === preB) return 0
  if (!preA) return 1
  if (!preB) return -1
  return preA.localeCompare(preB, 'en', { numeric: true })
}

export async function getShowcase() {
  const { docs } = await (await cms()).find('showcase', { sort: 'order', limit: 100, depth: 1 })
  return docs
}

export async function getSite() {
  return (await cms()).findGlobal('site')
}

/** The URL of an upload field's media document, when it was populated (depth ≥ 1). */
export function mediaURL(value: unknown): string | null {
  if (value && typeof value === 'object' && 'url' in value && typeof value.url === 'string') {
    return value.url
  }
  return null
}

/** The roadmap's levels, 1 to 6 (the `roadmap-levels` collection). */
export async function getRoadmapLevels() {
  const { docs } = await (await cms()).find('roadmap-levels', { sort: 'level', limit: 20 })
  return docs
}
