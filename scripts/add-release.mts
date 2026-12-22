/**
 * Puts one release from scripts/releases.json on the changelog, and points the home page's
 * announcement badge at it. Nothing else in the database is touched (unlike `pnpm seed`).
 *
 *   pnpm release:add                     the newest release in releases.json, local database
 *   … --version=1.65.0                   a release other than the newest
 *   … --dry-run                          say what would change, write nothing
 *   … --no-announcement                  leave the home page badge as it is
 *
 * On easycms.dev, from the server once this file is deployed (deploy/README.md, "Day to day"):
 *
 *   docker compose exec web node --import tsx scripts/add-release.mts --dry-run
 *
 * The release is added only when its version isn't on the changelog yet, so running it twice
 * is safe. The badge shows the minor version (1.65) for a minor or major release and the full
 * version for a patch, links to the release, and reads the release's title.
 */
import { readFileSync } from 'node:fs'
import { createEasyCMS } from '@easy-cms/core'
import configModule from '../easy-cms.config'

// The config is a CommonJS module to Node here (the package isn't "type": "module").
const config = (configModule as { default?: typeof configModule }).default ?? configModule

type Release = {
  version: string
  title: string
  date: string
  kind: 'patch' | 'minor' | 'major'
  summary: string
  changes: string[]
  packages: string[]
  needsMigration: boolean
}
type Announcement = { badge?: string | null; label?: string | null; href?: string | null }

const arg = (name: string) => process.argv.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3)
const dryRun = process.argv.includes('--dry-run')
const announce = !process.argv.includes('--no-announcement')

// Outside production, Easy CMS pushes the config's schema into the database at startup, which can
// drop columns. Only the local SQLite file may be used that way (as in scripts/seed.mts).
const url = process.env.DATABASE_URL || 'file:./cms.db'
if (!url.startsWith('file:') && process.env.NODE_ENV !== 'production') {
  console.error(`${url} is not a local file: run with NODE_ENV=production, as the server's container does.`)
  process.exit(1)
}

// Newest first, as in the Easy CMS changelog.
const releases: Release[] = JSON.parse(readFileSync(new URL('./releases.json', import.meta.url), 'utf8'))
const wanted = arg('version')
const release = wanted ? releases.find((r) => r.version === wanted) : releases[0]
if (!release) {
  console.error(`${wanted} is not in scripts/releases.json.`)
  process.exit(1)
}

const where = url.startsWith('file:') ? url : new URL(url).host
console.log(`${dryRun ? '[dry run] ' : ''}${where}: release ${release.version} "${release.title}"`)

const cms = await createEasyCMS(config)
try {
  const { docs } = await cms.find('releases', { where: { version: { equals: release.version } }, limit: 1, draft: true })
  if (docs.length > 0) {
    console.log(`releases: ${release.version} is there already (${docs[0].status}), kept`)
  } else {
    const what = `${release.changes.length} changes, ${release.packages.length} packages`
    if (dryRun) console.log(`releases: ${release.version} would be added as published, ${what}`)
    else {
      await cms.create('releases', {
        ...release,
        changes: release.changes.map((text) => ({ text })),
        packages: release.packages.map((name) => ({ name })),
        status: 'published',
      } as never)
      console.log(`releases: ${release.version} added as published, ${what}`)
    }
  }

  if (announce) {
    const site = (await cms.findGlobal('site')) as { siteName?: string; announcement?: Announcement | null }
    const before = site.announcement ?? {}
    const after = {
      badge: release.kind === 'patch' ? release.version : release.version.split('.').slice(0, 2).join('.'),
      label: release.title,
      href: `/changelog#v${release.version}`,
    }
    const show = (a: Announcement) => `${a.badge ?? '-'} "${a.label ?? ''}" → ${a.href ?? '-'}`
    if (before.badge === after.badge && before.label === after.label && before.href === after.href) {
      console.log(`announcement: already ${show(after)}`)
    } else {
      console.log(`announcement: ${show(before)}`)
      console.log(`          to: ${show(after)}`)
      if (!dryRun) {
        await cms.updateGlobal('site', { siteName: site.siteName ?? 'Easy CMS', announcement: after })
        console.log('announcement: updated')
      }
    }
  }
  if (dryRun) console.log('[dry run] nothing was written')
} finally {
  await cms.destroy()
}
