import { siteImage } from '@/lib/og-site'

// The share image for pages without their own (siteMetadata in components/site-shell.tsx).
// A route with a fixed address: an opengraph-image file inside a route group gets a hashed one.
export const dynamic = 'force-static'

export function GET() {
  return siteImage('en')
}
