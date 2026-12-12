import Link from 'next/link'
import type { Locale } from '@/lib/cms'
import { BLOG_COPY } from '@/lib/blog-copy'
import { ArrowLeftIcon } from '../icons'

/** Back to the list of posts: at the top of a post and again at its end. */
export function BackLink({ locale }: { locale: Locale }) {
  return (
    <Link className="back-link" href={locale === 'th' ? '/th/blog' : '/blog'}>
      <ArrowLeftIcon />
      {BLOG_COPY[locale].back}
    </Link>
  )
}
