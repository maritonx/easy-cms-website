import 'server-only'
import { codeToHtml } from 'shiki'
import { highlight } from '../highlight'
import { CODE_THEME } from '../code-theme'

/**
 * The /why editor: the config sample from /why/developers, with each line tagged by the tabs it
 * produces (Admin, Types, Database), so the chosen tab lights its lines with CSS alone.
 */
const CONFIG: readonly (readonly [string, string])[] = [
  ['export default defineConfig({', 'db'],
  ["  db: sqlite({ url: 'file:./data/cms.db' }),", 'db'],
  ['  collections: [', 'admin types'],
  ['    {', 'admin types'],
  ["      slug: 'posts',", 'admin types'],
  ['      drafts: true,', 'admin'],
  ['      fields: [', 'admin types'],
  ["        { name: 'title', type: 'text', required: true },", 'admin types'],
  ["        { name: 'slug', type: 'slug', from: 'title' },", 'admin'],
  ["        { name: 'body', type: 'richText' },", 'admin'],
  ['      ],', ''],
  ['    },', ''],
  ['  ],', ''],
  ['})', ''],
]

const QUERY = `
// app/posts/page.tsx
const cms = await getEasyCMS(config)
const { docs } = await cms.find('posts', { limit: 10 })
docs[0].title // string`

const DATABASE = `
// line 2 today
db: sqlite({ url: 'file:./data/cms.db' }),
// when you need Postgres
db: postgres({ url: process.env.DATABASE_URL }),`

let config: Promise<string> | undefined

/** The config, highlighted, each line carrying data-k with the tabs it belongs to. */
function configHtml() {
  config ??= codeToHtml(CONFIG.map(([line]) => line).join('\n'), {
    lang: 'ts',
    theme: CODE_THEME,
    transformers: [
      {
        line(node, n) {
          const keys = CONFIG[n - 1]?.[1]
          if (keys) node.properties['data-k'] = keys
        },
      },
    ],
  }).catch((error: unknown) => {
    config = undefined
    throw error
  })
  return config
}

export async function editorCode() {
  const [file, query, database] = await Promise.all([configHtml(), highlight(QUERY, 'ts'), highlight(DATABASE, 'ts')])
  return { file, query, database }
}
