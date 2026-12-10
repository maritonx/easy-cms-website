/** Post helpers safe on the client too (no database): the live preview's view uses them. */
import type { Locale, Post } from './cms'

/** A post's language: posts from before the field are English. */
export const postLanguage = (post: Pick<Post, 'language'>): Locale => (post.language === 'th' ? 'th' : 'en')

/**
 * Minutes to read: 220 words a minute. Thai has no spaces between words, so a Thai post counts
 * characters instead, at about six a word.
 */
export function readingTime(post: Pick<Post, 'body' | 'language'>) {
  const text = JSON.stringify(post.body ?? '')
  const words = postLanguage(post) === 'th' ? text.length / 6 : text.split(/\s+/).length
  return Math.max(2, Math.round(words / 220))
}

/**
 * Below this many views a post shows none: a new post doesn't say "3 views". The plugin's
 * `views.publicMin` (easy-cms.config.ts) is the same, so `GET /api/cms/analytics/views` agrees.
 */
export const VIEWS_MIN = 10

/**
 * A post's views, or null below VIEWS_MIN. The plugin copies the count into the post's `views`
 * field every ten minutes; the field isn't in the config's types, as the plugin adds it.
 */
export function postViews(post: Post): number | null {
  const views = (post as { views?: unknown }).views
  return typeof views === 'number' && views >= VIEWS_MIN ? views : null
}
