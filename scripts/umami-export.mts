/**
 * Views of posts that Umami Cloud counted before Easy CMS did, as the CSV `easy-cms
 * analytics:import` reads: one line per post and day, in Bangkok days, as `views.timeZone`.
 *
 *   pnpm umami:export                     # UMAMI_API_KEY in .env.local, or in the environment
 *   pnpm umami:export --from 2026-11-01 --to 2026-11-30 --out november.csv
 *
 * It writes umami.csv and lists what it read, and the paths that are no published post. It only
 * reads: from Umami, and the published posts from the site's API. Then, from this folder:
 *
 *   ssh deploy@<host> "cd /srv/easycms && docker compose exec -T web \
 *     node node_modules/easy-cms/bin/easy-cms.js analytics:import --dry-run" < umami.csv
 *
 * and again without --dry-run once the lines read right.
 */
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { UMAMI } from '../lib/site'

/** Umami counted from the first day; Easy CMS from 10:10 on 10 December 2026. */
const FIRST = '2026-10-17'
const LAST = '2026-12-09'
/** Bangkok is UTC+7 all year. */
const OFFSET = 7 * 60 * 60 * 1000
const DAY = 24 * 60 * 60 * 1000
const PAGE = 500
/** Umami Cloud allows 50 calls in 15 seconds. */
const PAUSE = 400

const { values } = parseArgs({
  options: {
    from: { type: 'string', default: FIRST },
    to: { type: 'string', default: LAST },
    site: { type: 'string', default: 'https://easycms.dev' },
    out: { type: 'string', default: 'umami.csv' },
  },
})
const key = process.env.UMAMI_API_KEY
const api = (process.env.UMAMI_API_URL ?? 'https://api.umami.is/v1').replace(/\/$/, '')
const log = (line = '') => process.stdout.write(`${line}\n`)

if (!key) {
  log('UMAMI_API_KEY is missing: make one in Umami Cloud (Settings → API keys), and put it in .env.local.')
  process.exit(1)
}
const isDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && !Number.isNaN(Date.parse(day))
if (!isDay(values.from) || !isDay(values.to) || values.from > values.to) {
  log(`--from ${values.from} --to ${values.to}: two days, YYYY-MM-DD, the first not after the last.`)
  process.exit(1)
}

/** Every day from the first to the last, as YYYY-MM-DD. */
function days(from: string, to: string) {
  const out: string[] = []
  for (let t = Date.parse(from); t <= Date.parse(to); t += DAY) out.push(new Date(t).toISOString().slice(0, 10))
  return out
}

/** The post's slug in a path Umami counted, or null: /blog/<slug> and /th/blog/<slug>. */
function slugOf(path: string) {
  const bare = path.split(/[?#]/)[0].replace(/\/+$/, '').replace(/\.md$/, '')
  const match = /^(?:\/th)?\/blog\/([^/]+)$/.exec(bare)
  if (!match) return null
  try {
    return decodeURIComponent(match[1])
  } catch {
    return match[1]
  }
}

type Row = { name: string; pageviews: number; visitors: number }

async function umami(path: string, query: Record<string, string | number>) {
  const url = `${api}${path}?${new URLSearchParams(Object.entries(query).map(([k, v]) => [k, String(v)]))}`
  const response = await fetch(url, { headers: { accept: 'application/json', authorization: `Bearer ${key}` } })
  if (!response.ok) throw new Error(`Umami answered ${response.status} to ${path}: ${(await response.text()).slice(0, 300)}`)
  return response.json() as Promise<unknown>
}

/** Views and visitors per path on one Bangkok day. */
async function day(date: string) {
  const startAt = Date.parse(date) - OFFSET
  const rows: Row[] = []
  for (let offset = 0; ; offset += PAGE) {
    const page = await umami(`/websites/${UMAMI.websiteId}/metrics/expanded`, {
      type: 'path',
      startAt,
      endAt: startAt + DAY - 1,
      timezone: 'Asia/Bangkok',
      limit: PAGE,
      offset,
    })
    const ok = (row: unknown): row is Row =>
      typeof row === 'object' &&
      row !== null &&
      typeof (row as Row).name === 'string' &&
      Number.isInteger((row as Row).pageviews) &&
      Number.isInteger((row as Row).visitors)
    if (!Array.isArray(page) || !page.every(ok))
      throw new Error(`Umami's answer for ${date} isn't rows of name, pageviews and visitors: ${JSON.stringify(page).slice(0, 300)}`)
    rows.push(...page)
    if (page.length < PAGE) return rows
    await new Promise((resolve) => setTimeout(resolve, PAUSE))
  }
}

/** The slugs of the site's published posts. */
async function posts(site: string) {
  const slugs = new Set<string>()
  for (let page = 1; ; page++) {
    const response = await fetch(`${site.replace(/\/$/, '')}/api/cms/posts?limit=100&page=${page}&depth=0`)
    if (!response.ok) throw new Error(`${site} answered ${response.status} for the posts`)
    const { docs, hasNextPage } = (await response.json()) as { docs: { slug?: string }[]; hasNextPage: boolean }
    for (const post of docs) if (post.slug) slugs.add(post.slug)
    if (!hasNextPage) return slugs
  }
}

const known = await posts(values.site)
/** "slug day" → the day's numbers; paths of one post (a query, a trailing slash) are added up. */
const lines = new Map<string, { slug: string; day: string; views: number; uniques: number }>()
const unknown = new Map<string, number>()
let read = 0

for (const date of days(values.from, values.to)) {
  const rows = await day(date)
  for (const row of rows) {
    const slug = slugOf(row.name)
    if (!slug) continue
    read += row.pageviews
    if (!known.has(slug)) {
      unknown.set(row.name, (unknown.get(row.name) ?? 0) + row.pageviews)
      continue
    }
    const line = lines.get(`${slug} ${date}`) ?? { slug, day: date, views: 0, uniques: 0 }
    line.views += row.pageviews
    line.uniques += row.visitors
    lines.set(`${slug} ${date}`, line)
  }
  log(`${date}  ${rows.length} paths`)
  await new Promise((resolve) => setTimeout(resolve, PAUSE))
}

const csv = (cell: string) => (/[",\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell)
const sorted = [...lines.values()].filter((l) => l.views > 0).sort((a, b) => a.day.localeCompare(b.day) || a.slug.localeCompare(b.slug))
writeFileSync(
  values.out,
  ['collection,slug,locale,day,views,uniques', ...sorted.map((l) => `posts,${csv(l.slug)},,${l.day},${l.views},${Math.min(l.uniques, l.views)}`)]
    .join('\n')
    .concat('\n'),
)

const views = sorted.reduce((sum, l) => sum + l.views, 0)
log()
log(`${values.from} to ${values.to}: ${read} views of /blog/* and /th/blog/* pages.`)
log(`${values.out}: ${sorted.length} lines, ${new Set(sorted.map((l) => l.slug)).size} posts, ${views} views.`)
if (unknown.size) {
  log(`Left out, no published post (${read - views} views):`)
  for (const [path, count] of [...unknown].sort((a, b) => b[1] - a[1])) log(`  ${path}  ${count}`)
}
