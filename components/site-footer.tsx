import Link from 'next/link'
import { GITHUB_URL, NPM_URL } from '@/lib/site'
import { ArrowUpIcon, Logo } from './icons'

const COLUMNS_EN = [
  {
    title: 'Product',
    links: [
      ['/why', 'Why Easy CMS'],
      ['/why/compare', 'Compare'],
      ['/#features', 'Features'],
      ['/#admin', 'Admin'],
      ['/plugins', 'Plugins'],
      ['/roadmap', 'Roadmap'],
      ['/changelog', 'Changelog'],
    ],
  },
  {
    title: 'Docs',
    links: [
      ['/docs/getting-started', 'Getting started'],
      ['/docs/next', 'Next.js'],
      ['/docs/nuxt', 'Nuxt'],
      ['/docs/reference/config', 'Reference'],
      ['/th/docs', 'เอกสารภาษาไทย'],
    ],
  },
  {
    title: 'Resources',
    links: [
      ['/blog', 'Blog'],
      ['/docs/recipes', 'Recipes'],
      ['/showcase', 'Showcase'],
    ],
  },
  {
    title: 'Community',
    links: [
      [GITHUB_URL, 'GitHub'],
      [`${GITHUB_URL}/discussions`, 'Discussions'],
      [`${GITHUB_URL}/issues`, 'Issues'],
      [NPM_URL, 'npm'],
    ],
  },
]

const COLUMNS_TH = [
  {
    title: 'ผลิตภัณฑ์',
    links: [
      ['/th/why', 'ทำไมต้อง Easy CMS'],
      ['/th/why/compare', 'เปรียบเทียบ'],
      ['/th#features', 'ฟีเจอร์'],
      ['/th#admin', 'หน้า admin'],
      ['/th/plugins', 'Plugin'],
      ['/th/roadmap', 'Roadmap'],
      ['/changelog', 'Changelog'],
    ],
  },
  {
    title: 'เอกสาร',
    links: [
      ['/th/docs/getting-started', 'เริ่มใช้งาน'],
      ['/th/docs/next', 'Next.js'],
      ['/th/docs/nuxt', 'Nuxt'],
      ['/th/docs/reference/config', 'ข้อมูลอ้างอิง'],
      ['/docs', 'Docs in English'],
    ],
  },
  {
    title: 'แหล่งข้อมูล',
    links: [
      ['/th/blog', 'บล็อก'],
      ['/blog', 'Blog (English)'],
      ['/th/docs/recipes', 'สูตรสำเร็จ'],
      ['/showcase', 'ผลงาน'],
    ],
  },
  {
    title: 'ชุมชน',
    links: [
      [GITHUB_URL, 'GitHub'],
      [`${GITHUB_URL}/discussions`, 'Discussions'],
      [`${GITHUB_URL}/issues`, 'Issues'],
      [NPM_URL, 'npm'],
    ],
  },
]

export function SiteFooter({ lang = 'en' }: { lang?: 'en' | 'th' }) {
  const COLUMNS = lang === 'th' ? COLUMNS_TH : COLUMNS_EN
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <Link className="brand" href={lang === 'th' ? '/th' : '/'}>
              <Logo />
              Easy CMS
            </Link>
            <p>
              {lang === 'th'
                ? 'backend TypeScript ที่มีหน้า admin ในตัว'
                : 'The TypeScript backend with an admin built in.'}
            </p>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h2>{col.title}</h2>
              <ul>
                {col.links.map(([href, label]) => (
                  <li key={href}>
                    {href.startsWith('http') ? <a href={href}>{label}</a> : <Link href={href}>{label}</Link>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="foot-mark">
          {/* The name again, as decoration: the link at the top of the footer already says it. */}
          <div className="foot-word" aria-hidden="true">
            <span>
              Easy<b>CMS</b>
            </span>
          </div>
          <span className="foot-built">
            {lang === 'th' ? 'สร้างด้วย Next.js และ Easy CMS' : 'Built with Next.js and Easy CMS'}
          </span>
        </div>
        <div className="foot-bottom">
          <div>
            © 2026 Kanawut K. · MIT License ·{' '}
            <Link href={lang === 'th' ? '/th/privacy' : '/privacy'}>
              {lang === 'th' ? 'นโยบายความเป็นส่วนตัว' : 'Privacy'}
            </Link>{' '}
            ·{' '}
            {/* Opens the consent banner again (@easy-cms/plugin-analytics). */}
            <a href="#cookie-settings" data-easy-consent>
              {lang === 'th' ? 'ตั้งค่าคุกกี้' : 'Cookie settings'}
            </a>
            <p className="foot-note">
              {lang === 'th'
                ? 'ชื่อและโลโก้ของผลิตภัณฑ์เป็นเครื่องหมายการค้าของเจ้าของ'
                : 'Product names and logos are trademarks of their owners.'}
            </p>
          </div>
          <a className="foot-top" href="#top">
            {lang === 'th' ? 'กลับขึ้นด้านบน' : 'Back to top'}
            <ArrowUpIcon />
          </a>
        </div>
      </div>
    </footer>
  )
}
