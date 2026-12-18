import 'server-only'
import { highlight } from '../highlight'
import type { TourCode } from './copy'

/**
 * The code samples in the persona pages' hero tour. Each one is cut down from the docs page its
 * point links to (configuration, auth and sso, local-api, jobs, databases, standalone, multi-tenant),
 * so check that page when the API changes.
 */
const SAMPLES: Record<TourCode, { file: string; lang: string; code: string }> = {
  config: {
    file: 'easy-cms.config.ts',
    lang: 'ts',
    code: `
export default defineConfig({
  db: sqlite({ url: 'file:./data/cms.db' }),
  collections: [
    {
      slug: 'posts',
      drafts: true,
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'slug', type: 'slug', from: 'title' },
        { name: 'body', type: 'richText' },
      ],
      access: {
        read: anyone,
        update: ({ user }) => user?.role === 'admin' || { author: { equals: user?.id } },
      },
    },
  ],
})`,
  },
  auth: {
    file: 'easy-cms.config.ts',
    lang: 'ts',
    code: `
import { github, google, microsoft } from '@easy-cms/auth-oauth'

export default defineConfig({
  serverURL: 'https://cms.example.com',
  auth: {
    roles: ['admin', 'editor', 'author'],
    providers: [google()], // reads GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET
  },
})`,
  },
  query: {
    file: 'app/posts/page.tsx',
    lang: 'ts',
    code: `
const cms = await getEasyCMS(config)
const { docs } = await cms.find('posts', { limit: 10 })
docs[0].title // string`,
  },
  jobs: {
    file: 'easy-cms.config.ts',
    lang: 'ts',
    code: `
export default defineConfig({
  timeZone: 'Asia/Bangkok',
  jobs: [
    // Every 10 minutes.
    { name: 'feed:import', every: 600, run: ({ cms }) => importFeed(cms) },
    // Every day at 02:00. Admins may change when it runs.
    { name: 'sitemap:refresh', at: '02:00', adminSchedule: true, run: refreshSitemap },
  ],
})

// In a hook, an endpoint, an action…
await cms.jobs.enqueue('send-receipt', { orderId: order.id })`,
  },
  databases: {
    file: 'easy-cms.config.ts',
    lang: 'ts',
    code: `
import { sqlite } from '@easy-cms/db-sqlite'
import { postgres } from '@easy-cms/db-postgres'

db: sqlite({ url: 'file:./cms.db' }) // relative to the project root
db: sqlite({ url: 'libsql://my-db.turso.io', authToken: process.env.TURSO_TOKEN })
db: postgres({ url: process.env.DATABASE_URL })`,
  },
  serve: {
    file: 'terminal',
    lang: 'bash',
    code: `
# Node.js
NODE_ENV=production npx easy-cms serve --trust-proxy
# Bun
bunx --bun easy-cms serve
# Deno
deno run -A npm:easy-cms serve
# Cloudflare Workers
npx easy-cms build --target workers
npx wrangler deploy`,
  },
  tenant: {
    file: 'easy-cms.config.ts',
    lang: 'ts',
    code: `
import { multiTenantPlugin } from '@easy-cms/plugin-multi-tenant'

export default defineConfig({
  auth: { rbac: true }, // optional: roles from the admin, given per tenant
  plugins: [
    multiTenantPlugin({
      collections: ['posts', 'pages', 'media'], // each document belongs to one tenant
      globals: ['site-settings'], // one value per tenant
    }),
  ],
})`,
  },
}

/** A sample's file name and its highlighted HTML. */
export async function personaCode(key: TourCode) {
  const { file, lang, code } = SAMPLES[key]
  return { file, html: await highlight(code, lang) }
}
