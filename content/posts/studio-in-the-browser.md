---
title: "A CMS in a browser tab: a Service Worker, SQLite in WebAssembly and the real admin, with no server"
slug: studio-in-the-browser
language: en
category: Engineering
publishedAt: 2027-02-04
coverText: "Service Worker + WASM"
excerpt: "How Easy CMS Studio runs the real CMS core, its REST API and its admin in your browser, with nothing to install. The Service Worker that forwards requests, why the CMS doesn't live in it, sql.js, sucrase, share links in the URL hash, and the bug that blanked the admin."
---
Before November, seeing the Easy CMS admin took about ten minutes: `npm create easy-cms`, pick a database, start a dev server, create a user, log in. That's fine once you've decided. It's a lot to ask of someone who has three tabs open, one each for Payload, Strapi and Directus, and wants to know which one to try properly.

The usual fix is a demo admin on a server, reset every hour. I wrote that down as the fallback. It would have taken a few days, but it shows the wrong thing. Easy CMS is code first: you describe collections, access rules and workflows in a TypeScript file. A demo admin shows the admin. It doesn't show what happens when you change the file.

So [Studio](https://studio.easycms.dev) does the other thing. The config is on the left in a code editor, and the admin it produces is on the right. Change a field and the form changes about a third of a second later. There's nothing to install and no account, and nothing you type is sent to a server, because there is no server. The real CMS core, its REST API, its database and its admin all run in your tab.

This post is how that works, what it costs in megabytes, and the bug that made the admin load blank after a deploy.

## What you get

- **Ten templates** to start from: a blog, a company site, a shop, booking, a CRM, jobs, a restaurant, courses, real estate and a multi-tenant SaaS. Each comes with six sample documents per collection. `?template=crm` opens one directly.
- **View as a role.** Studio creates one user per role in your config and logs each one in. Pick `sales` from the toolbar and the admin reloads as that user, with that user's menus, buttons and rows.
- **A diagram of your state machines**, drawn from the config under the code. Click a state and the editor jumps to it.
- **A link to share.** The address bar always holds your code, so copying the URL is sharing it. ⌘S copies it for you.
- **"Use in a project."** It gives you one command, `npm create easy-cms@latest -- --from "<the link>"`, which writes the config into a new or existing project and installs the `@easy-cms/*` packages it imports.

## The constraint: no backend

Two rules came first. Studio is free and needs no login, so it can't cost much to run. And it never runs your code on our servers: a config is TypeScript that can do anything, and running strangers' TypeScript on our machines is a security job I didn't want.

Those two rules leave one option. The CMS has to run in the browser. Not a copy of its schema logic written again for the front end, which would drift from the real thing within a month, but the same `createEasyCMS` and `createRestHandler` a Node server runs. And the admin on the right has to be the real `@easy-cms/admin`, which knows nothing about Studio. It calls `fetch('/api/cms/...')` like it does everywhere else.

## Three pages and a Service Worker

![The editor page frames a sandbox page on its own origin, which frames the real admin; the admin's fetch goes to the Service Worker, which forwards it to the sandbox page that runs the CMS](/images/blog/studio-in-the-browser/diagram-1.png)

There are three pages:

1. **The editor** at `studio.easycms.dev`: Monaco, the toolbar and the diagram.
2. **The sandbox** at `sandbox.easycms.dev`, in an iframe. This page runs the CMS: it compiles your config, opens the database and answers API requests.
3. **The admin**, in an iframe inside the sandbox at `/admin/`, so it shares the sandbox's origin.

The admin's requests have to reach the CMS in the sandbox page, without a network. A Service Worker can do that, because it sees every `fetch` from pages in its scope. Studio's worker catches same-origin requests under `/api/cms` and passes each one to the sandbox page through a `MessageChannel`:

```ts
// studio/src/sw.ts
const channel = new MessageChannel()
const reply = new Promise<ApiResponse>((resolve) => {
  channel.port1.onmessage = (e) => resolve(e.data as ApiResponse)
})
host.postMessage(message, [channel.port2, ...(body ? [body] : [])])
const response = await reply
return new Response(NO_BODY.has(response.status) ? null : response.body, {
  status: response.status,
  headers: response.headers,
})
```

The request body is read into an `ArrayBuffer` and transferred, not copied. The sandbox page rebuilds a real `Request`, runs it through core's handler and posts the answer back on the port. `NO_BODY` holds 101, 204, 205 and 304, because the `Response` constructor throws if you give one of those a body, even an empty one.

**Why not run the CMS inside the Service Worker?** It would be simpler: no forwarding, no second page. But browsers stop a Service Worker when it's idle, after about 30 seconds in Chrome, and the database lives in memory. Stop the worker and your documents are gone. A page stays alive while its tab is open, so the CMS lives in a page and the worker is only a switchboard.

**The worker forgets things too.** It needs to know which sandbox page serves which admin, so the sandbox asks the worker for its own client id and passes it in the admin's URL as `/admin/?host=<id>`, and the worker keeps a map. When the browser restarts the worker, the map is gone. The worker then falls back to any open `/sandbox.html` page, which in practice is the only one.

## One request at a time

On Node, Easy CMS keeps the current request's context (the user, the transaction, the locale) in `AsyncLocalStorage`, so a hook deep inside a save knows who is saving. Browsers don't have `AsyncLocalStorage`. The browser build of core keeps the context in a plain variable, which is only correct if one request runs at a time.

So the sandbox runs one at a time:

```ts
let queue: Promise<unknown> = Promise.resolve()
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn)
  queue = run.catch(() => {})
  return run
}
```

For one person clicking around their own admin, a queue costs nothing you can notice. It's the reason Studio is a preview and not a way to host anything.

Applying a new config goes through the same queue. If you type fast, a newer config replaces one that's still waiting, so the CMS never restarts for a version you've already typed past. And a config that fails to compile, fails validation or fails to start never replaces the running one. The last working admin stays on the right, and an error bar shows the line.

## Logging in without cookies

The admin normally keeps its session in an HTTP-only cookie. A Service Worker can build a `Response`, but it can't make the browser store a `Set-Cookie` from one. So in Studio the sandbox logs in with a bearer token and adds `Authorization: Bearer …` to each request it handles.

"View as" fell out of that almost for free. The sandbox creates a user per role, logs each one in once and keeps one token per role. Switching role changes which token goes on the next request, then tells the admin to reload its session in place. Studio hides "Log out", because there is nothing to log out of.

## SQLite in WebAssembly, and a named database

The database is `@easy-cms/db-memory`: [sql.js](https://sql.js.org), SQLite compiled to WebAssembly, behind the same libSQL-style client that `@easy-cms/db-sqlite` uses. Same dialect, same generated SQL, so the queries Studio runs are the ones your SQLite project would run.

Two details:

- **The wasm is inline.** It's loaded from sql.js's build that embeds the binary in JavaScript, so there's no `.wasm` file to serve with the right MIME type. That's most of the sandbox's 1.45 MB.
- **The database has a name.** Studio opens `memory({ name: 'studio' })`. Every edit creates a new CMS instance, which attaches to the same named database and pushes the new schema on top. So when you add a field, your documents are still there. Only picking a template or pressing reset drops the database.

The migration generator is drizzle-kit, which is big. It's a dynamic `import()`, loaded only when a schema changes.

## The core in a browser

Core imports `node:crypto`, reads files with `node:fs`, loads TypeScript configs with jiti and resizes images with sharp. In the browser build, each of these is replaced by a stand-in through a package export condition.

The condition is called `easy-cms-browser`, not `browser`. Cloudflare Workers and Vercel Edge also resolve the `browser` condition, and they should get the server build. Using my own name means only Studio's bundler asks for the browser build.

Crypto was the interesting one. Core's hashes, MACs and encryption are synchronous, and Web Crypto is only async. Making them async would have changed functions all through core for one consumer. So the browser build uses [@noble/hashes](https://github.com/paulmillr/noble-hashes) and @noble/ciphers, which are synchronous, audited and pure JavaScript. A test runs both builds' functions on the same inputs and checks they give the same results.

## Compiling your TypeScript

Your config is compiled with [sucrase](https://github.com/alangpierce/sucrase), not esbuild-wasm. esbuild's wasm is about 10 MB. sucrase is a fraction of that, and it keeps line numbers: it strips types without moving code to other lines. So an error on line 42 of the compiled code is on line 42 of your editor.

The compiled CommonJS runs through `new Function('require', 'module', 'exports', 'process', js)`. `process.env` is an empty object. `new Function` adds two lines at the top, so Studio subtracts two from the line in the stack trace.

The `require` it gets is Studio's own, and it sorts every import into one of four groups:

- **Real:** core, fields, SEO, redirects, multi-tenant, nested docs, form builder and the social plugin. These run as they do on a server.
- **Replaced:** `db-sqlite` and `db-postgres` become the memory database. S3, Vercel Blob and Netlify Blobs become a `Map`. SMTP becomes the Console panel. OAuth is turned off.
- **Stubbed:** AI, analytics, backups, ecommerce, email, GraphQL, MCP and notify become a plugin that does nothing and says so in the Console.
- **Anything else**, another npm package or a relative import, is an error.

The replaced packages return a `Proxy`. Every export is a function that returns a tagged value, and a `prepare()` step then finds the tagged values in the config and swaps them for in-browser ones. That means a config written for Postgres and S3 runs in Studio unchanged, and the code you export is the code you'd run in production.

## Running strangers' code safely

Studio runs whatever is in the editor, and a link can fill the editor with someone else's code. So that code runs on its own origin, `sandbox.easycms.dev`. It has no cookies and no access to the editor's storage.

A subdomain is only safe because the website's session cookies are `__Host-` cookies, which can't be shared with subdomains. The rule that keeps it safe is written in the README: easycms.dev must never set `Domain=easycms.dev`.

Each page has its own Content Security Policy, all generated from one file:

| Page | Eval | Framed by |
|---|---|---|
| Editor | no | nobody |
| Sandbox | `'unsafe-eval'` (for `new Function`) and `'wasm-unsafe-eval'` (for sql.js) | the editor only |
| Admin | no | the sandbox and the editor |

`connect-src 'self'` on the sandbox means the code in the editor can't call out to anything either, so a link someone sent you can't post what you type to their server. Messages between the pages check both the origin and the source window. A test serves the build on two local origins with the real headers and checks that nothing is refused and that the sandbox can't be framed by anyone else.

## Share links in the hash

A share link is your config compressed with `CompressionStream('deflate-raw')`, encoded as base64url and put in the URL hash: `#v=1.61.0&c=…`. The hash is never sent to a server, and the analytics are set to leave it out (a test checks that no config reaches them). There's no link shortener, because a shortener needs a database and anti-spam, and Studio has no backend.

`CompressionStream` exists in browsers and in Node, so the same module decodes the link in `create-easy-cms`. `--from` writes `easy-cms.config.ts`, or `easy-cms.config.studio.ts` if you already have one. It installs the packages your config imports, at least at the version the link was made with.

## The admin that loaded blank after a deploy

The admin's HTML shell is served by the Service Worker, because it needs Studio's settings in it. In the first version the worker fetched the shell once and kept it for as long as it lived.

A Service Worker lives longer than you'd think, across reloads and across deploys. Studio is redeployed on every release. After one, a worker that was still running served the shell it had kept, and that shell named asset files with hashes from the old build. Some had been replaced, and the admin loaded blank.

The fix: the worker asks for `/admin/shell.html` again with `cache: 'no-cache'` on every admin page. The server answers 304 when nothing changed, so it costs one small round trip. The worker keeps the last copy only for when the network fails. The deploy also copies new files without deleting old ones, so a page that's still open can load the chunks it already knows about. The test deploys a new build under an open Studio and checks that the admin still loads.

## What it costs

This is the part I'm least happy with. Sizes from the build on 4 December 2026:

| Chunk | Raw | gzip |
|---|---|---|
| Monaco editor | 2.8 MB | 717 KB |
| Monaco's TypeScript worker (the compiler) | 7.0 MB | 1.49 MB |
| Sandbox: core, sucrase, sql.js with its wasm | 1.45 MB | 575 KB |
| Studio's editor, with every package's `.d.ts` for autocomplete | 662 KB | 176 KB |
| drizzle-kit, loaded when a schema changes | 737 KB | 182 KB |

Monaco is loaded up front, not lazily. Studio strips every Monaco language except TypeScript, and the assets have content hashes and cache for a year, so a second visit is quick. But the first visit downloads a few megabytes before you can type. A phone gets the admin and the templates without the editor, partly for this reason.

## What doesn't work in Studio

- **Data lives in memory.** Reloading keeps your code, because it's in the address, but the data goes back to the samples.
- **No environment variables.** `process.env` is empty. A config without a 32-character secret gets Studio's.
- **Uploads stay in memory**, with no image resizing (no sharp), no upload from a URL (a browser can't check that a host isn't private) and no backups.
- **Email goes to the Console panel**, and sign-in with Google, Microsoft or GitHub is off.
- **No live updates.** Server-sent events are answered with 204, and Studio's admin reloads instead.
- **Your own admin components don't show.** Studio runs the admin modules of its own packages, and shows "Component <tag> shows once the project is exported" for yours.
- **Imports are limited** to `@easy-cms/*` packages.

## Try it

Open [studio.easycms.dev](https://studio.easycms.dev), pick a template and break something on purpose. The error bar shows the line, and the admin keeps the last version that worked. The [Studio guide](/docs/studio) lists the templates and limits.

If you've built something like this, I'd like to hear how you handled the context problem without `AsyncLocalStorage`. A queue works for one person, but I'd rather not rely on it forever. [GitHub discussions](https://github.com/maritonx/easy-cms/discussions) is the place.
