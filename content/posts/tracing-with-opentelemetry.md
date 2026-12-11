---
title: "Tracing Easy CMS with OpenTelemetry: one request down to the database, and a slow hook found from a trace"
slug: tracing-with-opentelemetry
language: en
category: Guide
publishedAt: 2026-12-22
coverText: "OpenTelemetry"
excerpt: "I turned on Easy CMS's OpenTelemetry support, caught the spans with a 40-line receiver of my own, and followed one request down to each database call. Then a slow hook that only showed up as a gap, what the spans leak, what tracing costs, and a collector that's down."
---
Logs tell you that a request took 430 ms. A trace tells you where those 430 ms went. Easy CMS can send traces and metrics through OpenTelemetry, so they go to whatever your team already uses.

I wanted to see what that looks like without installing Jaeger or signing up for anything. So I wrote a receiver of my own, about 40 lines of Node, and drew the waterfalls from the spans it got. Then I followed one request from the API handler through access checks and hooks down to each database call, found a slow hook from a gap in the trace, and checked what the spans carry, what tracing costs, and what happens when the collector is down.

I ran all of it on Easy CMS 1.61.4 on my laptop. After 1.63.0 came out, I made the same site on it, with the same OpenTelemetry packages, and reran the request trace, the errors, the outbox, the metrics, the route check and the dashboard. Three things changed: routes in spans are templates now, the outbox after a save is a trace of its own, and the dashboard says whether an SDK takes the data. Those sections show both runs. The rest of what I reran came out the same. I didn't rerun the cost and collector-down measurements (sections 12 and 13). You need Node 20 or newer and about half an hour.

## 1. A site and the OpenTelemetry packages

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npm install @opentelemetry/api @opentelemetry/sdk-node @opentelemetry/sdk-metrics \
  @opentelemetry/exporter-trace-otlp-http @opentelemetry/exporter-metrics-otlp-http
```

That installed `@opentelemetry/api` 1.10.0 and the SDK packages at 0.302.0. I pinned the same versions for the 1.63.0 run. Easy CMS itself only uses `@opentelemetry/api`. The SDK is yours: it decides where the data goes.

## 2. Turn it on

In `easy-cms.config.ts`:

```ts
export default defineConfig({
  // …
  telemetry: true,
  logs: { format: 'json' },
})
```

`telemetry: true` turns on traces and metrics; `{ traces: false }` or `{ metrics: false }` turns one off. Without `telemetry`, Easy CMS doesn't even import `@opentelemetry/api`. JSON logs aren't needed for tracing, but they put the trace id on every log line, which you'll want in step 9.

For `easy-cms serve` (and Nuxt), the SDK is loaded before the server with `--import`. The repo's `examples/otel/otel.mjs` has the file. I copied it. On 1.61.4 I had to change one thing:

```js
// otel.mjs
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http'
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http'
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics'
import { NodeSDK } from '@opentelemetry/sdk-node'

const sdk = new NodeSDK({
  serviceName: process.env.OTEL_SERVICE_NAME ?? 'easy-cms',
  traceExporter: new OTLPTraceExporter(),
  metricReaders: [
    new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter(),
      exportIntervalMillis: 15_000,
    }),
  ],
})
sdk.start()
process.on('SIGTERM', () => sdk.shutdown().finally(() => process.exit(0)))
```

The example says `metricReader:` (singular). The `@opentelemetry/sdk-node` that npm installs today only reads `metricReaders:`, a list, and ignores the other without a word. It then builds a metrics exporter from environment variables. My first run still got metrics, but as protobuf every 60 seconds instead of JSON every 15. With `metricReaders` it did what the file says. From 1.61.5 the example passes `metricReaders`, with a comment saying why. On 1.63.0 I copied it unchanged, and the metrics came as JSON every 15 seconds.

## 3. A receiver of your own

The SDK sends OTLP over HTTP to `OTEL_EXPORTER_OTLP_ENDPOINT` (default `http://localhost:4318`): `POST /v1/traces` and `POST /v1/metrics`. These exporters send JSON, so a receiver is a small HTTP server:

```js
// receiver.mjs: node receiver.mjs 4133 ./out
import { createServer } from 'node:http'
import { appendFileSync, mkdirSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const port = Number(process.argv[2] ?? 4133)
const out = process.argv[3] ?? './out'
mkdirSync(out, { recursive: true })

createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    let body = Buffer.concat(chunks)
    if (req.headers['content-encoding'] === 'gzip') body = gunzipSync(body)
    const type = req.headers['content-type']
    const kind = req.url.replace(/^\/v1\//, '') // traces or metrics
    if (!type?.includes('json')) {
      console.log(new Date().toISOString(), req.method, req.url, type, body.length, 'bytes (not JSON)')
      appendFileSync(`${out}/${kind}.raw`, body)
    } else {
      const data = JSON.parse(body.toString())
      appendFileSync(`${out}/${kind}.jsonl`, JSON.stringify(data) + '\n')
      // …and one console line per span: scope, name, duration
    }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end('{}')
  })
}).listen(port, '127.0.0.1', () => console.log(`OTLP receiver on http://127.0.0.1:${port}`))
```

That `not JSON` branch is how I noticed the `metricReader` problem on 1.61.4: the first metrics arrived as `application/x-protobuf`.

A second script, `tree.mjs`, reads `traces.jsonl`, groups the spans by `traceId`, nests them by `parentSpanId`, and prints each span's start (from the start of its trace), its duration and its name. All the trees below are its output. For a real site you'd run an OpenTelemetry Collector and Jaeger, Tempo, Honeycomb or similar (not run here); the guide has a Docker Compose file for Jaeger and Prometheus.

## 4. Something worth tracing

A trace of a fast request is a short line. So I gave `posts` two hooks of the kind sites really have:

```ts
hooks: {
  // No two posts with the same title.
  beforeChange: [
    async ({ data, cms, operation }) => {
      if (operation !== 'create') return data
      const same = await cms.count('posts', { where: { title: { equals: data.title } } })
      if (same > 0)
        throw new ValidationError('posts', [{ field: 'title', message: 'is already used by another post' }])
      return data
    },
  ],
  // Tell the search service about the post.
  afterChange: [
    async ({ doc }) => {
      await fetch(process.env.INDEXER_URL ?? 'http://127.0.0.1:4135/index', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: doc.id, title: doc.title }),
      })
    },
  ],
},
```

The "search service" on port 4135 is a few lines of Node that answer after 400 ms, standing in for a slow outside service. Then:

```bash
node receiver.mjs 4133 ./out &
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4133 OTEL_SERVICE_NAME=my-site \
  node --import ./otel.mjs node_modules/easy-cms/bin/easy-cms.js serve --port 4123
```

I signed in through the API and created a post:

```
$ curl … --data '{"title":"Opening hours","status":"published"}' http://127.0.0.1:4123/api/cms/posts
{"id":1,"title":"Opening hours","slug":"opening-hours",…}
201 0.433355s
```

433 ms to save one row in SQLite. Something is slow.

## 5. One request, followed down

Five seconds later (the SDK sends spans in batches) the receiver had the trace:

```
trace 0ca08c2f5d00f58f68fb68724121f4e9
  +   0.00 ms   430.60 ms  easy-cms POST /api/cms/:collection (server)
  +   0.00 ms     0.57 ms    db find sessions (client)
  +   1.00 ms     0.18 ms    db findById users (client)
  +   1.00 ms   427.32 ms    easy-cms create posts (internal)
  +   3.00 ms     0.17 ms      db count posts (client)
  +   3.00 ms     0.26 ms      easy-cms count posts (internal)
  +   3.00 ms     0.10 ms        db count posts (client)
  +   3.00 ms     0.54 ms      db create posts (client)
```

Three kinds of span:

- **The request.** `easy-cms POST /api/cms/:collection`, a server span, with `http.request.method`, `http.route` and `http.response.status_code`. With `easy-cms serve` nothing else traces the request, so this span is the root. Under Next.js it would sit inside the framework's own span (not run).
- **Local API calls.** `easy-cms create posts`, with `easy_cms.operation` and `easy_cms.collection`. The beforeChange hook's own `cms.count()` got one too: `easy-cms count posts`, inside `create`. Your code's Local API calls are traced like the CMS's.
- **Database calls.** `db <call> <collection>`, client spans with `db.system.name: "sqlite"`, `db.operation.name` and `db.collection.name`. The first `db count posts` under `create` is Easy CMS checking that the slug `opening-hours` is free.

The session check is there too: `db find sessions` and `db findById users`, right under the request, before the Local API is called.

What isn't there is just as useful to know. **Access checks, hooks and validation have no spans of their own.** Easy CMS wraps three things: the request, each Local API call, and each database call. Everything else shows up as time inside its parent that no child explains.

On 1.63.0 the same POST made the same tree: request 411.25 ms, `create` 410.13 ms, `db create posts` 0.52 ms.

Here that's easy to see. `easy-cms create posts` took 427 ms, and its children add up to about 1 ms. They had all finished 4 ms in. Drawn to scale:

![A waterfall of one POST /api/cms/posts from my run, drawn to scale from 0 to 430 ms. easy-cms POST /api/cms/:collection, 430.6 ms. Under it db find sessions 0.57 ms and db findById users 0.18 ms, then easy-cms create posts, 427.3 ms. Inside create, db count posts 0.17 ms, easy-cms count posts 0.26 ms with its own db count posts 0.10 ms, and db create posts 0.54 ms, all within the first 4 ms. A dashed red box covers the rest of create: no span, about 424 ms, the afterChange hook. Three notes below: the session check is two database spans under the request; inside create come the slug check, the hook's cms.count() and the insert; access rules, hooks, validation and a hook's fetch() have no span.](/images/blog/tracing-with-opentelemetry/diagram-1.png)

The order of work in `create` is: access, beforeValidate, slug check, beforeChange, insert, afterChange. Everything before the insert is accounted for. So the 424 ms comes after `db create posts`, and the only thing there is the afterChange hook.

There are no SQL statements in the trace, either. Easy CMS doesn't trace each statement, and its database layer, Drizzle 0.45, has span code with the query text and parameters that is never switched on. None arrived.

## 6. Give the slow part a name

A gap tells you where to look. A span tells everyone else. Your own code can make spans with the same `@opentelemetry/api`, and they nest under whatever span is active, which in a hook is Easy CMS's:

```ts
import { trace } from '@opentelemetry/api'
const tracer = trace.getTracer('my-site')

afterChange: [
  ({ doc }) =>
    tracer.startActiveSpan('index post', async (span) => {
      try {
        await fetch(/* … as before … */)
      } finally {
        span.end()
      }
    }),
],
```

The next post:

```
trace 6ce577efccff03ecb705322e70b85016
  +   0.00 ms   411.26 ms  easy-cms POST /api/cms/:collection (server)
  +   0.00 ms     0.41 ms    db find sessions (client)
  +   0.00 ms     0.12 ms    db findById users (client)
  +   1.00 ms   410.02 ms    easy-cms create posts (internal)
  +   2.00 ms     0.09 ms      db count posts (client)
  +   2.00 ms     0.25 ms      easy-cms count posts (internal)
  +   2.00 ms     0.10 ms        db count posts (client)
  +   3.00 ms     0.52 ms      db create posts (client)
  +   3.00 ms   407.09 ms      index post (internal)
```

`index post`, 407 ms. The gap has a name now. (Start times come in whole milliseconds from this SDK; durations are finer.)

## 7. Get it out of the request

The guide says it plainly: hooks run in the request, and a slow `afterChange` delays the response. The fix it offers is the outbox. Saving writes an outbox entry in the same transaction, and a worker runs the after hooks right after the response, with retries.

```ts
export default defineConfig({
  outbox: true,
  // …
})
```

In development the table is created for you; in production it needs a migration (`easy-cms migrate:create`).

### On 1.61.4: the outbox inside the request's trace

The same POST now:

```
$ curl … --data '{"title":"Delivery areas","status":"published"}' …/api/cms/posts
201 0.009207s
```

```
trace e9b50d04368e8d501edb678359aaaee3
  +   0.00 ms     5.43 ms  easy-cms POST /api/cms/:collection (server)
  +   0.00 ms     0.47 ms    db find sessions (client)
  +   1.00 ms     0.12 ms    db findById users (client)
  +   1.00 ms     3.45 ms    easy-cms create posts (internal)
  +   3.00 ms     0.11 ms      db count posts (client)
  +   3.00 ms     0.27 ms      easy-cms count posts (internal)
  +   3.00 ms     0.10 ms        db count posts (client)
  +   3.00 ms     0.73 ms      db create posts (client)
  +   4.00 ms     0.54 ms      db find outbox (client)
  +   5.00 ms     1.14 ms      db update outbox (client)
  +   6.00 ms   417.75 ms      easy-cms outbox create posts (internal)
  +   6.00 ms   414.39 ms        index post (internal)
  + 421.00 ms     2.57 ms        db update outbox (client)
  + 424.00 ms     0.86 ms      db delete outbox (client)
```

The request answered in 5.4 ms. The hook still took 414 ms, but nobody waited for it.

One surprise in the shape. The guide put outbox spans inside `easy-cms jobs.run`, and retries do run there. But the first run, right after the save, started while `easy-cms create posts` was still the active span. So `easy-cms outbox create posts` was a child of a span that ended 420 ms before it did, in the request's trace. Most trace viewers draw that fine, but the trace looked like a 425 ms request at first glance.

### On 1.63.0: a trace of its own

From 1.61.5 the outbox run after a save starts a new trace, `easy-cms outbox.run`, with a link to the save's span. On a fresh 1.63.0 site (`npm create easy-cms@latest`, which installed 1.63.0), with the same config:

```
$ curl … --data '{"title":"Delivery areas","status":"published"}' …/api/cms/posts
201 0.012145s
```

```
trace 03801109fb6a3f12200c2bb10b3911a0
  +   0.00 ms     7.55 ms  easy-cms POST /api/cms/:collection (server)
  +   0.00 ms     0.54 ms    db find sessions (client)
  +   1.00 ms     0.22 ms    db findById users (client)
  +   2.00 ms     5.18 ms    easy-cms create posts (internal)
  +   3.00 ms     0.50 ms      db count posts (client)
  +   4.00 ms     0.56 ms      easy-cms count posts (internal)
  +   4.00 ms     0.35 ms        db count posts (client)
  +   5.00 ms     1.26 ms      db create posts (client)
trace 86ee62eb1b0ecda01ed6b70621d0f048
  +   0.00 ms   418.30 ms  easy-cms outbox.run (internal) links=03801109…/d88bd3f53341fe39
  +   0.00 ms     0.66 ms    db find outbox (client)
  +   1.00 ms     1.06 ms    db update outbox (client)
  +   2.00 ms   415.04 ms    easy-cms outbox create posts (internal)
  +   2.00 ms   412.25 ms      index post (internal)
  + 414.00 ms     2.12 ms      db update outbox (client)
  + 417.00 ms     1.17 ms    db delete outbox (client)
```

The request's trace ends with the request. The outbox run has no parent, and its link points at `d88bd3f53341fe39`, the `easy-cms create posts` span of the save, so a trace viewer can still take you from one to the other. (I taught `tree.mjs` to print links for this.) The guide's "Background work" says the same now. (The curl time, 12 ms, was for the first save after a restart.)

Here are the three versions side by side, the third from 1.63.0:

![Three waterfalls of the same save on the same 0 to 430 ms scale; 1 and 2 from 1.61.4, 3 from 1.63.0. 1, the hook in the request with no span: the request takes 430.6 ms, create 427.3 ms, db create posts 0.54 ms, and a dashed box marks about 424 ms with no span. 2, the hook wrapped in my own span: request 411.3 ms, create 410.0 ms, db create posts 0.52 ms, and an orange index post span of 407.1 ms. 3, with outbox: true on 1.63.0, two traces: the request's, 7.55 ms, with create 5.18 ms and db create posts 1.26 ms; and a second trace linked to easy-cms create posts: easy-cms outbox.run 418.3 ms, easy-cms outbox create posts 415.0 ms, index post 412.3 ms, and db delete outbox at the far right. A note says that from 1.61.5 the outbox run is a trace of its own, and that on 1.61.4 it hung off easy-cms create posts in the request's trace, ending 420 ms after its parent.](/images/blog/tracing-with-opentelemetry/diagram-2.png)

## 8. Errors

A second post with the same title fails in the beforeChange hook. With a plain `throw new Error(…)` the API answered 500, and the span said `"error.type":"Error"`. With `ValidationError` from `@easy-cms/core` it answered 400:

```
easy-cms create posts (internal) ERROR
  {"easy_cms.operation":"create","easy_cms.collection":"posts","error.type":"VALIDATION_ERROR"}
```

`error.type` is the error's code, or its class name, never its message. The `create` span is marked as an error either way, but the request span only for a 5xx: after the 400, `easy-cms POST /api/cms/:collection` had status 400 and no error status. An error rate built on server spans counts your bugs, not your visitors' typos. On 1.63.0 the 400 gave the same spans.

## 9. Logs that point at traces

With `logs: { format: 'json' }` and telemetry on, each line logged inside a span carries its ids. The line for the slow POST:

```json
{"time":"2026-12-08T11:17:24.827Z","level":"info","name":"easy-cms","message":"POST /api/cms/posts 201","requestId":"a2f204fa-7340-4ece-bbd2-2c329696478a","traceId":"0ca08c2f5d00f58f68fb68724121f4e9","spanId":"8d6fcb07965d5599","method":"POST","path":"/api/cms/posts","status":201,"durationMs":430,"userId":1}
```

The `traceId` is the trace from step 5. That's the usual way in: an alert or a slow line in the logs, then its trace. Errors logged by a failing request (the 500 above) carry the same ids, next to the stack.

## 10. Metrics

Every 15 seconds the receiver got the metrics. From Easy CMS, scope `easy-cms` 1.63.0 (on 1.61.4 it said 1.61.4):

- `http.server.request.duration`, a histogram in seconds, by method, route and status.
- `db.client.operation.duration`, by `db.system.name`, `db.operation.name`, `db.collection.name`.
- `easy_cms.scheduled.late`, a gauge: 0.

Two more arrived only once there was something to count. I added a job that runs every minute and turned the outbox on, and after the next jobs run:

```
easy_cms.jobs.runs      {"job":"posts:count","result":"ok"} 1
easy_cms.jobs.duration  {"job":"posts:count"}  count 1
easy_cms.queue.size     {"queue":"outbox","state":"pending"} 0
easy_cms.queue.size     {"queue":"outbox","state":"failed"} 0
```

Queue sizes are counted during jobs runs, not when the metric is read, so a dashboard that refreshes often adds no queries. The jobs runs themselves are traced: `easy-cms jobs.run` every minute (13 to 26 ms on 1.61.4, 24 ms on 1.63.0), with `easy-cms job posts:count` and its `easy-cms count posts` inside. One thing surprised me: every run is a few database calls (backups, rate limits, bulk actions, "jobs ran at"), so even an idle site sends a trace a minute. On 1.63.0 I also saw two traces at each start, `db find admin-settings` and `db findGlobal easy-cms:password-policy`, each a database span with no parent. From 1.62.0 the guide explains both under "Traces without a request", with a sampler that keeps 1 jobs run in 20 and drops the start-up reads.

## 11. What the spans carry, and what leaks

I searched everything the receiver got, traces and metrics, for the post titles, slugs, the admin's email, the admin's password and SQL keywords. None of them appeared, on 1.61.4 or on 1.63.0. A `where` on the title (`?where[title][equals]=Opening hours`) became `GET /api/cms/:collection`, and query strings are never in a route.

Then I tried custom endpoints.

### On 1.61.4: parameters in the route

Here the guide's "route as a template" stopped being true:

| Request | `http.route` in the span and the metric |
|---|---|
| `/api/cms/posts/1/versions` | `/api/cms/:collection/:id/versions` |
| `/api/cms/members/somchai` (endpoint `/members/:name`) | `/api/cms/:collection/somchai` |
| `/api/cms/members/somchai@example.test` | `/api/cms/:collection/:id` |
| `/u/somchai@example.test` (root endpoint `/u/:name`) | `/u/somchai@example.test` |
| `/api/cms/posts/opening-hours` (a 404) | `/api/cms/:collection/opening-hours` |

Easy CMS didn't use your endpoint's `path` pattern. It guessed the route from the URL: a segment that looked like a plain lowercase word was kept, anything else became `:id`. And endpoints with `root: true` were kept exactly as requested. So a parameter like a username or an email ended up in span names and in a metric attribute, where it lives as long as your metrics do. And since anyone can request any URL, the number of different routes was up to them. "somchai" appeared 16 times in my traces and 20 in my metrics. On 1.61.4, keep personal values out of custom endpoint paths (put them in the body), or drop `http.route` in your collector for those endpoints.

### On 1.63.0: templates only

From 1.61.5 the route is your endpoint's `path`, or a built-in route's template, or `other`. The same requests on 1.63.0, plus one to a path no route has:

| Request | `http.route` in the span and the metric |
|---|---|
| `/api/cms/posts/1/versions` | `/api/cms/:collection/:id/versions` |
| `/api/cms/members/somchai` (endpoint `/members/:name`) | `/api/cms/members/:name` |
| `/api/cms/members/somchai@example.test` | `/api/cms/members/:name` |
| `/u/somchai@example.test` (root endpoint `/u/:name`) | `/u/:name` |
| `/api/cms/posts/opening-hours` (a 404) | `/api/cms/:collection/:id` |
| `/api/cms/nothing/here/at/all` (a 404) | `other` |

"somchai" appeared 0 times in traces and metrics. A 404 on a route that exists keeps that route's template; a URL no route has is `other`, so made-up URLs no longer make new metric series.

On both versions, the SDK adds its own data too. Every export carried a resource with `service.name`, the host name, the OS user name, the process's command line and path. That comes from the OpenTelemetry SDK's default detectors, not from Easy CMS, but it goes wherever the spans go. If that matters, pass your own `resourceDetectors` (or `autoDetectResources: false`) to `NodeSDK` in `otel.mjs`.

## 12. What it costs

A rough measure, on my laptop, with other things running on it. A script made 3,000 GETs one at a time, then 3,000 with 10 at a time, after 300 to warm up: the posts list, one post and the `site` global. The rate limit was off so the script wasn't throttled. Spans went to a receiver that threw them away. Three rounds each, alternating:

| | p50, one at a time | req/s, one at a time | req/s, 10 at a time |
|---|---|---|---|
| no SDK, `telemetry` off | 0.34–0.46 ms | 1,687–2,369 | 3,182–4,541 |
| SDK, traces and metrics on | 0.45–0.48 ms | 1,466–1,716 | 2,568–3,366 |

About a tenth of a millisecond per request, on requests that take less than half a millisecond. On a real page, with real queries, that's noise. On a tiny API under heavy load it's 15 to 25 percent of throughput. Most of it seems to be exporting, not making spans: with the collector down (next section) the numbers were as fast as with tracing off.

## 13. When the collector is down

I pointed the SDK at a port where nothing listened and ran the same script: p50 0.36 and 0.38 ms, 3,858 and 3,081 requests a second. The site didn't slow down.

It also didn't say anything. There wasn't a line in the log. The spans were just dropped. The SDK only reports export errors when you ask for them, with `OTEL_LOG_LEVEL=warn`:

```
{"stack":"Error: connect ECONNREFUSED 127.0.0.1:4136\n …","code":"ECONNREFUSED",…}
{"stack":"Error: PeriodicExportingMetricReader: metrics export failed (error Error: connect ECONNREFUSED 127.0.0.1:4136)\n …"}
```

These aren't in Easy CMS's JSON format, but they're on stderr where your log shipper can see them. Set it.

A collector that accepts the connection and never answers is the worse case. I tried that too. Requests stayed fast (p50 0.32 to 0.39 ms). The process grew from 166 MB to 241 MB while the export queue was full, then went back to 120 MB. The SDK keeps at most 2,048 spans waiting and drops the rest:

```
Dropped 35242 spans because maxQueueSize reached
```

So a broken collector costs you traces, not your site.

## 14. In the admin

The admin doesn't show traces. It shows one line, on the dashboard's **System** card.

### On 1.61.4: "OpenTelemetry" either way

The card said **Telemetry · OpenTelemetry** whenever `telemetry` was on in the config, and nothing more. It showed the same with no SDK loaded, when every span went nowhere.

### On 1.63.0: it says whether anything is sent

From 1.62.0 the card checks whether an OpenTelemetry SDK takes the traces and metrics. With the SDK loaded as in this article:

![The admin dashboard of my site on 1.63.0, in English. A Needs attention box says email is not set up. Posts 4, Media 0, Recently edited lists Price list, Refund policy, Delivery areas and Opening hours, all Published. On the right, the System card: Version 1.63.0 (Easy CMS), Database SQLite, Files This server's disk, Email Not set up, Telemetry OpenTelemetry.](/images/blog/tracing-with-opentelemetry/dashboard.png)

Then I started the same site without `--import ./otel.mjs`. The line turned into a warning: **On, but no OpenTelemetry SDK is registered: nothing is sent**. The guide's "Is anything sent?" lists a third state, for an SDK that takes traces but not metrics or the other way round (not run). It also says metrics are only seen if the SDK starts before Easy CMS, which `--import` does. Your trace viewer is still the place to check that data arrives: the card knows an SDK is there, not that the collector got anything.

## Next.js (not run)

From the guide: Next.js loads `instrumentation.ts` before the app. With `@vercel/otel`, `registerOTel({ serviceName: 'my-site' })` in `register()` is the whole setup. Next.js already makes a span for each request, so Easy CMS's request span becomes an internal span inside it, and everything below it looks the same as here. Keep one copy of `@opentelemetry/api` in the app (`npm ls @opentelemetry/api`): two copies of different minor versions may not see each other's SDK.

## What this doesn't cover

- **Spans for hooks and access rules.** There aren't any. Find them as gaps, and wrap the slow ones in spans of your own, as in step 6.
- **SQL.** Easy CMS traces each database call, not each statement. If you need the statements, the instrumentation for `pg` or libSQL can add them. Check what it records first, because statements with parameters are where personal data lives.
- **Outgoing HTTP.** The hook's `fetch()` had no span until I made one. `@opentelemetry/auto-instrumentations-node` adds spans for outgoing calls (not run). Check what it records before you turn it on: URLs can hold more than you'd like.
- **Sampling.** I kept every trace. On a busy site you'd sample, in the SDK (`OTEL_TRACES_SAMPLER`) or in the collector.
- **A real backend.** Jaeger, Tempo, Honeycomb and the others are the same data, drawn better. The guide's Docker Compose example has Jaeger and Prometheus.

## The whole thing

1. `npm install @opentelemetry/api` and the SDK packages; `telemetry: true` and `logs: { format: 'json' }` in the config.
2. Copy `examples/otel/otel.mjs` (on 1.61.4, change `metricReader:` to `metricReaders: [ … ]`; from 1.61.5 the example has it), and start with `node --import ./otel.mjs … serve`.
3. Each request gets a server span, each Local API call (yours too) an internal span, each database call a client span. Access checks and hooks don't: their time is the gap in their parent.
4. Find the gap, name it with `tracer.startActiveSpan()`, then move slow after hooks out of the request with `outbox: true`. Here that took a save from 430 ms to 5 ms. From 1.61.5 the outbox run is a trace of its own, linked to the save.
5. From a JSON log line, the `traceId` takes you to its trace.
6. Spans carry no titles, emails or SQL. From 1.61.5 `http.route` is always a template (on 1.61.4, custom endpoint paths put parameters in it). The SDK adds host and user names to the resource.
7. Tracing cost about 0.1 ms a request here. A collector that's down or stuck costs traces, not requests, and says so only with `OTEL_LOG_LEVEL=warn`. From 1.62.0 the dashboard at least says when no SDK is loaded.
