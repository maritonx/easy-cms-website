import { EasyView } from '@easy-cms/next/analytics'
import { jsonLdScript, seoMeta } from '@easy-cms/plugin-seo'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect, redirect } from 'next/navigation'
import { PostView } from '@/components/blog/post-view'
import { PostRow } from '@/components/post-card'
import { BLOG_COPY, categoryLabel } from '@/lib/blog-copy'
import { renderPost } from '@/lib/post-render'
import config from '@/easy-cms.config'
import { cms, getNeighbours, getPost, getPosts, type Locale, type Post, postHref, postLanguage } from '@/lib/cms'
import { POST_COVERS } from '@/lib/post-covers'
import { BackLink } from './back-link'

/** Title, description, share tags, canonical link and BlogPosting JSON-LD from the SEO fields. */
function seoFor(post: Post) {
  return seoMeta(post, {
    config,
    url: (p) => postHref(p as Post),
    type: 'article',
    author: (p) => (p.author as string | undefined) ?? 'Easy CMS',
    siteName: 'Easy CMS',
  })
}

/** The preview token the admin's live preview adds to the address. */
export const PREVIEW_PARAM = 'easy-cms-preview'

/**
 * The post at this address, or with a valid preview token, the post the token opens in its
 * current draft (the admin's preview of an unpublished post or of unsaved changes).
 */
async function loadPost(slug: string, token: string | undefined) {
  const db = await cms()
  const target = token ? db.verifyPreviewToken(token) : null
  if (target && 'collection' in target && target.collection === 'posts') {
    const draft = await db.findById('posts', target.id, { depth: 1, draft: true })
    if (draft) return { post: draft, preview: true }
  }
  const post = await getPost(decodeURIComponent(slug))
  return post ? { post, preview: false } : null
}

/** The post at this address, or null; a post asked for under the other language's blog is null too. */
async function postAt(slug: string, locale: Locale) {
  const post = await getPost(decodeURIComponent(slug))
  return post && postLanguage(post) === locale ? post : null
}

export async function postMetadata(slug: string, locale: Locale, token?: string): Promise<Metadata> {
  // A preview is never indexed, and has no share tags.
  const found = token ? await loadPost(slug, token) : null
  if (found?.preview) return { title: found.post.title, robots: { index: false, follow: false } }
  const post = await postAt(slug, locale)
  if (!post) return {}
  const seo = seoFor(post)
  const meta = seo.next as Metadata
  // A meta title from the SEO fields is complete; the post title gets the site's template.
  const metaTitle = (post as { meta?: { title?: string | null } }).meta?.title
  // Without a share image of its own, the post uses its imported cover, else the site's in its language.
  const cover = POST_COVERS[String(post.slug)]
  const images = seo.image ? meta.openGraph?.images : [cover ?? (locale === 'th' ? '/og/site/th' : '/og/site')]
  return {
    ...meta,
    title: metaTitle ? { absolute: metaTitle } : post.title,
    openGraph: { ...meta.openGraph, images, locale: locale === 'th' ? 'th_TH' : 'en_US' },
    alternates: { ...meta.alternates, types: { 'text/markdown': `${postHref(post)}.md` } },
    twitter: { ...meta.twitter, card: 'summary_large_image', images },
  }
}

/** /blog/<slug> and /th/blog/<slug>. A post under the wrong language's blog moves to its own. */
export async function PostPage({ slug, locale, token }: { slug: string; locale: Locale; token?: string }) {
  const found = await loadPost(slug, token)
  if (!found) notFound()
  const { post, preview } = found
  if (postLanguage(post) !== locale) {
    if (preview) redirect(`${postHref(post)}?${PREVIEW_PARAM}=${encodeURIComponent(token ?? '')}`)
    permanentRedirect(postHref(post))
  }
  const rendered = await renderPost(post, locale)

  return (
    <>
      {!preview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(seoFor(post).jsonLd) }} />}
      <PostView post={post} locale={locale} preview={preview} rendered={rendered} />
      {/* A view of the post, counted by @easy-cms/plugin-analytics (not in the admin's preview). */}
      {!preview && <EasyView collection="posts" id={post.id} />}
      {!preview && <PostEnd post={post} locale={locale} wide={rendered.toc.length >= 4} />}
    </>
  )
}

/**
 * After the article, in its column: the posts just newer and older, then up to three more in its
 * language as rows, those in its category first, and the way back to the list. `wide` when the
 * article has its table of contents beside it, so this lines up with the text.
 */
async function PostEnd({ post, locale, wide }: { post: Post; locale: Locale; wide: boolean }) {
  const t = BLOG_COPY[locale]
  const [{ newer, older }, recent] = await Promise.all([getNeighbours(post), getPosts(20, locale)])
  const shown = new Set([post.id, newer?.id, older?.id])
  const others = recent.filter((p) => !shown.has(p.id))
  const picked = [
    ...others.filter((p) => p.category === post.category),
    ...others.filter((p) => p.category !== post.category),
  ].slice(0, 3)
  const sameCategory = picked.length > 0 && picked.every((p) => p.category === post.category)
  return (
    <section className={wide ? 'wrap post-end has-toc' : 'wrap post-end'} aria-labelledby={picked.length > 0 ? 'more-posts' : undefined}>
      <div className="post-end-col">
        {(newer || older) && (
          <nav className="post-nav" aria-label={t.postNav}>
            {newer && (
              <Link className="newer" href={postHref(newer)} lang={postLanguage(newer)}>
                <small>
                  <span aria-hidden="true">← </span>
                  {t.newerPost}
                </small>
                <b>{newer.title}</b>
              </Link>
            )}
            {older && (
              <Link className="older" href={postHref(older)} lang={postLanguage(older)}>
                <small>
                  {t.olderPost}
                  <span aria-hidden="true"> →</span>
                </small>
                <b>{older.title}</b>
              </Link>
            )}
          </nav>
        )}
        {picked.length > 0 && (
          <>
            <h2 id="more-posts">{sameCategory ? t.moreIn(categoryLabel(post.category, locale)) : t.morePosts}</h2>
            <div className="post-rows">
              {picked.map((p) => (
                <PostRow key={p.id} post={p} />
              ))}
            </div>
          </>
        )}
        <BackLink locale={locale} />
      </div>
    </section>
  )
}
