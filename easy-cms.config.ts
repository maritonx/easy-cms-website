import { google } from '@easy-cms/auth-oauth'
import { consoleEmail, defineConfig } from '@easy-cms/core'
import { sqlite } from '@easy-cms/db-sqlite'
import { aiPlugin } from '@easy-cms/plugin-ai'
import { analyticsPlugin } from '@easy-cms/plugin-analytics'
import { backupsPlugin } from '@easy-cms/plugin-backups'
import { emailPlugin } from '@easy-cms/plugin-email'
import { formBuilderPlugin } from '@easy-cms/plugin-form-builder'
import { notifyPlugin } from '@easy-cms/plugin-notify'
import { seoPlugin } from '@easy-cms/plugin-seo'
import { socialPlugin } from '@easy-cms/plugin-social'
import { vercelBlobStorage } from '@easy-cms/storage-vercel-blob'
import { VIEWS_MIN } from './lib/posts'

/**
 * The public address: absolute links in the sitemap, share tags and llms.txt. The Vercel address
 * until the project has a domain of its own.
 */
export const SITE_URL = process.env.SITE_URL ?? 'https://easycms.dev'

/**
 * Where uploads go: Vercel Blob on Vercel, whose disk doesn't keep files (without a Blob store
 * uploads fail saying to connect one); the `uploads` folder everywhere else, such as a VPS.
 */
const onVercel = Boolean(process.env.VERCEL || process.env.BLOB_READ_WRITE_TOKEN)

/**
 * Sign in to the admin with Google, configured by GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET
 * (production). Only people who already have an account get in, after linking Google on their
 * Account page; passwords stay for admins, as a way in when Google is down.
 *
 * The provider is always in the config, so the schema (its `user-identities` table) is the same
 * everywhere: production refuses to start when the config and the migrations differ. Without the
 * variables (development, previews, scripts) the Google button can't work, and everyone keeps
 * signing in with a password.
 */
const googleConfigured = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET)
const googleProvider = google({
  clientId: process.env.GOOGLE_CLIENT_ID || 'not-configured',
  clientSecret: process.env.GOOGLE_CLIENT_SECRET || 'not-configured',
})

/** A post's address: Thai posts are under /th/blog, the rest under /blog. */
export const postPath = (doc: { slug?: unknown; language?: unknown }) =>
  doc.slug ? `${doc.language === 'th' ? '/th' : ''}/blog/${doc.slug}` : null

/**
 * IndexNow: tells Bing (which feeds ChatGPT search and Copilot), Yandex and others about a post the
 * moment it is published, changed or removed. The key is public by design: search engines check
 * it at /<key>.txt, served from public/.
 */
const INDEXNOW_KEY = '4a949fdd-6370-4270-b108-b6fa543cffbc'

/** Visitors see published documents; logged-in editors see drafts too. */
const publishedOrEditor = ({ user }: { user: unknown }) =>
  user ? true : { status: { equals: 'published' } }

export default defineConfig({
  secret: process.env.EASY_CMS_SECRET ?? '',
  // Secrets used before EASY_CMS_SECRET while it is replaced, comma-separated: what they signed
  // still verifies.
  previousSecrets: (process.env.EASY_CMS_PREVIOUS_SECRETS ?? '').split(',').filter(Boolean),
  // A SQLite file (development, a VPS) or a Turso/libSQL URL with its token (serverless hosts).
  db: sqlite({
    url: process.env.DATABASE_URL ?? 'file:./cms.db',
    authToken: process.env.DATABASE_AUTH_TOKEN,
  }),
  ...(onVercel ? { upload: { storage: vercelBlobStorage() } } : {}),
  // The public address: absolute media URLs, email links, the sitemap and robots.txt.
  serverURL: SITE_URL,
  // Printed to the log until an admin chooses a provider (Resend) in Settings → Integrations →
  // Email: the provider's API key is kept there, encrypted, and the choice reaches every server.
  email: consoleEmail({ from: 'Easy CMS <no-reply@easycms.dev>' }),
  // Backups go to Google Drive (Settings → Backups), encrypted when EASY_CMS_BACKUP_KEY is set:
  // keep a copy of the key somewhere else, or the files can't be restored.
  ...(process.env.EASY_CMS_BACKUP_KEY
    ? { backups: { encryptionKey: process.env.EASY_CMS_BACKUP_KEY } }
    : {}),
  // What follows a save (the SEO plugin's IndexNow hook on posts) is kept in the database with it
  // and runs after the response; Settings → Jobs → Outbox lists what failed. The default in 2.0.
  outbox: true,
  admin: { locale: 'en', siteURL: SITE_URL },
  auth: { providers: [googleProvider], ...(googleConfigured ? { password: false } : {}) },
  collections: [
    {
      slug: 'posts',
      labels: { singular: 'Post', plural: 'Posts' },
      admin: { icon: 'newspaper', order: 1 },
      drafts: true,
      versions: true,
      schedule: true,
      // Live preview in the admin: the page that shows a post.
      preview: ({ doc }) => postPath(doc),
      useAsTitle: 'title',
      access: { read: publishedOrEditor },
      fields: [
        { name: 'title', type: 'text', required: true },
        // Each post is written in one language, and listed on that language's blog. A Thai
        // title makes a Thai slug; type a Latin one for a shorter address.
        {
          name: 'language',
          type: 'select',
          required: true,
          defaultValue: 'en',
          options: [
            { label: 'English', value: 'en' },
            { label: 'ไทย', value: 'th' },
          ],
        },
        { name: 'slug', type: 'slug', from: 'title' },
        { name: 'excerpt', type: 'textarea', maxLength: 280 },
        {
          name: 'category',
          type: 'select',
          required: true,
          defaultValue: 'Release',
          options: ['Release', 'Guide', 'Engineering', 'Community'],
        },
        { name: 'publishedAt', type: 'date', required: true },
        { name: 'author', type: 'text', defaultValue: 'Kanawut K.' },
        // Short monospace text drawn on the generated cover when there is no image.
        { name: 'coverText', type: 'text', maxLength: 24 },
        { name: 'cover', type: 'upload' },
        // The post at the top of /blog.
        { name: 'featured', type: 'boolean' },
        { name: 'body', type: 'richText' },
      ],
    },
    {
      slug: 'releases',
      labels: { singular: 'Release', plural: 'Releases' },
      admin: { icon: 'tag', order: 2 },
      drafts: true,
      useAsTitle: 'version',
      access: { read: publishedOrEditor },
      fields: [
        { name: 'version', type: 'text', required: true },
        { name: 'title', type: 'text', required: true },
        { name: 'date', type: 'date', required: true },
        {
          name: 'kind',
          type: 'select',
          required: true,
          defaultValue: 'minor',
          options: ['patch', 'minor', 'major'],
        },
        { name: 'summary', type: 'textarea' },
        { name: 'changes', type: 'array', fields: [{ name: 'text', type: 'textarea', required: true }] },
        { name: 'packages', type: 'array', fields: [{ name: 'name', type: 'text', required: true }] },
        { name: 'needsMigration', type: 'boolean' },
      ],
    },
    {
      slug: 'showcase',
      labels: { singular: 'Showcase site', plural: 'Showcase' },
      admin: { icon: 'star', order: 3 },
      drafts: true,
      useAsTitle: 'name',
      access: { read: publishedOrEditor },
      fields: [
        { name: 'name', type: 'text', required: true },
        { name: 'url', type: 'text', required: true },
        { name: 'description', type: 'textarea', maxLength: 200 },
        { name: 'image', type: 'upload' },
        {
          name: 'stack',
          type: 'select',
          hasMany: true,
          options: ['Next.js', 'Nuxt', 'Standalone', 'Postgres', 'SQLite', 'S3 / R2'],
        },
        // Lower comes first.
        { name: 'order', type: 'number', defaultValue: 100 },
      ],
    },
    {
      // The six levels on /roadmap and the home page: what works today and what is still to
      // build. Both pages read them on every request, so a save shows at once.
      slug: 'roadmap-levels',
      labels: { singular: 'Roadmap level', plural: 'Roadmap' },
      admin: {
        icon: 'layers',
        order: 4,
        views: [{ id: 'by-level', label: 'By level', sort: 'level', columns: ['level', 'status', 'next'] }],
      },
      useAsTitle: 'title',
      access: { read: () => true },
      fields: [
        { name: 'level', type: 'number', required: true, unique: true, min: 1, max: 6 },
        { name: 'title', type: 'text', required: true },
        { name: 'titleTh', type: 'text', label: 'Title in Thai' },
        // One line under the level's name on the home page.
        { name: 'summary', type: 'text', maxLength: 90 },
        { name: 'summaryTh', type: 'text', label: 'Summary in Thai', maxLength: 90 },
        {
          // Complete: what the level needs has shipped and CI tests it.
          name: 'status',
          type: 'select',
          required: true,
          defaultValue: 'in-progress',
          options: [
            { label: 'Complete', value: 'complete' },
            { label: 'In progress', value: 'in-progress' },
          ],
        },
        // The level being built now: it glows on the mountain and says "Building next".
        { name: 'next', type: 'boolean' },
        {
          name: 'worksToday',
          type: 'array',
          fields: [
            { name: 'text', type: 'text', required: true },
            { name: 'textTh', type: 'text', label: 'Text in Thai' },
          ],
        },
        {
          name: 'stillToBuild',
          type: 'array',
          fields: [
            { name: 'text', type: 'text', required: true },
            { name: 'textTh', type: 'text', label: 'Text in Thai' },
          ],
        },
      ],
    },
  ],
  plugins: [
    // SEO fields on posts. The home page's title, description and share image are in code
    // (components/site-shell.tsx, in English and Thai), so the site global has none.
    seoPlugin({
      collections: ['posts'],
      generateTitle: ({ doc }) => (doc.title ? `${doc.title} · Easy CMS` : null),
      generateDescription: ({ doc }) => (doc.excerpt as string | undefined) ?? null,
      generateImage: ({ doc }) => (doc.cover as number | undefined) ?? null,
      generateURL: ({ doc }) => (postPath(doc) ? `${SITE_URL}${postPath(doc)}` : null),
      // app/llms.txt builds its own file with the docs; this keeps the plugin's routes quiet.
      llms: false,
      // What IndexNow doesn't take is sent again later: Settings → Jobs → Tasks.
      indexNow: { key: INDEXNOW_KEY, retry: true },
    }),
    // The contact form behind the button in the corner (components/contact-widget.tsx), seeded
    // as the "contact" form. Cloudflare Turnstile joins the built-in bot checks once
    // TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY are set; submissions are deleted after a year.
    formBuilderPlugin({
      retentionDays: 365,
      ...(process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY
        ? { turnstile: { siteKey: process.env.TURNSTILE_SITE_KEY, secretKey: process.env.TURNSTILE_SECRET_KEY } }
        : {}),
    }),
    // Google Tag Manager with the consent banner (Settings → Analytics & consent): the container
    // is set there, or GTM_ID until it is. Umami still counts every visit, without cookies.
    // Views of posts (components/blog/post-page.tsx) and the Audience page for the whole site,
    // docs included, also without cookies: Analytics in the admin. Unique visitors need the
    // visitor's IP, which Caddy passes on (trustProxy in app/api/cms).
    analyticsPlugin({
      defaults: { gtm: process.env.GTM_ID || undefined },
      // Days start in Bangkok, in the admin and for the daily salt: set before the first views.
      // Fewer views than VIEWS_MIN aren't shown on the site, nor answered by the API.
      views: { collections: ['posts'], timeZone: 'Asia/Bangkok', publicMin: VIEWS_MIN },
    }),
    // Telegram messages to admins when a form is sent or something fails (Settings → Integrations).
    notifyPlugin(),
    // AI providers for the admin's AI features (Settings → Integrations, AI).
    aiPlugin(),
    // Email providers (Settings → Integrations → Email): Resend, Postmark or Brevo, chosen in the
    // admin, with bounces kept off the list.
    emailPlugin(),
    // Backup destinations (Settings → Integrations → Backups): Google Drive, with the same Google
    // client as sign-in (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET), and S3-compatible storage.
    backupsPlugin(),
    // Social posts (Content): Share on an article writes one, sent to the channels connected in
    // Settings → Integrations (a Make or n8n webhook for X; Facebook and LINE later, #313).
    socialPlugin({
      collections: ['posts'],
      url: ({ doc }) => (postPath(doc) ? `${SITE_URL}${postPath(doc)}` : null),
    }),
  ],
  globals: [
    {
      slug: 'site',
      access: { read: () => true },
      fields: [
        { name: 'siteName', type: 'text', defaultValue: 'Easy CMS' },
        {
          // The badge above the home page headline.
          name: 'announcement',
          type: 'group',
          fields: [
            { name: 'badge', type: 'text' },
            { name: 'label', type: 'text' },
            { name: 'href', type: 'text' },
          ],
        },
      ],
    },
  ],
})
