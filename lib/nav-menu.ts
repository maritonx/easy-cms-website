/**
 * The header's menu: a track of items, four of them with a panel. Built on the server from the
 * docs sidebar, the plugins list and the Why copy, so the header's client code gets plain data
 * and none of those modules.
 */
import { docsFor } from './docs/sidebar'
import { PLUGINS, PLUGINS_COPY } from './plugins'
import { COMPETITORS } from './why/compare'
import { type Locale, PERSONAS, WHY_UI, whyHref } from './why/copy'

/** An icon, a title and a line under it. `icon` is a FeatureIcon name. */
export type NavTile = { href: string; title: string; hint: string; icon: string; tag?: string }
export type NavLink = { href: string; label: string }
type Foot = { text: NavLink | string; more: NavLink }

export type NavPanel =
  | {
      kind: 'why'
      lead: { href: string; title: string; hint: string }
      forTitle: string
      personas: NavTile[]
      compareTitle: string
      vs: string
      compare: NavLink[]
      foot: Foot
    }
  | { kind: 'tiles'; tiles: NavTile[]; foot: Foot }
  | { kind: 'blog'; latest: string; empty: string; foot: Foot }

/** `match` is the path prefix that marks the item as the current page. */
export type NavItem = { key: string; label: string; href: string; match: string; panel?: NavPanel }

export type NavMenu = {
  locale: Locale
  label: string
  items: NavItem[]
  /** The folded menu's button and the switch to the other language. */
  menu: { open: string; close: string }
}

const COPY = {
  en: {
    label: 'Main',
    menu: { open: 'Menu', close: 'Close menu' },
    docs: 'Docs',
    docsFoot: 'Nuxt, Next.js or a standalone server',
    allDocs: 'All docs',
    docHints: {
      'guide/getting-started': 'One command, then an admin at /admin',
      'guide/tutorial': 'Collections, access and the admin, step by step',
      'guide/configuration': 'One file: collections, fields and hooks',
      'guide/access-control': 'Roles, row rules and single fields',
      'guide/deploy/index': 'Vercel, Netlify, Docker or your own server',
      'guide/recipes/index': 'Short answers to everyday jobs',
    },
    plugins: 'Plugins',
    pluginsFoot: (n: number) => `${n} official plugins, plus adapters for frameworks and databases`,
    allPlugins: 'All plugins',
    pluginHints: {
      seo: 'Meta fields, a search preview and sitemaps',
      ai: 'Claude, GPT or Gemini for alt text and translation',
      forms: 'Forms built in the admin, submissions kept',
      social: 'Write a post once, send it to several networks',
      ecommerce: 'Products, variants, carts and checkout',
      backups: 'To Google Drive or S3-compatible storage',
    },
    blog: 'Blog',
    blogFoot: 'Release notes, guides and engineering write-ups',
    allPosts: 'All posts',
    latest: 'Latest',
    noPosts: 'No posts yet',
    vs: 'vs',
    roadmap: 'Roadmap',
    changelog: 'Changelog',
  },
  th: {
    label: 'เมนูหลัก',
    menu: { open: 'เมนู', close: 'ปิดเมนู' },
    docs: 'เอกสาร',
    docsFoot: 'ใช้กับ Nuxt, Next.js หรือ server แยก',
    allDocs: 'เอกสารทั้งหมด',
    docHints: {
      'guide/getting-started': 'คำสั่งเดียว แล้วได้หน้า admin ที่ /admin',
      'guide/tutorial': 'collection สิทธิ์ และหน้า admin ทีละขั้น',
      'guide/configuration': 'ไฟล์เดียว: collection, field และ hook',
      'guide/access-control': 'บทบาท สิทธิ์ระดับแถว และระดับ field',
      'guide/deploy/index': 'Vercel, Netlify, Docker หรือ server ของคุณ',
      'guide/recipes/index': 'คำตอบสั้น ๆ สำหรับงานที่ทำบ่อย',
    },
    plugins: 'Plugin',
    pluginsFoot: (n: number) => `plugin ทางการ ${n} ตัว พร้อม adapter สำหรับ framework และฐานข้อมูล`,
    allPlugins: 'plugin ทั้งหมด',
    pluginHints: {
      seo: 'field meta ตัวอย่างผลค้นหา และ sitemap',
      ai: 'Claude, GPT หรือ Gemini ช่วยเขียน alt text และแปล',
      forms: 'สร้างฟอร์มในหน้า admin เก็บข้อมูลที่ส่งเข้ามา',
      social: 'เขียนโพสต์ครั้งเดียว ส่งไปหลายเครือข่าย',
      ecommerce: 'สินค้า ตัวเลือก ตะกร้า และ checkout',
      backups: 'ไป Google Drive หรือ storage ที่รองรับ S3',
    },
    blog: 'บล็อก',
    blogFoot: 'บทความภาษาไทยเกี่ยวกับ Easy CMS',
    allPosts: 'บทความทั้งหมด',
    latest: 'ล่าสุด',
    noPosts: 'ยังไม่มีบทความ',
    vs: 'กับ',
    roadmap: 'Roadmap',
    changelog: 'Changelog',
  },
} as const

/** The docs in the panel, by sidebar file, with their icons. */
const DOCS = [
  ['guide/getting-started', 'terminal'],
  ['guide/tutorial', 'book'],
  ['guide/configuration', 'file'],
  ['guide/access-control', 'shield'],
  ['guide/deploy/index', 'cloud'],
  ['guide/recipes/index', 'list'],
] as const

/** The plugins in the panel, by slug, with their icons. */
const PLUGIN_PICKS = [
  ['seo', 'seo'],
  ['ai', 'spark'],
  ['forms', 'form'],
  ['social', 'share'],
  ['ecommerce', 'cart'],
  ['backups', 'db'],
] as const

const PERSONA_ICONS = { developers: 'api', teams: 'layers', agencies: 'briefcase' } as const

export function navMenu(locale: Locale): NavMenu {
  const t = COPY[locale]
  const why = WHY_UI[locale]
  const prefix = locale === 'th' ? '/th' : ''
  const docs = docsFor(locale)

  const docTiles: NavTile[] = DOCS.map(([file, icon]) => {
    const doc = docs.find((d) => d.file === file)
    if (!doc) throw new Error(`nav-menu: ${file} is not in the docs sidebar`)
    return { href: doc.href, title: doc.title, hint: t.docHints[file], icon }
  })

  const pluginTiles: NavTile[] = PLUGIN_PICKS.map(([slug, icon]) => {
    const plugin = PLUGINS.find((p) => p.slug === slug)
    if (!plugin) throw new Error(`nav-menu: no plugin ${slug}`)
    return {
      href: `${prefix}/plugins/${slug}`,
      title: plugin.name[locale],
      hint: t.pluginHints[slug],
      icon,
      ...(plugin.experimental ? { tag: PLUGINS_COPY[locale].experimental } : {}),
    }
  })

  return {
    locale,
    label: t.label,
    menu: t.menu,
    items: [
      {
        key: 'why',
        label: why.menu,
        href: whyHref('', locale),
        match: whyHref('', locale),
        panel: {
          kind: 'why',
          lead: { href: whyHref('', locale), title: why.lead.replace(/\s*→$/, ''), hint: why.leadHint },
          forTitle: why.forTitle,
          personas: PERSONAS.map((p) => ({
            href: whyHref(p.slug, locale),
            title: p[locale].menu.label,
            hint: p[locale].menu.hint,
            icon: PERSONA_ICONS[p.slug],
          })),
          compareTitle: why.compareTitle,
          vs: t.vs,
          compare: COMPETITORS.map((c) => ({ href: whyHref(`compare/${c.slug}`, locale), label: c.name })),
          foot: {
            text: { href: whyHref('', locale), label: why.overview },
            more: { href: whyHref('compare', locale), label: why.allCompared },
          },
        },
      },
      {
        key: 'docs',
        label: t.docs,
        href: `${prefix}/docs`,
        match: `${prefix}/docs`,
        panel: { kind: 'tiles', tiles: docTiles, foot: { text: t.docsFoot, more: { href: `${prefix}/docs`, label: t.allDocs } } },
      },
      {
        key: 'plugins',
        label: t.plugins,
        href: `${prefix}/plugins`,
        match: `${prefix}/plugins`,
        panel: {
          kind: 'tiles',
          tiles: pluginTiles,
          foot: { text: t.pluginsFoot(PLUGINS.length), more: { href: `${prefix}/plugins`, label: t.allPlugins } },
        },
      },
      {
        key: 'blog',
        label: t.blog,
        href: `${prefix}/blog`,
        match: `${prefix}/blog`,
        panel: {
          kind: 'blog',
          latest: t.latest,
          empty: t.noPosts,
          foot: { text: t.blogFoot, more: { href: `${prefix}/blog`, label: t.allPosts } },
        },
      },
      { key: 'roadmap', label: t.roadmap, href: `${prefix}/roadmap`, match: `${prefix}/roadmap` },
      // The changelog is in English only.
      { key: 'changelog', label: t.changelog, href: '/changelog', match: '/changelog' },
    ],
  }
}

/** A post in the Blog panel, as GET /api/nav-posts sends it. */
export type NavPost = {
  href: string
  title: string
  date: string
  /** "10 min", in the post's language. */
  read: string
  cover: string | null
  coverText: string
  /** The category's name, for the cover's title bar: "Release", "Guide". */
  coverLabel: string
}
