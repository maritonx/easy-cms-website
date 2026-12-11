---
title: "Many sites in one database: where the tenant filter lives, and the query that skips it on purpose"
slug: multi-tenant-one-database
language: en
category: Engineering
publishedAt: 2027-01-26
coverText: "WHERE tenant_id = ?"
excerpt: "How Easy CMS keeps several brands or clients apart in one database, with one tenant column and one place that adds it to every read. What I got when I queried it from a script, the leaks we found after launch, and the rule for server code that the filter can't enforce for you."
---
An agency runs twenty client sites. A company has four brands. Both want one admin, one deploy and one database, and both need the same promise: a client never sees another client's drafts, users or settings.

The usual way to break that promise is famous. Somewhere in the code a query forgets `WHERE tenant_id = ?`, and it shows a customer someone else's data. Easy CMS has a multi-tenant plugin, and the whole design is about not having a thousand places where that `WHERE` can be forgotten. There's one. This post shows where it is, what I got when I queried it from a script, what leaked anyway after the first release, and the one kind of query that skips the filter on purpose.

## One database, one column

Each tenant could get a database of its own. We decided against that in ADR-0047: it needs several CMS instances in one process and a migration run for every tenant, and the decision says plainly that if clients must not share a database at all, they should get a separate CMS.

So it's row-level, the same model as Payload's multi-tenant plugin. The config names the collections that belong to a tenant:

```ts
import { multiTenantPlugin } from '@easy-cms/plugin-multi-tenant'

export default defineConfig({
  // …
  plugins: [
    multiTenantPlugin({
      collections: ['posts', 'pages', 'media'], // each document belongs to one tenant
      globals: ['site-settings'], // one value per tenant
    }),
  ],
})
```

That adds a `tenants` collection (name, slug, domains), a `tenant` relationship on each listed collection, with an index, and a list of `{ tenant, role }` on each user. A person can be an editor in one brand and an admin in another. ADR-0047 lists three things we added beyond Payload's model: unique values per tenant, a role per tenant, and globals per tenant.

## How a request gets its tenant

A request names its tenant in one of four ways, checked in this order:

1. the `x-easy-cms-tenant` header,
2. `?tenant=` in the URL,
3. the admin's cookie, set by the tenant switcher,
4. the request's host, matched against each tenant's domains.

The plugin works this out in `onRequest`, a core hook that turns a request into a `context`, and adjusts the user while it's there. A member asking for a tenant they're not in gets one of their own instead. Their role becomes their role in that tenant, and they're marked `scoped`, which keeps them out of system settings, backups and roles. Users with access to all tenants (role `admin` by default) see everything, or the tenant they chose.

None of this mentions tenants inside the core. `onRequest`, `context`, `scoped` users, a global's `scope`, `uniqueWithin` and `admin.switcher` are generic hooks. The plugin is the only code that knows what a tenant is.

## The filter is an access rule

The plugin doesn't add a `WHERE` to queries. It wraps the access rules of each tenant collection, and the access rule returns the `WHERE`:

```ts
const tenantFilter = (args: AccessArgs, op: Op): boolean | Where => {
  const { tenant } = tenantOf(args.context)
  // Writing without a tenant takes access to all tenants; reading every tenant doesn't.
  if (op === 'create') return tenant !== null || superUser(args.user, args.context)
  if (tenant !== null) return { [TENANT_FIELD]: { equals: tenant } }
  if (op === 'read') return everywhere(args.user, args.context) ? true : NOTHING
  return superUser(args.user, args.context)
}
```

Read it as three cases. With a tenant, the answer is `tenant = that tenant`, for reading, updating and deleting alike. With no tenant, someone with access to all tenants reads everything, and everyone else gets `NOTHING`:

```ts
/** Matches no document: for reads that name no tenant. */
export const NOTHING: Where = {
  and: [{ [TENANT_FIELD]: { exists: true } }, { [TENANT_FIELD]: { exists: false } }],
}
```

A clause that can't be true. A visitor whose request names no tenant gets an empty list, not every tenant's posts. It fails closed.

Then the core applies access in one function. Every read path calls it: `find`, `findById`, `count`, `aggregate`, loading related documents, and matching realtime events to subscribers.

```ts
private async readWhere(config: CollectionConfig, guard: Guard, where: Where | undefined) {
  // …
  if (!guard.enforce) {
    checkVirtualQuery(config, wherePaths(where))
    return values(where)
  }
  const own = await this.checkGrant(guard, { collection: config.slug }, 'read')
  const access = await evaluateAccess(config.access?.read, {
    user: guard.user,
    context: guard.context,
  })
  if (access === false) throw deny(guard.user)
  await this.checkQueryFields(config, guard, where)
  return values(andWhere(andWhere(where, access), own))
}
```

The caller's `where`, AND the access rule's, AND the role's own grant. The tenant filter rides in the middle one. REST, GraphQL, the admin's search and dashboard, CSV export and the realtime stream all go through the Local API with the request's user and context, so they all end up here. Updates and deletes go through the same access, and a document in another tenant answers 404, as if it didn't exist, not 403.

That's the one place. Now look at the first lines of it again: `if (!guard.enforce)`.

## The query that skips it

Here's where `enforce` comes from:

```ts
function guardOf(options: AccessOptions): Guard {
  return {
    enforce: options.overrideAccess === false,
    user: options.user ?? null,
    context: options.context ?? NO_CONTEXT,
  }
}
```

The Local API is trusted by default. Server code that calls `cms.find()` without `overrideAccess: false` skips access rules altogether, and the tenant filter is an access rule.

I set up a project on 1.61.2 with two tenants, `brand-a` and `brand-b`. Each got a post called "Hello", and `brand-b` got one more. Then I asked for the posts five ways from a script:

| Call | Posts |
| --- | --- |
| `cms.find('posts')` | 3: both tenants |
| `cms.find('posts', { context: a })` | 3: both tenants |
| `… { overrideAccess: false, user: null, context: a }` | 1: brand-a's "Hello" |
| `… { overrideAccess: false, user: null, context: b }` | 2: brand-b's |
| `… { overrideAccess: false, user: null }` | 0 |

The second row is the one to remember. Passing the tenant isn't enough. Without `overrideAccess: false`, the context is carried along and nobody looks at it.

That's deliberate. Migrations, imports, `tenants:assign`, scheduled jobs and plugins' own upkeep need to see every tenant, and they run with no request and no user. The default fits them. It doesn't fit a page on `brand-a.com`, so the guide's frontend example reads like this, and so should yours:

```ts
import { tenantContext } from '@easy-cms/plugin-multi-tenant'

const context = await tenantContext(cms, { host: request.headers.get('host') ?? '' })
const posts = await cms.find('posts', { overrideAccess: false, user: null, context })
```

So the honest version of "there's one place" is: there's one place for everything that arrives as a request. Code you write on the server decides for itself, every time. That's the query in this post's title, and nothing in the framework can catch it for you, because a trusted call that sees everything is exactly what a migration should be able to make.

Writes have the same edge. The plugin fills in the tenant from the request on create, and refuses a wrong one, or a move to another tenant:

```ts
// Trusted calls without a user or a tenant (imports, `tenants:assign`) choose freely.
if (!user && tenant === null) return data
```

I created a post from the same script with no context at all. It was saved with `tenant` empty. A visitor of `brand-a` doesn't see it, and nor does a visitor of `brand-b`. Only users with access to all tenants see it. Nothing leaked; a document just went nowhere. If you import content from a script, pass the tenant's context or set the `tenant` field yourself.

![Two paths to the same posts table. Left, from a request: the tenant comes from the header, ?tenant=, the cookie or the host, and find runs with overrideAccess: false, so readWhere adds tenant = 1, or NOTHING when no tenant is named; the result is brand-a’s posts only. Right, your server code: find with a context but trusted by default, so readWhere skips the access rule and returns every tenant’s posts, 3 of 3 in my run.](/images/blog/multi-tenant-one-database/diagram-1.png)

## Unique per tenant

Both "Hello" posts have the slug `hello`. The plugin adds `tenant` to `uniqueWithin` on every unique field of a tenant collection, and the database gets a composite index:

```text
ecms_posts_tenant_idx
ecms_posts_tenant_slug_unique
```

So `brand-a.com/posts/hello` and `brand-b.com/posts/hello` can both exist, and within one tenant a second "Hello" becomes `hello-2`. One limit: this holds for top-level fields. A `unique` inside a group or array was silently ignored until 0.66, which now warns at startup.

## What leaked anyway

The plugin shipped in 0.44.0 on 9 October 2026. Here's what came after, from the changelogs and the security review in the repository.

**70 minutes later, 0.45.0.** A follow-up ADR listed gaps found right after launch. An upload field could store another tenant's media id if you called the API directly; the fix added `filterOptions` on upload fields to the core, checked when saving and not only in the admin's picker. Media folder keys were shared across tenants. The nested-pages, redirects and forms plugins searched every tenant, because they ran their own trusted queries. And documents those plugins wrote had no tenant. Each was the same mistake: code outside the access rule.

**The same day, 0.47.3, rated critical.** A code review against OWASP ASVS found it. With `publicReads: 'all'`, members who signed themselves up (shop customers, say) and named no tenant counted as having access to all tenants. They could change other users, an admin's password included, and create or delete tenants. Another bug from the same review: members could list any tenant's staff.

The cause wasn't a missing `WHERE`. One predicate answered two questions: "may this request read every tenant?" and "is this person staff with access to everything?". `publicReads: 'all'` made the first one true for anyone, and the second came along with it. The fix split them:

```ts
const superUser = (user: AuthUser | null, _context?: RequestContext) =>
  !!user && user.member !== true && user.scoped !== true && isSuper(user)
```

That's why `tenantFilter` above says "Writing without a tenant takes access to all tenants; reading every tenant doesn't". The fix came with 143 lines of tests that run every case under both `publicReads` values.

**0.47.4 and 0.48.0.** A tenant's admin could pull any account into their tenant, and learn on the way whether an email had an account. A tenant's admins could change data shared by every tenant, so 0.48.0 added `editShared` to say which shared collections they may touch. The webhook deliveries page wasn't split by tenant; it's now for system admins only.

**0.66.0.** Memberships were shown across tenants, a tenant's admin could run the system-wide audit-log check, and there was no warning when a plugin's collections were only partly per tenant (forms per tenant, submissions shared).

None of these was a forgotten `WHERE` in a core read. The core path held. What broke was everything around it: permission predicates that meant two things, plugins with queries of their own, values that were filtered in the UI and not on the server.

One more, from this week, and it went the safe way. In Studio, the in-browser version of Easy CMS, choosing a tenant in the switcher changed nothing ([#535](https://github.com/maritonx/easy-cms/pull/535)). Browsers leave cookies off a Service Worker's request, and `Cookie` is a header `new Request()` silently drops, so the switcher's cookie never arrived. The Studio user is an admin, and an admin with no tenant chosen sees all of them. A visitor with no tenant would have seen nothing. The same missing input fails open for the people allowed to see everything, and closed for everyone else. That's the asymmetry you want.

## What the tests cover, and what they don't

The plugin's tests cover documents per tenant, dashboard counts, visitors with no tenant getting `totalDocs: 0`, changes from another tenant answering 404, unique per tenant, relationships, files, folders, plugin writes, globals, roles, members, API keys, the audit log and deleting a tenant. There are tests for nested pages, redirects and forms, for the shop's order numbers (both tenants start at 1001), and an end-to-end test of the switcher.

What I didn't find: a test that walks every endpoint and checks each one for the filter, or a lint that fails when a new code path reads without access. The multi-tenant tests don't go through GraphQL, realtime, search or CSV export. Those paths are protected because they call the same `readWhere`, and the core's own access tests cover that. It's one function to trust instead of forty, but it's still trust, and a test that sweeps the routes would be worth having.

## Limits

- **One database, no row-level security in Postgres.** Isolation is enforced by the application. Someone with the database password reads everything.
- **Backups are of the whole database**, made by system admins. The guide's "not yet" list has a backup or export of one tenant, webhooks per tenant, tenants that sign themselves up, and single sign-on that picks a tenant from the email's domain.
- **Ids are per table**, not per tenant. Another tenant's id answers 404, but ids aren't secret.
- **Your server code is yours.** Every `cms.find` in a page, a server route or a job is trusted unless it says otherwise.

## The whole thing

Multi-tenancy in Easy CMS is one indexed column and one access rule, applied in one function on every read that comes from a request. That's what kept the core path from leaking. What did leak in the first week was the code around it, and each fix moved something back into that rule or split a predicate that meant two things.

What it can't do is reach into your own server code. If you write `cms.find` in a page, add `overrideAccess: false, user: null, context`. Passing `context` alone isn't enough.

The [multi-tenant guide](/docs/multi-tenant) has the rest. If you run several clients from one database, I'd like to know what you do about trusted queries.
