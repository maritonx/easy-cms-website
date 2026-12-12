import { BLOG_COPY } from '@/lib/blog-copy'
import type { Locale } from '@/lib/cms'

/** "Kanawoot K." → "KK", for the round mark beside the name. */
function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}

/** Who wrote a post: their initials in a circle, their name, and "Maintainer" under it. */
export function Byline({ author, locale, className = 'byline' }: { author: string; locale: Locale; className?: string }) {
  return (
    <div className={className}>
      <span className="avatar" aria-hidden="true">
        {initials(author)}
      </span>
      <span>
        {author}
        <small>{BLOG_COPY[locale].maintainer}</small>
      </span>
    </div>
  )
}
