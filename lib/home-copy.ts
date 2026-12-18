/**
 * The home page's words in English and Thai. Text in `backticks` is shown as code
 * (components/home/home-page.tsx). Code samples stay in English, apart from their comments.
 */
import type { AiDuoLabels } from '../components/home/ai-duo'
import type { AppPickerLabels } from '../components/home/app-picker'
import type { BackendLabels } from '../components/home/backend-core'
import type { HeroBuildLabels } from '../components/home/hero-build'

export type Locale = 'en' | 'th'

type Item = readonly [string, string]

/** A compare cell: how well the product answers the row. */
export type Mark = 'yes' | 'part' | 'no' | 'unknown'
export type CompareRow = { title: string; sub: string; cells: readonly (readonly [Mark, string])[] }

/** The compare table's columns; facts from lib/why/compare.ts, checked on its CHECKED date. */
export const COMPARED = ['Easy CMS', 'Payload', 'Strapi', 'Directus', 'WordPress'] as const

export type HomeCopy = {
  /** The home page's title and description in search results: the words people search with, description under 155 characters. */
  meta: { title: string; description: string; ogAlt: string }
  docs: string
  hero: {
    title: string
    accent: string
    lede: string
    start: string
    studio: string
    star: string
    meta: readonly string[]
    /** Under the install command: the two app templates, each linked to its guide. */
    templates: { lead: string; crm: string; booking: string }
    /** The picture: the config built line by line beside the admin it makes. */
    build: HeroBuildLabels
  }
  stack: {
    label: string
    /** The groups the logos are shown in, in the order of STACK_GROUPS. */
    groups: [frameworks: string, runtimes: string, hosts: string, databases: string, files: string]
    /** The link beside the label, to the page on choosing a host. */
    hosts: string
    pause: string
    play: string
    /** Under the logos: what each number is. */
    downloads: string
    releases: string
    tests: string
    paywall: string
    source: string
  }
  code: {
    eyebrow: string
    title: string
    text: string
    steps: readonly [Item, Item, Item]
    /** Per step: what a marked line gives you, as a title and a line. The lines are matched in home-page.tsx. */
    notes: readonly [readonly Item[], readonly Item[], readonly Item[]]
    /** Per step: short tags for what the file gives you. */
    gets: readonly [readonly string[], readonly string[], readonly string[]]
    labels: { steps: string; notes: string; lines: string }
    comments: { routes: string; page: string }
  }
  admin: {
    eyebrow: string
    title: string
    accent: string
    text: string
    /** Screen, title, one line, the callout on the screen. */
    items: readonly (readonly [string, string, string, string])[]
    language: string
    larger: string
    close: string
    /** The button to Studio under the heading, and the line beside it on what happens there. */
    try: string
    tryNote: string
  }
  runtimes: {
    eyebrow: string
    title: string
    /** The end of the heading, lit. */
    accent: string
    text: string
    /** The badge on the config, and how many hosts it reaches. */
    core: string
    count: (n: number) => string
    /** The button that stops and restarts the hosts taking turns. */
    pause: string
    play: string
    /** Key, title, what it uses (also the code card's caption), the guide's docs page. */
    options: readonly (readonly [string, string, string, string])[]
    comments: Record<string, string>
    guide: string
    tested: string
    testedMore: string
  }
  backend: {
    eyebrow: string
    title: string
    text: string
    /** Group, its line, and its items: icon, title, text, docs page. */
    groups: readonly (readonly [string, string, readonly (readonly [string, string, string, string])[]])[]
    /** The config in the middle of the cards, and the cards' small demos. */
    core: BackendLabels
  }
  compare: {
    eyebrow: string
    title: string
    accent: string
    text: string
    caption: string
    pick: string
    /** Phones show one other product at a time: the name of that choice. */
    pickLabel: string
    marks: Record<Mark, string>
    rows: readonly CompareRow[]
    tally: string
    tallyMore: string
    note: string
    link: string
  }
  ai: {
    eyebrow: string
    title: string
    accent: string
    text: string
    worksWith: string
    open: string
    connect: string
    duo: AiDuoLabels
  }
  levels: {
    eyebrow: string
    title: string
    /** From the roadmap's data: how many levels are complete, of how many. */
    text: (complete: number, total: number) => string
    level: string
    complete: string
    next: string
    progress: string
    link: string
  }
  proven: {
    eyebrow: string
    title: string
    text: string
    chart: { title: string; p95: string; p50: string; perSecond: string }
    /** Request kind, requests/s, p50 and p95 in ms: the fast rows of the docs' 1M table (1.15). */
    fast: readonly (readonly [string, number, number, number])[]
    slowTitle: string
    /** Phones show the first four rows: the button that shows the rest, `{n}` being all of them. */
    more: string
    less: string
    /** The slow rows of the same table, with their p95. */
    slow: readonly (readonly [string, string])[]
    slowNote: string
    /** How the nightly run checks each change, from the docs; **bold** marks the key words. */
    nightly: { title: string; steps: readonly string[] }
    setup: string
    link: string
    /** The docs page with the full table, with its heading's anchor in this language. */
    page: string
  }
  faq: { eyebrow: string; title: string; text: string; ask: string; items: readonly Item[] }
  final: { title: string; accent: string; text: string; guide: string; source: string; apps: AppPickerLabels }
  copy: string
  copied: string
}

export const HOME_COPY: Record<Locale, HomeCopy> = {
  en: {
    meta: {
      title: 'Easy CMS: TypeScript headless CMS for Next.js and Nuxt',
      description:
        'Open-source headless CMS and backend in one TypeScript file: a database, typed API and REST, sign-in, files, jobs and an admin your clients can use.',
      ogAlt: 'Easy CMS: one TypeScript file, a whole backend. Headless CMS for Next.js and Nuxt.',
    },
    docs: '/docs',
    hero: {
      title: 'One TypeScript file.',
      accent: 'A whole backend.',
      lede: 'A headless CMS and backend for Next.js, Nuxt or a server of its own. Define data, access and logic in `easy-cms.config.ts` and you get a database, a typed API and REST, sign-in, files, jobs and an admin at `/admin`.',
      start: 'Get started',
      studio: 'Try in your browser',
      star: 'Star on GitHub',
      meta: ['MIT licensed', 'Next.js · Nuxt · Standalone', 'Admin in English & ไทย'],
      templates: { lead: 'Or start from an app:', crm: 'CRM', booking: 'Booking' },
      build: {
        live: 'one file',
        chips: ['Database', 'Typed API · REST', 'Sign-in · SSO', 'Files', 'Jobs'],
        chipsLabel: 'Show the config up to a line',
        captions: [
          ['Database', 'Postgres or SQLite'],
          ['Collections', 'typed API, REST, admin lists'],
          ['Sign-in', 'passwords and SSO'],
          ['Files', 'S3, R2 or the disk'],
          ['Jobs', 'every few minutes or at a time of day'],
          ['Admin', 'all of it at /admin'],
        ],
        saved: 'saved',
        line: 'line {n}/{total}',
        pause: 'Stop the config building',
        play: 'Build the config again',
      },
    },
    stack: {
      label: 'Runs with',
      groups: ['Frameworks', 'Runtimes', 'Hosts', 'Databases', 'Files & backups'],
      hosts: 'Choosing a host',
      pause: 'Stop the logos moving',
      play: 'Move the logos again',
      downloads: 'npm downloads in total',
      releases: 'releases since 1.0 on 17 Oct',
      tests: 'tests on every pull request',
      paywall: 'features behind a paywall',
      source: 'easycms.dev runs on Easy CMS. Read its source',
    },
    code: {
      eyebrow: 'Code-first',
      title: 'Three files and your app has a backend.',
      text: 'Describe collections and fields in TypeScript. The admin forms, validation, access rules and the typed API are built from that one file.',
      steps: [
        ['Define your content', 'Collections, fields, drafts and locales in `easy-cms.config.ts`.'],
        ['Mount the admin and API', 'Two route handlers serve `/admin` and `/api/cms`.'],
        ['Read it in a Server Component', '`getEasyCMS()` returns documents typed from your config.'],
      ],
      notes: [
        [
          ['English and Thai', 'Title and body are stored in each language.'],
          ['Drafts, history, schedule', 'Save a draft, restore an old version, publish later.'],
          ['Validation', 'Title is required. The admin form and the API both check it.'],
          ['A slug from the title', 'URL-safe and unique in posts.'],
          ['SEO fields', 'Title, description and share image, with a search preview.'],
        ],
        [
          ['The admin at /admin', 'Forms, lists and roles, built from your config.'],
          ['The API at /api/cms', 'REST for every collection, with the same access rules.'],
          ['Written for you', '`npx create-easy-cms` creates these files and wraps your Next config.'],
        ],
        [
          ['No HTTP', 'The Local API reads in your server code.'],
          ['Typed with no build step', 'Slugs and field names come from `defineConfig`.'],
          ['post.title is a string', 'From the field you declared, not a guess.'],
        ],
      ],
      gets: [['/admin forms', 'validation', 'types'], ['/admin', '/api/cms'], ['Local API', 'typed documents']],
      labels: { steps: 'Setup steps', notes: 'Notes', lines: 'lines' },
      comments: {
        routes: 'your Next config',
        page: 'post.title: string, typed from your config',
      },
    },
    admin: {
      eyebrow: 'The admin',
      title: 'Generated from your config.',
      accent: 'Ready for your clients.',
      text: 'Your clients edit and preview content, give people roles and see who changed what, with AI that writes alt text and translations, and integrations they connect themselves. In English or Thai.',
      items: [
        ['ai', 'AI writes, people check', 'Alt text, SEO titles and translations go into the form with Undo beside them.', '✦ Written by AI · Undo'],
        ['integrations', 'Integrations your clients connect', 'Claude, GPT, Gemini, LINE, Facebook, Telegram and Resend, keys encrypted in your database.', '✓ Anthropic connected'],
        ['preview', 'Live preview', 'The real page sits beside the form and changes as people type.', '● Updating as you type'],
        ['roles', 'Roles down to fields', 'Tick what each role may read, create, change and delete.', '✓ Field rules saved'],
        ['audit', 'Audit log', 'Who changed what and when, signed so tampering shows.', '✓ Signatures verified'],
        ['backups', 'Backups', 'Scheduled to S3 or Google Drive, restored in a click.', '✓ Backup finished'],
      ],
      try: 'Try the admin in your browser',
      tryNote: 'No sign-up. Pick a template, edit its config and the admin follows.',
      language: 'Admin language',
      larger: 'See this screen larger',
      close: 'Close',
    },
    runtimes: {
      eyebrow: 'Multi-runtime',
      title: 'One config.',
      accent: 'Every runtime.',
      text: 'The same file runs on Node.js, Bun or Deno, on Vercel, at the edge on Cloudflare Workers or across many containers. In the config, only the database and the file storage change.',
      core: 'one config',
      count: (n) => `${n} runtimes`,
      pause: 'Stop moving through the runtimes',
      play: 'Move through the runtimes again',
      options: [
        ['vps', 'A company site on one VPS', 'SQLite and the disk · Node.js or Bun', 'deploy/vps'],
        ['vercel', 'A Next.js app on Vercel', 'Neon or Turso · Vercel Blob', 'deploy/vercel'],
        ['workers', 'An API at the edge', 'Turso and Cloudflare R2 · Workers', 'deploy/cloudflare-workers'],
        ['docker', 'A system for a whole organisation', 'Postgres and S3 · many containers', 'deploy/docker'],
        ['deno', 'A small server on Deno', 'SQLite · Deno 2', 'standalone#bun-and-deno'],
      ],
      comments: {
        vps: 'one process; jobs run every minute by themselves',
        vercel: 'a Vercel cron calls /api/cms/jobs/run',
        workers: 'Cron Triggers run the jobs every minute',
        docker: 'sessions, limits and jobs are shared through Postgres',
        deno: 'the same CLI, run by Deno',
      },
      guide: 'Read the guide',
      tested: 'Tested on every pull request',
      testedMore: 'plus PgBouncer and upgrades from 0.10',
    },
    backend: {
      eyebrow: 'One backend',
      title: 'Everything an app needs, from one config file.',
      text: 'A CMS stores content. Most apps also need sign-in, permissions, files, background work and an API. Easy CMS ships them in one MIT package, on your own database.',
      groups: [
        ['People', 'Who signs in and what they may do', [
          ['key', 'Sign-in for staff and members', 'Passwords, Google, Microsoft, GitHub or any OpenID Connect provider, set in code or the admin.', 'auth'],
          ['shield', 'Roles down to fields', 'Tick what each role may read, create, change and delete, field by field, with an audit log.', 'roles'],
          ['layout', 'An admin your clients use', 'Generated from the config, in English and Thai, light and dark. Add your brand, or a list view or form of your own, when you want to.', 'admin'],
        ]],
        ['Data', 'Where it lives and how you read it', [
          ['db', 'Your database, real tables', 'SQLite, Turso or Postgres. Schema changes become migrations you commit and review.', 'databases'],
          ['media', 'Files and media', 'On disk, S3, Cloudflare R2 or Vercel Blob. Image sizes, folders and signed links for private files.', 'uploads'],
          ['api', 'REST, GraphQL and a typed API', 'REST for any client, `cms.find()` typed from your config in server code.', 'rest-api'],
        ]],
        ['Logic', 'What runs when something happens', [
          ['clock', 'Jobs, tasks and workflows', 'A queue in your own database: retries, schedules, and workflows that wait for days and resume after a crash.', 'workflows'],
          ['bolt', 'States and actions', 'State machines with guarded transitions, and buttons that run server code you write.', 'state-machines'],
          ['spark', 'AI and agents', 'Claude, GPT or Gemini for alt text and translation; an MCP server for agents (preview).', 'ai'],
        ]],
      ],
      core: {
        hint: 'Pick a line',
        count: '{n} of {total} on',
        oneFile: 'one file',
        linesLabel: 'The config, a line per feature: pick one to see what it turns on',
        groupsLabel: 'Feature groups',
        pause: 'Pause the tour',
        play: 'Play the tour',
        demo: {
          email: 'email',
          password: 'password',
          signIn: 'Sign in',
          migration: 'a migration to review',
          writeAi: 'Write with AI',
          writtenByAi: 'Written by AI',
          undo: 'Undo',
        },
      },
    },
    compare: {
      eyebrow: 'Compare',
      title: 'Others make you choose.',
      accent: 'Easy CMS doesn’t.',
      text: 'Team features without an enterprise plan, a schema you review in pull requests, and no second server to run. Four things developers ask for, checked against each product’s own site.',
      caption: 'Easy CMS next to Payload, Strapi, Directus and WordPress',
      pick: 'Our pick',
      pickLabel: 'Compare with',
      marks: { yes: 'Yes', part: 'Partly', no: 'No', unknown: 'Not confirmed' },
      rows: [
        { title: 'SSO, roles and an audit log, free', sub: 'What teams pay for first.', cells: [
          ['yes', 'MIT, every feature'], ['no', 'SSO is an Enterprise plan'], ['no', 'SSO and audit logs are Enterprise'],
          ['no', 'No SSO in the free Core'], ['unknown', 'Not confirmed'],
        ] },
        { title: 'No second server to run', sub: 'One deploy, one thing to secure.', cells: [
          ['yes', 'Inside Next.js or Nuxt, or standalone'], ['part', 'Inside Next.js only'], ['no', 'A separate Node server'],
          ['no', 'A separate Node server'], ['no', 'A separate PHP app'],
        ] },
        { title: 'The schema is typed code', sub: 'Reviewed in pull requests, typed in your app.', cells: [
          ['yes', 'TypeScript config in your repo'], ['yes', 'TypeScript config in your repo'], ['part', 'Built in the admin, saved as files'],
          ['part', 'Built in the studio, YAML snapshots'], ['no', 'PHP post types or plugins'],
        ] },
        { title: 'Admin and docs in Thai', sub: 'For Thai editors and the people who pay you.', cells: [
          ['yes', 'Every admin string and docs page'], ['part', 'Admin near-complete'], ['part', 'About a quarter of the admin'],
          ['part', 'Partial, by the community'], ['part', 'About two-thirds of the admin'],
        ] },
      ],
      tally: 'Easy CMS: 4 of 4.',
      tallyMore: 'No other product here gets more than one.',
      note: 'Checked against each product’s own site on 17 Oct 2026. The full comparison also says when another product is the better choice.',
      link: 'See the full comparison',
    },
    ai: {
      eyebrow: 'AI-ready',
      title: 'Your AI writes it.',
      accent: 'And works in it.',
      text: 'The config is typed TypeScript and the docs ship as `llms.txt`, so Claude Code, Cursor or Copilot write collections, access rules and hooks that compile. Through MCP they work with your content too, only as far as their API key allows.',
      worksWith: 'Works with',
      open: 'Open llms.txt',
      connect: 'Connect an assistant',
      duo: {
        you: 'You',
        prompt: 'Add a bookings collection: customer, service, start time and status. Front desk can create and change bookings; only admins delete them.',
        tabs: [
          ['Writes the config', 'typed · reads llms.txt'],
          ['Works the content', 'MCP plugin · experimental'],
        ],
        tabsLabel: 'What the assistant does',
        writing: 'writing',
        added: '+ 14 lines',
        connected: 'connected',
        context: 'context',
        work: {
          ask: 'Move Ann’s 2 pm booking to 4 pm.',
          name: 'ann',
          customer: '1 customer',
          booking: '1 booking, today at 14:00',
          saved: 'saved',
          same: 'same hooks and access rules as the admin',
          call: 'tool call',
          notOffered: 'not offered',
          blocked: 'The key can’t delete, so the assistant never sees this tool.',
        },
        pause: 'Stop the assistant demo',
        play: 'Play the assistant demo',
      },
    },
    levels: {
      eyebrow: 'Roadmap',
      title: 'Six levels from CMS to AI-native backend.',
      text: (complete, total) =>
        `${complete === 1 ? 'One level is' : `${complete} levels are`} complete and ${total - complete} ${total - complete === 1 ? 'has' : 'have'} parts shipped. Each one says what works today and what is still to build.`,
      level: 'Level',
      complete: 'Complete',
      next: 'Building next',
      progress: 'In progress',
      link: 'See the roadmap',
    },
    proven: {
      eyebrow: 'Proven in production',
      title: 'Fast at a million documents. Stable since 1.0.',
      text: 'Every night a load test runs Easy CMS against 1,000,000 posts. The times are p95: 95% of requests finish faster.',
      chart: { title: 'p95 at 1,000,000 posts', p95: 'p95', p50: 'p50', perSecond: 'req/s' },
      fast: [
        ['By id or slug', 990, 23, 27],
        ['By id, unchanged (304)', 1165, 19, 25],
        ['First page of a list', 610, 32, 36],
        ['Cursor page, deep in the list', 583, 34, 37],
        ['Filter by hasMany, sort by number', 456, 34, 43],
        ['Thai like search, trigram index', 347, 58, 79],
        ['Admin list with drafts', 302, 66, 73],
        ['Save a draft (with a version)', 231, 84, 104],
      ],
      slowTitle: 'Not fast yet at this size',
      more: 'All {n} timings, what is slow and the nightly test',
      less: 'Show less',
      slow: [
        ['Random page among 100,000', '6.8 s'],
        ['Same, without totals', '7.3 s'],
        ['Inside blocks', '6.0 s'],
        ['like search for 1 to 3 digits', '3.4 s'],
        ['Filter by relationship, sort by date', '1.8 s'],
      ],
      slowNote: 'Use `cursor` instead of deep page numbers, and keep queries inside blocks off public pages.',
      nightly: {
        title: 'Checked every night',
        steps: [
          'Seed **1,000,000 posts** and run 200 editors for two minutes.',
          'Time **each kind of request** on its own for ten seconds.',
          'Compare with the last good night: **25% slower fails**.',
        ],
      },
      setup: 'Easy CMS 1.15 · 28 Oct 2026 · median of 3 runs · Postgres 17 · GitHub runner, 4 cores · 20 requests at once',
      link: 'All results and how they are measured',
      page: 'databases#at-1000000-posts',
    },
    faq: {
      eyebrow: 'Questions',
      title: 'Before you pick a backend.',
      text: 'What developers ask before they bet a project on Easy CMS. Anything else,',
      ask: 'ask in GitHub Discussions',
      items: [
        ['Is it ready for production?', '1.0 shipped on 17 October 2026 and releases follow semantic versioning: a breaking change waits for a major version and comes with an upgrade guide. A load test runs every night against a million posts.'],
        ['Which databases and runtimes does it support?', 'SQLite, Turso and Postgres. It runs inside Next.js or Nuxt, or as its own server on Node.js, Bun, Deno or Cloudflare Workers.'],
        ['Is it really free? What is the catch?', 'Every feature is MIT licensed, including single sign-on, field permissions, the audit log and backups. There is no paid edition. You run it on your own infrastructure.'],
        ['Do I need Next.js or Nuxt?', 'No. `easy-cms serve` runs it as its own server, with REST and an optional GraphQL API for a Vite, React, Vue or static frontend.'],
        ['Can I move from Payload or Strapi?', 'There is no import tool yet. Collections are TypeScript, so they map across field by field, and a script can load the data with `cms.create()`.'],
        ['Who maintains it, and what if it stops?', 'Easy CMS is an independent open-source project built in the open on GitHub. Your data is in ordinary tables in your own database and the code is MIT, so you can fork it or read the data without Easy CMS.'],
      ],
    },
    final: {
      title: 'Build the backend once.',
      accent: 'Ship any app on it.',
      text: 'Scaffold a project with Easy CMS in about a minute. It is MIT licensed and runs on your own infrastructure.',
      guide: 'Get started',
      source: 'Star on GitHub',
      // guide/studio.md, "Start from a template".
      apps: {
        label: 'Start from an app',
        all: 'All ten in Studio',
        tryIt: 'Try it in Studio',
        apps: {
          blog: ['Blog', 'Drafts, categories, the SEO plugin.'],
          company: ['Company website', 'Pages laid out from blocks, a global, the SEO plugin.'],
          shop: ['Online shop', 'Products, customers, orders with their lines; orders to ship and the month’s sales on the dashboard.'],
          booking: ['Booking', 'A front desk: bookings go from requested to confirmed to done, and a staff member can’t be booked twice. Today’s queue on the dashboard.'],
          crm: ['CRM', 'Deals through a pipeline on a board, with the calls, meetings and emails on each deal and contact. A deal in proposal emails its quote.'],
          jobs: ['Job board', 'Positions and applications with access rules, a board by stage where the Recruiter role starts.'],
          restaurant: ['Restaurant', 'A menu in Thai and English.'],
          courses: ['Online courses', 'Courses, lessons, instructors, students; students and lessons counted on the dashboard.'],
          'real-estate': ['Real estate', 'Listings with groups, agents, enquiries; this week’s enquiries on the dashboard.'],
          saas: ['Multi-tenant SaaS', 'Each customer sees only its own projects; open tasks and projects due soon on the dashboard.'],
        },
      },
    },
    copy: 'Copy',
    copied: 'Copied',
  },
  th: {
    meta: {
      title: 'Easy CMS: headless CMS แบบ TypeScript สำหรับ Next.js และ Nuxt',
      description:
        'headless CMS และ backend โอเพนซอร์สใน config TypeScript ไฟล์เดียว ได้ฐานข้อมูล API ที่มี type ล็อกอิน ไฟล์ งานเบื้องหลัง และหน้า admin ที่ลูกค้าใช้เองได้',
      ogAlt: 'Easy CMS: ไฟล์ TypeScript เดียว ได้ backend ครบ headless CMS สำหรับ Next.js และ Nuxt',
    },
    docs: '/th/docs',
    hero: {
      title: 'ไฟล์ TypeScript เดียว',
      accent: 'ได้ backend ครบ',
      lede: 'headless CMS และ backend สำหรับ Next.js, Nuxt หรือรันเป็น server ของตัวเอง กำหนดข้อมูล สิทธิ์ และ logic ใน `easy-cms.config.ts` แล้วได้ฐานข้อมูล API ที่มี type และ REST การล็อกอิน ไฟล์ งานเบื้องหลัง และหน้า admin ที่ `/admin`',
      start: 'เริ่มใช้งาน',
      studio: 'ลองในเบราว์เซอร์',
      star: 'ให้ดาวบน GitHub',
      meta: ['MIT license', 'Next.js · Nuxt · Standalone', 'Admin ภาษาไทยและอังกฤษ'],
      templates: { lead: 'หรือเริ่มจากแอปที่ทำไว้แล้ว:', crm: 'CRM', booking: 'ระบบจอง' },
      build: {
        live: 'ไฟล์เดียว',
        chips: ['ฐานข้อมูล', 'Typed API · REST', 'ล็อกอิน · SSO', 'ไฟล์', 'งานเบื้องหลัง'],
        chipsLabel: 'ดู config ถึงบรรทัดนั้น',
        captions: [
          ['ฐานข้อมูล', 'Postgres หรือ SQLite'],
          ['Collections', 'API ที่มี type, REST และหน้ารายการ'],
          ['ล็อกอิน', 'รหัสผ่านและ SSO'],
          ['ไฟล์', 'S3, R2 หรือดิสก์'],
          ['งานเบื้องหลัง', 'ทุกกี่นาที หรือตามเวลาของวัน'],
          ['Admin', 'ทั้งหมดที่ /admin'],
        ],
        saved: 'บันทึกแล้ว',
        line: 'บรรทัด {n}/{total}',
        pause: 'หยุดการสร้าง config',
        play: 'สร้าง config อีกครั้ง',
      },
    },
    stack: {
      label: 'ใช้ได้กับ',
      groups: ['เฟรมเวิร์ก', 'รันไทม์', 'โฮสต์', 'ฐานข้อมูล', 'ไฟล์และแบ็กอัป'],
      hosts: 'เลือกที่โฮสต์',
      pause: 'หยุดโลโก้ที่เลื่อนอยู่',
      play: 'ให้โลโก้เลื่อนต่อ',
      downloads: 'ดาวน์โหลดจาก npm ทั้งหมด',
      releases: 'release ตั้งแต่ 1.0 เมื่อ 17 ต.ค.',
      tests: 'test ที่รันทุก pull request',
      paywall: 'ฟีเจอร์ที่ต้องจ่ายเงิน',
      source: 'easycms.dev สร้างด้วย Easy CMS ดูซอร์สโค้ดได้',
    },
    code: {
      eyebrow: 'เขียนด้วยโค้ด',
      title: 'สามไฟล์ แอปของคุณก็มี backend',
      text: 'กำหนด collection และ field ด้วย TypeScript แล้วฟอร์มใน admin การตรวจข้อมูล กฎสิทธิ์ และ API ที่มี type จะสร้างจากไฟล์นั้นไฟล์เดียว',
      steps: [
        ['กำหนดเนื้อหา', 'collection, field, ฉบับร่าง และภาษา ใน `easy-cms.config.ts`'],
        ['ติดตั้ง admin และ API', 'route handler สองตัวให้บริการ `/admin` และ `/api/cms`'],
        ['อ่านใน Server Component', '`getEasyCMS()` คืนเอกสารที่มี type ตาม config ของคุณ'],
      ],
      notes: [
        [
          ['ไทยและอังกฤษ', 'title และ body เก็บแยกตามภาษา'],
          ['ฉบับร่าง ประวัติ ตั้งเวลา', 'บันทึกฉบับร่าง กู้ version เก่า และตั้งเวลาเผยแพร่'],
          ['การตรวจข้อมูล', 'ต้องกรอก title ทั้งฟอร์มใน admin และ API ตรวจให้'],
          ['slug จาก title', 'ใช้ใน URL ได้ และไม่ซ้ำกันใน posts'],
          ['ช่อง SEO', 'title, description และรูปสำหรับแชร์ พร้อมตัวอย่างผลค้นหา'],
        ],
        [
          ['admin ที่ /admin', 'ฟอร์ม รายการ และสิทธิ์ สร้างจาก config ของคุณ'],
          ['API ที่ /api/cms', 'REST ของทุก collection ใช้กฎสิทธิ์ชุดเดียวกัน'],
          ['สร้างให้อัตโนมัติ', '`npx create-easy-cms` สร้างไฟล์เหล่านี้และครอบ config ของ Next ให้'],
        ],
        [
          ['ไม่ผ่าน HTTP', 'Local API อ่านข้อมูลในโค้ดฝั่ง server โดยตรง'],
          ['มี type โดยไม่ต้อง build', 'ชื่อ collection และ field มาจาก `defineConfig`'],
          ['post.title เป็น string', 'มาจาก field ที่คุณประกาศไว้ ไม่ต้องเดา'],
        ],
      ],
      gets: [['ฟอร์มใน /admin', 'การตรวจข้อมูล', 'type'], ['/admin', '/api/cms'], ['Local API', 'เอกสารที่มี type']],
      labels: { steps: 'ขั้นตอนการติดตั้ง', notes: 'คำอธิบาย', lines: 'บรรทัด' },
      comments: {
        routes: 'config ของ Next',
        page: 'post.title: string มี type จาก config',
      },
    },
    admin: {
      eyebrow: 'หน้า admin',
      title: 'สร้างจาก config ของคุณ',
      accent: 'พร้อมให้ลูกค้าใช้',
      text: 'ลูกค้าแก้และดูตัวอย่างเนื้อหาได้เอง กำหนดบทบาทให้คนในทีม ดูได้ว่าใครแก้อะไร มี AI ช่วยเขียน alt text และแปลภาษา และเชื่อมบริการต่างๆ ได้เอง ทั้งภาษาไทยและอังกฤษ',
      items: [
        ['ai', 'AI เขียน คนตรวจ', 'alt text, SEO title และคำแปลใส่ลงฟอร์มให้ พร้อมปุ่ม Undo ข้างๆ', '✦ เขียนโดย AI · ย้อนกลับได้'],
        ['integrations', 'ลูกค้าเชื่อมบริการได้เอง', 'Claude, GPT, Gemini, LINE, Facebook, Telegram และ Resend เก็บ key แบบเข้ารหัสในฐานข้อมูลของคุณ', '✓ เชื่อม Anthropic แล้ว'],
        ['preview', 'Live preview', 'หน้าเว็บจริงอยู่ข้างฟอร์ม และเปลี่ยนตามที่พิมพ์', '● อัปเดตตามที่พิมพ์'],
        ['roles', 'บทบาทลงถึง field', 'ติ๊กว่าแต่ละบทบาทอ่าน สร้าง แก้ และลบอะไรได้', '✓ บันทึกสิทธิ์แล้ว'],
        ['audit', 'Audit log', 'ใครแก้อะไรเมื่อไร ลงลายเซ็นไว้ ถ้ามีคนแก้ประวัติจะรู้ทันที', '✓ ตรวจสอบแล้ว'],
        ['backups', 'Backup', 'ตั้งเวลาไป S3 หรือ Google Drive กู้คืนได้ในคลิกเดียว', '✓ Backup เสร็จแล้ว'],
      ],
      try: 'ลองหน้า admin ในเบราว์เซอร์',
      tryNote: 'ไม่ต้องสมัคร เลือก template แล้วแก้ config หน้า admin จะเปลี่ยนตาม',
      language: 'ภาษาของหน้า admin',
      larger: 'ดูหน้าจอนี้แบบใหญ่',
      close: 'ปิด',
    },
    runtimes: {
      eyebrow: 'หลาย runtime',
      title: 'config เดียว',
      accent: 'รันได้ทุก runtime',
      text: 'ไฟล์เดียวกันรันได้ทั้งบน Node.js, Bun หรือ Deno บน Vercel ที่ edge บน Cloudflare Workers หรือกระจายหลาย container ใน config ต่างกันแค่ฐานข้อมูลกับที่เก็บไฟล์',
      core: 'config เดียว',
      count: (n) => `${n} runtime`,
      pause: 'หยุดสลับ runtime',
      play: 'สลับ runtime ต่อ',
      options: [
        ['vps', 'เว็บบริษัทบน VPS เครื่องเดียว', 'SQLite และดิสก์ · Node.js หรือ Bun', 'deploy/vps'],
        ['vercel', 'แอป Next.js บน Vercel', 'Neon หรือ Turso · Vercel Blob', 'deploy/vercel'],
        ['workers', 'API ที่ edge', 'Turso และ Cloudflare R2 · Workers', 'deploy/cloudflare-workers'],
        ['docker', 'ระบบสำหรับทั้งองค์กร', 'Postgres และ S3 · หลาย container', 'deploy/docker'],
        ['deno', 'server เล็กๆ บน Deno', 'SQLite · Deno 2', 'standalone#bun-and-deno'],
      ],
      comments: {
        vps: 'process เดียว งานเบื้องหลังรันเองทุกนาที',
        vercel: 'Vercel cron เรียก /api/cms/jobs/run',
        workers: 'Cron Triggers รันงานทุกนาที',
        docker: 'session, limit และงานใช้ร่วมกันผ่าน Postgres',
        deno: 'CLI ตัวเดิม รันด้วย Deno',
      },
      guide: 'อ่านคู่มือ',
      tested: 'ทดสอบทุก pull request',
      testedMore: 'รวมถึง PgBouncer และการอัปเกรดจาก 0.10',
    },
    backend: {
      eyebrow: 'backend เดียว',
      title: 'ทุกอย่างที่แอปต้องมี จาก config ไฟล์เดียว',
      text: 'CMS เก็บเนื้อหา แต่แอปส่วนใหญ่ยังต้องมีการล็อกอิน สิทธิ์ ไฟล์ งานเบื้องหลัง และ API Easy CMS มีให้ครบใน package เดียวที่เป็น MIT บนฐานข้อมูลของคุณเอง',
      groups: [
        ['ผู้ใช้', 'ใครล็อกอินได้ และทำอะไรได้บ้าง', [
          ['key', 'ล็อกอินสำหรับทีมงานและสมาชิก', 'รหัสผ่าน Google, Microsoft, GitHub หรือ OpenID Connect เจ้าไหนก็ได้ ตั้งในโค้ดหรือใน admin', 'auth'],
          ['shield', 'บทบาทลงถึง field', 'ติ๊กว่าแต่ละบทบาทอ่าน สร้าง แก้ และลบอะไรได้ ทีละ field พร้อม audit log', 'roles'],
          ['layout', 'หน้า admin ที่ลูกค้าใช้ได้', 'สร้างจาก config ทั้งภาษาไทยและอังกฤษ โหมดสว่างและมืด ใส่แบรนด์ หรือหน้ารายการและฟอร์มของคุณเองได้เมื่อต้องการ', 'admin'],
        ]],
        ['ข้อมูล', 'เก็บที่ไหน และอ่านอย่างไร', [
          ['db', 'ฐานข้อมูลของคุณ ตารางจริง', 'SQLite, Turso หรือ Postgres การเปลี่ยน schema กลายเป็น migration ที่ commit และ review ได้', 'databases'],
          ['media', 'ไฟล์และสื่อ', 'บนดิสก์ S3, Cloudflare R2 หรือ Vercel Blob มีขนาดรูป โฟลเดอร์ และลิงก์แบบเซ็นสำหรับไฟล์ส่วนตัว', 'uploads'],
          ['api', 'REST, GraphQL และ API ที่มี type', 'REST สำหรับ client ใดก็ได้ และ `cms.find()` ที่มี type จาก config ในโค้ดฝั่ง server', 'rest-api'],
        ]],
        ['Logic', 'อะไรทำงานเมื่อมีเหตุการณ์', [
          ['clock', 'งานเบื้องหลัง task และ workflow', 'คิวงานในฐานข้อมูลของคุณ ลองใหม่และตั้งเวลาได้ และ workflow ที่รอได้หลายวัน ทำต่อได้แม้ server ล่ม', 'workflows'],
          ['bolt', 'State และ action', 'State machine ที่มีเงื่อนไขก่อนเปลี่ยนสถานะ และปุ่มที่รันโค้ดฝั่ง server ที่คุณเขียน', 'state-machines'],
          ['spark', 'AI และ agent', 'Claude, GPT หรือ Gemini เขียน alt text และแปลภาษา พร้อม MCP server สำหรับ agent (preview)', 'ai'],
        ]],
      ],
      core: {
        hint: 'เลือกบรรทัด',
        count: 'เปิด {n} จาก {total}',
        oneFile: 'ไฟล์เดียว',
        linesLabel: 'config บรรทัดละฟีเจอร์ เลือกบรรทัดเพื่อดูว่ามันเปิดอะไร',
        groupsLabel: 'กลุ่มฟีเจอร์',
        pause: 'หยุดทัวร์',
        play: 'เล่นทัวร์',
        demo: {
          email: 'อีเมล',
          password: 'รหัสผ่าน',
          signIn: 'ล็อกอิน',
          migration: 'migration ให้ review',
          writeAi: 'เขียนด้วย AI',
          writtenByAi: 'เขียนโดย AI',
          undo: 'เลิกทำ',
        },
      },
    },
    compare: {
      eyebrow: 'เปรียบเทียบ',
      title: 'เจ้าอื่นให้คุณเลือกอย่างใดอย่างหนึ่ง',
      accent: 'Easy CMS ให้ครบ',
      text: 'ฟีเจอร์สำหรับทีมโดยไม่ต้องซื้อแพ็กเกจ enterprise schema ที่ review ใน pull request ได้ และไม่ต้องดูแล server ตัวที่สอง สี่เรื่องที่นักพัฒนาถาม ตรวจจากเว็บของแต่ละผลิตภัณฑ์เอง',
      caption: 'Easy CMS เทียบกับ Payload, Strapi, Directus และ WordPress',
      pick: 'ตัวเลือกของเรา',
      pickLabel: 'เทียบกับ',
      marks: { yes: 'ได้', part: 'ได้บางส่วน', no: 'ไม่ได้', unknown: 'ยังยืนยันไม่ได้' },
      rows: [
        { title: 'SSO บทบาท และ audit log ฟรี', sub: 'สิ่งแรกที่ทีมต้องจ่ายเงิน', cells: [
          ['yes', 'MIT ทุกฟีเจอร์'], ['no', 'SSO อยู่ในแพ็กเกจ Enterprise'], ['no', 'SSO และ audit log อยู่ใน Enterprise'],
          ['no', 'Core ที่ฟรีไม่มี SSO'], ['unknown', 'ยังยืนยันไม่ได้'],
        ] },
        { title: 'ไม่ต้องรัน server ตัวที่สอง', sub: 'deploy ครั้งเดียว ดูแลความปลอดภัยที่เดียว', cells: [
          ['yes', 'ใน Next.js หรือ Nuxt หรือแยกเป็น standalone'], ['part', 'ใน Next.js เท่านั้น'], ['no', 'server Node แยก'],
          ['no', 'server Node แยก'], ['no', 'แอป PHP แยก'],
        ] },
        { title: 'schema เป็นโค้ดที่มี type', sub: 'review ใน pull request และมี type ในแอป', cells: [
          ['yes', 'config TypeScript ใน repo ของคุณ'], ['yes', 'config TypeScript ใน repo ของคุณ'], ['part', 'สร้างใน admin บันทึกเป็นไฟล์'],
          ['part', 'สร้างใน studio มี YAML snapshot'], ['no', 'post type ด้วย PHP หรือ plugin'],
        ] },
        { title: 'หน้า admin และ docs ภาษาไทย', sub: 'สำหรับ editor และลูกค้าคนไทย', cells: [
          ['yes', 'ทุกข้อความใน admin และ docs ทุกหน้า'], ['part', 'admin เกือบครบ'], ['part', 'ราวหนึ่งในสี่ของ admin'],
          ['part', 'บางส่วน ชุมชนแปล'], ['part', 'ราวสองในสามของ admin'],
        ] },
      ],
      tally: 'Easy CMS: 4 จาก 4',
      tallyMore: 'ไม่มีผลิตภัณฑ์อื่นในตารางนี้ได้เกินหนึ่งข้อ',
      note: 'ตรวจจากเว็บของแต่ละผลิตภัณฑ์เมื่อ 17 ต.ค. 2026 หน้าเปรียบเทียบเต็มบอกด้วยว่าเมื่อไรควรเลือกเจ้าอื่น',
      link: 'ดูการเปรียบเทียบทั้งหมด',
    },
    ai: {
      eyebrow: 'พร้อมสำหรับ AI',
      title: 'ผู้ช่วย AI เขียนให้ได้',
      accent: 'และทำงานในระบบได้ด้วย',
      text: 'config เป็น TypeScript ที่มี type และ docs มีเป็น `llms.txt` Claude Code, Cursor หรือ Copilot จึงเขียน collection กฎสิทธิ์ และ hook ที่ compile ผ่าน และผ่าน MCP ก็ทำงานกับเนื้อหาของคุณได้ด้วย เท่าที่ API key อนุญาตเท่านั้น',
      worksWith: 'ใช้ได้กับ',
      open: 'เปิด llms.txt',
      connect: 'เชื่อมต่อผู้ช่วย AI',
      duo: {
        you: 'คุณ',
        prompt: 'เพิ่ม collection bookings มีลูกค้า บริการ เวลาเริ่ม และสถานะ ให้หน้าเคาน์เตอร์สร้างและแก้การจองได้ แต่ลบได้เฉพาะ admin',
        tabs: [
          ['เขียน config', 'มี type · อ่าน llms.txt'],
          ['ทำงานกับเนื้อหา', 'plugin MCP · ยังทดลอง'],
        ],
        tabsLabel: 'สิ่งที่ผู้ช่วย AI ทำ',
        writing: 'กำลังเขียน',
        added: '+ 14 บรรทัด',
        connected: 'เชื่อมต่อแล้ว',
        context: 'อ่านจาก',
        work: {
          ask: 'เลื่อนนัดของคุณแอนจากบ่ายสองเป็นสี่โมงเย็น',
          name: 'แอน',
          customer: 'ลูกค้า 1 คน',
          booking: 'การจอง 1 รายการ วันนี้ 14:00',
          saved: 'บันทึกแล้ว',
          same: 'ผ่าน hook และกฎสิทธิ์ชุดเดียวกับหน้า admin',
          call: 'เรียก tool',
          notOffered: 'ไม่มีให้เรียก',
          blocked: 'key นี้ลบไม่ได้ ผู้ช่วย AI จึงไม่เห็น tool นี้เลย',
        },
        pause: 'หยุดตัวอย่างผู้ช่วย AI',
        play: 'เล่นตัวอย่างผู้ช่วย AI',
      },
    },
    levels: {
      eyebrow: 'Roadmap',
      title: 'หกระดับ จาก CMS สู่ backend ที่ทำงานกับ AI',
      text: (complete, total) =>
        `เสร็จแล้ว ${complete} ระดับ อีก ${total - complete} ระดับมีบางส่วนที่ใช้ได้แล้ว แต่ละระดับบอกว่าอะไรใช้ได้วันนี้ และอะไรยังต้องสร้าง`,
      level: 'ระดับ',
      complete: 'เสร็จแล้ว',
      next: 'กำลังสร้าง',
      progress: 'กำลังทำ',
      link: 'ดู roadmap',
    },
    proven: {
      eyebrow: 'พิสูจน์แล้วบน production',
      title: 'เร็วแม้มีเอกสารล้านรายการ เสถียรตั้งแต่ 1.0',
      text: 'ทุกคืนมี load test รัน Easy CMS กับโพสต์ 1,000,000 รายการ เวลาที่แสดงเป็น p95 คือ 95% ของ request เสร็จเร็วกว่านี้',
      chart: { title: 'p95 ที่โพสต์ 1,000,000 รายการ', p95: 'p95', p50: 'p50', perSecond: 'req/s' },
      fast: [
        ['ตาม id หรือ slug', 990, 23, 27],
        ['ตาม id ที่ไม่เปลี่ยน (304)', 1165, 19, 25],
        ['หน้าแรกของรายการ', 610, 32, 36],
        ['หน้าลึกๆ ด้วย cursor', 583, 34, 37],
        ['กรองด้วย hasMany เรียงตามตัวเลข', 456, 34, 43],
        ['ค้นข้อความไทยด้วย trigram index', 347, 58, 79],
        ['รายการใน admin ที่มี draft', 302, 66, 73],
        ['บันทึก draft (พร้อม version)', 231, 84, 104],
      ],
      slowTitle: 'ที่ยังไม่เร็วที่ขนาดนี้',
      more: 'ดูทั้ง {n} แบบ สิ่งที่ยังช้า และการทดสอบทุกคืน',
      less: 'ย่อกลับ',
      slow: [
        ['สุ่มหน้าจาก 100,000 หน้า', '6.8 s'],
        ['แบบเดียวกัน ไม่นับยอดรวม', '7.3 s'],
        ['query ข้างใน block', '6.0 s'],
        ['ค้น like ด้วยตัวเลข 1–3 หลัก', '3.4 s'],
        ['กรองด้วย relationship เรียงตามวันที่', '1.8 s'],
      ],
      slowNote: 'ใช้ `cursor` แทนเลขหน้าลึกๆ และอย่าใช้ query ข้างใน block บนหน้าสาธารณะ',
      nightly: {
        title: 'ตรวจทุกคืน',
        steps: [
          'seed **โพสต์ 1,000,000 รายการ** แล้วให้ editor 200 คนใช้งานพร้อมกันสองนาที',
          'จับเวลา **request แต่ละแบบ** แยกกัน แบบละสิบวินาที',
          'เทียบกับคืนล่าสุดที่ผ่าน: **ช้าลงเกิน 25% ไม่ผ่าน**',
        ],
      },
      setup: 'Easy CMS 1.15 · 28 ต.ค. 2026 · ค่ามัธยฐานจาก 3 รอบ · Postgres 17 · GitHub runner 4 core · 20 request พร้อมกัน',
      link: 'ผลทั้งหมดและวิธีวัด',
      page: 'databases#at-1000000-posts',
    },
    faq: {
      eyebrow: 'คำถาม',
      title: 'ก่อนเลือก backend',
      text: 'สิ่งที่นักพัฒนาถามก่อนตัดสินใจใช้ Easy CMS กับโปรเจกต์ ถ้ามีคำถามอื่น',
      ask: 'ถามใน GitHub Discussions',
      items: [
        ['พร้อมใช้บน production ไหม', '1.0 ออกเมื่อ 17 ตุลาคม 2026 และ release ทำตาม semantic versioning: breaking change รอจนถึง major version และมีคู่มืออัปเกรดทุกครั้ง มี load test กับโพสต์ล้านรายการทุกคืน'],
        ['รองรับฐานข้อมูลและ runtime อะไรบ้าง', 'SQLite, Turso และ Postgres รันใน Next.js หรือ Nuxt หรือเป็น server ของตัวเองบน Node.js, Bun, Deno หรือ Cloudflare Workers'],
        ['ฟรีจริงไหม มีข้อแม้อะไร', 'ทุกฟีเจอร์เป็น MIT รวมถึง single sign-on สิทธิ์ระดับ field, audit log และ backup ไม่มีรุ่นเสียเงิน คุณรันบน infrastructure ของคุณเอง'],
        ['ต้องใช้ Next.js หรือ Nuxt ไหม', 'ไม่ต้อง `easy-cms serve` รันเป็น server ของตัวเอง มี REST และ GraphQL (ถ้าเปิดใช้) สำหรับ frontend ที่เป็น Vite, React, Vue หรือเว็บ static'],
        ['ย้ายมาจาก Payload หรือ Strapi ได้ไหม', 'ยังไม่มีเครื่องมือ import แต่ collection เป็น TypeScript จึงแปลงทีละ field ได้ และเขียนสคริปต์โหลดข้อมูลด้วย `cms.create()`'],
        ['ใครดูแล ถ้าหยุดพัฒนาจะเป็นอย่างไร', 'Easy CMS เป็นโปรเจกต์ open source อิสระที่พัฒนาแบบเปิดบน GitHub ข้อมูลของคุณอยู่ในตารางธรรมดาในฐานข้อมูลของคุณเอง และโค้ดเป็น MIT จึง fork ต่อหรืออ่านข้อมูลได้โดยไม่ต้องมี Easy CMS'],
      ],
    },
    final: {
      title: 'สร้าง backend ครั้งเดียว',
      accent: 'ใช้กับทุกแอป',
      text: 'สร้างโปรเจกต์พร้อม Easy CMS ได้ในราวหนึ่งนาที เป็น MIT และรันบน infrastructure ของคุณเอง',
      guide: 'เริ่มใช้งาน',
      source: 'ให้ดาวบน GitHub',
      apps: {
        label: 'เริ่มจากแอปตัวอย่าง',
        all: 'ดูทั้ง 10 แบบใน Studio',
        tryIt: 'ลองใน Studio',
        apps: {
          blog: ['Blog', 'draft, หมวดหมู่, plugin SEO'],
          company: ['Company website', 'หน้าเว็บที่จัดจาก block, global, plugin SEO'],
          shop: ['Online shop', 'สินค้า ลูกค้า และคำสั่งซื้อพร้อมรายการ ออเดอร์ที่รอส่งและยอดขายเดือนนี้บนแดชบอร์ด'],
          booking: ['Booking', 'เคาน์เตอร์ต้อนรับ: การจองเดินจากขอ ยืนยัน จนเสร็จ และจองพนักงานคนเดียวซ้อนเวลากันไม่ได้ คิววันนี้บนแดชบอร์ด'],
          crm: ['CRM', 'ดีลตามขั้นตอนการขายบนบอร์ด เก็บการโทร ประชุม และอีเมลไว้ที่ดีลและผู้ติดต่อ ดีลที่ถึงขั้น proposal ส่งใบเสนอราคาทางอีเมลได้'],
          jobs: ['Job board', 'ตำแหน่งงานและใบสมัคร พร้อมกฎสิทธิ์ บอร์ดตาม stage ซึ่ง role Recruiter เปิดมาเจอ'],
          restaurant: ['Restaurant', 'เมนูภาษาไทยและอังกฤษ'],
          courses: ['Online courses', 'คอร์ส บทเรียน ผู้สอน และผู้เรียน นับผู้เรียนและบทเรียนบนแดชบอร์ด'],
          'real-estate': ['Real estate', 'ประกาศขายหรือเช่าที่ใช้ group, ตัวแทน, ข้อความสอบถาม ผู้สนใจสัปดาห์นี้บนแดชบอร์ด'],
          saas: ['Multi-tenant SaaS', 'ลูกค้าแต่ละรายเห็นเฉพาะโปรเจกต์ของตัวเอง งานที่ค้างและโปรเจกต์ใกล้กำหนดบนแดชบอร์ด'],
        },
      },
    },
    copy: 'คัดลอก',
    copied: 'คัดลอกแล้ว',
  },
}
