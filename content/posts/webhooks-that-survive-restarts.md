---
title: "Webhooks that survive a restart: signatures, retries, and an outbox in the save's transaction"
slug: webhooks-that-survive-restarts
language: en
category: Guide
publishedAt: 2026-12-29
coverText: "outbox: true"
excerpt: "What happens to an Easy CMS webhook when the receiver is down, or the CMS is stopped between retries, killed mid-send or killed right after a save. A 38-line receiver that checks the signature and skips duplicates, and the case that loses a webhook unless you turn the outbox on."
---
A webhook is a promise: "when content changes, I'll tell you." The hard part isn't the POST. It's keeping the promise when the receiver is down, when the CMS restarts between two attempts, or when the process dies a millisecond after the save.

I ran each of those on Easy CMS 1.61.3, with a small receiver on my laptop that I could make fail on purpose. Everything below comes from that run. Before posting, I ran every case again on 1.64.2, the current version, and got the same results, down to the log lines and the database rows; only the ids and the times differ. The dashboard is the one screen that changed: it shows the version.

One case loses a webhook with the default settings. I'll show it, and the one config line that fixes it.

This is about delivery. How the background work is claimed across several instances is in [Postgres as a job queue](/blog/postgres-job-queue); I won't repeat it here.

## 1. The site and the webhook

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
echo "WEBHOOK_SECRET=$(openssl rand -hex 32)" >> .env
```

In `easy-cms.config.ts`:

```ts
export default defineConfig({
  // …
  outbox: true,
  webhooks: [
    {
      url: 'http://localhost:4113/hook',
      events: ['publish', 'unpublish'],
      collections: ['posts'],
      globals: [],
      secret: process.env.WEBHOOK_SECRET,
    },
  ],
})
```

`events: ['publish', 'unpublish']` is the classic "rebuild the site" hook: one request per publish, nothing for draft saves. `outbox: true` comes up in section 7. It's off by default in 1.x.

Adding `webhooks` adds a table, `webhook-deliveries`, and the outbox adds another. In development `serve` pushes the schema; for production, make a migration as for any config change.

## 2. A receiver that checks the signature

The receiver must check three things: the signature, the age of the request, and whether it has handled this delivery before. Here is the one I used, with no dependencies:

```js
// receiver.mjs: node receiver.mjs (PORT, WEBHOOK_SECRET, FAIL_FIRST, SLOW_MS from the env)
import { createServer } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'

const secret = process.env.WEBHOOK_SECRET
let failFirst = Number(process.env.FAIL_FIRST ?? 0) // answer 500 to the first n requests
const slow = Number(process.env.SLOW_MS ?? 0) // wait this long before answering
const handled = new Set(existsSync('handled.txt') ? readFileSync('handled.txt', 'utf8').split('\n') : [])

function verify(h, raw) {
  const signed = `${h['x-easy-cms-delivery']}.${h['x-easy-cms-timestamp']}.${raw}`
  const expected = `v1=${createHmac('sha256', secret).update(signed).digest('hex')}`
  const given = h['x-easy-cms-signature-v2'] ?? ''
  const fresh = Math.abs(Date.now() / 1000 - Number(h['x-easy-cms-timestamp'])) <= 300
  return fresh && expected.length === given.length && timingSafeEqual(Buffer.from(expected), Buffer.from(given))
}

createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const raw = Buffer.concat(chunks).toString('utf8') // the raw body, before parsing
  const id = req.headers['x-easy-cms-delivery']
  writeFileSync('last.json', JSON.stringify({ headers: req.headers, raw })) // for the tamper test
  const log = (status, note) => {
    console.log(new Date().toTimeString().slice(0, 8), status, req.headers['x-easy-cms-event'], id, note)
    res.writeHead(status).end(note)
  }
  if (!verify(req.headers, raw)) return log(401, 'bad signature')
  if (failFirst-- > 0) return log(500, 'failing on purpose')
  if (handled.has(id)) return log(200, 'already handled, skipped')
  const { collection, id: docId, doc } = JSON.parse(raw)
  console.log(`  doing the work for ${collection}/${docId} "${doc.title}"`) // rebuild, purge, notify…
  handled.add(id)
  appendFileSync('handled.txt', `${id}\n`) // remember it once the work is done
  if (slow) await new Promise((r) => setTimeout(r, slow))
  log(200, 'ok')
}).listen(process.env.PORT ?? 4113)
```

`FAIL_FIRST` and `SLOW_MS` are only there for this article. A real receiver is the same minus those two lines and `last.json`.

The signature is an HMAC-SHA256 of `<delivery id>.<timestamp>.<raw body>`, exactly as the guide gives it. Three details matter:

- **Sign the raw bytes.** Parse the JSON after checking, never before. Re-serialising changes spacing and key order. Collect the body as a `Buffer` and decode it once: adding chunks to a string can split a multi-byte character, a Thai title for example, across two chunks.
- **Compare in constant time**, with the length check first, because `timingSafeEqual` throws on different lengths.
- **Mark the id as handled after the work**, not before. If the work throws, the next attempt should do it again.

In a Node app that already has `@easy-cms/core`, `verifyWebhook(raw, headers, secret)` does the signature and the five-minute check in one call. I ran it on the same captured request and it agreed with my function.

## 3. What arrives

I published a post called "Opening hours". The receiver got this (headers trimmed):

```http
POST /hook
content-type: application/json
user-agent: easy-cms-webhooks
x-easy-cms-event: publish
x-easy-cms-delivery: e1f9689f-8eb2-4c7d-834e-2f4b46f8844f
x-easy-cms-timestamp: 1796707999
x-easy-cms-signature-v2: v1=618a25578df25952d6c1dcf7d3d7aaa84fad159fe67e9d32a1740675fc8cf447
x-easy-cms-signature: sha256=d2021ef39348b094bc74b9dc389d8116aba74a46616feb2ae3c4a5d4e31dca36

{"event":"publish","collection":"posts","id":11,"doc":{"id":11,"title":"Opening hours","slug":"opening-hours","cover":null,"body":null,"status":"published","createdAt":"2026-12-08T05:33:19.610Z","updatedAt":"2026-12-08T05:33:19.610Z"},"timestamp":"2026-12-08T05:33:19.611Z"}
```

`x-easy-cms-signature` is the old signature over the body alone. It's still sent until 2.0, but a captured request replays with it forever. Check `-v2`.

Then I sent the captured request back to the receiver twice: once as it was, once with "Opening hours" changed to "Closing hours":

```
$ node replay.mjs
200 already handled, skipped
401 bad signature
```

```
12:33:19 200 publish e1f9689f-8eb2-4c7d-834e-2f4b46f8844f ok
12:33:21 200 publish e1f9689f-8eb2-4c7d-834e-2f4b46f8844f already handled, skipped
12:33:21 401 publish e1f9689f-8eb2-4c7d-834e-2f4b46f8844f bad signature
```

The unchanged copy still has a valid signature: within five minutes, a replay verifies. That's why the guide says to keep the ids you've handled. The tampered one fails. A request captured at 12:25:45 and replayed at 12:31:19 failed too, because its timestamp was more than five minutes old.

## 4. Retries, as the CMS records them

Next I started the receiver with `FAIL_FIRST=4` and published "Retry me" at 12:17:58:

```
12:17:58 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
12:17:59 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
12:18:04 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
```

That's the first attempt and the two quick retries, after 1 and 5 seconds, all in the process that made the change. Then the CMS logged:

```
warning: Webhook http://localhost:4113/hook failed for publish (status 500); will retry later
```

The delivery was already in the database. It was saved before the first attempt and stays until one succeeds:

```
$ sqlite3 -header cms.db "select id, event, delivery, attempts, next_attempt_at, state, error
    from ecms_webhook_deliveries"
id|event|delivery|attempts|next_attempt_at|state|error
3|publish|57700ed0-5b81-4ed6-ae50-5947f0651c25|3.0|2026-12-08T05:19:04.908Z|pending|status 500
```

(The times in the database are UTC; my clock is UTC+7.) The admin reads the same row from `GET /api/cms/admin/deliveries?kind=webhook&state=pending`:

```json
{
  "id": 3, "state": "pending", "attempts": 3, "error": "status 500",
  "createdAt": "2026-12-08T05:17:58.892Z",
  "nextAttemptAt": "2026-12-08T05:19:04.908Z",
  "kind": "webhook", "url": "http://localhost:4113/hook",
  "event": "publish", "collection": "posts", "doc": 3,
  "body": "{\"event\":\"publish\",\"collection\":\"posts\",\"id\":3, …}"
}
```

and shows it under **Settings → Deliveries → Waiting**:

![Settings → Deliveries, the Waiting (1) tab. One webhook delivery: publish, posts #3, to http://localhost:4113/hook, last attempt 8 Dec 2026, 12:18 · 3 attempts, error status 500 in red, next attempt 8 Dec 2026, 12:19. A Retry button and a delete icon on the right, and a collapsed Body sent section.](/images/blog/webhooks-that-survive-restarts/deliveries-pending.png)

The fourth attempt came at 12:19:17, 13 seconds after it was due. Retries run with the scheduled jobs, which a server runs once a minute. It failed too, and the row moved on to the next delay:

```
12:19:17 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
3|4.0|2026-12-08T05:24:17.367Z|pending|status 500
```

The full schedule is: now, 1 s, 5 s, then 1 minute, 5 minutes, 30 minutes, 2 hours, 6 hours and 12 hours. Nine attempts over about 21 hours. Only timeouts (10 seconds), network errors, `429` and `5xx` are retried.

A network error is recorded as Node's own message. I tried it on 1.64.2 with the receiver stopped: the row and the warning said only `fetch failed`. 1.64.2 adds the cause to the errors Easy CMS logs, but a delivery's error is the attempt's own message, so the reason underneath (connection refused, a DNS failure) isn't shown. When you see `fetch failed`, check that the receiver is up and that the CMS can reach it.

## 5. Stopping the CMS between retries

At 12:19:25, with the fifth attempt due at 12:24:17, I stopped the CMS. I waited until the attempt was overdue and started it again at 12:24:30. At its first jobs run, a minute later:

```
  doing the work for posts/3 "Retry me"
12:25:31 200 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 ok
```

The receiver got that delivery five times: four 500s and one success. It did the work once. The row was deleted:

```
$ sqlite3 cms.db "select count(*) from ecms_webhook_deliveries"
0
```

Nothing was held in memory, so a restart had nothing to lose. A process that wakes up runs the deliveries that are due, oldest first.

## 6. Killing it mid-send: the same delivery, twice

Stopping between attempts is the easy case. The hard one is a process that dies after the receiver did the work but before it heard the answer.

I started the receiver with `SLOW_MS=8000`. It does the work, then waits 8 seconds before answering. I published "Killed mid-send" at 12:25:45 and ran `kill -9` on the CMS at 12:25:48, while the request was still open:

```
  doing the work for posts/4 "Killed mid-send"
12:25:53 200 publish 569155bf-fd84-4948-abf6-c7b83d6d5e86 ok
```

The receiver did its work and answered, but nobody was listening any more. The row was still there:

```
id|delivery|attempts|next_attempt_at|state|error
4|569155bf-fd84-4948-abf6-c7b83d6d5e86|0.0|2026-12-08T05:30:45.255Z|pending|
```

`attempts` is 0 and the next attempt is five minutes after it was saved. That's the claim: while a process is sending, other runs leave the row alone. If that process dies, the claim runs out and someone else sends it. I started the CMS at 12:26:08, and at 12:31:08:

```
12:31:08 200 publish 569155bf-fd84-4948-abf6-c7b83d6d5e86 already handled, skipped
```

**The same delivery arrived twice, with the same `x-easy-cms-delivery`.** Delivery is at least once, never exactly once. The receiver's `handled` set caught it.

There's a second, more common way to get the same thing. A receiver that takes longer than 10 seconds to answer counts as a timeout. I set `SLOW_MS=12000`:

```
  doing the work for posts/9 "Slow receiver"
12:32:43 200 publish 4d37651e-5328-4000-aca2-7158eff4f290 already handled, skipped
12:32:44 200 publish 4d37651e-5328-4000-aca2-7158eff4f290 ok
```

The CMS gave up on the first request after 10 seconds, retried one second later, and got "skipped". The first answer came after that, to a closed connection. If your receiver does slow work, answer `202` first and do the work in the background, or at least keep it under 10 seconds.

Where you keep the ids matters. My receiver writes them to a file so they survive its own restarts. A `Set` in memory forgets them when the receiver restarts. In production, use a table with a unique key on the delivery id and keep rows for a day or so. Retries stop after about 21 hours.

## 7. The save and the webhook: same transaction or not?

So far the delivery row protected everything after it was written. The question is what happens before that: between the moment the post is saved and the moment the delivery row exists.

The guide says each delivery "is saved in the database … before the first attempt". That's true. The code shows when that happens. Without the outbox, `update()` writes the post, which commits, then runs the `afterChange` hooks, then calls `emitChange`, which saves the delivery row. Those are separate writes. A process that dies in between has saved the post and no delivery.

With `outbox: true` it's different. The save passes an outbox row to the database adapter, which writes it in the same transaction as the document. After the commit, a worker claims the row, runs the `afterChange` hooks, saves the webhook delivery, and deletes the row. Either both the post and the outbox row exist, or neither does.

I tested both, with the CMS server stopped so nothing else would pick anything up. A small script loads the site's config through the Local API, adds an `afterChange` hook that kills its own process, and publishes one post:

```js
// crash.mjs (the part that matters)
const die = () => process.kill(process.pid, 'SIGKILL')
const cms = await createEasyCMS(
  { ...config, outbox: mode === 'outbox', collections: [{ ...posts, hooks: { afterChange: [die] } }, …] },
  { scheduler: false },
)
await cms.create('posts', { title, status: 'published' })
```

That's a process that dies right after the save, at the worst moment.

Without the outbox:

```
$ node --env-file=.env crash.mjs no-outbox "Saved, then crashed (no outbox)"
12:25:59 afterChange: kill -9
$ sqlite3 cms.db "select id, title, status from ecms_posts where id > 4"
5|Saved, then crashed (no outbox)|published
$ sqlite3 cms.db "select id, delivery, attempts, next_attempt_at from ecms_webhook_deliveries"
4|569155bf-fd84-4948-abf6-c7b83d6d5e86|0.0|2026-12-08T05:30:45.255Z
```

The post is published. The only delivery in the table is post 4's from section 6, still waiting for its claim to run out. No delivery was ever saved for post 5, so no restart or retry will send one. The receiver never heard about post 5. That webhook is lost.

(A side effect of my test, not of the feature: in development, running the script with a config without the outbox made the schema push drop the empty `ecms_outbox` table, with a warning. The server put it back when it started. Don't switch config like this against a database you care about.)

With the outbox:

```
$ node --env-file=.env crash.mjs outbox "Saved, then crashed (outbox)"
12:26:04 saved 6
12:26:04 afterChange: kill -9
$ sqlite3 -header cms.db "select id, event, target, doc_id, state, attempts, next_attempt_at
    from ecms_outbox"
id|event|target|doc_id|state|attempts|next_attempt_at
1|create|posts|6|running|1.0|2026-12-08T05:31:04.733Z
```

Notice "saved 6" came before the hook ran. With the outbox, after-hooks run after the save returns, in the background. The row was claimed (`running`) when the process died, with a 5-minute lease. I started the server, and once the lease ran out:

```
  doing the work for posts/6 "Saved, then crashed (outbox)"
12:31:09 200 publish 6234a6af-af86-40b9-85c0-66a1935b0a25 ok
```

The hook ran a second time, this time without the kill, and the webhook went out. Both tables were empty afterwards.

Here is the whole path, and where a restart can land on it:

![Four steps, left to right. One: BEGIN, UPDATE ecms_posts, INSERT ecms_outbox, COMMIT; dying before the commit leaves neither, after it both. Two: the outbox worker claims the row with a 5-minute lease, runs afterChange, then saves the delivery; dying here leaves the row running, and the jobs run it again after 5 minutes, so hooks run twice. Three: ecms_webhook_deliveries, one row with one x-easy-cms-delivery id, tried now, +1 s, +5 s, then 1 m, 5 m, 30 m, 2 h, 6 h, 12 h; dying between tries means it is sent at the first jobs run after it is due, dying mid-send means it is sent again with the same id when the 5-minute claim runs out. Four: the receiver checks the v2 signature and the 5-minute window, skips ids it has handled, and answers 2xx; 2xx or another 4xx deletes the row, 5xx, 429 and timeouts are retried, and after 9 tries the row is failed and listed in Settings → Deliveries. Footnote: without outbox: true the delivery row is written just after the save, not with it, so a process that dies in between loses the webhook.](/images/blog/webhooks-that-survive-restarts/diagram-1.png)

Two things change when you turn the outbox on, and the hooks guide says both plainly:

- **`afterChange` runs after the response**, not inside the request. Code that expects its effect to be visible when `update()` returns has to change.
- **Hooks can run more than once**, as you just saw. Make them safe to repeat.

There's one more duplicate I found in the code but didn't produce in a run. The outbox marks its webhook step done only after the delivery row is saved. If the process dies between those two writes, the outbox runs the step again and saves a *second* delivery, with a *new* `x-easy-cms-delivery` id. Your id check won't catch that one. If doing the work twice would hurt, also key on what the event is about: `event`, `collection`, `id` and `doc.updatedAt` are the same in both.

## 8. Giving up, and the dashboard

What happens when the receiver never recovers? I didn't want to wait 21 hours, so I took a shortcut. I set `FAIL_FIRST=100` and published "Never arrives". After the three quick attempts, I moved the row's `next_attempt_at` into the past by hand and ran the jobs from the CLI, six times:

```bash
for i in 1 2 3 4 5 6; do
  sqlite3 cms.db "update ecms_webhook_deliveries
    set next_attempt_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-1 second') where id = 6"
  npx easy-cms jobs:run
  sqlite3 cms.db "select attempts, next_attempt_at, state, error from ecms_webhook_deliveries where id = 6"
done
```

```
Ran 0 scheduled job(s).
4.0|2026-12-08T05:36:42.567Z|pending|status 500
Ran 0 scheduled job(s).
5.0|2026-12-08T06:01:42.842Z|pending|status 500
Ran 0 scheduled job(s).
6.0|2026-12-08T07:31:43.112Z|pending|status 500
Ran 0 scheduled job(s).
7.0|2026-12-08T11:31:43.379Z|pending|status 500
Ran 0 scheduled job(s).
8.0|2026-12-08T17:31:43.649Z|pending|status 500
Webhook http://localhost:4113/hook failed for publish after 9 attempts: status 500
Ran 0 scheduled job(s).
Retried webhooks: 0 sent, 1 gave up.
9.0|2026-12-08T05:31:43.924Z|failed|status 500
```

The gaps between the `next_attempt_at` values were the real ones: 5 minutes, 30 minutes, 2 hours, 6 hours, 12 hours. After the ninth attempt the row became `failed` and is no longer retried by itself. The dashboard picked it up straight away:

![The admin dashboard. A Needs attention panel at the top says Failed webhook deliveries in the last 7 days: 1, Most to http://localhost:4113/hook, with an Open the list link. A second line says Email is not set up. Below, the content counts (7 posts) and the recently edited posts.](/images/blog/webhooks-that-survive-restarts/dashboard.png)

**Open the list** goes to **Settings → Deliveries**, on the Failed tab:

![Settings → Deliveries, the Failed (1) tab, with Retry all failed and Delete all failed buttons. One delivery: publish, posts #7, to http://localhost:4113/hook, last attempt 8 Dec 2026, 12:31 · 9 attempts, error status 500, with Retry and a delete icon.](/images/blog/webhooks-that-survive-restarts/deliveries-failed.png)

I fixed the receiver (restarted it with `FAIL_FIRST=0`) and pressed **Retry**, through its API:

```
POST /api/cms/admin/deliveries/webhook/6/retry → {"ok":true}
  doing the work for posts/7 "Never arrives"
12:32:14 200 publish 56e1c2e5-a552-4e22-b64a-e09577c7a241 ok
```

Same delivery id as the first attempt, a fresh timestamp and signature. Failed rows you don't retry are deleted after 30 days.

Giving up also emits a `delivery.failed` event, which a second webhook (to your alerting) or the notify plugin can turn into a message. I didn't set one up here.

## 9. A 401 is not retried

One more case, because it surprised me at first. I restarted the receiver with the wrong secret and published a post:

```
12:32:20 401 publish 50f81337-df07-4a3d-8395-63fb959c6457 bad signature
```

```
warning: Webhook http://localhost:4113/hook answered 401 to publish
```

That was it. No row in Deliveries, nothing on the dashboard, no retry. The guide says so: "other `4xx` answers are logged and not retried". A `4xx` means "your request is wrong", and sending the same request again won't fix it.

The catch is secret rotation. If you change the secret on one side before the other, every webhook in between is answered `401` and dropped, with only a log line to show for it. Rotate in this order: let the receiver accept both secrets (`verifyWebhook` takes an array), then change the CMS, then remove the old secret from the receiver.

## What this doesn't cover

- **Your own events.** `cms.emit('order.paid', …)` and Easy CMS's failure events go to the webhook queue directly, not through the outbox. Their delivery rows survive restarts, but a process that dies before `emit` saves the row loses the event.
- **Ordering.** Deliveries are saved in order, but a retried one arrives after newer ones. Use `doc.updatedAt` if the order matters, and ignore an older version of something you already have.
- **Serverless.** A function can stop before the background work runs. Call `await cms.flushOutbox()` (or `flushWebhooks()` without the outbox) before returning, and run `<api>/jobs/run` from a cron so retries happen at all.
- **Several instances.** They can all run the jobs; each row is claimed by one. That's the [job queue post](/blog/postgres-job-queue).

## The whole thing

1. Set a `secret` on every webhook, and check `x-easy-cms-signature-v2` over `<delivery>.<timestamp>.<raw body>`, in constant time, within 5 minutes. In Node, `verifyWebhook()` does it.
2. Keep the `x-easy-cms-delivery` ids you've handled, after the work is done, in storage that survives a restart. Retries, a killed CMS and a slow answer all send the same id again.
3. Answer within 10 seconds. Answer `5xx` for "try again later", and `2xx` once the work is done.
4. The CMS saves each delivery in `webhook-deliveries` before the first attempt and retries it nine times over about 21 hours. Stopping or killing the CMS doesn't lose it.
5. Turn on `outbox: true` to write the webhook in the same transaction as the save. Without it, a process that dies right after the save loses that webhook. With it, after-hooks run after the response and may run twice.
6. Failed deliveries show on the dashboard and under Settings → Deliveries, with Retry. Rotate secrets on the receiver first, because a `401` is never retried.
