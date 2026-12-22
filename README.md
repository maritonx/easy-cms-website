# easycms.dev

The website of [Easy CMS](https://github.com/maritonx/easy-cms), a CMS that runs inside your Next.js
or Nuxt app: [easycms.dev](https://easycms.dev). The site runs on Easy CMS itself, so this repo is
also a full example of a Next.js 16 site built with it: a blog in two languages, a changelog, a
contact form, SEO, analytics and backups, with content in SQLite.

## Run it

You need Node.js 22.12 or later and pnpm.

```bash
pnpm install
echo "EASY_CMS_SECRET=$(openssl rand -hex 32)" >> .env
pnpm seed
pnpm dev
```

Easy CMS doesn't start without `EASY_CMS_SECRET`; skip that line if your `.env` already has one.

`pnpm seed` creates the SQLite database (`cms.db`) and fills it with the site's starting content;
most posts are added as drafts.
Open http://localhost:3000 for the site and http://localhost:3000/admin to create the first admin
user. The first `pnpm dev` also downloads the docs from the Easy CMS repo.

## Where things are

| Page | Where the content lives |
|---|---|
| Home (`/`) | `components/home` and `lib/home-copy.ts`; the announcement badge, latest posts and roadmap levels come from the CMS |
| Docs (`/docs`) | Markdown from the Easy CMS repo ([Docs](#docs)) |
| Blog (`/blog`), Changelog, Showcase, Roadmap | the CMS: collections `posts`, `releases`, `showcase` and `roadmap-levels`, edited at `/admin` |
| Why (`/why`, with comparisons and a page per role) | `lib/why` |
| Plugins (`/plugins`) | `lib/plugins.ts` |

All but Changelog and Showcase are also in Thai, under `/th`. The docs, Why pages and posts are
served as Markdown too, for AI assistants: add `.md` to the address (`/docs/next.md`), or start
from `/llms.txt`.

To see how Easy CMS is used, start with:

- [`easy-cms.config.ts`](easy-cms.config.ts): the collections, access rules and plugins.
- [`lib/cms.ts`](lib/cms.ts): reading content with the Local API.
- [`app/admin`](app/admin) and [`app/api/cms`](app/api/cms): the admin and the REST API, as routes
  of the app.
- [`scripts/seed.mts`](scripts/seed.mts): writing content from a script.

### Changing the content model

In development the database follows `easy-cms.config.ts` by itself. Production uses migrations: after
changing the config, run `pnpm exec easy-cms migrate:create <name>` and commit
`easy-cms/migrations`. A database made in development (your local `cms.db`) can't take migrations;
production databases start empty and are migrated.

## Docs

The docs are written in the Easy CMS repo, next to the code: `website/guide`, `website/reference`,
`website/th` and `website/sidebar.json` (the navigation, shared with the VitePress site).
`scripts/fetch-docs.mjs` copies them into `content/docs`, and the admin screenshots into
`public/screenshots`. Neither is committed here, so fix a docs page in
[maritonx/easy-cms](https://github.com/maritonx/easy-cms/tree/main/website).

| | Docs come from |
|---|---|
| `pnpm build` (always fetches) | the commit `@easy-cms/core@latest` was published from, read from its npm provenance |
| the same, with a commit in `docs-ref.txt` | that commit, while it is newer than the release: for docs that changed without one |
| `DOCS_REF=main pnpm build` | a branch, tag or commit of `maritonx/easy-cms` |
| `DOCS_SOURCE=../EasyCMS` | a local checkout; put it in `.env.local` to write docs and see them here |

`pnpm dev` fetches only when `content/docs` is missing; `pnpm docs:fetch` fetches again.

Rendering:

- `lib/docs/sidebar.ts` maps each file in `sidebar.json` to its URL in each language (`guide/next` → `/docs/next` and `/th/docs/next`). `components/docs/doc-page.tsx` renders both; `lib/docs/i18n.ts` has the page's own words.
- `lib/docs/content.ts` turns VitePress syntax into HTML: `::: info|tip|warning|details`,
  `::: code-group`, `bash [pm]` blocks (one tab per package manager), `<Screenshot>`, fence titles
  and highlighted lines, and `{#id}` heading anchors (the Thai pages keep the English anchors).
  Links between pages are rewritten to site URLs in the page's language.
- `scripts/build-search.mts` builds the search indexes before `next build`: `public/pagefind`
  (English) and `public/pagefind-th` (Thai); the search dialog uses the one for the page's language.
- `lib/docs/commands.ts` is copied from `create-easy-cms`, so the docs translate npm commands the
  same way the scaffolder does.

## Scripts

| Script | |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm typecheck` / `pnpm lint` | Route types and `tsc` / ESLint |
| `pnpm docs:fetch` | Fetch the docs again |
| `pnpm seed` | Starting content; run again, it adds only what is missing. `--reset` replaces posts, releases and showcase entries |
| `pnpm release:add` | The newest release in `scripts/releases.json` on the changelog and the home page badge (`--dry-run`, `--version=`, `--no-announcement`) |
| `pnpm umami:export` | Post views from Umami as a CSV for `easy-cms analytics:import` |

## Deploying

Every push to `main` deploys to easycms.dev, a Hetzner server running Docker.
[`deploy/README.md`](deploy/README.md) covers the server, its variables, Cloudflare and day-to-day
tasks.

## License

The code is [MIT](LICENSE). The license doesn't cover the blog posts (`content/posts`, and the post
texts in `scripts/seed.mts` and `scripts/posts-th.mts`), which are © Kanawut K., all rights
reserved, or the logos: the Easy CMS logo, and those in `public/logos`, which belong to their owners.
