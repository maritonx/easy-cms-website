import type { Metadata } from 'next'
import { SiteShell, siteImage, siteMetadata, siteOpenGraph } from '@/components/site-shell'

export const metadata: Metadata = {
  ...siteMetadata,
  openGraph: siteOpenGraph('th'),
  twitter: { ...siteMetadata.twitter, images: [siteImage('th')] },
}

// The Thai pages (/th/docs), with <html lang="th">.
export default function ThaiLayout({ children }: { children: React.ReactNode }) {
  return <SiteShell lang="th">{children}</SiteShell>
}
