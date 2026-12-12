import 'server-only'
import { ImageResponse } from 'next/og'
import { SITE_URL } from '@/easy-cms.config'
import { ogFonts } from '@/lib/og'

/** The words on the share image, in the home page's own: its headline and what Easy CMS is. */
const WORDS = {
  en: { title: 'One TypeScript file.', accent: 'A whole backend.', what: 'Headless CMS and backend for Next.js and Nuxt' },
  th: { title: 'ไฟล์ TypeScript เดียว', accent: 'ได้ backend ครบ', what: 'headless CMS และ backend สำหรับ Next.js และ Nuxt' },
}

/** The share image for pages without their own, in English (/og/site) or Thai (/og/site/th). */
export async function siteImage(locale: 'en' | 'th') {
  const w = WORDS[locale]
  // Thai has no capitals to pull together, and tight tracking breaks its vowel marks.
  const heading = { fontSize: 76, fontWeight: 700, lineHeight: 1.1, letterSpacing: locale === 'th' ? 0 : -2 }
  const rule = (width: number) => <div style={{ width, height: 14, borderRadius: 7, background: '#ffffff' }} />
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: 80,
          background: 'radial-gradient(70% 90% at 85% 0%, #1d3a31 0%, #0b1210 70%)',
          color: '#e4eee9',
          fontFamily: 'Plex',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          <div
            style={{
              width: 76,
              height: 76,
              borderRadius: 18,
              background: '#4f9e86',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              gap: 9,
              padding: '0 20px',
            }}
          >
            {rule(36)}
            {rule(27)}
            {rule(36)}
          </div>
          <div style={{ fontSize: 44, fontWeight: 700 }}>Easy CMS</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={heading}>{w.title}</div>
          <div style={{ ...heading, color: '#6fbfa5' }}>{w.accent}</div>
          <div style={{ marginTop: 14, fontSize: 34, fontWeight: 500, color: '#c3d6ce' }}>{w.what}</div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 28, color: '#8fa49c' }}>
          <span>npm create easy-cms@latest</span>
          <span>{new URL(SITE_URL).host}</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630, fonts: await ogFonts() },
  )
}
