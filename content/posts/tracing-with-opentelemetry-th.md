---
title: "ติดตาม request ใน Easy CMS ด้วย OpenTelemetry: จาก handler ลงไปถึงฐานข้อมูล และหา hook ที่ช้าจาก trace"
slug: tracing-with-opentelemetry-th
language: th
category: Guide
publishedAt: 2026-12-22
coverText: "OpenTelemetry"
excerpt: "ผมเปิด OpenTelemetry ของ Easy CMS รับ span ด้วย receiver ที่เขียนเองราว 40 บรรทัด แล้วตาม request หนึ่งลงไปถึงการเรียกฐานข้อมูลทุกครั้ง ตามด้วย hook ที่ช้าซึ่งเห็นเป็นแค่ช่องว่าง สิ่งที่ span พกไปและสิ่งที่หลุดออกไป ต้นทุนของการ trace และเมื่อ collector ล่ม"
---
log บอกว่า request หนึ่งใช้ 430 ms ส่วน trace บอกว่า 430 ms นั้นหายไปที่ไหน Easy CMS ส่ง trace และ metric ผ่าน OpenTelemetry ได้ ข้อมูลจึงไปที่เครื่องมือไหนก็ได้ที่ทีมใช้อยู่แล้ว

ผมอยากเห็นว่าหน้าตามันเป็นอย่างไรโดยไม่ต้องติดตั้ง Jaeger หรือสมัครบริการอะไร เลยเขียน receiver เองด้วย Node ราว 40 บรรทัด แล้ววาด waterfall จาก span ที่มันได้รับ จากนั้นตาม request หนึ่งตั้งแต่ API handler ผ่านการตรวจสิทธิ์และ hook ลงไปถึงการเรียกฐานข้อมูลแต่ละครั้ง หา hook ที่ช้าจากช่องว่างใน trace และตรวจว่า span พกอะไรไปบ้าง การ trace มีต้นทุนเท่าไร และถ้า collector ล่มจะเกิดอะไรขึ้น

ผมรันทั้งหมดบน Easy CMS 1.61.4 บนเครื่องตัวเอง หลัง 1.63.0 ออก ผมสร้างเว็บแบบเดียวกันบนรุ่นนั้นด้วยแพ็กเกจ OpenTelemetry ชุดเดิม แล้วรันซ้ำส่วน trace ของ request, error, outbox, metric, การตรวจ route และแดชบอร์ด มีสามอย่างที่เปลี่ยน คือ route ใน span เป็น template แล้ว, outbox หลังบันทึกเป็น trace ของตัวเอง และแดชบอร์ดบอกว่ามี SDK รับข้อมูลอยู่หรือไม่ ข้อเหล่านั้นแสดงผลทั้งสองรุ่น ส่วนอื่นที่รันซ้ำได้ผลเหมือนเดิม ผมไม่ได้วัดต้นทุนและกรณี collector ล่มซ้ำ (ข้อ 12 และ 13) ต้องมี Node 20 ขึ้นไป และเวลาราวครึ่งชั่วโมง

## 1. เว็บกับแพ็กเกจของ OpenTelemetry

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npm install @opentelemetry/api @opentelemetry/sdk-node @opentelemetry/sdk-metrics \
  @opentelemetry/exporter-trace-otlp-http @opentelemetry/exporter-metrics-otlp-http
```

ได้ `@opentelemetry/api` 1.10.0 และแพ็กเกจ SDK รุ่น 0.302.0 ตอนรันบน 1.63.0 ผมล็อกรุ่นเดิมไว้ ตัว Easy CMS ใช้แค่ `@opentelemetry/api` ส่วน SDK เป็นของคุณ มันเป็นคนตัดสินว่าข้อมูลไปที่ไหน

## 2. เปิดใช้

ใน `easy-cms.config.ts`:

```ts
export default defineConfig({
  // …
  telemetry: true,
  logs: { format: 'json' },
})
```

`telemetry: true` เปิดทั้ง trace และ metric ส่วน `{ traces: false }` หรือ `{ metrics: false }` ปิดอย่างใดอย่างหนึ่ง ถ้าไม่มี `telemetry` Easy CMS จะไม่ import `@opentelemetry/api` เลย log แบบ JSON ไม่จำเป็นสำหรับ trace แต่มันใส่ trace id ไว้ในทุกบรรทัดของ log ซึ่งจะได้ใช้ในข้อ 9

สำหรับ `easy-cms serve` (และ Nuxt) ต้องโหลด SDK ก่อน server ด้วย `--import` ไฟล์ตัวอย่างอยู่ที่ `examples/otel/otel.mjs` ใน repo ผมคัดลอกมา บน 1.61.4 ต้องแก้จุดเดียว:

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

ไฟล์ตัวอย่างเขียนว่า `metricReader:` (เอกพจน์) แต่ `@opentelemetry/sdk-node` ที่ npm ติดตั้งให้วันนี้อ่านแค่ `metricReaders:` ซึ่งเป็น list และเมินตัวเดิมไปเงียบๆ แล้วไปสร้าง exporter ของ metric จาก environment variable แทน รอบแรกผมยังได้ metric อยู่ แต่มาเป็น protobuf ทุก 60 วินาที ไม่ใช่ JSON ทุก 15 วินาที พอเปลี่ยนเป็น `metricReaders` ก็ทำงานตามที่ไฟล์เขียนไว้ ตั้งแต่ 1.61.5 ไฟล์ตัวอย่างใช้ `metricReaders` แล้ว พร้อมคอมเมนต์บอกเหตุผล บน 1.63.0 ผมคัดลอกมาโดยไม่แก้อะไร metric ก็มาเป็น JSON ทุก 15 วินาที

## 3. receiver ของตัวเอง

SDK ส่ง OTLP ผ่าน HTTP ไปที่ `OTEL_EXPORTER_OTLP_ENDPOINT` (ค่าเริ่มต้น `http://localhost:4318`) คือ `POST /v1/traces` และ `POST /v1/metrics` exporter สองตัวนี้ส่งเป็น JSON receiver จึงเป็นแค่ HTTP server เล็กๆ:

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

ทาง `not JSON` นี่แหละที่ทำให้ผมเห็นปัญหา `metricReader` บน 1.61.4 เพราะ metric ชุดแรกมาเป็น `application/x-protobuf`

อีกสคริปต์คือ `tree.mjs` อ่าน `traces.jsonl` จัดกลุ่ม span ตาม `traceId` ซ้อนกันตาม `parentSpanId` แล้วพิมพ์เวลาเริ่ม (นับจากต้น trace) ระยะเวลา และชื่อของแต่ละ span ต้นไม้ทุกอันข้างล่างมาจากมัน สำหรับเว็บจริงคุณจะใช้ OpenTelemetry Collector กับ Jaeger, Tempo, Honeycomb หรือตัวอื่น (ไม่ได้รันในบทความนี้) คู่มือมีไฟล์ Docker Compose สำหรับ Jaeger และ Prometheus ให้

## 4. ของที่ควรค่าแก่การ trace

trace ของ request ที่เร็วเป็นแค่เส้นสั้นๆ ผมเลยให้ `posts` มี hook สองตัว แบบที่เว็บจริงมีกัน:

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

"บริการค้นหา" ที่พอร์ต 4135 คือ Node ไม่กี่บรรทัดที่ตอบกลับหลัง 400 ms แทนบริการภายนอกที่ช้า จากนั้น:

```bash
node receiver.mjs 4133 ./out &
OTEL_EXPORTER_OTLP_ENDPOINT=http://127.0.0.1:4133 OTEL_SERVICE_NAME=my-site \
  node --import ./otel.mjs node_modules/easy-cms/bin/easy-cms.js serve --port 4123
```

ผม sign in ผ่าน API แล้วสร้างโพสต์:

```
$ curl … --data '{"title":"Opening hours","status":"published"}' http://127.0.0.1:4123/api/cms/posts
{"id":1,"title":"Opening hours","slug":"opening-hours",…}
201 0.433355s
```

433 ms เพื่อบันทึกแถวเดียวใน SQLite มีอะไรสักอย่างช้า

## 5. ตาม request เดียวลงไป

ห้าวินาทีต่อมา (SDK ส่ง span เป็นชุด) receiver ได้ trace นี้:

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

span มีสามแบบ:

- **request** คือ `easy-cms POST /api/cms/:collection` เป็น server span มี `http.request.method`, `http.route` และ `http.response.status_code` กับ `easy-cms serve` ไม่มีอะไรอื่น trace request อยู่ span นี้จึงเป็นราก ถ้าใช้ Next.js มันจะอยู่ใน span ของ framework (ไม่ได้รัน)
- **การเรียก Local API** คือ `easy-cms create posts` มี `easy_cms.operation` และ `easy_cms.collection` `cms.count()` ของ hook beforeChange ก็ได้ span ด้วย คือ `easy-cms count posts` ที่อยู่ใน `create` การเรียก Local API จากโค้ดของคุณถูก trace เหมือนของ CMS เอง
- **การเรียกฐานข้อมูล** คือ `db <call> <collection>` เป็น client span มี `db.system.name: "sqlite"`, `db.operation.name` และ `db.collection.name` ตัว `db count posts` ตัวแรกใต้ `create` คือ Easy CMS ตรวจว่า slug `opening-hours` ยังว่างอยู่

การตรวจ session ก็อยู่ในนี้ด้วย คือ `db find sessions` และ `db findById users` ใต้ request ก่อนเรียก Local API

สิ่งที่ไม่อยู่ในนี้ก็สำคัญพอกัน **การตรวจสิทธิ์ hook และการตรวจข้อมูลไม่มี span ของตัวเอง** Easy CMS ห่อแค่สามอย่าง คือ request, การเรียก Local API แต่ละครั้ง และการเรียกฐานข้อมูลแต่ละครั้ง ที่เหลือจะเห็นเป็นเวลาใน span แม่ที่ไม่มี span ลูกตัวไหนอธิบายได้

บน 1.63.0 POST เดียวกันได้ต้นไม้หน้าตาเดียวกัน: request 411.25 ms, `create` 410.13 ms, `db create posts` 0.52 ms

ในตัวอย่างนี้เห็นง่าย `easy-cms create posts` ใช้ 427 ms แต่ลูกทั้งหมดรวมกันราว 1 ms และจบหมดภายใน 4 ms แรก วาดตามสเกลจริง:

![waterfall ของ POST /api/cms/posts หนึ่งครั้งจากการรันของผม วาดตามสเกลจาก 0 ถึง 430 ms: easy-cms POST /api/cms/:collection 430.6 ms ใต้มันคือ db find sessions 0.57 ms และ db findById users 0.18 ms แล้ว easy-cms create posts 427.3 ms ข้างในมี db count posts 0.17 ms, easy-cms count posts 0.26 ms กับ db count posts ของมันเอง 0.10 ms และ db create posts 0.54 ms ทั้งหมดอยู่ใน 4 ms แรก กรอบเส้นประสีแดงครอบส่วนที่เหลือของ create: ไม่มี span ราว 424 ms คือ hook afterChange ด้านล่างมีกล่องสามกล่อง: การตรวจ session เป็น span ฐานข้อมูลสองตัวใต้ request, ใน create มีการตรวจ slug, cms.count() ของ hook และการ insert, ส่วนกฎสิทธิ์ hook การตรวจข้อมูล และ fetch() ของ hook ไม่มี span](/images/blog/tracing-with-opentelemetry/diagram-1.th.png)

ลำดับงานใน `create` คือ ตรวจสิทธิ์, beforeValidate, ตรวจ slug, beforeChange, insert, afterChange ทุกอย่างก่อน insert มีที่มาครบ 424 ms จึงอยู่หลัง `db create posts` และสิ่งเดียวที่อยู่ตรงนั้นคือ hook afterChange

ใน trace ไม่มีคำสั่ง SQL ด้วย Easy CMS ไม่ trace ทีละคำสั่ง ส่วน Drizzle 0.45 ซึ่งเป็นชั้นฐานข้อมูลของมัน มีโค้ดสร้าง span ที่ใส่ข้อความ query และ parameter อยู่ แต่ไม่เคยถูกเปิดใช้ ผมไม่ได้รับ span แบบนั้นเลย

## 6. ตั้งชื่อให้ส่วนที่ช้า

ช่องว่างบอกว่าต้องดูตรงไหน span บอกทุกคนที่มาดูทีหลัง โค้ดของคุณสร้าง span เองได้ด้วย `@opentelemetry/api` ตัวเดียวกัน และมันจะซ้อนอยู่ใต้ span ที่ active อยู่ ซึ่งใน hook ก็คือ span ของ Easy CMS:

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

โพสต์ถัดไป:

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

`index post` 407 ms ช่องว่างมีชื่อแล้ว (SDK ตัวนี้ส่งเวลาเริ่มมาเป็นมิลลิวินาทีเต็ม ส่วนระยะเวลาละเอียดกว่านั้น)

## 7. ย้ายมันออกจาก request

คู่มือเขียนไว้ชัด: hook รันใน request และ `afterChange` ที่ช้าทำให้การตอบกลับช้าตาม ทางแก้ที่คู่มือเสนอคือ outbox การบันทึกจะเขียนรายการ outbox ใน transaction เดียวกัน แล้ว worker จะรัน after hook ทันทีหลังตอบกลับ พร้อมลองใหม่เมื่อพลาด

```ts
export default defineConfig({
  outbox: true,
  // …
})
```

ตอน development ตารางถูกสร้างให้เอง บน production ต้องมี migration (`easy-cms migrate:create`)

### บน 1.61.4: outbox อยู่ใน trace ของ request

POST เดิมตอนนี้:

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

request ตอบใน 5.4 ms hook ยังใช้ 414 ms เหมือนเดิม แต่ไม่มีใครต้องรอมัน

มีเรื่องที่ไม่คาดคิดอยู่หนึ่งเรื่องในรูปร่างของ trace ตอนนั้นคู่มือบอกว่า span ของ outbox อยู่ใน `easy-cms jobs.run` ซึ่งจริงสำหรับรอบที่ลองใหม่ แต่รอบแรกที่รันทันทีหลังบันทึก เริ่มตอนที่ `easy-cms create posts` ยังเป็น span ที่ active อยู่ `easy-cms outbox create posts` จึงเป็นลูกของ span ที่จบไปก่อนมัน 420 ms และอยู่ใน trace ของ request เครื่องมือดู trace ส่วนใหญ่วาดแบบนี้ได้ แต่แวบแรก trace ดูเหมือน request ที่ใช้ 425 ms

### บน 1.63.0: trace ของตัวเอง

ตั้งแต่ 1.61.5 รอบ outbox หลังบันทึกเริ่ม trace ใหม่ชื่อ `easy-cms outbox.run` ที่มี link ไปหา span ของการบันทึก บนเว็บใหม่ที่เป็น 1.63.0 (`npm create easy-cms@latest` ติดตั้ง 1.63.0 ให้) และ config เดิม:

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

trace ของ request จบพร้อม request ส่วนรอบ outbox ไม่มี span แม่ และ link ของมันชี้ไปที่ `d88bd3f53341fe39` ซึ่งคือ span `easy-cms create posts` ของการบันทึก เครื่องมือดู trace จึงยังพาไปมาระหว่างสอง trace ได้ (ผมเพิ่มการพิมพ์ link ใน `tree.mjs` สำหรับตรงนี้) หัวข้อ "Background work" ในคู่มือก็เขียนแบบนี้แล้ว (เวลา 12 ms ของ curl เป็นการบันทึกครั้งแรกหลัง restart)

สามแบบเทียบกัน ชุดที่สามมาจาก 1.63.0:

![waterfall สามชุดของการบันทึกเดียวกันบนสเกล 0 ถึง 430 ms เท่ากัน ชุดที่ 1 hook อยู่ใน request ไม่มี span: request ใช้ 430.6 ms, create 427.3 ms, db create posts 0.54 ms และกรอบเส้นประบอกว่าไม่มี span ราว 424 ms ชุดที่ 2 ห่อ hook ด้วย span ของผมเอง: request 411.3 ms, create 410.0 ms, db create posts 0.52 ms และ span สีส้ม index post 407.1 ms ชุดที่ 3 outbox: true บน 1.63.0 มีสอง trace: trace ของ request 7.55 ms มี create 5.18 ms และ db create posts 1.26 ms กับ trace ที่สองซึ่งมี link ไปหา easy-cms create posts: easy-cms outbox.run 418.3 ms, easy-cms outbox create posts 415.0 ms, index post 412.3 ms และ db delete outbox ที่ขวาสุด หมายเหตุบอกว่าตั้งแต่ 1.61.5 รอบ outbox เป็น trace ของตัวเอง และบน 1.61.4 มันห้อยอยู่ใต้ easy-cms create posts ใน trace ของ request และจบหลัง span แม่ 420 ms (ชุดที่ 1 และ 2 มาจาก 1.61.4)](/images/blog/tracing-with-opentelemetry/diagram-2.th.png)

## 8. error

โพสต์ที่สองชื่อซ้ำจะพังใน hook beforeChange ถ้า `throw new Error(…)` ธรรมดา API ตอบ 500 และ span บอก `"error.type":"Error"` ถ้าใช้ `ValidationError` จาก `@easy-cms/core` จะตอบ 400:

```
easy-cms create posts (internal) ERROR
  {"easy_cms.operation":"create","easy_cms.collection":"posts","error.type":"VALIDATION_ERROR"}
```

`error.type` คือ code ของ error หรือชื่อ class ไม่เคยเป็นข้อความของมัน span `create` ถูกตั้งเป็น error ทั้งสองกรณี แต่ request span จะเป็น error เฉพาะ 5xx หลังได้ 400 `easy-cms POST /api/cms/:collection` มี status 400 และไม่มีสถานะ error อัตรา error ที่นับจาก server span จึงนับบั๊กของคุณ ไม่ใช่ข้อมูลที่ผู้ใช้กรอกผิด บน 1.63.0 การตอบ 400 ได้ span แบบเดียวกัน

## 9. log ที่ชี้ไปหา trace

เมื่อใช้ `logs: { format: 'json' }` และเปิด telemetry ทุกบรรทัดที่ log ภายใน span จะมี id ของมัน บรรทัดของ POST ที่ช้า:

```json
{"time":"2026-12-08T11:17:24.827Z","level":"info","name":"easy-cms","message":"POST /api/cms/posts 201","requestId":"a2f204fa-7340-4ece-bbd2-2c329696478a","traceId":"0ca08c2f5d00f58f68fb68724121f4e9","spanId":"8d6fcb07965d5599","method":"POST","path":"/api/cms/posts","status":201,"durationMs":430,"userId":1}
```

`traceId` คือ trace จากข้อ 5 นี่คือทางเข้าปกติ: เห็น alert หรือบรรทัดที่ช้าใน log แล้วไปเปิด trace ของมัน error ที่ request พังแล้ว log ไว้ (500 ข้างบน) ก็มี id ชุดเดียวกัน อยู่ข้าง stack

## 10. metric

ทุก 15 วินาที receiver ได้ metric จาก Easy CMS (scope `easy-cms` 1.63.0 บน 1.61.4 ตรงนี้เป็น 1.61.4):

- `http.server.request.duration` เป็น histogram หน่วยวินาที แยกตาม method, route และ status
- `db.client.operation.duration` แยกตาม `db.system.name`, `db.operation.name`, `db.collection.name`
- `easy_cms.scheduled.late` เป็น gauge มีค่า 0

อีกสองตัวมาเมื่อมีอะไรให้นับ ผมเพิ่ม job ที่รันทุกนาทีและเปิด outbox หลังรอบ job ถัดไป:

```
easy_cms.jobs.runs      {"job":"posts:count","result":"ok"} 1
easy_cms.jobs.duration  {"job":"posts:count"}  count 1
easy_cms.queue.size     {"queue":"outbox","state":"pending"} 0
easy_cms.queue.size     {"queue":"outbox","state":"failed"} 0
```

ขนาดคิวถูกนับตอนรอบ job ไม่ใช่ตอนอ่าน metric dashboard ที่ refresh บ่อยจึงไม่เพิ่ม query รอบ job เองก็ถูก trace คือ `easy-cms jobs.run` ทุกนาที (13 ถึง 26 ms บน 1.61.4 และ 24 ms บน 1.63.0) มี `easy-cms job posts:count` และ `easy-cms count posts` ของมันอยู่ข้างใน ที่ผมไม่คาดคือทุกรอบมีการเรียกฐานข้อมูลอยู่หลายครั้ง (backup, rate limit, bulk action, เวลาที่ job รันล่าสุด) เว็บที่ไม่มีใครใช้ก็ยังส่ง trace มานาทีละหนึ่ง บน 1.63.0 ผมยังเห็นสอง trace ทุกครั้งที่เริ่ม process คือ `db find admin-settings` และ `db findGlobal easy-cms:password-policy` แต่ละตัวเป็น span ฐานข้อมูลที่ไม่มี span แม่ ตั้งแต่ 1.62.0 คู่มืออธิบายทั้งสองแบบไว้ในหัวข้อ "Traces without a request" พร้อม sampler ที่เก็บรอบ job 1 ใน 20 และทิ้งการอ่านตอนเริ่ม

## 11. span พกอะไรไป และอะไรหลุด

ผมค้นทุกอย่างที่ receiver ได้รับ ทั้ง trace และ metric หาชื่อโพสต์ slug อีเมลของ admin รหัสผ่านของ admin และคำสั่ง SQL ไม่เจอสักตัว ทั้งบน 1.61.4 และ 1.63.0 `where` ที่กรองตามชื่อ (`?where[title][equals]=Opening hours`) กลายเป็น `GET /api/cms/:collection` และ query string ไม่เคยอยู่ใน route

แล้วผมลอง endpoint ที่เขียนเอง

### บน 1.61.4: parameter ไปอยู่ใน route

ตรงนี้คำว่า "route เป็น template" ในคู่มือไม่จริง:

| request | `http.route` ใน span และใน metric |
|---|---|
| `/api/cms/posts/1/versions` | `/api/cms/:collection/:id/versions` |
| `/api/cms/members/somchai` (endpoint `/members/:name`) | `/api/cms/:collection/somchai` |
| `/api/cms/members/somchai@example.test` | `/api/cms/:collection/:id` |
| `/u/somchai@example.test` (root endpoint `/u/:name`) | `/u/somchai@example.test` |
| `/api/cms/posts/opening-hours` (ได้ 404) | `/api/cms/:collection/opening-hours` |

ตอนนั้น Easy CMS ไม่ได้ใช้ pattern ใน `path` ของ endpoint มันเดา route จาก URL: ส่วนที่หน้าตาเป็นคำภาษาอังกฤษตัวเล็กล้วนจะถูกเก็บไว้ อย่างอื่นกลายเป็น `:id` และ endpoint ที่มี `root: true` ถูกเก็บตามที่ขอมาทุกตัวอักษร parameter อย่างชื่อผู้ใช้หรืออีเมลจึงไปโผล่ในชื่อ span และใน attribute ของ metric ซึ่งอยู่นานเท่าที่คุณเก็บ metric ไว้ และเพราะใครก็ขอ URL อะไรก็ได้ จำนวน route ที่ต่างกันจึงขึ้นอยู่กับเขา "somchai" โผล่ 16 ครั้งใน trace และ 20 ครั้งใน metric ของผม บน 1.61.4 ให้เอาข้อมูลส่วนบุคคลออกจาก path ของ endpoint (ใส่ใน body แทน) หรือตัด `http.route` ของ endpoint เหล่านั้นทิ้งใน collector

### บน 1.63.0: มีแต่ template

ตั้งแต่ 1.61.5 route คือ `path` ของ endpoint หรือ template ของ route ที่มีมาในตัว ถ้าไม่ตรงกับอะไรเลยก็เป็น `other` request ชุดเดิมบน 1.63.0 บวกอีกหนึ่งตัวไปยัง path ที่ไม่มี route ไหนรับ:

| request | `http.route` ใน span และใน metric |
|---|---|
| `/api/cms/posts/1/versions` | `/api/cms/:collection/:id/versions` |
| `/api/cms/members/somchai` (endpoint `/members/:name`) | `/api/cms/members/:name` |
| `/api/cms/members/somchai@example.test` | `/api/cms/members/:name` |
| `/u/somchai@example.test` (root endpoint `/u/:name`) | `/u/:name` |
| `/api/cms/posts/opening-hours` (ได้ 404) | `/api/cms/:collection/:id` |
| `/api/cms/nothing/here/at/all` (ได้ 404) | `other` |

"somchai" ไม่โผล่เลยทั้งใน trace และ metric 404 บน route ที่มีอยู่จริงได้ template ของ route นั้น ส่วน URL ที่ไม่มี route ไหนรับกลายเป็น `other` URL ที่ใครแต่งขึ้นมาจึงไม่สร้าง series ใหม่ใน metric อีก

ทั้งสองรุ่น SDK ก็เพิ่มข้อมูลของมันเองด้วย ทุกครั้งที่ส่งมี resource ที่มี `service.name` ชื่อเครื่อง ชื่อผู้ใช้ของระบบปฏิบัติการ คำสั่งที่ใช้รัน process และ path ส่วนนี้มาจาก detector ตั้งต้นของ OpenTelemetry SDK ไม่ใช่ Easy CMS แต่มันไปทุกที่ที่ span ไป ถ้าเรื่องนี้สำคัญ ให้ส่ง `resourceDetectors` ของคุณเอง (หรือ `autoDetectResources: false`) ให้ `NodeSDK` ใน `otel.mjs`

## 12. ต้นทุน

วัดคร่าวๆ บนเครื่องผม ซึ่งมีอย่างอื่นรันอยู่ด้วย สคริปต์ยิง GET 3,000 ครั้งทีละครั้ง แล้วอีก 3,000 ครั้งทีละ 10 หลังวอร์มอัป 300 ครั้ง ไปที่ list ของโพสต์ โพสต์หนึ่งตัว และ global `site` ปิด rate limit ไว้ไม่ให้สคริปต์โดนจำกัด span ส่งไปที่ receiver ที่ทิ้งข้อมูลทันที อย่างละสามรอบสลับกัน:

| | p50 ทีละครั้ง | req/s ทีละครั้ง | req/s ทีละ 10 |
|---|---|---|---|
| ไม่มี SDK, ปิด `telemetry` | 0.34–0.46 ms | 1,687–2,369 | 3,182–4,541 |
| มี SDK, เปิด trace และ metric | 0.45–0.48 ms | 1,466–1,716 | 2,568–3,366 |

ราวหนึ่งในสิบมิลลิวินาทีต่อ request บน request ที่ใช้ไม่ถึงครึ่งมิลลิวินาที บนหน้าเว็บจริงที่มี query จริง ตัวเลขนี้แทบไม่มีความหมาย แต่กับ API เล็กๆ ที่โดนโหลดหนัก มันคือ throughput ที่หายไป 15 ถึง 25 เปอร์เซ็นต์ ส่วนใหญ่ดูเหมือนจะเป็นค่าส่งข้อมูล ไม่ใช่ค่าสร้าง span เพราะตอน collector ล่ม (ข้อถัดไป) ตัวเลขเร็วพอๆ กับตอนปิด trace

## 13. เมื่อ collector ล่ม

ผมชี้ SDK ไปที่พอร์ตที่ไม่มีอะไรฟังอยู่ แล้วรันสคริปต์เดิม ได้ p50 0.36 และ 0.38 ms, 3,858 และ 3,081 request ต่อวินาที เว็บไม่ช้าลง

แต่มันก็ไม่บอกอะไรเลย ไม่มีสักบรรทัดใน log span ถูกทิ้งไปเฉยๆ SDK จะรายงาน error ตอนส่งก็ต่อเมื่อคุณขอ ด้วย `OTEL_LOG_LEVEL=warn`:

```
{"stack":"Error: connect ECONNREFUSED 127.0.0.1:4136\n …","code":"ECONNREFUSED",…}
{"stack":"Error: PeriodicExportingMetricReader: metrics export failed (error Error: connect ECONNREFUSED 127.0.0.1:4136)\n …"}
```

ข้อความพวกนี้ไม่ได้อยู่ในรูปแบบ JSON ของ Easy CMS แต่ออกทาง stderr ที่ตัวส่ง log ของคุณเห็นได้ ตั้งค่านี้ไว้

collector ที่รับการเชื่อมต่อแล้วไม่ตอบเลยคือกรณีที่แย่กว่า ผมลองแล้ว request ยังเร็ว (p50 0.32 ถึง 0.39 ms) process โตจาก 166 MB เป็น 241 MB ระหว่างที่คิวส่งเต็ม แล้วกลับลงมาที่ 120 MB SDK เก็บ span ที่รอส่งไว้ไม่เกิน 2,048 ตัว ที่เกินจะถูกทิ้ง:

```
Dropped 35242 spans because maxQueueSize reached
```

collector ที่เสียทำให้คุณเสีย trace ไม่ใช่เสียเว็บ

## 14. ในหน้า admin

admin ไม่แสดง trace มันแสดงแค่บรรทัดเดียว ในการ์ด **ระบบ** ของแดชบอร์ด

### บน 1.61.4: ขึ้น "OpenTelemetry" ไม่ว่าอย่างไร

การ์ดขึ้น **Telemetry · OpenTelemetry** ทุกครั้งที่เปิด `telemetry` ใน config ไว้ ไม่มีอะไรมากกว่านั้น ตอนที่ไม่ได้โหลด SDK และ span ทุกตัวไปไม่ถึงไหนเลย มันก็ยังขึ้นแบบเดียวกัน (ในหน้า admin ภาษาไทยรุ่นนั้น ป้ายนี้ยังเป็นภาษาอังกฤษ)

### บน 1.63.0: บอกว่ามีอะไรถูกส่งออกไปจริงไหม

ตั้งแต่ 1.62.0 การ์ดตรวจว่ามี OpenTelemetry SDK รับ trace และ metric อยู่หรือไม่ ตอนโหลด SDK แบบในบทความนี้:

![แดชบอร์ด admin ของเว็บผมบน 1.63.0 ภาษาไทย กล่อง ต้องดูแล บอกว่ายังไม่ได้ตั้งค่าอีเมล Posts 4 คลังสื่อ 0 แก้ไขล่าสุดมี Price list, Refund policy, Delivery areas และ Opening hours ทั้งหมดเผยแพร่แล้ว ด้านขวาคือการ์ด ระบบ: เวอร์ชัน 1.63.0 (Easy CMS), ฐานข้อมูล SQLite, ไฟล์ ดิสก์ของ server นี้, อีเมล ยังไม่ได้ตั้งค่า, Trace และ metric ส่งผ่าน OpenTelemetry](/images/blog/tracing-with-opentelemetry/dashboard.th.png)

ในหน้า admin ภาษาไทย ป้ายเป็น **Trace และ metric · ส่งผ่าน OpenTelemetry** แล้ว จากนั้นผมเริ่มเว็บเดิมโดยไม่มี `--import ./otel.mjs` บรรทัดนี้กลายเป็นคำเตือน **เปิดอยู่ แต่ไม่มี OpenTelemetry SDK ที่ลงทะเบียนไว้ จึงไม่มีอะไรถูกส่งออกไป** หัวข้อ "Is anything sent?" ในคู่มือมีสถานะที่สามด้วย คือ SDK รับ trace แต่ไม่รับ metric หรือกลับกัน (ไม่ได้รัน) และบอกว่า metric จะถูกนับก็ต่อเมื่อ SDK เริ่มก่อน Easy CMS ซึ่ง `--import` ทำให้อยู่แล้ว ที่ที่ใช้ตรวจว่าข้อมูลมาถึงจริงยังคงเป็นเครื่องมือดู trace ของคุณ เพราะการ์ดรู้แค่ว่ามี SDK อยู่ ไม่รู้ว่า collector ได้รับอะไรหรือเปล่า

## Next.js (ไม่ได้รัน)

จากคู่มือ: Next.js โหลด `instrumentation.ts` ก่อนแอป ถ้าใช้ `@vercel/otel` แค่เรียก `registerOTel({ serviceName: 'my-site' })` ใน `register()` ก็ครบ Next.js สร้าง span ให้ทุก request อยู่แล้ว span ของ request ใน Easy CMS จึงกลายเป็น internal span ที่อยู่ข้างใน ส่วนที่อยู่ลึกลงไปหน้าตาเหมือนในบทความนี้ ให้มี `@opentelemetry/api` แค่ชุดเดียวในแอป (`npm ls @opentelemetry/api`) สองชุดที่ต่าง minor version อาจมองไม่เห็น SDK ของกันและกัน

## สิ่งที่บทความนี้ไม่ได้พูดถึง

- **span ของ hook และกฎสิทธิ์** ไม่มี หามันจากช่องว่าง แล้วห่อตัวที่ช้าด้วย span ของคุณเองแบบข้อ 6
- **SQL** Easy CMS trace การเรียกฐานข้อมูลแต่ละครั้ง ไม่ใช่แต่ละคำสั่ง ถ้าต้องการคำสั่ง instrumentation ของ `pg` หรือ libSQL เพิ่มให้ได้ ตรวจก่อนว่ามันบันทึกอะไร เพราะคำสั่งที่มี parameter คือที่ที่ข้อมูลส่วนบุคคลอยู่
- **HTTP ขาออก** `fetch()` ใน hook ไม่มี span จนผมสร้างเอง `@opentelemetry/auto-instrumentations-node` เพิ่ม span ให้การเรียกขาออกได้ (ไม่ได้รัน) ตรวจก่อนเปิดว่ามันบันทึกอะไร URL อาจมีมากกว่าที่คุณอยากส่งออกไป
- **sampling** ผมเก็บทุก trace เว็บที่คนใช้เยอะจะต้อง sample ใน SDK (`OTEL_TRACES_SAMPLER`) หรือใน collector
- **backend จริง** Jaeger, Tempo, Honeycomb และตัวอื่นๆ คือข้อมูลชุดเดียวกันที่วาดได้สวยกว่า ตัวอย่าง Docker Compose ในคู่มือมี Jaeger และ Prometheus

## สรุปทั้งหมด

1. `npm install @opentelemetry/api` และแพ็กเกจ SDK แล้วใส่ `telemetry: true` และ `logs: { format: 'json' }` ใน config
2. คัดลอก `examples/otel/otel.mjs` (บน 1.61.4 เปลี่ยน `metricReader:` เป็น `metricReaders: [ … ]` ตั้งแต่ 1.61.5 ตัวอย่างแก้ให้แล้ว) แล้วเริ่มด้วย `node --import ./otel.mjs … serve`
3. ทุก request ได้ server span การเรียก Local API ทุกครั้ง (รวมของคุณ) ได้ internal span การเรียกฐานข้อมูลทุกครั้งได้ client span การตรวจสิทธิ์และ hook ไม่ได้ เวลาของมันคือช่องว่างใน span แม่
4. หาช่องว่าง ตั้งชื่อด้วย `tracer.startActiveSpan()` แล้วย้าย after hook ที่ช้าออกจาก request ด้วย `outbox: true` ที่นี่การบันทึกหนึ่งครั้งลดจาก 430 ms เหลือ 5 ms ตั้งแต่ 1.61.5 รอบ outbox เป็น trace ของตัวเอง ที่มี link ไปหาการบันทึก
5. จากบรรทัด log แบบ JSON `traceId` พาคุณไปที่ trace ของมัน
6. span ไม่มีชื่อเรื่อง อีเมล หรือ SQL ตั้งแต่ 1.61.5 `http.route` เป็น template เสมอ (บน 1.61.4 path ของ endpoint ที่เขียนเองทำให้ parameter ไปอยู่ในนั้น) ส่วน SDK เพิ่มชื่อเครื่องและชื่อผู้ใช้ไว้ใน resource
7. การ trace มีต้นทุนราว 0.1 ms ต่อ request ที่นี่ collector ที่ล่มหรือค้างทำให้เสีย trace ไม่ใช่เสีย request และจะบอกก็ต่อเมื่อตั้ง `OTEL_LOG_LEVEL=warn` ตั้งแต่ 1.62.0 อย่างน้อยแดชบอร์ดก็บอกเมื่อไม่ได้โหลด SDK
