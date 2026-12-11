---
title: "A CRM from one TypeScript file: a pipeline that can't skip a step, a Kanban board and a dashboard per role"
slug: crm-from-one-file
language: en
category: Guide
publishedAt: 2026-12-29
coverText: "144 lines → a CRM"
excerpt: "One command starts a CRM from Easy CMS's template, with sample data and a user per role. A walk through the 144-line config, the state machine that guards the pipeline, the board, the dashboards, and what I had to add for salespeople to edit only their own deals."
---
Most companies I've built websites for also wanted a small internal system at some point. A list of customers. A pipeline of deals. Who is following up with whom. It usually ends up in a spreadsheet, or in a SaaS CRM priced per seat for a team of four, or in a weekend project with its own login page, its own roles and its own admin screens that nobody wants to maintain.

Easy CMS started as a CMS, but since 1.58 it can model systems like this in the same TypeScript config: a state machine for the pipeline, a Kanban board, dashboards per role. Since 1.59 there is a template for it. This post starts a CRM from that template, walks through the config it writes, and pokes at the rules over REST to see what actually holds. It ends with the one rule the template doesn't have that you'll want.

I first ran everything below on 4 December 2026, against Easy CMS 1.61.0. Before posting, I ran it all again from an empty folder on 1.64.2, and the outputs below are from that run. Only one thing looks different: the cards on the board.

## One command

```bash
npm create easy-cms@latest -- my-crm --template crm
cd my-crm && npm run seed
npm run dev        # http://localhost:4000/admin
```

On my machine the first line took 27 seconds, most of it `npm install`. It writes four things: `easy-cms.config.ts`, `easy-cms/seed.ts`, a `.env` with a generated secret, and a `package.json` with three dependencies: `@easy-cms/core`, `@easy-cms/db-sqlite` and the `easy-cms` CLI. There is no frontend here. It's a standalone server with the admin at `/admin` and the API at `/api/cms`, on a SQLite file.

`npm run seed` creates the tables (48 statements), ten sample documents with dates near today, and one user per role: `admin@example.com`, `manager@example.com` and `sales@example.com`. It prints a password for them, or uses `EASY_CMS_ADMIN_PASSWORD` if you set one. Run it again and it adds nothing: collections that already have documents are left alone.

Sign in as `sales@example.com` and the admin doesn't open on a dashboard of tiles. It opens on the pipeline, as a board.

CRM is one of ten templates. The others are `booking`, `shop`, `blog`, `jobs`, `restaurant`, `courses`, `real-estate`, `saas` and `company`. The same templates are in [Studio](https://studio.easycms.dev), where you can try one in the browser before installing anything.

## The data: 30 lines you'd write anyway

The config is 144 lines. The first part is the part you'd write in any backend:

```ts
collections: [
  {
    slug: 'companies',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'website', type: 'text' },
      { name: 'industry', type: 'select', options: ['retail', 'software', 'health', 'education'] },
    ],
  },
  {
    slug: 'contacts',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'email', type: 'email' },
      { name: 'company', type: 'relationship', to: 'companies' },
      { name: 'title', type: 'text' },
    ],
  },
  {
    slug: 'deals',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'company', type: 'relationship', to: 'companies', required: true },
      { name: 'contact', type: 'relationship', to: 'contacts' },
      { name: 'value', type: 'number', min: 0 },
      { name: 'closeDate', type: 'date' },
      { name: 'owner', type: 'relationship', to: 'users', admin: { position: 'sidebar' } },
    ],
    // …
  },
]
```

These become real tables, not JSON blobs, so you can query them with SQL later if you need to. A hook on deals sets `owner` to whoever creates it, unless they pick someone:

```ts
hooks: {
  beforeChange: [
    ({ data, operation, user }) =>
      operation === 'create' && !data.owner && user ? { ...data, owner: user.id } : data,
  ],
},
```

So far this is a CMS. The next part is where it stops being one.

## A pipeline that can't skip a step

A deal moves from lead to qualified to proposal to won, or to lost from anywhere before won. In most apps that is a `stage` select, and the rules about which moves are allowed live in a few `if` statements in an API handler, and nowhere else. The admin, a script or a second API endpoint can still set any stage they like.

The template declares it as a state machine instead:

```ts
stateMachine: {
  field: 'stage',
  initial: 'lead',
  states: {
    lead: {},
    qualified: {},
    proposal: { lock: ['value'] },
    won: { lock: true, final: true },
    lost: {},
  },
  transitions: {
    qualify: { from: 'lead', to: 'qualified' },
    propose: { from: 'qualified', to: 'proposal', requires: ['value', 'contact'] },
    win: { from: 'proposal', to: 'won', confirm: true },
    lose: { from: ['lead', 'qualified', 'proposal'], to: 'lost', confirm: { danger: true } },
    reopen: { from: 'lost', to: 'lead' },
  },
},
```

Read it line by line and it says what the business says. A proposal can't be sent without a value and a contact. Once it's sent, the value is locked. A won deal is locked entirely and stays won. Losing a deal asks first, in red.

In the admin, each transition the deal can make right now is a button beside **Save**. On a qualified deal you see **Propose** and **Lose**, nothing else. The side column shows the whole machine with the current state highlighted, and a history of who moved it and when. After I pressed **Propose** on "Patient booking portal", the history said *Propose, Qualified → Proposal, 11 Dec 2026, 15:58, by sales@example.com*, and the **Value** input was disabled.

The buttons are the friendly part. What matters is that the rules hold when you go around the admin, so I tried that, signed in as the salesperson, with `fetch` against the REST API.

**Skipping a step.** Win a deal that's still a lead:

```http
POST /api/cms/deals/4/transitions/win
→ 409 "win" doesn't start from "lead" (it starts from proposal)
```

**Going around the transitions.** Set the stage directly, as an old-style API would:

```http
PATCH /api/cms/deals/4    { "stage": "won" }
→ 400 stage: changes only through a transition
```

**Two people at once.** Send the same transition twice, at the same moment:

```js
await Promise.all([
  fetch('/api/cms/deals/4/transitions/qualify', { method: 'POST', … }),
  fetch('/api/cms/deals/4/transitions/qualify', { method: 'POST', … }),
])
// → 200 and 409
```

One wins, the other is told the deal isn't a lead any more. That last one is the part people usually get wrong by hand. The new state is written only if the stored state is still the one the transition started from, and the history row is written in the same transaction, so there is never a second "qualified" entry for one move. I'll write a separate post on how that works inside, because "check, then write" is a race that hides in a lot of codebases.

The same checks run for every way in: the admin's buttons, `cms.transition()` in your own server code, REST, GraphQL, and the MCP tool an AI agent would use. Your own code can still set a state directly with `overrideAccess: true`, for imports. That's the escape hatch, and it's explicit.

The [state machines guide](/docs/state-machines) covers the rest: `guard` functions, `access` per transition, `before` and `after` effects, and a form for input such as a reason for losing.

## The board

One line turns the list into a Kanban board:

```ts
admin: {
  board: { groupBy: 'stage', fields: ['company', 'value', 'owner'] },
}
```

You get a **Board** button beside **List**, with a column per state. Each card shows the fields you list, the way the list shows them: "Loyalty app" reads *Company Northwind Retail, Value 90,000, Owner sales@example.com*. On 1.61.0 it read *Company 1, Value 90000, Owner 3*: related documents as ids, and numbers without separators. 1.61.1 fixed that. Dragging a card is the transition itself, with its history and checks, so the board can't do anything the buttons can't. A column the card has no transition to, or one the user may not make, is greyed out while dragging; a transition that needs a confirmation asks first. From the keyboard, each card has **Move to…**, a dialog that lists every column and says why the card can't go to one. A board without a keyboard way to move cards is a board some of your users can't use.

A saved view narrows it per person:

```ts
views: [{ id: 'mine', label: { en: 'Mine', th: 'ของฉัน' }, where: { owner: { equals: '$me' } }, board: true }],
```

`$me` is whoever is looking, so one view shows every salesperson their own pipeline. There's also `$now`, `$today`, `$startOfWeek` and `$startOfMonth`, anywhere a `where` goes.

## A dashboard per role, and where each role starts

The dashboard is in the config too:

```ts
dashboard: [
  { type: 'stat', label: 'My open deals', collection: 'deals',
    where: { owner: { equals: '$me' }, stage: { not_in: ['won', 'lost'] } } },
  { type: 'stat', label: 'Pipeline value', collection: 'deals', sum: 'value',
    where: { stage: { not_in: ['won', 'lost'] } }, roles: ['admin', 'manager'] },
  { type: 'stat', label: 'Won this month', collection: 'deals',
    where: { stage: { equals: 'won' }, updatedAt: { gte: '$startOfMonth' } },
    roles: ['admin', 'manager'] },
  { type: 'list', label: 'My deals, closing next', collection: 'deals',
    where: { owner: { equals: '$me' }, closeDate: { gte: '$today' } },
    sort: 'closeDate', fields: ['company', 'closeDate', 'stage'], roles: ['sales'] },
  // …
],
home: ({ user }) => (user.role === 'sales' ? '/collections/deals?board=1' : undefined),
```

The counts and sums are computed by the database, inside each user's read access, so a widget can't show a number from documents the user isn't allowed to see. A manager sees the pipeline's value; a salesperson sees their own open deals and what closes next. `home` decides where each role lands after signing in: salespeople go straight to the board.

The rest is wording. The menu is grouped by work (**Sales**, **Customers**) instead of "Content", the media library moves under Settings, and the create button says **New Deal**. Small things, but they're the difference between "an admin generated from a schema" and "our CRM".

## The rule the template doesn't have

While I was testing, I noticed something the template leaves open: a salesperson can edit **any** deal, including a manager's. The views and dashboards only show them their own; they don't stop anything. For a demo that's fine. For a real team you'd want salespeople to change only the deals they own.

That's an access rule that returns a `where` instead of a boolean:

```ts
{
  slug: 'deals',
  access: {
    // Salespeople change only their own deals; managers and admins change any.
    update: ({ user }) =>
      !user ? false : user.role === 'sales' ? { owner: { equals: user.id } } : true,
  },
  // …
}
```

I added it to the running project, and the dev server picked it up. Then, as `sales@example.com`:

```http
PATCH /api/cms/deals/1   (own deal)        → 200
PATCH /api/cms/deals/2   (manager's deal)  → 403 You are not allowed to do this
POST  /api/cms/deals/2/transitions/lose    → 403 You are not allowed to do this
```

The last line is the one I wanted to see. Transitions go through the collection's update access as well as their own, so one rule covers both the fields and the pipeline. The same rule shape works for `read` if salespeople shouldn't even see each other's deals; the board and the lists then just don't include them.

## What's rough

One thing, honestly: **lists start with just Name and Updated.** The template doesn't choose columns, so the list view of deals is sparse until you pick some (the admin remembers them per user) or give a saved view its `columns`, for example `columns: ['company', 'value', 'stage', 'closeDate']` on **Mine**.

And one limit by design: the template uses SQLite. That's fine for a team, a single server and backups to S3 or Google Drive. If you need several app servers, switch the adapter to `@easy-cms/db-postgres`. The config doesn't change otherwise.

## Deploying it

`create-easy-cms` prints the steps when it finishes:

```bash
npx easy-cms migrate:create init     # write the schema as a migration, and commit it
npx easy-cms migrate                 # on the server, before starting
NODE_ENV=production npm run start
```

In development the schema is pushed for you. In production it only changes through migrations you've committed and reviewed, so a change to the config shows up as SQL in a pull request before it touches the real database.

## Try it

```bash
npm create easy-cms@latest -- my-crm --template crm
```

Or open the CRM template in [Studio](https://studio.easycms.dev) and use **View as** to see the admin as each role, without installing anything. The [Build a CRM](/docs/build-a-crm) guide builds the same config step by step, if you'd rather write it yourself than read it.

If you build something on it, I'd like to hear what the template got wrong for your team: that's how the next version of it gets written. [GitHub discussions](https://github.com/maritonx/easy-cms/discussions) is the place.
