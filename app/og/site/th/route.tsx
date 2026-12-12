import { siteImage } from '@/lib/og-site'

// The Thai share image, for the Thai pages without their own (app/th/layout.tsx).
export const dynamic = 'force-static'

export function GET() {
  return siteImage('th')
}
