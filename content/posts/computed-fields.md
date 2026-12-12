---
title: "Totals that stay right: computed fields, and the command you run after changing a formula"
slug: computed-fields
language: en
category: Guide
publishedAt: 2026-12-26
coverText: "easy-cms recompute"
excerpt: "A quote's line totals and grand total, worked out by the CMS on every save, shown live in the admin and filterable in SQL. What happened when I changed the formula on five saved quotes, why the fix is a command and not a migration, and what a formula that throws does to a save."
---
A quote has rows: a price, a quantity, and a line total. Under the rows sits a discount and a grand total. Nobody should type the totals. And every list of quotes wants to filter by them: "quotes over ฿10,000", "biggest first".

Before 1.58.0, Easy CMS gave you two recipes for this, and both were yours to get right. A `beforeChange` hook worked the total out on save, if you remembered both the create path and the update path. An `afterRead` hook worked it out on read, so you couldn't filter by it. And the editor only saw the new total after pressing Save.

Since 1.58.0 the field says how it is worked out, and the CMS does the rest. This post is what I got when I ran it on 1.61.2: the config, five saved quotes, a formula change, a formula that throws, and the parts that are still on you. Before posting, I ran every step again on 1.64.2, the current version. Every output came out the same. One step next to them got easier: running `easy-cms migrate` on a database your scripts also use in development. That's in the section on migrations.

## The config

```ts
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

{
  slug: 'quotes',
  fields: [
    { name: 'title', type: 'text' },
    {
      name: 'items',
      type: 'array',
      fields: [
        { name: 'price', type: 'number' },
        { name: 'qty', type: 'number' },
        {
          name: 'lineTotal',
          type: 'number',
          computed: {
            mode: 'stored',
            deps: ['price', 'qty'],
            compute: ({ siblingData }) => num(siblingData.price) * num(siblingData.qty),
          },
        },
      ],
    },
    { name: 'discount', type: 'number' },
    {
      name: 'total',
      type: 'number',
      index: true,
      computed: {
        mode: 'stored',
        deps: ['items', 'discount'],
        compute: ({ data }) =>
          (data.items ?? []).reduce((sum, row) => sum + num(row.lineTotal), 0) - num(data.discount),
      },
    },
    {
      name: 'label',
      type: 'text',
      computed: {
        mode: 'virtual',
        deps: ['title', 'total'],
        compute: ({ data }) => `${data.title} · ฿${num(data.total).toLocaleString('en')}`,
      },
    },
  ],
}
```

Three things in there are worth a closer look.

**`siblingData` vs `data`.** `lineTotal` lives in a row, so it reads its own row (`siblingData`). `total` lives at the top, so it reads the whole document (`data`). The CMS works out the rows first, then the top level, so `total` can add up line totals that were worked out a moment earlier.

**`deps` is written by hand.** It names the fields beside this one that the value comes from. The CMS uses it for two things: the order to work values out in (`label` needs `total`, so `total` goes first), and when the admin should ask for fresh values. It does not decide whether to recompute on save: a stored value is worked out on every save, whatever changed.

We could have tracked dependencies automatically, with a proxy that records which fields `compute` reads. The ADR turned it down. You don't know what a function depends on until it runs, and a branch that reads `shipping` only for some countries would quietly miss the others. A typo in a hand-written list, on the other hand, fails at boot:

```
Invalid Easy CMS config (1 problem):
  • collections.quotes.fields.total.computed.deps: no field named "prise" beside it
    → deps name fields in the same list (the document, the group, or the row)
```

and so does a loop:

```
  • collections.quotes.fields.a.computed.deps: computed fields depend on each other: a → b → a
```

**`stored` vs `virtual`.** That choice is the rest of this post.

## Stored: a real column, worked out on every save

I created five quotes from a script, and sent `total: 1` with each one on purpose:

```ts
await cms.create('quotes', {
  title: 'Website redesign',
  discount: 2000,
  items: [{ price: 40000, qty: 1 }, { price: 1500, qty: 6 }],
  total: 1,
})
```

What came back:

```
quote 1: {"items":[{"price":40000,"qty":1,"lineTotal":40000},{"price":1500,"qty":6,"lineTotal":9000}],
          "discount":2000,"total":47000,"label":"Website redesign · ฿47,000"}
```

The `1` I sent was dropped without an error. That is deliberate: you can read a document, change one field and send the whole thing back without stripping out the computed ones first. The cost is that a script that thinks it is setting `total` gets no hint that it isn't.

The five totals came out as 47000, 8000, 4000, 19000 and 9600. Because `total` is a real column with an index, this is an ordinary SQL filter:

```ts
await cms.find('quotes', { where: { total: { gte: 10000 } } })
// → ids 1 and 4
```

In the save pipeline, computed values are worked out after `beforeValidate` and before `beforeChange`. Your own `beforeChange` hook sees the finished total, and can check it ("no quote over ฿1M without approval") without working it out a second time.

## Virtual: worked out on read, no column

`label` has no column. It is worked out each time a quote is read, which is fine for display. Filtering or sorting by it fails with a message that says what to do:

```
"label" can't be filtered or sorted by: "label" is a virtual computed field
(worked out when read, no column). Use computed: { mode: 'stored' } to filter and sort by it
```

Requests from the API get this error when they run. Config that names a virtual field in an admin list view, a default sort or a badge gets it at boot.

So `virtual` is for values you only show, and `stored` is for anything you filter, sort, index or report on.

## In the admin: the server works it out, while you type

The admin is a Vue app built ahead of time, and your `compute` functions live in your config on the server. We didn't want two copies of every formula: one in TypeScript for saves, and one in some expression language for the browser. So the admin asks the server.

300ms after a field in `deps` changes, the admin sends the form to `POST /api/cms/quotes/1/compute`. The server runs the same `compute` it runs on save, writes nothing, and returns the values. The request uses the editor's own update access. I changed row 2's quantity from 6 to 10:

![The edit screen of quote #1 in the Easy CMS admin. Row 2's Qty field is focused and reads 10. Its Line total, greyed out, reads 15000. Below, Total reads 53000 and Label reads "Website redesign · ฿53,000". The footer says Unsaved changes.](/images/blog/computed-fields/live.png)

Line total 15000, total 53000, label updated, and the footer still says "Unsaved changes". Nothing was saved. Computed fields have no input, only a greyed-out value.

The price is a round trip on every pause in typing. On a slow connection the totals lag behind the inputs. If an answer comes back after a newer change, the admin doesn't use it.

![One compute function in three places. Save: after beforeValidate, rows first then deps order, lineTotal then total, before beforeChange, into a real column you can filter, sort and index. Read: virtual fields like label are worked out from the data; with no column, where or sort on them is an error. Admin: 300ms after a field in deps changes, POST /quotes/1/compute; qty 6 to 10 gives total 53000 and nothing is written. Below: after changing a formula, npx easy-cms recompute quotes, in batches of 100 by id, writing only what changed while updatedAt is unchanged, keeping updatedAt, with no hooks or webhooks.](/images/blog/computed-fields/diagram-1.png)

## Changing the formula on five saved quotes

This is the part that catches people. We decided to add 7% VAT to the total, after the discount:

```ts
compute: ({ data }) =>
  Math.round(((data.items ?? []).reduce((sum, row) => sum + num(row.lineTotal), 0) - num(data.discount)) * 1.07),
```

I restarted with the new formula and read the quotes again without saving anything:

```
all → [{"id":1,"total":47000},{"id":2,"total":8000},{"id":3,"total":4000},{"id":4,"total":19000},{"id":5,"total":9600}]
total >= 10000 → ids 1, 4
```

Nothing changed. A stored value is what was written at the last save. The new formula only runs when a quote is saved again. I saved quote 2 and nothing else:

```
quote 2 saved: 8000 → 8560
```

Now one quote follows the new formula and four follow the old one. A report that adds up totals would mix them. Quote 5 (9600 before VAT, 10272 after) is missing from "over ฿10,000" even though it now belongs there.

There is no way for the CMS to notice this on its own. A formula is a function, and the database has no record of which function wrote each value. The ADR planned a boot warning when `deps` change. In 1.61.2 I found none, 1.64.2 has none either, and a change like this one, where only the arithmetic changes, wouldn't trigger it anyway.

The fix is a command:

```
$ npx easy-cms recompute quotes
5 checked, 4 updated (last id 5)
Done: 5 document(s) of quotes checked, 4 updated.
```

Four updated, not five: quote 2 was already right. After the run:

```
all → 50290, 8560, 4280, 20330, 10272
total >= 10000 → ids 1, 4, 5
```

A second run printed `0 updated`. You can run it as often as you like; it only writes values that differ.

What `recompute` does, from the code:

- It reads the collection in batches of 100, ordered by id.
- It works out the stored computed fields of each document and compares them with what is in the row.
- It writes only the documents that changed, and only if `updatedAt` is still what it read (compare and swap). If an editor saves a quote while the command runs, their save wins; that save already worked out the new values.
- It keeps `updatedAt` as it was. The content didn't change, so "recently edited" lists don't fill up with every quote. I checked the table: only quote 2, which I saved by hand, had a newer `updated_at`.
- It runs no hooks, no access rules, no versions and no webhooks.

That last point cuts both ways. Nothing gets a webhook for the new totals. A cache that you clear from a webhook will keep showing old totals until you clear it yourself.

## Why a command and not a migration

Migrations in Easy CMS are SQL files, plus an optional data step that gets a SQL handle. The formula is TypeScript in your config. A migration can add the `total` column, but it can't run your `compute` to fill it.

So the two steps are split, and `migrate:create` tells you about the second. I added a stored `itemCount` to quotes that already existed:

```
$ npx easy-cms migrate:create item-count
Created …/migrations/20261204103753_item_count.sql (1 statements).
Review it, commit it, then run `easy-cms migrate` where you deploy.
New stored computed field(s) itemCount of quotes: after `easy-cms migrate`, run `easy-cms recompute quotes` to fill them in existing documents.
```

Then `easy-cms migrate`. On 1.64.2 that was all: `Applied 1 migration(s).`, and the new column was there.

On 1.61.2 the same steps stopped at `migrate`. I checked on a fresh 1.61.2 install, with the database set up by migrations from the start:

```
$ npx easy-cms migrate
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

My script that creates the quotes loads the config through the Local API, so it starts the CMS in development, without `NODE_ENV=production`. On 1.61.2 that start recorded a development schema push, even with nothing to push, and from then on `migrate` refused the database. Since 1.64.1, a development start leaves a database set up by migrations alone when the config matches them. When it doesn't, it warns before it pushes. So run `migrate:create` and `migrate` before you start anything in development with the new field.

Until the recompute, the new column was empty in all five rows. That hint only appears when a migration adds a column. A changed formula adds none, so nothing reminds you. Put `recompute` in the same pull request as the formula change, and in the deploy notes.

## A formula that throws

To see what fails, I made `itemCount` throw for one quote, "Hosting, one year" (id 3).

Saving that quote:

```
Error: computed field "itemCount" failed: no count for hosting
```

The save was rejected and nothing was written; the quote kept its old discount. The error names the field, with its path if it sits in a row (`items.0.lineTotal`), so you know which formula to look at.

Recomputing the collection:

```
$ npx easy-cms recompute quotes
computed field "itemCount" failed: no count for hosting
exit 1
```

Quotes 1 and 2 had been written; 3, 4 and 5 were still empty. It printed no progress line first: progress is printed after each batch, and all five quotes were in the first one. With thousands of documents you'd see `last id …` lines, and `--after <id>` starts after the last finished batch. With a few, you fix the formula and run it again from the start. Writing only what changed makes that safe. After the fix: `5 checked, 3 updated (last id 5)`.

A formula that throws for one odd document blocks every save of that document, and stops the recompute there. Treat missing values as zero or `null` inside `compute` (that's what `num()` is for) rather than letting them throw.

## What the tests cover

- `packages/integration/test/computed.test.ts`: stored values on create and update (rows first, in dependency order), dropped input, filtering and sorting by stored values and refusing virtual ones, virtual values on read, `compute` writing nothing, globals, `recompute` leaving `updatedAt` alone, and the boot errors.
- `packages/admin/test/computed.test.ts`: how the form finds computed fields, when it asks again (only when a dependency changes) and how it copies the answer into the rows.
- `packages/cli/test/cli.test.ts`: the `migrate:create` hint and `recompute`, with and without `--after`.

What I didn't find a test for: a formula that throws in the middle of a `recompute`, and the admin ignoring an answer that arrives after a newer change. I checked the first by hand above.

## Limits

- **Within one document only.** `deps` name fields of the same document, its groups and its rows. "Total of all of a customer's orders" isn't a computed field; do it with `afterChange` and a job, or a workflow.
- **A changed formula needs `recompute`, run by you.** No hash of the formula is stored, and 1.64.2 still doesn't warn at boot.
- **Drafts.** `recompute` writes the published rows. A pending draft gets the new values the next time it's saved.
- **No hooks or webhooks on recompute.** Anything you keep in sync from hooks or webhooks has to be refreshed separately.
- **Values you send are dropped silently.** Good for round trips, and confusing for an import script that sets `total`.
- **`compute` runs on every save, and on every read for virtual fields.** Keep it to the document's own data. A call to another service in there slows every save and every keystroke in the admin.
- **Types.** One plain value: text, textarea, number, boolean, date, email, json or select. A computed field can't be localized. If a field it depends on is localized, `compute` receives `{ [locale]: value }`.

## The whole thing

- Put the formula on the field: `computed: { mode, deps, compute }`.
- Use `stored` for anything you filter, sort or report on. Use `virtual` for display only.
- Write `deps` by hand. Typos and loops fail at boot.
- The admin shows values live by asking the server, so there's one formula, not two.
- After changing a stored formula, run `npx easy-cms recompute <collection>`. It's safe to repeat and keeps `updatedAt`.
- Don't let `compute` throw on odd data. It blocks saves of that document and stops the recompute.

Computed fields are documented in the [computed fields guide](/docs/computed-fields). The decision record is ADR-0075 in the repository.
