---
title: "Durable workflows without Temporal: replaying a function from three tables in SQLite or Postgres"
slug: durable-workflows
language: en
category: Engineering
publishedAt: 2027-02-11
coverText: "step.waitForEvent"
excerpt: "How Easy CMS runs workflows that wait for days and survive restarts on the app's own database: step.run, step.sleep and step.waitForEvent, replay by position, what happens when the code changes under a running run, and two bugs I found and fixed while writing this."
---
An order is paid by a payment provider that confirms by webhook, sometimes in a second and sometimes the next day. Until it confirms, the stock is held. If it never confirms, the order is cancelled and the stock goes back. If it does, the stock is cut and a receipt goes out.

Written as one function, that is a dozen lines. Written the usual way, it's a `status` column, a webhook handler that reads it, a cron job that looks for orders stuck in "awaiting payment" for more than a day, and a few flags so nothing runs twice when the cron overlaps a deploy. The logic is still a dozen lines; it's just spread over four places that each have to agree.

Durable workflow engines exist for exactly this: Temporal, Inngest, Restate, AWS Step Functions. They let you write the dozen lines as one function that can wait a day, and they survive your process restarting in the middle. They are also another service to run, or another vendor to send your data to.

Easy CMS is an embedded backend: it runs inside your Nuxt or Next.js app, or as one server, on your own SQLite or Postgres. Adding a second piece of infrastructure goes against the whole point, and [an earlier decision](https://github.com/maritonx/easy-cms/blob/main/docs/adr/0052-postgres-job-queue.md) had already kept Redis out of the job queue. So in 1.58 (30 November 2026) we built durable workflows on the database the app already has. This post is how they work inside, what they don't do, and two bugs I found and fixed while writing it.

## What you write

```ts
import { defineWorkflow, type WorkflowArgs } from '@easy-cms/core'

export const orderCheckout = defineWorkflow({
  name: 'order-checkout',
  run: async ({ input, step, cms }: WorkflowArgs<{ orderId: number }>) => {
    const charge = await step.run('charge', () => stripe.charge(input.orderId))
    const paid = await step.waitForEvent('payment.confirmed', {
      match: { chargeId: charge.id },
      timeout: '24h',
    })
    if (!paid) {
      await step.run('cancel', () => cancelOrderAndRestock(cms, input.orderId))
      return { status: 'cancelled' }
    }
    await step.run('stock', () => cutStock(cms, input.orderId))
    await step.run('email', () => sendReceipt(cms, input.orderId))
    return { status: 'done' }
  },
})
```

It goes in the config next to your collections (`workflows: [orderCheckout]`). You start a run from a hook, an action or a state machine's effect, and send it the event from your webhook endpoint, after you've checked the provider's signature:

```ts
await cms.workflows.start('order-checkout', { orderId: order.id }, { id: `order-${order.id}` })

// in your webhook endpoint
await cms.workflows.sendEvent('payment.confirmed', { chargeId: event.data.object.id })
```

The `id` makes starting idempotent: start the same order twice and you get the run that's already there. Inside `cms.transaction`, the run only starts once the transaction commits, so a rolled-back order never has a checkout running for it.

There are five things on `step`: `run`, `sleep`, `waitForEvent`, `now` and `random`. That's the whole API you write against.

## The trick: run it again from the top

The function above can't actually stay suspended for 24 hours inside `await`. The process may restart, the server may be a serverless function that lives for ten seconds, and a Promise isn't something you can save to a database.

So the engine doesn't try. Every time a run needs to make progress, it **calls your function again from the beginning**, and makes the steps that already happened return instantly.

Each run has its steps recorded in a `workflow-steps` table: a position (`seq`), a name, a kind (`run`, `sleep`, `event` or `value`), a status and the JSON it returned. When your function calls `step.run('charge', fn)` and the first recorded step is a finished `charge`, the engine returns the stored result and **doesn't call `fn`**. The Stripe charge happens once, however many times the function is replayed.

When the replay reaches a step that hasn't happened yet, it runs it, records the result, and carries on to the next. When it reaches something that has to wait, a sleep that hasn't ended or an event that hasn't arrived, it records the wait and throws a private `Suspend` value. That unwinds your function back to the engine, which saves the run as `sleeping` or `waiting` with the time it should wake. Your function is gone from memory; only the rows are left.

![One advance of a run: replay from the top, return what the steps table already has, run the next step and record it, and stop at the first wait](/images/blog/durable-workflows/diagram-1.png)

A detail I like: if your code wraps a step in `try/catch` and catches the `Suspend` by accident, nothing breaks. Once a run is suspended, every further `step.*` call throws it again, and the engine stops the run whatever your code returned.

## Three tables and one task

Everything lives in three tables, which exist only if your config has workflows:

- `workflow-runs`: one row per run. Its id, name, version, status, input and output, what it waits for, when it wakes, and a lease.
- `workflow-steps`: one row per step of a run, as above.
- `workflow-events`: events that were sent, kept for 7 days.

They're ordinary tables made by the same adapter as your collections, so they're in your backups, your migrations and your SQL client.

What makes a run move is the [task queue](/docs/jobs#tasks) that came in the same release. Workflows add one internal task, `easy-cms:workflow`, whose payload is a run id and whose body is "advance this run". Starting a run, sending an event or retrying a run enqueues that task to run now. Since the queue runs tasks in the same process right after enqueueing (after the commit, inside a transaction), a run with no waits goes from start to finish immediately. A sleep, a timeout or a step's retry enqueues it with a future `runAt`, and the job runner picks it up: every minute on a long-running server, or when a cron calls `<api>/jobs/run` on serverless.

## Two workers, one run

Two processes can try to advance the same run: two app servers, or the cron firing while a webhook arrives. A run must never advance twice at once, or a step could run twice in parallel.

On Postgres the textbook answer is `SELECT … FOR UPDATE SKIP LOCKED`. We don't use it, and not because of SQLite. Both the task queue and the runs claim a row with a compare-and-set:

```sql
UPDATE workflow_runs
SET status = 'running', lease_until = now() + 5 minutes, updated_at = …
WHERE id = ? AND status = 'waiting' AND updated_at = ?   -- the values we just read
RETURNING id
```

Zero rows back means someone else got there first, and this worker leaves the run alone. It's the same SQL on SQLite and Postgres, so the same code path is tested on both. The decision record for the job queue looked at `SKIP LOCKED` and kept compare-and-set: the correctness is the same, `SKIP LOCKED` only helps with contention at thousands of jobs a second, and the database adapter's API is a 1.0 contract I didn't want to grow for that.

## When the process dies mid-step

A claim comes with a **5-minute lease**. If the process advancing a run dies, the run stays `running`, but once its lease has passed, the next job runner may claim it again and replay it.

That gives you **at-least-once** steps, not exactly-once. If a process dies after `stripe.charge()` returned but before its result was written, the replay doesn't know it happened, and charges again. No engine can promise more than that without help from the thing it's calling, so the guide asks for steps that are safe to repeat, and for the provider's idempotency key where there is one. Stripe has one; pass it.

The integration test for this simulates a crash by leaving a run `running` with a lease, then advances it after the lease: the steps that had finished don't run again, and the rest do. Like every workflow test, it runs on SQLite, PGlite and the in-memory adapter on every pull request.

## Changing the code under a running run

This is the part every replay-based engine has to answer, and where I think most of the design time went. Your deploy on Tuesday changes a workflow while forty runs of it are waiting for payment webhooks. What happens when they resume?

Steps are matched **by position, name and kind**. If the third step a run recorded is `stock` and the code's third step is now `reserve-stock`, the engine doesn't guess. The run stops with the status `needs_attention` and an error that says exactly that:

> Step 3 is "stock" in this run but "reserve-stock" in the code now: the steps changed. Retry to go on with the code as it is, or cancel

An admin can then **Retry** it, which deletes the recorded steps from that position on and continues with the new code, or **Cancel** it. Both are buttons in **Settings → Jobs → Workflows**, for admins of the whole site, and both go into the audit log.

For changes you plan, there are versions. Give the workflow `version: 2` and keep version 1 in the config while its runs are still going. A run replays with the version it started with; new runs use the highest. I considered pinning runs to a hash of the code instead, so you couldn't forget, and dropped it: a bundler produces a different hash on every build, so every deploy would have looked like a change.

## Code outside steps runs every time

The other rule of replay: anything your function does **outside** a step runs again on every replay. Deciding which branch to take is fine. Calling `new Date()` or `Math.random()` and acting on the result isn't, because the replay can take a different branch than the first run did. That's what `step.now()` and `step.random()` are for: they're recorded like steps, so a replay sees the same values.

The engine doesn't catch this for you yet. A development warning when a workflow calls `Date.now()` was in the plan and isn't built. If you get it wrong, the usual symptom is a `needs_attention` run with a step mismatch you can't explain.

## Waiting for events, and events that come early

`waitForEvent` returns the payload of a matching event, or `null` once the timeout passes. `match` compares top-level keys, so `{ chargeId: 'ch_1' }` ignores events for other charges.

The case that bites hand-written versions is the webhook that arrives **before** the code waits for it. Here, the charge step returns, and the provider's webhook comes in before the run has recorded its wait. If `sendEvent` only woke runs already waiting, that event would be lost and the order cancelled a day later.

So events are stored, not just delivered. `sendEvent` writes the event to `workflow-events`, then wakes every run currently waiting for that name (each one checks `match` itself, so the return value counts runs woken, not runs that matched). And when a run reaches `waitForEvent`, it first looks for a matching event sent **since the run started**. The early webhook is found, and the run never waits at all.

## Failing, retrying, undoing

A step that throws is retried later, 5 times by default, after 1 minute, 5, 30, 2 hours and 12 hours. Between retries the run is `pending` with a wake time, not holding a process. Throw `NonRetryableError` to skip the retries ("card closed" won't fix itself).

When a step has failed for good, the engine throws `StepFailedError` into your function at that step. If you don't catch it, the run fails. If you do, you can undo what earlier steps did, in steps of their own:

```ts
try {
  await step.run('ship', () => createShipment(order))
} catch (error) {
  if (!(error instanceof StepFailedError)) throw error
  await step.run('refund', () => refund(charge.id))
}
```

That's the saga pattern, and there's deliberately no DSL for it. It's `try/catch`, which you already know.

## Two bugs I found writing this, and the fixes

### One event, two waits

To write the events section I read the code that looks up early events, and something in it looked wrong. It searches for a matching event **since the run started**, and an event is never marked as used. So what happens when one run waits for the same event twice?

That's not exotic. A purchase that needs two approvals waits for `approved` twice. So I wrote the test:

```ts
const twoApprovals = defineWorkflow({
  name: 'two-approvals',
  run: async ({ step }) => {
    const first = await step.waitForEvent('approved', { match: { doc: 'a' } })
    const second = await step.waitForEvent('approved', { match: { doc: 'a' } })
    return { first, second }
  },
})

// start it, then send ONE approval
await cms.workflows.sendEvent('approved', { doc: 'a', by: 'manager' })
// expected: still waiting for the second approval
// got:      completed, with the same event as first and second
```

On SQLite, PGlite and memory alike, one event completed both waits. The second wait went looking for an event since the run started, found the first approval, and took it again. (The function's comment also says it returns the newest match; it returns the oldest.)

It's fixed in [PR #562](https://github.com/maritonx/easy-cms/pull/562): a wait now takes only an event that no earlier wait of the same run has taken, the oldest first. The obvious fix was a new column recording which event each wait got, but that would mean every app generating a migration for a patch release. So the fix works it out from what is already stored instead. When a run replays, each earlier wait for the same event is matched back to the oldest event with the payload that wait kept, and those events are skipped. An event sent after the run started but before it got to its wait still counts, as before. The test above is now in the suite and runs on every database, and the comment says what the code does.

### The event that came while the run was stopping

The first version of that test passed on my machine and failed in CI, in one job only: Postgres behind PgBouncer. The run sat in `waiting` with the approvals already in the table.

The test sent its events without waiting for the run in between, and the run was advancing in the background at the same moment. Two things were happening at once:

1. The run looks for a matching event, finds none, and gets ready to stop and wait.
2. `sendEvent` saves the event, then wakes every run whose status is `waiting`.

If step 2 happens between the run's look and the moment it saves itself as `waiting`, the run is still `running`. `sendEvent` finds nobody to wake, and the run then goes to sleep on an event that's already there. That's a lost wakeup, and it had been there since 1.58. On a laptop the window is microseconds. Through a connection pooler, where every statement is a network round trip, the test found it. A webhook arriving at just the wrong moment would find it in production too, and a wait without a `timeout` would hang until another event of that name came.

The fix is the usual one for a lost wakeup: check again after you've said you're waiting. Once the run is saved as `waiting`, it counts the events of that name. If there are more than when its wait looked, it schedules itself to go on. It counts rather than compares timestamps, because the event and the run may be written by servers whose clocks don't agree. If the extra pass finds nothing that matches, the run just stops again.

A race is hard to test without luck, but this one has a seam: the engine stops a run by throwing into your function, so a workflow can catch that and send the event at exactly the bad moment:

```ts
run: async ({ step, cms }) => {
  try {
    return await step.waitForEvent('late')
  } catch (error) {
    // after the run looked, before it's saved as waiting
    await cms.workflows.sendEvent('late', { n: 1 })
    throw error
  }
}
```

That fails on every database without the fix, every time, and passes with it. The two-approvals test now sends its early events while the run sleeps, so it no longer depends on timing either.

Both fixes are in [PR #562](https://github.com/maritonx/easy-cms/pull/562) and shipped in 1.61.1. On 1.58 to 1.61.0, give two waits for the same event different event names, such as `approved.manager` and `approved.finance`, and give every wait a `timeout`. When a timeout fires, the run looks for the event once more before it gives up, so a missed event is picked up then instead of never. I'm glad a test found both, and not somebody's purchase approvals.

## What's not built

As of 1.61.0:

- **No parallel steps.** `Promise.all` over steps isn't supported, and neither is waiting for one of several events.
- **No child workflows.** A workflow can't start another and wait for it.
- **No priorities or rate limits** on runs.
- **No time budget on serverless.** A run that has many steps to catch up on keeps going until it reaches a wait, whatever your function's time limit is.
- **No test helper with a fake clock.** Today you call `cms.runJobs(new Date(Date.now() + …))` to wake sleeps and timeouts as if that time had come, and `await cms.jobs.idle()` to let the work finish.
- **No "send event" button in the admin**, for nudging a stuck run by hand.

And the limits that are by design: steps are at-least-once, events are kept 7 days, and on a serverless host sleeps wake only as often as your cron calls the job runner.

## Try it

The [workflows guide](/docs/workflows) has the full API, and the [jobs guide](/docs/jobs) covers the task queue underneath. If you already run Temporal or Inngest, I'd like to hear what you would miss here, beyond what's in the list above. That's how the list gets shorter. [GitHub discussions](https://github.com/maritonx/easy-cms/discussions) is the place.
