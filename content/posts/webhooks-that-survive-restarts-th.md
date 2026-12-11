---
title: "Webhook ที่รอดการรีสตาร์ต: ลายเซ็น, retry และ outbox ใน transaction เดียวกับการบันทึก"
slug: webhooks-that-survive-restarts-th
language: th
category: Guide
publishedAt: 2026-12-29
coverText: "outbox: true"
excerpt: "webhook ของ Easy CMS เป็นอย่างไรเมื่อปลายทางล่ม, เมื่อปิด CMS ระหว่างรอบ retry, เมื่อ process ถูก kill กลางการส่ง หรือถูก kill ทันทีหลังบันทึก พร้อมตัวรับ 38 บรรทัดที่ตรวจลายเซ็นและข้ามรายการซ้ำ และกรณีที่ webhook หายถ้าไม่เปิด outbox"
---
webhook คือคำสัญญาว่า "เนื้อหาเปลี่ยนเมื่อไร จะบอก" ส่วนที่ยากไม่ใช่การ POST แต่คือการรักษาสัญญานั้นตอนที่ปลายทางล่ม ตอนที่ CMS รีสตาร์ตระหว่างสองรอบ หรือตอนที่ process ตายหลังบันทึกไปแค่เสี้ยววินาที

ผมลองทุกกรณีบน Easy CMS 1.61.3 กับตัวรับเล็ก ๆ บนเครื่องตัวเองที่สั่งให้ล้มได้ตามต้องการ ผลทั้งหมดข้างล่างมาจากการรันครั้งนั้น ก่อนโพสต์ผมรันทุกกรณีซ้ำบน 1.64.2 ซึ่งเป็นเวอร์ชันปัจจุบัน ได้ผลเหมือนเดิม ทั้งบรรทัด log และแถวในฐานข้อมูล ต่างกันแค่ id กับเวลา หน้าจอเดียวที่เปลี่ยนคือแดชบอร์ด เพราะมันแสดงเลขเวอร์ชัน

มีกรณีหนึ่งที่ webhook หายถ้าใช้ค่าปริยาย ผมจะแสดงให้ดู พร้อม config บรรทัดเดียวที่แก้ได้

บทความนี้พูดเรื่องการส่ง ส่วนการหยิบงานเบื้องหลังให้ทำครั้งเดียวเมื่อมีหลาย instance อยู่ในบทความ [Postgres เป็นคิวงาน](/th/blog/postgres-job-queue-th) จะไม่พูดซ้ำที่นี่

## 1. เว็บกับ webhook

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
echo "WEBHOOK_SECRET=$(openssl rand -hex 32)" >> .env
```

ใน `easy-cms.config.ts`:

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

`events: ['publish', 'unpublish']` คือ hook แบบคลาสสิกสำหรับ "build เว็บใหม่" เผยแพร่หนึ่งครั้งได้หนึ่ง request การบันทึกฉบับร่างไม่ส่งอะไร ส่วน `outbox: true` จะพูดในข้อ 7 ใน 1.x ค่าปริยายคือปิด

การเพิ่ม `webhooks` ทำให้มีตาราง `webhook-deliveries` และ outbox ก็เพิ่มอีกตาราง ตอนพัฒนา `serve` push schema ให้เอง สำหรับ production ให้สร้าง migration เหมือนการแก้ config อื่น ๆ

## 2. ตัวรับที่ตรวจลายเซ็น

ตัวรับต้องตรวจสามอย่าง: ลายเซ็น, อายุของ request และเคยทำ delivery นี้ไปแล้วหรือยัง นี่คือตัวที่ผมใช้ ไม่มี dependency:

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

`FAIL_FIRST` กับ `SLOW_MS` มีไว้สำหรับบทความนี้เท่านั้น ตัวรับจริงคือโค้ดเดียวกันโดยตัดสองบรรทัดนั้นกับ `last.json` ออก

ลายเซ็นคือ HMAC-SHA256 ของ `<delivery id>.<timestamp>.<body ดิบ>` ตรงตามคู่มือ มีสามเรื่องที่ต้องระวัง:

- **เซ็นบน byte ดิบ** แปลง JSON หลังตรวจ ห้ามก่อน เพราะการ serialize ใหม่เปลี่ยนช่องว่างและลำดับ key ให้เก็บ body เป็น `Buffer` แล้ว decode ครั้งเดียว ถ้าเอา chunk มาต่อเป็น string ทีละก้อน ตัวอักษรหลาย byte เช่นชื่อบทความภาษาไทยอาจถูกผ่าครึ่งระหว่างสอง chunk
- **เทียบแบบเวลาคงที่** และเช็กความยาวก่อน เพราะ `timingSafeEqual` จะ throw ถ้ายาวไม่เท่ากัน
- **จำ id ว่าทำแล้วหลังทำงานเสร็จ** ไม่ใช่ก่อน ถ้างาน throw รอบถัดไปควรได้ทำใหม่

ในแอป Node ที่มี `@easy-cms/core` อยู่แล้ว `verifyWebhook(raw, headers, secret)` ตรวจลายเซ็นและกรอบห้านาทีให้ในคำสั่งเดียว ผมลองกับ request ที่ดักไว้อันเดียวกัน ผลตรงกับฟังก์ชันของผม

## 3. สิ่งที่ส่งมาถึง

ผมเผยแพร่โพสต์ชื่อ "Opening hours" ตัวรับได้แบบนี้ (ตัด header บางตัวออก):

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

`x-easy-cms-signature` คือลายเซ็นแบบเก่าที่เซ็นแค่ body ยังส่งมาจนถึง 2.0 แต่ request ที่ถูกดักไว้เอามาส่งซ้ำได้ตลอดไป ให้ตรวจ `-v2`

จากนั้นผมเผยแพร่โพสต์ชื่อไทย "บทความทดสอบ: webhook ภาษาไทย" แล้วส่ง request ที่ดักไว้กลับไปหาตัวรับสองครั้ง ครั้งแรกส่งตามเดิม ครั้งที่สองแก้ "บทความทดสอบ" เป็น "บทความปลอม":

```
$ node replay.mjs
200 already handled, skipped
401 bad signature
```

```
  doing the work for posts/10 "บทความทดสอบ: webhook ภาษาไทย"
12:33:13 200 publish 00fbd9d2-a7ef-487e-b85e-c67909d998e2 ok
12:33:15 200 publish 00fbd9d2-a7ef-487e-b85e-c67909d998e2 already handled, skipped
12:33:15 401 publish 00fbd9d2-a7ef-487e-b85e-c67909d998e2 bad signature
```

ฉบับที่ไม่ได้แก้ยังมีลายเซ็นที่ถูกต้อง ภายในห้านาที request ที่ส่งซ้ำยังผ่านการตรวจ คู่มือจึงบอกให้เก็บ id ที่ทำไปแล้ว ฉบับที่ถูกแก้ไม่ผ่าน ส่วน request ที่ดักไว้ตอน 12:25:45 แล้วส่งซ้ำตอน 12:31:19 ก็ไม่ผ่านเหมือนกัน เพราะ timestamp เก่าเกินห้านาที

## 4. retry ตามที่ CMS บันทึกไว้

ต่อมาผมเปิดตัวรับด้วย `FAIL_FIRST=4` แล้วเผยแพร่ "Retry me" ตอน 12:17:58:

```
12:17:58 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
12:17:59 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
12:18:04 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
```

นี่คือครั้งแรกกับ retry เร็วสองครั้ง หลัง 1 และ 5 วินาที ทั้งหมดอยู่ใน process ที่ทำการเปลี่ยนแปลง จากนั้น CMS เขียน log:

```
warning: Webhook http://localhost:4113/hook failed for publish (status 500); will retry later
```

การส่งนี้อยู่ในฐานข้อมูลอยู่แล้ว บันทึกไว้ตั้งแต่ก่อนส่งครั้งแรก และอยู่ไปจนกว่าจะส่งสำเร็จ:

```
$ sqlite3 -header cms.db "select id, event, delivery, attempts, next_attempt_at, state, error
    from ecms_webhook_deliveries"
id|event|delivery|attempts|next_attempt_at|state|error
3|publish|57700ed0-5b81-4ed6-ae50-5947f0651c25|3.0|2026-12-08T05:19:04.908Z|pending|status 500
```

(เวลาในฐานข้อมูลเป็น UTC นาฬิกาเครื่องผมคือ UTC+7) หน้า admin อ่านแถวเดียวกันจาก `GET /api/cms/admin/deliveries?kind=webhook&state=pending`:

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

แล้วแสดงไว้ที่ **ตั้งค่า → การส่ง → รอส่ง**:

![หน้า ตั้งค่า → การส่ง แท็บ รอส่ง (1) มีการส่ง webhook หนึ่งรายการ: publish, posts #3 ถึง http://localhost:4113/hook ลองครั้งล่าสุด 8 ธ.ค. 2569 12:18 · ลอง 3 ครั้ง ข้อผิดพลาด status 500 สีแดง ลองครั้งถัดไป 8 ธ.ค. 2569 12:19 ด้านขวามีปุ่ม ส่งซ้ำ กับไอคอนลบ และมีส่วน ข้อมูลที่ส่ง ที่พับไว้](/images/blog/webhooks-that-survive-restarts/deliveries-pending.th.png)

ครั้งที่สี่มาตอน 12:19:17 ช้ากว่าเวลาที่กำหนด 13 วินาที เพราะ retry รันไปกับงานตามเวลา ซึ่ง server รันนาทีละครั้ง ครั้งนี้ก็ล้ม แถวจึงขยับไปรอระยะถัดไป:

```
12:19:17 500 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 failing on purpose
3|4.0|2026-12-08T05:24:17.367Z|pending|status 500
```

ตารางเต็มคือ: ทันที, 1 วินาที, 5 วินาที แล้ว 1 นาที, 5 นาที, 30 นาที, 2 ชั่วโมง, 6 ชั่วโมง และ 12 ชั่วโมง รวมเก้าครั้งในราว 21 ชั่วโมง สิ่งที่ retry มีแค่ timeout (10 วินาที), เครือข่ายล้ม, `429` และ `5xx`

ถ้าเครือข่ายล้ม สิ่งที่บันทึกไว้คือข้อความของ Node เอง ผมลองบน 1.64.2 โดยปิดตัวรับไว้ แถวและคำเตือนบอกแค่ `fetch failed` ใน 1.64.2 error ที่ Easy CMS เขียนลง log จะมีสาเหตุต่อท้ายแล้ว แต่ error ของการส่งแต่ละครั้งเป็นแค่ข้อความของครั้งนั้น จึงไม่เห็นสาเหตุที่อยู่ข้างใต้ (เชื่อมต่อไม่ได้ หรือหา DNS ไม่เจอ) ถ้าเห็น `fetch failed` ให้เช็กว่าตัวรับเปิดอยู่ และ CMS ติดต่อถึงมันได้

## 5. ปิด CMS ระหว่างรอบ retry

ตอน 12:19:25 ครั้งที่ห้ามีกำหนดที่ 12:24:17 ผมปิด CMS รอจนเลยกำหนด แล้วเปิดใหม่ตอน 12:24:30 พอถึงรอบงานแรก อีกหนึ่งนาทีต่อมา:

```
  doing the work for posts/3 "Retry me"
12:25:31 200 publish 57700ed0-5b81-4ed6-ae50-5947f0651c25 ok
```

ตัวรับได้ delivery นี้ห้าครั้ง: 500 สี่ครั้งกับสำเร็จหนึ่งครั้ง ทำงานจริงครั้งเดียว แถวถูกลบ:

```
$ sqlite3 cms.db "select count(*) from ecms_webhook_deliveries"
0
```

ไม่มีอะไรเก็บไว้ในหน่วยความจำ การรีสตาร์ตจึงไม่มีอะไรให้หาย process ที่ตื่นขึ้นมาจะส่งรายการที่ถึงเวลา เก่าสุดก่อน

## 6. kill กลางการส่ง: delivery เดียวกันมาสองครั้ง

ปิดระหว่างรอบเป็นกรณีง่าย กรณียากคือ process ตายหลังปลายทางทำงานไปแล้ว แต่ยังไม่ทันได้ยินคำตอบ

ผมเปิดตัวรับด้วย `SLOW_MS=8000` ให้ทำงานเสร็จแล้วรอ 8 วินาทีค่อยตอบ เผยแพร่ "Killed mid-send" ตอน 12:25:45 แล้ว `kill -9` CMS ตอน 12:25:48 ขณะ request ยังเปิดอยู่:

```
  doing the work for posts/4 "Killed mid-send"
12:25:53 200 publish 569155bf-fd84-4948-abf6-c7b83d6d5e86 ok
```

ตัวรับทำงานเสร็จและตอบแล้ว แต่ไม่มีใครฟังอยู่ แถวยังอยู่:

```
id|delivery|attempts|next_attempt_at|state|error
4|569155bf-fd84-4948-abf6-c7b83d6d5e86|0.0|2026-12-08T05:30:45.255Z|pending|
```

`attempts` เป็น 0 และครั้งถัดไปคือห้านาทีหลังบันทึก นั่นคือการจอง: ระหว่างที่ process หนึ่งกำลังส่ง รอบอื่นจะไม่แตะแถวนี้ ถ้า process นั้นตาย การจองหมดอายุแล้วคนอื่นจะส่งแทน ผมเปิด CMS ตอน 12:26:08 และตอน 12:31:08:

```
12:31:08 200 publish 569155bf-fd84-4948-abf6-c7b83d6d5e86 already handled, skipped
```

**delivery เดียวกันมาถึงสองครั้ง ด้วย `x-easy-cms-delivery` เดิม** การส่งเป็นแบบอย่างน้อยหนึ่งครั้ง ไม่ใช่ครั้งเดียวพอดี ชุด `handled` ของตัวรับจับได้

ยังมีอีกทางที่เจอบ่อยกว่า ตัวรับที่ตอบช้ากว่า 10 วินาทีนับเป็น timeout ผมตั้ง `SLOW_MS=12000`:

```
  doing the work for posts/9 "Slow receiver"
12:32:43 200 publish 4d37651e-5328-4000-aca2-7158eff4f290 already handled, skipped
12:32:44 200 publish 4d37651e-5328-4000-aca2-7158eff4f290 ok
```

CMS เลิกรอ request แรกหลัง 10 วินาที ลองใหม่อีกหนึ่งวินาทีต่อมา และได้ "skipped" คำตอบแรกมาถึงหลังจากนั้นบน connection ที่ปิดไปแล้ว ถ้างานฝั่งตัวรับช้า ให้ตอบ `202` ก่อนแล้วทำงานเบื้องหลัง หรืออย่างน้อยให้จบภายใน 10 วินาที

ที่เก็บ id ก็สำคัญ ตัวรับของผมเขียนลงไฟล์ จึงรอดการรีสตาร์ตของตัวรับเอง `Set` ในหน่วยความจำจะลืมทุกอย่างเมื่อตัวรับรีสตาร์ต ใน production ให้ใช้ตารางที่มี unique key บน delivery id แล้วเก็บไว้สักหนึ่งวัน เพราะ retry หยุดหลังราว 21 ชั่วโมง

## 7. การบันทึกกับ webhook: transaction เดียวกันหรือไม่

ที่ผ่านมาแถวการส่งปกป้องทุกอย่างหลังจากถูกเขียนลงไปแล้ว คำถามคือก่อนหน้านั้น: ช่วงระหว่างที่โพสต์ถูกบันทึกกับตอนที่แถวการส่งเกิดขึ้น

คู่มือบอกว่าการส่งแต่ละครั้ง "is saved in the database … before the first attempt" ซึ่งจริง แต่โค้ดบอกว่าเกิดขึ้นตอนไหน ถ้าไม่มี outbox `update()` เขียนโพสต์ซึ่ง commit ไปแล้ว จากนั้นรัน hook `afterChange` แล้วจึงเรียก `emitChange` ที่บันทึกแถวการส่ง เป็นการเขียนแยกกัน process ที่ตายตรงกลางจะมีโพสต์ที่บันทึกแล้วแต่ไม่มีการส่ง

ถ้าเปิด `outbox: true` จะต่างไป การบันทึกส่งแถว outbox ไปให้ database adapter ซึ่งเขียนลงใน transaction เดียวกับเอกสาร หลัง commit แล้ว worker จะหยิบแถวนั้น รัน hook `afterChange` บันทึกการส่ง webhook แล้วลบแถว โพสต์กับแถว outbox จึงมีทั้งคู่หรือไม่มีทั้งคู่

ผมลองทั้งสองแบบ โดยปิด server ของ CMS ไว้เพื่อไม่ให้มีอะไรมาหยิบงานไปก่อน สคริปต์เล็ก ๆ โหลด config ของเว็บผ่าน Local API เพิ่ม hook `afterChange` ที่ kill process ตัวเอง แล้วเผยแพร่หนึ่งโพสต์:

```js
// crash.mjs (the part that matters)
const die = () => process.kill(process.pid, 'SIGKILL')
const cms = await createEasyCMS(
  { ...config, outbox: mode === 'outbox', collections: [{ ...posts, hooks: { afterChange: [die] } }, …] },
  { scheduler: false },
)
await cms.create('posts', { title, status: 'published' })
```

นี่คือ process ที่ตายทันทีหลังบันทึก ในจังหวะที่แย่ที่สุด

แบบไม่มี outbox:

```
$ node --env-file=.env crash.mjs no-outbox "Saved, then crashed (no outbox)"
12:25:59 afterChange: kill -9
$ sqlite3 cms.db "select id, title, status from ecms_posts where id > 4"
5|Saved, then crashed (no outbox)|published
$ sqlite3 cms.db "select id, delivery, attempts, next_attempt_at from ecms_webhook_deliveries"
4|569155bf-fd84-4948-abf6-c7b83d6d5e86|0.0|2026-12-08T05:30:45.255Z
```

โพสต์เผยแพร่แล้ว แถวเดียวในตารางคือของโพสต์ 4 จากข้อ 6 ที่ยังรอการจองหมดอายุ ไม่เคยมีการส่งของโพสต์ 5 ถูกบันทึกเลย การรีสตาร์ตหรือ retry จึงไม่มีอะไรให้ส่ง ตัวรับไม่เคยรู้เรื่องโพสต์ 5 webhook นั้นหายไปแล้ว

(นี่เป็นผลข้างเคียงของการทดสอบ ไม่ใช่ของฟีเจอร์: ตอนพัฒนา การรันสคริปต์ด้วย config ที่ไม่มี outbox ทำให้ schema push ลบตาราง `ecms_outbox` ที่ว่างอยู่ทิ้ง พร้อมคำเตือน server สร้างกลับมาตอนเปิดใหม่ อย่าสลับ config แบบนี้กับฐานข้อมูลที่สำคัญ)

แบบมี outbox:

```
$ node --env-file=.env crash.mjs outbox "Saved, then crashed (outbox)"
12:26:04 saved 6
12:26:04 afterChange: kill -9
$ sqlite3 -header cms.db "select id, event, target, doc_id, state, attempts, next_attempt_at
    from ecms_outbox"
id|event|target|doc_id|state|attempts|next_attempt_at
1|create|posts|6|running|1.0|2026-12-08T05:31:04.733Z
```

สังเกตว่า "saved 6" มาก่อนที่ hook จะรัน เมื่อมี outbox, after hook รันหลังการบันทึกคืนค่าแล้ว ในเบื้องหลัง แถวถูกหยิบไปแล้ว (`running`) ตอนที่ process ตาย โดยมี lease 5 นาที ผมเปิด server และเมื่อ lease หมด:

```
  doing the work for posts/6 "Saved, then crashed (outbox)"
12:31:09 200 publish 6234a6af-af86-40b9-85c0-66a1935b0a25 ok
```

hook รันเป็นครั้งที่สอง คราวนี้ไม่มีการ kill แล้ว webhook ก็ออกไป หลังจากนั้นทั้งสองตารางว่าง

นี่คือเส้นทางทั้งหมด และจุดที่การรีสตาร์ตอาจเกิด:

![สี่ขั้นจากซ้ายไปขวา หนึ่ง: BEGIN, UPDATE ecms_posts, INSERT ecms_outbox, COMMIT ตายก่อน commit ไม่มีทั้งคู่ หลัง commit มีทั้งคู่ สอง: worker ของ outbox หยิบแถวพร้อม lease 5 นาที รัน afterChange แล้วบันทึกการส่ง ตายตรงนี้แถวค้างเป็น running ครบ 5 นาที job รันใหม่ hook จึงรันสองครั้ง สาม: ecms_webhook_deliveries หนึ่งแถวหนึ่ง id x-easy-cms-delivery ลองทันที, +1 วิ, +5 วิ แล้ว 1, 5, 30 นาที, 2, 6, 12 ชั่วโมง ตายระหว่างรอบจะส่งในรอบ job แรกหลังถึงเวลา ตายระหว่างส่งจะส่งซ้ำด้วย id เดิมเมื่อการจอง 5 นาทีหมด สี่: ปลายทางตรวจลายเซ็น v2 และกรอบ 5 นาที ข้าม id ที่ทำไปแล้ว ตอบ 2xx ถ้าได้ 2xx หรือ 4xx อื่นแถวถูกลบ 5xx, 429 และ timeout ลองใหม่ ครบ 9 ครั้งเป็น failed อยู่ใน ตั้งค่า → การส่ง หมายเหตุ: ถ้าไม่เปิด outbox: true แถวการส่งถูกเขียนหลังการบันทึก ไม่ใช่พร้อมกัน process ที่ตายตรงกลางทำให้ webhook หาย](/images/blog/webhooks-that-survive-restarts/diagram-1.th.png)

เปิด outbox แล้วมีสองเรื่องที่เปลี่ยน ซึ่งคู่มือ hooks เขียนไว้ชัด:

- **`afterChange` รันหลัง response** ไม่ได้รันใน request อีกแล้ว โค้ดที่คาดว่าจะเห็นผลของ hook ทันทีที่ `update()` คืนค่าต้องเปลี่ยน
- **hook อาจรันมากกว่าหนึ่งครั้ง** อย่างที่เพิ่งเห็น ต้องทำให้รันซ้ำได้โดยไม่เสียหาย

ยังมีรายการซ้ำอีกแบบที่ผมเจอในโค้ดแต่ไม่ได้ทำให้เกิดจริงในการรัน outbox จะบันทึกว่าขั้น webhook เสร็จแล้วก็ต่อเมื่อแถวการส่งถูกบันทึกแล้ว ถ้า process ตายระหว่างการเขียนสองครั้งนี้ outbox จะรันขั้นนั้นใหม่ และบันทึกการส่ง*ครั้งที่สอง* ด้วย `x-easy-cms-delivery` *ใหม่* การเช็ก id จะจับกรณีนี้ไม่ได้ ถ้าการทำงานซ้ำสร้างความเสียหาย ให้ใช้สิ่งที่ event พูดถึงเป็น key ด้วย: `event`, `collection`, `id` และ `doc.updatedAt` จะเหมือนกันทั้งสองครั้ง

## 8. เลิกลอง และแดชบอร์ด

ถ้าปลายทางไม่กลับมาเลยจะเป็นอย่างไร ผมไม่อยากรอ 21 ชั่วโมง จึงใช้ทางลัด ตั้ง `FAIL_FIRST=100` แล้วเผยแพร่ "Never arrives" หลังสามครั้งแรก ผมเลื่อน `next_attempt_at` ของแถวไปเป็นอดีตด้วยมือ แล้วรันงานจาก CLI หกครั้ง:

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

ระยะห่างของ `next_attempt_at` เป็นของจริง: 5 นาที, 30 นาที, 2 ชั่วโมง, 6 ชั่วโมง, 12 ชั่วโมง หลังครั้งที่เก้าแถวกลายเป็น `failed` และจะไม่ลองเองอีก แดชบอร์ดเห็นทันที:

![แดชบอร์ดของ admin กล่อง ต้องดูแล ด้านบนเขียนว่า webhook ที่ส่งไม่สำเร็จใน 7 วันล่าสุด: 1 ส่วนใหญ่ไปที่ http://localhost:4113/hook พร้อมลิงก์ เปิดรายการ บรรทัดที่สองคือ ยังไม่ได้ตั้งค่าอีเมล ด้านล่างเป็นจำนวนเนื้อหา (Posts 7) และโพสต์ที่แก้ไขล่าสุด](/images/blog/webhooks-that-survive-restarts/dashboard.th.png)

**เปิดรายการ** พาไปที่ **ตั้งค่า → การส่ง** แท็บ ไม่สำเร็จ:

![หน้า ตั้งค่า → การส่ง แท็บ ไม่สำเร็จ (1) มีปุ่ม ส่งซ้ำทั้งหมด และ ลบที่ไม่สำเร็จทั้งหมด หนึ่งรายการ: publish, posts #7 ถึง http://localhost:4113/hook ลองครั้งล่าสุด 8 ธ.ค. 2569 12:31 · ลอง 9 ครั้ง ข้อผิดพลาด status 500 พร้อมปุ่ม ส่งซ้ำ และไอคอนลบ](/images/blog/webhooks-that-survive-restarts/deliveries-failed.th.png)

ผมแก้ตัวรับ (เปิดใหม่ด้วย `FAIL_FIRST=0`) แล้วกด **ส่งซ้ำ** ผ่าน API ของปุ่มนั้น:

```
POST /api/cms/admin/deliveries/webhook/6/retry → {"ok":true}
  doing the work for posts/7 "Never arrives"
12:32:14 200 publish 56e1c2e5-a552-4e22-b64a-e09577c7a241 ok
```

delivery id เดิมตั้งแต่ครั้งแรก กับ timestamp และลายเซ็นใหม่ แถวที่ไม่สำเร็จแล้วไม่ได้กดส่งซ้ำจะถูกลบหลัง 30 วัน

การเลิกลองยังส่ง event `delivery.failed` ออกมาด้วย webhook ตัวที่สอง (ไปที่ระบบแจ้งเตือนของคุณ) หรือ plugin notify เปลี่ยนเป็นข้อความได้ รอบนี้ผมไม่ได้ตั้ง

## 9. 401 ไม่ถูก retry

อีกกรณีหนึ่ง เพราะทำให้ผมแปลกใจตอนแรก ผมเปิดตัวรับใหม่ด้วย secret ผิด แล้วเผยแพร่โพสต์:

```
12:32:20 401 publish 50f81337-df07-4a3d-8395-63fb959c6457 bad signature
```

```
warning: Webhook http://localhost:4113/hook answered 401 to publish
```

จบแค่นั้น ไม่มีแถวในหน้า การส่ง ไม่มีอะไรบนแดชบอร์ด ไม่มี retry คู่มือก็เขียนไว้ว่า "other `4xx` answers are logged and not retried" เพราะ `4xx` แปลว่า "request ของคุณผิด" ส่งซ้ำแบบเดิมก็ไม่ช่วย

ปัญหาอยู่ที่ตอนเปลี่ยน secret ถ้าเปลี่ยนฝั่งหนึ่งก่อนอีกฝั่ง webhook ทุกตัวในช่วงนั้นจะได้ `401` แล้วถูกทิ้ง เหลือแค่บรรทัดใน log ให้เปลี่ยนตามลำดับนี้: ให้ตัวรับรับได้ทั้งสอง secret (`verifyWebhook` รับเป็น array ได้) แล้วค่อยเปลี่ยนฝั่ง CMS จากนั้นจึงเอา secret เก่าออกจากตัวรับ

## สิ่งที่บทความนี้ไม่ได้ครอบคลุม

- **event ของคุณเอง** `cms.emit('order.paid', …)` และ event แจ้งความล้มเหลวของ Easy CMS เข้าคิว webhook โดยตรง ไม่ผ่าน outbox แถวการส่งรอดการรีสตาร์ต แต่ process ที่ตายก่อน `emit` บันทึกแถวจะทำให้ event นั้นหาย
- **ลำดับ** การส่งถูกบันทึกตามลำดับ แต่รายการที่ retry จะมาถึงหลังรายการที่ใหม่กว่า ถ้าลำดับสำคัญให้ดู `doc.updatedAt` และข้ามเวอร์ชันที่เก่ากว่าสิ่งที่มีอยู่แล้ว
- **serverless** function อาจหยุดก่อนงานเบื้องหลังจะรัน ให้เรียก `await cms.flushOutbox()` (หรือ `flushWebhooks()` ถ้าไม่มี outbox) ก่อนคืนค่า และเรียก `<api>/jobs/run` จาก cron เพื่อให้ retry เกิดขึ้นได้
- **หลาย instance** ทุกตัวรันงานได้ แต่ละแถวถูกหยิบโดยตัวเดียว อ่านได้ใน[บทความคิวงาน](/th/blog/postgres-job-queue-th)

## สรุปทั้งหมด

1. ตั้ง `secret` ให้ webhook ทุกตัว แล้วตรวจ `x-easy-cms-signature-v2` บน `<delivery>.<timestamp>.<body ดิบ>` แบบเวลาคงที่ ภายใน 5 นาที ใน Node ใช้ `verifyWebhook()` ได้
2. เก็บ `x-easy-cms-delivery` ที่ทำไปแล้ว หลังงานเสร็จ ในที่ที่รอดการรีสตาร์ต retry, CMS ที่ถูก kill และการตอบช้า ล้วนส่ง id เดิมมาซ้ำ
3. ตอบภายใน 10 วินาที ตอบ `5xx` เมื่อต้องการ "ลองใหม่ทีหลัง" และ `2xx` เมื่องานเสร็จ
4. CMS บันทึกการส่งแต่ละครั้งใน `webhook-deliveries` ก่อนส่งครั้งแรก และลองใหม่เก้าครั้งในราว 21 ชั่วโมง การปิดหรือ kill CMS ไม่ทำให้หาย
5. เปิด `outbox: true` เพื่อเขียน webhook ใน transaction เดียวกับการบันทึก ถ้าไม่เปิด process ที่ตายทันทีหลังบันทึกทำให้ webhook นั้นหาย ถ้าเปิด after hook รันหลัง response และอาจรันสองครั้ง
6. การส่งที่ไม่สำเร็จขึ้นบนแดชบอร์ดและใน ตั้งค่า → การส่ง พร้อมปุ่ม ส่งซ้ำ เปลี่ยน secret ฝั่งตัวรับก่อน เพราะ `401` ไม่เคยถูก retry
