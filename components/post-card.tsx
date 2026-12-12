import Link from 'next/link'
import { Byline } from '@/components/blog/byline'
import { PostMeta } from '@/components/blog/post-meta'
import { categoryLabel } from '@/lib/blog-copy'
import { mediaURL, type Post, postHref, postLanguage } from '@/lib/cms'
import { formatDay } from '@/lib/site'

/**
 * The cover: the uploaded image, or a terminal window with the post's category in its title bar
 * and its short code-like text typed at the prompt. Decoration: a card's link is named by its
 * title, not by "$ X-Forwarded-For".
 */
export function PostCover({ post }: { post: Post }) {
  const image = mediaURL(post.cover)
  return (
    <div className={image ? 'post-cover has-image' : 'post-cover'} aria-hidden="true">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element -- uploads are served by Easy CMS
        <img src={image} alt="" />
      ) : (
        <>
          <span className="term-bar">
            <i />
            <i />
            <i />
            <em>{categoryLabel(post.category, postLanguage(post))}</em>
          </span>
          <span className="term-line">{post.coverText || post.category}</span>
        </>
      )}
    </div>
  )
}

/**
 * A post on the blog's list, in the post's own language, its author at the foot. `big` is the
 * featured post (its title is the list's h2), `mid` the two beside it.
 */
export function PostCard({ post, size }: { post: Post; size?: 'big' | 'mid' }) {
  const locale = postLanguage(post)
  const Title = size === 'big' ? 'h2' : 'h3'
  return (
    <Link className={size ? `post-card ${size}` : 'post-card'} href={postHref(post)} lang={locale}>
      <PostCover post={post} />
      <div className="body">
        <PostMeta post={post} locale={locale} />
        <Title>{post.title}</Title>
        {post.excerpt && <p>{post.excerpt}</p>}
      </div>
      {post.author && <Byline author={post.author} locale={locale} className="byline card-by" />}
    </Link>
  )
}

/** A post as a row (date, title, minutes and views, a small cover), after an article. */
export function PostRow({ post }: { post: Post }) {
  const locale = postLanguage(post)
  return (
    <Link className="post-row" href={postHref(post)} lang={locale}>
      <time dateTime={post.publishedAt ?? undefined}>{formatDay(post.publishedAt, locale)}</time>
      <div className="body">
        <h3>{post.title}</h3>
        {post.excerpt && <p>{post.excerpt}</p>}
        <PostMeta post={post} locale={locale} category={false} date={false} />
      </div>
      <PostCover post={post} />
    </Link>
  )
}
