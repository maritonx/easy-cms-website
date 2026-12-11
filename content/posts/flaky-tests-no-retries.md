---
title: "Four tests that failed only in CI, and why none of them got a retry"
slug: flaky-tests-no-retries
language: en
category: Engineering
publishedAt: 2027-02-25
coverText: "0 retries"
excerpt: "A timeout on a starved macOS runner, a test that read the database too early, a cache that expired during a slow Windows run, and a real race only PgBouncer caught. What each one was, the fix, and the rule behind all four: no retries, and one rerun that fires only on a crash."
---
The Easy CMS test suite runs on Linux, macOS and Windows, on Node 22 and 24, against SQLite, PGlite, Postgres and Postgres behind PgBouncer. That's a lot of places for a test to fail once and pass on the next try.

None of the 32 vitest configs in the repository has `retry`, and none ever had one. There's exactly one rerun in CI: when a test worker on Windows dies with exit code 3221225477, a crash in libSQL's native teardown, the script runs that package again. The comment in it says why that one is allowed: *a real failure fails again on the rerun.* A crash after every test has passed isn't a test result.

So when a test fails only in CI, someone has to find out why. Here are four of those, from the last two months, roughly in order of how much they taught me.

## 1. A timeout on macOS: take the work away

**The failure.** On 28 November, the macOS job failed with:

```
× loads a TypeScript config that uses defineConfig 98897ms
TestTimeoutError: Test timed out in 90000ms.
 ❯ test/load-config.test.ts:11:3
```

The same commit's tree had passed on every OS a few minutes earlier. A re-run passed. Later that day it failed again, at 100.9 seconds.

**The obvious fixes.** The issue I wrote for it (#500) listed two: warm the transpile cache in a `beforeAll`, or give this file a longer timeout on macOS only. Both would have made the red go away.

**What it was.** The test loads a fixture config written in TypeScript, the way a user's project does. The fixture imported `defineConfig` from `../../../src/index.js`, core's source. So before it could load a 20-line config, jiti transpiled all of core, about a hundred files. On my machine, cold, that took 1,698 ms. Against the built package, the way a real project imports it, it took 79 ms.

GitHub's macOS runners have three cores. Turbo runs several packages' test suites at once, PGlite starts up in some of them, and a CPU-heavy cold transpile squeezed in between them stretched from under two seconds to over ninety.

**The fix** was one import:

```ts
// The built package, as a project's config imports it (tests run after the build): importing
// ../src made jiti transpile all of core's source first, 20x slower, and past the 90s timeout
// on starved macOS CI runners (#500).
import { type Config, defineConfig, isAdmin } from '@easy-cms/core'
```

The test now takes about 130 ms, and it tests what users actually do. That's the part I like: the slow version wasn't only slow, it was testing a setup no user has.

**The lesson.** When a test is slow on one platform, ask what it's doing before asking for more time. A longer timeout keeps the work and hides the cost. Here the work didn't need to be there.

## 2. A test that read too early: wait for the condition

**The failure.** On 4 November, only on macOS:

```
× tells each connection about the events it wants, escaped and linked 4951ms
AssertionError: expected false to be true // Object.is equality
 ❯ test/notify.test.ts:214:64
```

**What it was.** The notify plugin sends system events (a backup failed, say) to Telegram, Slack and the like. Each delivery is a row with a state. The test set up a fake Telegram, fired an event, waited until the fake had received three messages, and then checked that every delivery row said `sent`.

The plugin's `deliver()` does it in this order:

```ts
await channel.send(...)          // the fake records the call as the request arrives
await cms.db.update(... { state: 'sent' } ...)
```

"Three messages arrived" is true a moment before "three rows say sent". On a fast machine the test never fell into that gap. On a starved runner it did.

**The fix** was to wait for what the test actually asserts:

```ts
// The row is marked sent once Telegram has answered: a moment after the message arrives.
await vi.waitFor(async () =>
  expect((await rows(cms)).every((r) => r.state === 'sent')).toBe(true),
)
```

`vi.waitFor` polls the condition until it holds, up to a limit. That isn't a retry of the test, and it isn't a sleep. If the row never gets marked `sent`, it still fails.

**The lesson.** A test that waits for A and then asserts B has a race whenever B comes after A. Wait for B. And never `await sleep(100)` "to be safe": a fixed sleep is too long on a fast machine and too short on a slow one.

## 3. A cache that expired during a slow run: fake the clock

**The failure.** On 19 November, on Windows:

```
expected 6 to be 4
```

after 14 seconds, in a test of how the list counts documents.

**What it was.** Counting every row again on every page of a list is slow on a big table, so Easy CMS reuses a list's total for the same query for a few seconds (`countCacheSeconds`, 5 by default). The test checked both sides of that: see the cached total after two new documents, wait for the cache to expire, see the new total. It set the cache to 0.3 seconds and waited with `setTimeout(r, 400)`.

On a slow Windows runner, the two creates took longer than 0.3 seconds. By the time the test asked for the "cached" count, the cache had already expired and the count was fresh. The test was measuring the runner's speed.

**The fix** removed the real waiting altogether. The cache now lasts 60 seconds in the test, and the test moves time instead of waiting for it:

```ts
vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
```

Before that line, the count must be cached, however slow the machine. After it, it must be fresh. There's no real wait left in the test, so there's nothing for a slow runner to stretch.

**The lesson.** If a test is about time, the test should own the clock. Waiting for real time to pass makes the result depend on how busy the machine is.

## 4. A real race, caught by PgBouncer: make the race happen every time

The first three were bugs in tests. This one was a bug in the product, and it's why I'm glad the other three got the same treatment instead of a retry.

**The failure.** On 4 December, a new test of durable workflows failed in the PgBouncer job and nowhere else: a run that should have finished was still waiting for an event the test had already sent. That's the kind of failure a retry is made to swallow.

**What it was.** A workflow can stop and wait for an event:

```ts
const approval = await step.waitForEvent('approved', { match: { doc: id } })
```

`sendEvent('approved', …)` does two things: it saves the event, then it wakes every run whose status is `waiting`. A waiting run, when it starts again, finds the event and goes on.

The gap is in the run. When it reaches `waitForEvent`, it looks for a matching event. There isn't one yet, so it stops. Stopping means saving the run as `waiting`. Between "looked and found nothing" and "saved as waiting", the run is still `running`. An event sent in that window is saved, but `sendEvent` finds no waiting run to wake. The run then saves itself as waiting for an event that has already come and gone. With no timeout on the wait, it waits forever.

![Two timelines, the run and sendEvent. The run looks for the event and finds none; sendEvent saves the event and looks for waiting runs, finding none because the run is still running; the run is then saved as waiting and nobody wakes it. With the fix, the run counts the events again after it's saved as waiting, sees one more, and schedules itself to go on.](/images/blog/flaky-tests-no-retries/diagram-1.png)

My guess is that PgBouncer, in transaction mode, adds just enough latency to every query to make the window wide enough to hit. The bug had been there since workflows shipped in 1.58.

**The fix.** When a run looks for an event, it remembers how many events of that name exist. After it's saved as waiting, it counts again. If there are more, something arrived in the gap, and it schedules itself to go on:

```ts
if (stop.wakeAt) await this.schedule(runId, stop.wakeAt)
// An event sent after the wait looked, but before the run was saved as waiting, found no
// waiting run to wake (`sendEvent` saves the event first, then looks): go on again.
if (
  stop.waitingFor &&
  (await this.countEventsSince(stop.waitingFor, createdAt)) >
    (seen.get(stop.waitingFor) ?? Infinity)
)
  await this.schedule(runId)
```

It counts rather than comparing timestamps on purpose. Several servers can run the same workflows, and their clocks don't agree to the millisecond. A count doesn't care.

**The test** is the part I'd copy. A race that shows up once in thirty runs makes a bad regression test. So the test doesn't wait for luck: it sends the event at exactly the bad moment. When a workflow stops to wait, Easy CMS throws a special error to unwind it. The test workflow catches that error, sends the event from inside the `catch` (after the look, before the save), and rethrows:

```ts
defineWorkflow({
  name: 'late-event',
  run: async ({ step, cms }) => {
    try {
      return await step.waitForEvent('late')
    } catch (error) {
      // The event comes after the run looked for it but before it is saved as waiting, so
      // `sendEvent` finds no waiting run to wake.
      if (sendWhileStopping) {
        sendWhileStopping = false
        await cms.workflows.sendEvent('late', { n: 1 })
      }
      throw error
    }
  },
}),
```

Without the fix, that test fails every time, on SQLite, PGlite and the in-memory database alike. No PgBouncer needed. With the fix it passes every time. It's in 1.61.1.

**The lesson.** If you can name the window, you can put the event in it. A test that hits the race on purpose is worth more than any number of runs that might hit it by chance.

## The one time we did raise a timeout

To be fair to the other side: there is one 90-second timeout across every package's `testTimeout` and `hookTimeout`. It went in on the first day of CI, because macOS runners sometimes took over 30 seconds just to start PGlite or libSQL. The commit says what we'd learned: *raising the timeout one package at a time only moved the failure elsewhere.*

That's a statement about the machine, applied everywhere at once, not a patch on one test that failed. It's also why story 1 wasn't fixed with a bigger number: the limit was already generous, and a test that needed more than 90 seconds to load a config was telling us something.

## What we do now

When a test fails only in CI, these are the questions, in order:

1. **Does it fail again on the same commit?** A re-run is fine for finding out. It's not a fix, and it doesn't make the issue go away. Every one of these got one.
2. **What does the test wait for, and what does it assert?** If those differ, that's the race (story 2).
3. **Does it depend on real time?** Then it should own the clock (story 3).
4. **Is it slow because of the platform, or because of what it does?** Remove the work before adding time (story 1).
5. **Could the product have the same gap?** Story 4 looked exactly like the other three for a day. If we'd had `retry: 2`, it would have passed, shipped, and hung someone's approval flow in production.

That last point is the whole argument against retries. Flaky tests cost time, and a retry gets that time back. But it does it by making a race in the product look the same as a race in the test, and you only learn which one you had after it's shipped.

The CI config, the crash-only rerun script and all four fixes are in the [repository](https://github.com/maritonx/easy-cms). If you've got a flaky test story where the cause surprised you, I'd like to read it in the comments.
