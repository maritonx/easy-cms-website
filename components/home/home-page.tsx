import Link from 'next/link'
import { Fragment } from 'react'
import { jsonLdScript } from '@easy-cms/plugin-seo'
import { SITE_URL } from '@/easy-cms.config'
import { getSite } from '@/lib/cms'
import { highlight } from '@/lib/highlight'
import { HOME_COPY, type Locale } from '@/lib/home-copy'
import { npmDownloadsTotal } from '@/lib/npm-downloads'
import { DEMO_URL, GITHUB_URL, NPM_URL, SITE_REPO_URL, VERSION } from '@/lib/site'
import { type Brand, BrandLogo } from '../brand-logo'
import { CompareMatrix } from '../compare-matrix'
import { DeployButtons } from '../deploy-buttons'
import { ArrowIcon, CalendarCheckIcon, GitHubIcon, PlayIcon, UsersIcon } from '../icons'
import { StabilityNote } from '../stability-note'
import { AdminSpotlight } from './admin-spotlight'
import { AiDuo } from './ai-duo'
import { AppPicker } from './app-picker'
import { PhoneMore } from '../phone-more'
import { BackendCore } from './backend-core'
import { CodeSteps, type CodeStep } from './code-steps'
import { HeroBuild } from './hero-build'
import { HomeMotion } from './home-motion'
import { InstallCommand } from './install-command'
import { RuntimeCore } from './runtime-core'
import { type StackGroup, StackMarquee } from './stack-marquee'

/**
 * What Easy CMS is, for search results: free, MIT-licensed developer software, published by the
 * Organization in the site's JSON-LD (components/site-shell.tsx), described in the page's language.
 */
function softwareJsonLd(locale: Locale) {
  const home = locale === 'th' ? `${SITE_URL}/th` : SITE_URL
  return {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    '@id': `${home}/#software`,
    name: 'Easy CMS',
    description: HOME_COPY[locale].meta.description,
    inLanguage: locale,
    url: home,
    image: `${SITE_URL}${locale === 'th' ? '/og/site/th' : '/og/site'}`,
    screenshot: `${SITE_URL}/screenshots/dashboard-${locale}-dark.webp`,
    applicationCategory: 'DeveloperApplication',
    applicationSubCategory: 'Headless CMS',
    operatingSystem: 'Node.js 22.12 or later, Bun, Deno, Cloudflare Workers',
    softwareVersion: VERSION,
    license: 'https://opensource.org/licenses/MIT',
    isAccessibleForFree: true,
    downloadUrl: NPM_URL,
    sameAs: [GITHUB_URL],
    publisher: { '@id': `${SITE_URL}/#organization` },
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
}

/**
 * "Runs with": each logo and the docs page that says how, in the groups of `t.stack.groups`. Every one
 * is in the docs; the first three groups make the first row, the rest the second.
 */
const STACK_GROUPS: [Brand, string][][] = [
  [['nextjs', 'next'], ['nuxt', 'nuxt']],
  [['nodejs', 'deploy/vps'], ['bun', 'deploy/vps'], ['deno', 'deploy/vps'], ['cloudflareworkers', 'deploy/cloudflare-workers']],
  [
    ['vercel', 'deploy/vercel'],
    ['netlify', 'deploy/netlify'],
    ['docker', 'deploy/docker'],
    ['railway', 'deploy/other-hosts#railway'],
    ['render', 'deploy/other-hosts#render'],
    ['flyio', 'deploy/other-hosts#flyio'],
    ['coolify', 'deploy/other-hosts#coolify'],
  ],
  [['postgresql', 'databases'], ['sqlite', 'databases'], ['turso', 'databases'], ['neon', 'databases'], ['supabase', 'databases']],
  [
    ['r2', 'uploads#s3-cloudflare-r2-and-minio'],
    ['minio', 'uploads#s3-cloudflare-r2-and-minio'],
    ['googledrive', 'backups#destinations'],
    ['backblaze', 'backups#destinations'],
  ],
]
const TESTED: Brand[] = ['nodejs', 'bun', 'deno', 'cloudflareworkers', 'sqlite', 'postgresql']
const AI_TOOLS: Brand[] = ['claude', 'cursor', 'copilot']
/** Test cases in the Easy CMS repo's unit, integration and e2e suites, rounded down (Nov 2026). */
const TESTS = '1,200+'

/** Copy text with `backticks` as code. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith('`') && part.endsWith('`') ? <code key={i}>{part.slice(1, -1)}</code> : part,
      )}
    </>
  )
}

/** Per code-first step, the text that finds the line each note explains, in the order of `code.notes`. */
const CODE_PINS = [
  ['localization:', 'drafts: true', 'required: true', 'from: ', 'seoPlugin({'],
  ['createAdminRouteHandlers(config)', 'createRouteHandlers(config)', 'withEasyCMS({'],
  ['getEasyCMS(config)', 'cms.find(', '<li key'],
]

/** Shiki's HTML as one string per line: the inside of each `.line` span. */
function codeLines(html: string) {
  const code = html.slice(html.indexOf('<code>') + 6, html.lastIndexOf('</code>'))
  return code.split('\n').map((line) => line.replace(/^<span class="line">/, '').replace(/<\/span>$/, ''))
}

/** A highlighted line as plain text, to find a note's line in it. */
function lineText(html: string) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
}

/** One backend's config: a line per feature, found by the text that marks it. Keys from the guide. */
const BACKEND_CONFIG = `
export default defineConfig({
  auth: {
    providers: [google(), github()],
    roles: ['admin', 'editor', 'author'],
  },
  admin: { locale: 'th' },
  db: postgres(),
  upload: { storage: s3Storage({ bucket, region }) },
  routes: { api: '/api/cms' },
  workflows: [orderCheckout],
  collections: [{ slug: 'orders', stateMachine }],
  plugins: [aiPlugin()],
})`
const BACKEND_PINS: Record<string, string> = {
  key: 'providers:',
  shield: 'roles:',
  layout: 'admin:',
  db: 'db:',
  media: 'upload:',
  api: 'routes:',
  clock: 'workflows:',
  bolt: 'stateMachine',
  spark: 'aiPlugin',
}

/** The chart's scale in ms: the slowest fast request (104 ms) fits with a little room. */
const PF_MAX = 110

/** Text with **bold** words. */
function Bold({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        part.startsWith('**') && part.endsWith('**') ? <b key={i}>{part.slice(2, -2)}</b> : part,
      )}
    </>
  )
}

/** Text that may break only at its spaces: Thai would otherwise break inside a phrase. */
function Phrases({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="nw">{word}</span>
        </Fragment>
      ))}
    </>
  )
}

/** The code samples, in English apart from the comments. */
function samples(locale: Locale) {
  const t = HOME_COPY[locale]
  const c = t.code.comments
  const r = t.runtimes.comments
  return {
    config: `
import { defineConfig } from '@easy-cms/core'
import { postgres } from '@easy-cms/db-postgres'
import { seoPlugin } from '@easy-cms/plugin-seo'

export default defineConfig({
  secret: process.env.EASY_CMS_SECRET!,
  db: postgres({ url: process.env.DATABASE_URL! }),
  localization: { locales: ['en', 'th'], defaultLocale: 'en' },
  collections: [
    {
      slug: 'posts',
      drafts: true, versions: true, schedule: true,
      useAsTitle: 'title',
      fields: [
        { name: 'title', type: 'text', required: true, localized: true },
        { name: 'slug', type: 'slug', from: 'title' },
        { name: 'body', type: 'richText', localized: true },
      ],
    },
  ],
  plugins: [seoPlugin({ collections: ['posts'] })],
})`,
    routes: `
// app/admin/[[...path]]/route.ts
import { createAdminRouteHandlers } from '@easy-cms/next'
import config from '@/easy-cms.config'

export const { GET, HEAD } = createAdminRouteHandlers(config)


// app/api/cms/[[...path]]/route.ts
import { createRouteHandlers } from '@easy-cms/next'
import config from '@/easy-cms.config'

export const { GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS } =
  createRouteHandlers(config)


// next.config.ts
import { withEasyCMS } from '@easy-cms/next/config'
export default withEasyCMS({ /* ${c.routes} */ })`,
    page: `
import { getEasyCMS } from '@easy-cms/next'
import config from '@/easy-cms.config'

export const dynamic = 'force-dynamic'

export default async function Posts() {
  const cms = await getEasyCMS(config)
  const { docs } = await cms.find('posts', { limit: 10 })

  return (
    <ul>
      {docs.map((post) => (
        // ${c.page}
        <li key={post.id}>{post.title}</li>
      ))}
    </ul>
  )
}`,
    ai: `
const staff = ({ user }) => ['admin', 'front-desk'].includes(user?.role)

{ slug: 'bookings',
  fields: [
    { name: 'customer', type: 'relationship', to: 'customers' },
    { name: 'service', type: 'relationship', to: 'services' },
    { name: 'startsAt', type: 'date', required: true },
    { name: 'status', type: 'select', options: ['waiting', 'confirmed'] },
  ],
  access: {
    create: staff, update: staff,
    delete: ({ user }) => user?.role === 'admin',
  },
}`,
    runtimes: {
      vps: `
db: sqlite({ url: 'file:./cms.db' }),
upload: { dir: 'uploads' },
// ${r.vps}`,
      vercel: `
db: postgres({ url: process.env.DATABASE_URL }),
upload: { storage: vercelBlobStorage() },
// ${r.vercel}`,
      workers: `
db: sqlite({ url: process.env.DATABASE_URL }),
upload: { storage: s3Storage({ bucket, region: 'auto' }) },
// ${r.workers}`,
      docker: `
db: postgres({ url: process.env.DATABASE_URL }),
upload: { storage: s3Storage({ bucket: 'media' }) },
// ${r.docker}`,
      deno: `
db: sqlite({ url: 'file:./cms.db' }),
// ${r.deno}`,
    } as Record<string, string>,
  }
}

/** The hero's config, line by line: each of `collections`, `auth` and `upload` brings up an admin screen. */
const HERO_CONFIG = `
export default defineConfig({
  db: postgres({ url: process.env.DATABASE_URL }),
  collections: [posts, customers, bookings],
  auth: { providers: [microsoft()] },
  upload: { storage: s3Storage({ bucket: 'media' }) },
  jobs: [{ name: 'feed:import', every: 600, run }],
})`

/** The lines that change from host to host, lit in the Multi-runtime config. */
const SWAPPED = /^\s*(db|upload):/

/** A host's lines inside the config they all share. */
function runtimeConfig(lines: string) {
  const body = lines.trim().split('\n').map((l) => `  ${l}`).join('\n')
  return `export default defineConfig({\n  collections: [posts, pages, bookings],\n${body}\n})`
}

/** Each host's own mark, then what it runs with, and the command that runs it there. */
const RUNTIME_RUN: Record<string, { logos: Brand[]; command: string }> = {
  vps: { logos: ['nodejs', 'bun', 'sqlite'], command: 'npx easy-cms serve --port 3000' },
  vercel: { logos: ['nextjs', 'vercel', 'neon'], command: 'vercel deploy' },
  workers: { logos: ['cloudflareworkers', 'turso', 'r2'], command: 'npx easy-cms build --target workers && npx wrangler deploy' },
  docker: { logos: ['docker', 'postgresql'], command: 'docker run ghcr.io/maritonx/easy-cms:1' },
  deno: { logos: ['deno', 'sqlite'], command: 'deno run -A npm:easy-cms serve' },
}

/**
 * The home page in English (/) or Thai (/th). Reads the announcement. The roadmap's six levels are
 * on /why and /roadmap, not here: the page was long enough without them.
 */
export async function HomePage({ locale }: { locale: Locale }) {
  const t = HOME_COPY[locale]
  const code = samples(locale)
  const runtimeKeys = t.runtimes.options.map(([key]) => key)
  const [site, downloads, configHtml, routesHtml, pageHtml, heroHtml, aiHtml, runtimeHtml, backendHtml] = await Promise.all([
    getSite(),
    npmDownloadsTotal(),
    highlight(code.config, 'ts'),
    highlight(code.routes, 'ts'),
    highlight(code.page, 'tsx'),
    highlight(HERO_CONFIG, 'ts'),
    highlight(code.ai, 'ts'),
    Promise.all(runtimeKeys.map((k) => highlight(runtimeConfig(code.runtimes[k] ?? ''), 'ts', SWAPPED))),
    highlight(BACKEND_CONFIG, 'ts'),
  ])
  const announcement = site.announcement
  const docs = (page: string) => `${t.docs}/${page}`
  const shots = locale === 'th' ? 'th' : 'en'
  // Minor releases since 1.0: 1.46 is the 46th.
  const releases = Number(VERSION.split('.')[1] ?? 0)

  const stack: StackGroup[] = STACK_GROUPS.map((items, i) => ({
    label: t.stack.groups[i],
    // The Thai page's heading for Fly.io has the id "fly-io", the English one "flyio".
    items: items.map(([brand, page]) => ({ brand, href: docs(locale === 'th' ? page.replace('#flyio', '#fly-io') : page) })),
  }))

  const files = ['easy-cms.config.ts', 'app/admin/[[...path]]/route.ts', 'app/posts/page.tsx']
  const html = [configHtml, routesHtml, pageHtml]
  const steps: CodeStep[] = t.code.steps.map(([title, text], i) => {
    const lines = codeLines(html[i]!)
    const plain = lines.map(lineText)
    return {
      key: ['config', 'routes', 'page'][i]!,
      title,
      text: <Rich text={text} />,
      file: files[i]!,
      lines,
      notes: t.code.notes[i]!.flatMap(([noteTitle, noteText], n) => {
        const line = plain.findIndex((l) => l.includes(CODE_PINS[i]![n]!))
        return line < 0 ? [] : [{ line, title: noteTitle, text: <Rich text={noteText} /> }]
      }),
      gets: [...t.code.gets[i]!],
    }
  })

  const backendLines = codeLines(backendHtml)
  const backendText = backendLines.map(lineText)
  const backendPins = Object.fromEntries(
    Object.entries(BACKEND_PINS).map(([id, pin]) => [id, backendText.findIndex((l) => l.includes(pin))]),
  )
  const backendItems = t.backend.groups.flatMap(([group, , items]) =>
    items.map(([id, title, text, page]) => ({ id, group, title, text: <Rich text={text} />, href: docs(page) })),
  )

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(softwareJsonLd(locale)) }} />
      <HomeMotion />
      <section className="hero hero-dark spot-band">
        <div className="wrap">
          <div className="hero-copy">
            {announcement?.label && (
              <Link className="badge" href={announcement.href || '/changelog'}>
                {announcement.badge && <b>{announcement.badge}</b>}
                {announcement.label} <ArrowIcon />
              </Link>
            )}
            <h1>
              <span><Phrases text={t.hero.title} /></span> <em><Phrases text={t.hero.accent} /></em>
            </h1>
            <p className="lede">
              <Rich text={t.hero.lede} />
            </p>
            <div className="hero-start">
              <InstallCommand copyLabel={t.copy} copiedLabel={t.copied} from={`home-${locale}`} />
              <div className="hero-templates">
                <p>{t.hero.templates.lead}</p>
                <div className="pills">
                  <Link className="pill" href={docs('build-a-crm')} data-umami-event="hero-template" data-umami-event-template="crm">
                    <UsersIcon className="ic" />
                    {t.hero.templates.crm}
                    <ArrowIcon className="go" />
                  </Link>
                  <Link className="pill" href={docs('build-a-booking-system')} data-umami-event="hero-template" data-umami-event-template="booking">
                    <CalendarCheckIcon className="ic" />
                    {t.hero.templates.booking}
                    <ArrowIcon className="go" />
                  </Link>
                </div>
              </div>
            </div>
            <div className="cta-row">
              <Link className="btn primary" href={docs('getting-started')}>
                {t.hero.start} <ArrowIcon />
              </Link>
              {DEMO_URL && (
                <a className="btn" href={DEMO_URL} data-umami-event="open-studio" data-umami-event-from={`hero-${locale}`}>
                  <PlayIcon className="play" /> {t.hero.studio}
                </a>
              )}
              <a className="btn" href={GITHUB_URL}>
                <GitHubIcon /> {t.hero.star}
              </a>
            </div>
            <div className="hero-meta">
              {t.hero.meta.map((m) => <span key={m}>{m}</span>)}
            </div>
          </div>
          <div className="hero-visual">
            <HeroBuild html={heroHtml} shots={shots} alt={t.admin.title} labels={t.hero.build} />
          </div>
        </div>
      </section>

      <div className="stack stack-marquee">
        <div className="wrap">
          <StackMarquee
            rows={[stack.slice(0, 3), stack.slice(3)]}
            labels={{ label: t.stack.label, hosts: t.stack.hosts, hostsHref: docs('deploy'), pause: t.stack.pause, play: t.stack.play }}
          />
          <dl className="proof">
            {downloads !== null && (
              <div><dt>{t.stack.downloads}</dt><dd>{downloads.toLocaleString('en-US')}</dd></div>
            )}
            <div><dt>{t.stack.releases}</dt><dd>{releases}</dd></div>
            <div><dt>{t.stack.tests}</dt><dd>{TESTS}</dd></div>
            <div><dt>{t.stack.paywall}</dt><dd>0</dd></div>
          </dl>
          <a className="proof-link" href={SITE_REPO_URL}>{t.stack.source} <ArrowIcon /></a>
        </div>
      </div>

      <section className="section" id="code">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.code.eyebrow}</span>
            <h2>{t.code.title}</h2>
            <p>{t.code.text}</p>
          </div>
          <CodeSteps steps={steps} labels={t.code.labels} />
        </div>
      </section>

      <section className="section spot-band" id="admin">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.admin.eyebrow}</span>
            <h2>{t.admin.title} <em className="accent">{t.admin.accent}</em></h2>
            <p>{t.admin.text}</p>
            {DEMO_URL && (
              <div className="try-studio">
                <a className="btn primary" href={DEMO_URL} data-umami-event="open-studio" data-umami-event-from={`admin-${locale}`}>
                  <PlayIcon className="play" /> {t.admin.try}
                </a>
                <span>{t.admin.tryNote}</span>
              </div>
            )}
          </div>
          <AdminSpotlight
            items={t.admin.items}
            lang={shots}
            labels={{ list: t.admin.eyebrow, language: t.admin.language, larger: t.admin.larger, close: t.admin.close }}
          />
        </div>
      </section>

      <section className="section" id="features">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.backend.eyebrow}</span>
            <h2>{t.backend.title}</h2>
            <p>{t.backend.text}</p>
          </div>
          <BackendCore items={backendItems} lines={backendLines} pins={backendPins} labels={t.backend.core} />
        </div>
      </section>

      <section className="section spot-band rt-band" id="runtimes">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.runtimes.eyebrow}</span>
            <h2>
              {t.runtimes.title} <em>{t.runtimes.accent}</em>
            </h2>
            <p>{t.runtimes.text}</p>
          </div>
          <RuntimeCore
            labels={{
              core: t.runtimes.core,
              count: t.runtimes.count(t.runtimes.options.length),
              guide: t.runtimes.guide,
              pause: t.runtimes.pause,
              play: t.runtimes.play,
            }}
            options={t.runtimes.options.map(([key, title, uses, page], i) => ({
              key,
              title,
              uses,
              logos: RUNTIME_RUN[key]?.logos ?? [],
              html: runtimeHtml[i] ?? '',
              command: RUNTIME_RUN[key]?.command ?? '',
              guide: docs(page),
            }))}
          />
          <div className="tested">
            <b>{t.runtimes.tested}</b>
            <div className="tested-logos">
              {TESTED.map((b) => <BrandLogo key={b} name={b} label />)}
            </div>
            <span>{t.runtimes.testedMore}</span>
          </div>
        </div>
      </section>

      <section className="section" id="performance">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.proven.eyebrow}</span>
            <h2>{t.proven.title}</h2>
            <p>{t.proven.text}</p>
          </div>
          <PhoneMore className="pf" more={t.proven.more.replace('{n}', String(t.proven.fast.length))} less={t.proven.less}>
            <figure className="pf-board">
              <figcaption className="pf-head">
                <h3>{t.proven.chart.title}</h3>
                <span className="pf-legend" aria-hidden="true">
                  <span><i className="pf-key-p95" />{t.proven.chart.p95}</span>
                  <span><i className="pf-key-p50" />{t.proven.chart.p50}</span>
                </span>
              </figcaption>
              <ul className="pf-rows">
                {t.proven.fast.map(([name, perSecond, p50, p95]) => (
                  <li className="pf-row" key={name}>
                    <span className="pf-name">
                      {name}
                      <small>
                        {perSecond.toLocaleString('en-US')} {t.proven.chart.perSecond}
                      </small>
                    </span>
                    <span className="pf-track" aria-hidden="true">
                      <span className="pf-bar" style={{ '--w': p95 / PF_MAX, '--m': p50 / p95 } as React.CSSProperties} />
                    </span>
                    <span className="pf-val">
                      {p95}
                      <span>ms</span>
                      <span className="sr-only">
                        {' '}
                        {t.proven.chart.p95}, {t.proven.chart.p50} {p50} ms
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <div className="pf-axis" aria-hidden="true">
                {[0, 25, 50, 75, 100].map((ms) => (
                  <span key={ms} style={{ left: `${(ms / PF_MAX) * 100}%` }}>
                    {ms === 100 ? '100 ms' : ms}
                  </span>
                ))}
              </div>
              <div className="pf-slow">
                <div className="pf-slow-head">
                  <h4>{t.proven.slowTitle}</h4>
                  <span aria-hidden="true">{t.proven.chart.p95}</span>
                </div>
                <ul>
                  {t.proven.slow.map(([name, p95]) => (
                    <li key={name}>
                      <span>{name}</span>
                      <b>
                        {p95}
                        <span className="sr-only"> {t.proven.chart.p95}</span>
                      </b>
                    </li>
                  ))}
                </ul>
                <p>
                  <Rich text={t.proven.slowNote} />
                </p>
              </div>
            </figure>
            <div className="pf-side">
              <StabilityNote locale={locale} card />
              <div className="pf-nightly">
                <h3>
                  <span className="pf-dot" aria-hidden="true" />
                  {t.proven.nightly.title}
                </h3>
                <ol>
                  {t.proven.nightly.steps.map((step) => (
                    <li key={step}>
                      <span>
                        <Bold text={step} />
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </PhoneMore>
          <div className="pf-foot">
            <p className="perf-setup">{t.proven.setup}</p>
            <Link className="why-more" href={docs(t.proven.page)}>
              {t.proven.link} <ArrowIcon />
            </Link>
          </div>
        </div>
      </section>

      <section className="section spot-band rt-band ai-band" id="ai">
        <div className="wrap ai-split">
          <div className="section-head">
            <span className="eyebrow">{t.ai.eyebrow}</span>
            <h2>
              {t.ai.title} <em>{t.ai.accent}</em>
            </h2>
            <p><Rich text={t.ai.text} /></p>
            <div className="works-with">
              <span>{t.ai.worksWith}</span>
              {AI_TOOLS.map((b) => <BrandLogo key={b} name={b} label />)}
            </div>
            <div className="cta-row">
              <a className="btn primary" href={docs('mcp')}>{t.ai.connect} <ArrowIcon /></a>
              <a className="btn" href="/llms.txt">{t.ai.open}</a>
            </div>
          </div>
          <AiDuo html={aiHtml} lines={(aiHtml.match(/class="line"/g) ?? []).length} labels={t.ai.duo} />
        </div>
      </section>

      <section className="section" id="compare">
        <div className="wrap">
          <div className="section-head">
            <span className="eyebrow">{t.compare.eyebrow}</span>
            <h2>{t.compare.title} <em className="accent">{t.compare.accent}</em></h2>
            <p>{t.compare.text}</p>
          </div>
          <CompareMatrix locale={locale} />
        </div>
      </section>

      <section className="section band-tint" id="faq">
        <div className="wrap faq-split">
          <div className="section-head">
            <span className="eyebrow">{t.faq.eyebrow}</span>
            <h2>{t.faq.title}</h2>
            <p>
              {t.faq.text} <a href={`${GITHUB_URL}/discussions`}>{t.faq.ask}</a>.
            </p>
          </div>
          <div className="faq">
            {t.faq.items.map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <span className="plus" aria-hidden="true" />
                </summary>
                <p><Rich text={a} /></p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="final-box final-apps">
            <div className="final-copy">
              <h2>{t.final.title} <em className="accent">{t.final.accent}</em></h2>
              <p>{t.final.text}</p>
              <div className="cta-row">
                <Link className="btn primary" href={docs('getting-started')}>{t.final.guide} <ArrowIcon /></Link>
                <a className="btn" href={GITHUB_URL}><GitHubIcon /> {t.final.source}</a>
                <DeployButtons locale={locale} from={`home-final-${locale}`} />
              </div>
            </div>
            <AppPicker labels={t.final.apps} copyLabel={t.copy} copiedLabel={t.copied} from={`home-final-${locale}`} />
          </div>
        </div>
      </section>
    </>
  )
}
