---
title: "A state machine in a database row: why two people pressing Approve at once can't both win"
slug: state-machine-race
language: en
category: Engineering
publishedAt: 2027-02-18
coverText: "2 × Approve → 1 wins"
excerpt: "How Easy CMS keeps a document's state honest with no lock and no version column: one conditional UPDATE in a transaction, the history row in the same transaction, side effects after commit. What I measured, why Postgres needs a second check, and what still runs for the loser."
---
Two managers open the same expense claim. Both see **Approve**. Both press it within the same second.

The obvious code for that button reads the document, checks it's still pending, and writes `approved`:

```ts
const doc = await db.find(id)
if (doc.state !== 'pending') throw new Error('Not pending')
await db.update(id, { state: 'approved', approvedBy: user.email })
await history.insert({ id, from: 'pending', to: 'approved', by: user.email })
await sendEmail(doc.owner, 'Your claim was approved')
```

Run it twice at once and both reads can see `pending` before either write lands. Both pass the check, both write, and there are two history rows, two emails, and an `approvedBy` that belongs to whoever wrote last. With **Approve**, that's embarrassing. With **Pay**, it's a refund to chase.

Easy CMS 1.58 added state machines to collections. You declare the states and transitions in the config, and a document's state changes only through those transitions. This post is about the one property that matters most: when two transitions race, exactly one wins. It does that without a lock and without a version column, on SQLite and Postgres both.

## The config

```ts
{
  slug: 'expenses',
  fields: [
    { name: 'title', type: 'text' },
    { name: 'amount', type: 'number' },
    { name: 'approvedBy', type: 'text' },
  ],
  stateMachine: {
    initial: 'draft',
    states: {
      draft: {},
      pending: { lock: ['amount'] },
      approved: { lock: true },
      paid: { lock: true },
      refunded: { lock: true, final: true },
    },
    transitions: {
      submit: { from: 'draft', to: 'pending', requires: ['amount', 'title'] },
      approve: {
        from: 'pending',
        to: 'approved',
        access: ({ user }) => user?.role === 'admin',
        guard: ({ doc }) => doc.amount < 50000 || 'Over 50,000 needs the CFO',
        before: ({ user }) => ({ approvedBy: user?.email ?? 'system' }),
      },
      pay: { from: 'approved', to: 'paid', effect: async ({ doc }) => { /* email */ } },
    },
  },
}
```

`access` is who may press it. `guard` is whether the data is ready, and `requires` is a shortcut for "these fields are filled in". `before` returns fields to save together with the new state. `effect` runs after the change is committed. In the admin, each transition becomes a button; on a board, dragging a card between columns runs the transition between them.

## One transaction, one conditional write

`cms.transition('expenses', id, 'approve', { user })` is the only way the state changes. Inside one database transaction it:

1. Reads the document. A document saved before the machine existed counts as being in the initial state.
2. Checks the transition starts from that state. If not: **409**, `"approve" doesn't start from "approved"`.
3. Checks `access` (or, without one, the user's update permission on that document): **403**.
4. Checks `requires`, then `guard`: **400** with the guard's message.
5. Runs `before`.
6. Writes the new state, **but only if the stored state is still the one it read**.
7. Inserts the history row.

Step 6 is the whole trick:

```ts
const updated = await this.update(collection, id, { ...extra, [field]: transition.to }, {
  where: { [field]: { equals: from } },
  overrideAccess: true,
})
if (!updated) throw new EasyCMSError('Its state changed meanwhile: reload it and try again', 409)
```

`update` with a `where` becomes a single statement, `UPDATE … SET … WHERE id = ? AND state = 'pending' RETURNING id`. If another transition got there first, the row no longer matches, zero rows come back, and the transaction rolls back: no state change, no history row, no `approvedBy`. Then `effect` runs only for the one that committed.

That's compare-and-set at the row level. Easy CMS already used it for its job queue, where two app instances must not take the same job. A [previous post](/blog/postgres-job-queue) covers that one.

## What I measured

The integration suite has a test for exactly this: two `submit`s at once, one must succeed, the other must fail with 409, and the history must have one row. It runs on SQLite, PGlite and the in-memory database on every push, and on Postgres 17 in CI, directly and through PgBouncer.

Two at once felt like a low bar, so for this post I raced ten. I also wanted to know *which* 409 the losers get. There are two in the list above, and I'd assumed the second, the compare-and-set one, was doing the work.

| Database | Presses | Won | Lost with "doesn't start from" | Lost with "changed meanwhile" | History rows |
|---|---|---|---|---|---|
| SQLite file | 10 | 1 | 9 | 0 | 1 |
| PGlite | 10 | 1 | 9 | 0 | 1 |
| In-memory (sql.js) | 10 | 1 | 9 | 0 | 1 |
| Two instances, one SQLite file | 10 | 1 | 9 | 0 | 1 |

Adding a 50 ms async `before` changed nothing. The compare-and-set never fired.

The reason is how these databases run transactions. Easy CMS opens a SQLite write transaction with `BEGIN IMMEDIATE`, which takes the database's write lock at the start. A second transaction, even from another process, waits until the first commits, then reads `approved` and fails at step 2. PGlite is a single connection, so its transactions run one after another too. On these three, the transaction alone would have been enough.

## Why Postgres needs step 6

Postgres is different. Its default isolation level is READ COMMITTED, and an app has a pool of connections. Two transactions on two connections can both read `pending` at the same moment. Neither has written anything yet, so a plain read takes no lock that would stop the other. Both pass every check, and both run `before`.

![Two transactions on Postgres both read "pending" and pass the checks; the second's conditional UPDATE waits for the first's row lock, then re-checks its WHERE against the committed row, matches nothing, and rolls back with a 409](/images/blog/state-machine-race/diagram-1.png)

Then both reach the `UPDATE`. The first takes the row's lock and writes. The second's `UPDATE` waits for that lock. When the first commits, Postgres doesn't just carry on with the second write: under READ COMMITTED, an update that waited for another re-checks its `WHERE` against the row as it is now. The state is `approved`, `state = 'pending'` is false, and zero rows are updated. That's the "Its state changed meanwhile" 409, and the second transaction rolls back.

So on Postgres, step 2 catches a press that arrives after the winner committed, and step 6 catches one that overlapped it. Without step 6, the overlapping press would win too.

I haven't run my ten-press race against a real Postgres for this post; the CI job runs the two-press test there. I'll add the numbers when I have them.

## Why not a lock, or a version column?

**`SELECT … FOR UPDATE`** at step 1 would make the second transaction wait at the read instead of at the write. It's a fine tool on Postgres, but SQLite has no `FOR UPDATE`, and Easy CMS has one adapter API for both. The conditional update is correct on both without a dialect branch. When we built the job queue, we also looked at `FOR UPDATE SKIP LOCKED` and found it no more correct than compare-and-set, only faster when thousands of jobs a second compete. A state machine button doesn't get thousands of presses a second.

**A version column** (`WHERE version = 7`) is the usual optimistic lock. It protects the whole row, so any edit, say a typo fixed in the title, would make a transition fail. Here only the state needs protecting, and the state is already a value to compare. So the state is the version.

## Everything else that can write the state

A compare-and-set only helps if nothing writes the state another way. So:

- **Saving a document** with a different state is refused with **400**, *changes only through a transition*. Fields locked in the current state are refused with *can't change while "approved"*. Sending the same value is fine, so a form that posts every field still saves.
- **Creating** a document in any state but the initial one is refused.
- **GraphQL** leaves the state field out of its input types, and **MCP** strips it from what an agent may write. Both have a `transition` mutation or tool that goes through `cms.transition`.
- **The admin's buttons** are actions whose `when` is the transition's starting state. A press that arrives after someone else's commit is refused before it starts, with *This doesn't apply to this document now* (a 400, not a 409). On the board, a refused drag shows a message and the column reloads.
- **`cms.sql`** is raw SQL, and it bypasses all of this. That's deliberate. A trigger or a `CHECK` constraint per database would close the gap, but it would also mean two implementations of the rules in two SQL dialects. Raw SQL is the escape hatch, and it's documented as one.

## History in the same transaction

The history row is inserted in the same transaction as the state change, so they can't disagree: there's never a history row for a transition that didn't happen, or a transition without one. It records who, from and to, and the form's input if the transition had one. It stays after the document is deleted.

The same row tracks the `effect`. An effect runs after the commit, never inside the transaction, because an email can't be rolled back. If it fails, it's retried after 1 minute, then 5, 30, 2 hours and 12 hours, and then marked failed. The retry claims the history row with its own compare-and-set (on the effect's status and attempt count), so two app instances don't run the same retry. That still makes effects at-least-once: a process that dies after sending the email but before recording it will send it again. Make them idempotent.

## What still runs on the losing side

Two things to know.

**On Postgres, the loser's `before` runs.** Both transactions pass the checks before either writes, so both run `before`, and your collection's `beforeChange` hooks too, before the second one's `UPDATE` comes back empty. Whatever they wrote to the database is rolled back with the transaction. Anything they did outside it is not. Put calls to other systems in `effect`, which only the winner runs.

**409 isn't one message.** The loser gets either *doesn't start from* or *changed meanwhile*, depending on timing. Both are 409, so check the status, not the text. The error's code is the generic `BAD_USER_INPUT`, which isn't very informative; a code of its own would be better.

## What it doesn't do

- **One machine per collection.** No hierarchical or parallel states.
- **No timers.** "Escalate if still pending after three days" isn't a transition. That's what [durable workflows](/blog/durable-workflows) are for, with `step.sleep`.
- **Unreachable states are warnings**, in the diagram, not config errors.
- **No editing the machine in the admin or in Studio.** It's code.

## Try it

The [CRM template](https://studio.easycms.dev/?template=crm) has a pipeline you can drag around in your browser, and the [state machines guide](/docs/state-machines) has every option. If you've done this with `FOR UPDATE` and found a case where the conditional update is wrong, I'd really like to hear it: [GitHub discussions](https://github.com/maritonx/easy-cms/discussions).
