import type { Metadata } from 'next'
import { EasyAnalytics } from '@easy-cms/next/analytics'
import { jsonLdScript, siteJsonLd } from '@easy-cms/plugin-seo'
import { Bricolage_Grotesque, Geist, Geist_Mono, IBM_Plex_Sans_Thai } from 'next/font/google'
import { SITE_URL } from '@/easy-cms.config'
import { HOME_COPY, type Locale } from '@/lib/home-copy'
import { navMenu } from '@/lib/nav-menu'
import { GITHUB_URL, UMAMI } from '@/lib/site'
import { ContactWidget } from './contact-widget'
import { SiteFooter } from './site-footer'
import { SiteHeader } from './site-header'
import { themeScript } from './theme-toggle'
import '@/app/globals.css'

const bricolage = Bricolage_Grotesque({ variable: '--font-bricolage', subsets: ['latin'] })
const geist = Geist({ variable: '--font-geist', subsets: ['latin'] })
const geistMono = Geist_Mono({ variable: '--font-geist-mono', subsets: ['latin'] })
// Thai glyphs, after the Latin faces in each stack (Geist and Bricolage have none).
const thai = IBM_Plex_Sans_Thai({ variable: '--font-thai', subsets: ['thai'], weight: ['400', '500', '600', '700'] })

/** The share image for pages without their own, in each language (app/og/site). */
export const siteImage = (locale: Locale) => ({
  url: locale === 'th' ? '/og/site/th' : '/og/site',
  width: 1200,
  height: 630,
  alt: HOME_COPY[locale].meta.ogAlt,
})

/** Open Graph for a page in `locale`; pass `url` on pages that name their own address. */
export const siteOpenGraph = (locale: Locale, url?: string): NonNullable<Metadata['openGraph']> => ({
  siteName: 'Easy CMS',
  type: 'website',
  locale: locale === 'th' ? 'th_TH' : 'en_US',
  images: [siteImage(locale)],
  ...(url ? { url } : {}),
})

/** Metadata every page starts from; app/(site) and app/th each add their language. */
export const siteMetadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: HOME_COPY.en.meta.title,
    template: '%s · Easy CMS',
  },
  description: HOME_COPY.en.meta.description,
  // The SVG for browsers that take one; the .ico for those that ask /favicon.ico; a PNG for iOS.
  icons: {
    icon: [{ url: '/logo.svg', type: 'image/svg+xml' }, { url: '/favicon.ico', sizes: '16x16 32x32 48x48' }],
    apple: '/apple-touch-icon.png',
  },
  openGraph: siteOpenGraph('en'),
  twitter: { card: 'summary_large_image', images: [siteImage('en')] },
}

/**
 * The document around every page. English and Thai pages have their own root layouts, so each
 * gets the right <html lang> for search engines and screen readers.
 */
export function SiteShell({ lang, children }: { lang: 'en' | 'th'; children: React.ReactNode }) {
  return (
    <html
      lang={lang}
      className={`${bricolage.variable} ${geist.variable} ${geistMono.variable} ${thai.variable}`}
      suppressHydrationWarning
    >
      {/* eslint-disable-next-line @next/next/no-head-element -- the document of both root layouts (app/(site) and app/th) */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script defer src={UMAMI.src} data-website-id={UMAMI.websiteId} data-domains={UMAMI.domains} />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: jsonLdScript(
              siteJsonLd({ name: 'Easy CMS', url: SITE_URL, logo: `${SITE_URL}/logo.svg`, sameAs: [GITHUB_URL] }),
            ),
          }}
        />
      </head>
      <body>
        <a className="skip-link" href="#content">
          {lang === 'th' ? 'ข้ามไปยังเนื้อหา' : 'Skip to content'}
        </a>
        <SiteHeader menu={navMenu(lang)} />
        <main id="content" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter lang={lang} />
        <ContactWidget />
        {/* Tag Manager and the consent banner (@easy-cms/plugin-analytics). */}
        <EasyAnalytics />
      </body>
    </html>
  )
}
