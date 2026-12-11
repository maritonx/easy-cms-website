---
title: "Durable workflow แบบไม่ใช้ Temporal: replay ฟังก์ชันจากสามตารางใน SQLite หรือ Postgres"
slug: durable-workflows-th
language: th
category: Engineering
publishedAt: 2027-02-11
coverText: "step.waitForEvent"
excerpt: "Easy CMS รัน workflow ที่รอได้หลายวันและรอดจากการ restart บนฐานข้อมูลของแอปเองได้อย่างไร step.run, step.sleep และ step.waitForEvent, การ replay ตามลำดับ, อะไรเกิดขึ้นเมื่อโค้ดเปลี่ยนใต้ run ที่ยังทำงานอยู่ และบั๊กสองตัวที่ผมเจอและแก้ระหว่างเขียน"
---
คำสั่งซื้อหนึ่งจ่ายผ่านผู้ให้บริการชำระเงินที่ยืนยันด้วย webhook บางทีภายในวินาที บางทีวันรุ่งขึ้น ระหว่างรอ สต็อกถูกกันไว้ ถ้าไม่ยืนยันเลย คำสั่งซื้อถูกยกเลิกและคืนสต็อก ถ้ายืนยัน ก็ตัดสต็อกและส่งใบเสร็จ

ถ้าเขียนเป็นฟังก์ชันเดียว นี่คือโค้ดสิบกว่าบรรทัด แต่ถ้าเขียนแบบที่ทำกันทั่วไป มันคือคอลัมน์ `status`, webhook handler ที่อ่านคอลัมน์นั้น, cron ที่ไล่หาคำสั่งซื้อที่ค้าง "รอชำระ" เกินหนึ่งวัน และ flag อีกสองสามตัวกันไม่ให้อะไรรันซ้ำตอน cron ชนกับการ deploy logic ยังสิบกว่าบรรทัดเท่าเดิม แค่กระจายอยู่สี่ที่ที่ต้องตกลงกันให้ได้

engine สำหรับ durable workflow มีไว้เพื่อเรื่องนี้โดยตรง เช่น Temporal, Inngest, Restate และ AWS Step Functions มันให้เขียนสิบกว่าบรรทัดนั้นเป็นฟังก์ชันเดียวที่รอได้เป็นวัน และรอดแม้ process restart กลางทาง แต่มันก็เป็น service อีกตัวที่ต้องรัน หรือผู้ให้บริการอีกเจ้าที่ต้องส่งข้อมูลไปให้

Easy CMS เป็น backend ที่ฝังในแอป รันอยู่ในแอป Nuxt หรือ Next.js ของคุณ หรือเป็น server ตัวเดียว บน SQLite หรือ Postgres ของคุณเอง การเพิ่ม infra ชิ้นที่สองขัดกับจุดประสงค์ทั้งหมด และ[การตัดสินใจก่อนหน้า](https://github.com/maritonx/easy-cms/blob/main/docs/adr/0052-postgres-job-queue.md)ก็ไม่เอา Redis เข้ามาในคิวงานแล้ว ใน 1.58 (30 พฤศจิกายน 2026) เราเลยสร้าง durable workflow บนฐานข้อมูลที่แอปมีอยู่แล้ว บทความนี้เล่าว่าข้างในทำงานยังไง อะไรที่ยังทำไม่ได้ และบั๊กสองตัวที่ผมเจอและแก้ระหว่างเขียน

## สิ่งที่คุณเขียน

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

ใส่ไว้ใน config ข้าง collection (`workflows: [orderCheckout]`) เริ่ม run จาก hook, action หรือ effect ของ state machine แล้วส่ง event จาก webhook endpoint ของคุณ หลังตรวจลายเซ็นของผู้ให้บริการแล้ว:

```ts
await cms.workflows.start('order-checkout', { orderId: order.id }, { id: `order-${order.id}` })

// ใน webhook endpoint ของคุณ
await cms.workflows.sendEvent('payment.confirmed', { chargeId: event.data.object.id })
```

`id` ทำให้การเริ่มเป็น idempotent เริ่มคำสั่งซื้อเดิมสองครั้งก็ได้ run เดิมที่มีอยู่แล้ว ถ้าเริ่มใน `cms.transaction` run จะเริ่มหลัง transaction commit เท่านั้น คำสั่งซื้อที่ถูก rollback จึงไม่มี checkout วิ่งอยู่

`step` มีห้าอย่าง คือ `run`, `sleep`, `waitForEvent`, `now` และ `random` นั่นคือ API ทั้งหมดที่คุณต้องใช้

## เคล็ดลับ: รันใหม่ตั้งแต่บรรทัดแรก

ฟังก์ชันข้างบนค้างอยู่ใน `await` 24 ชั่วโมงจริงๆ ไม่ได้ process อาจ restart, server อาจเป็น serverless function ที่อยู่ได้สิบวินาที และ Promise ก็ไม่ใช่สิ่งที่เก็บลงฐานข้อมูลได้

engine เลยไม่พยายามทำแบบนั้น ทุกครั้งที่ run ต้องเดินต่อ มัน**เรียกฟังก์ชันของคุณใหม่ตั้งแต่ต้น** แล้วทำให้ step ที่เกิดขึ้นแล้วคืนค่าทันที

ทุก run มี step บันทึกไว้ในตาราง `workflow-steps` คือลำดับ (`seq`), ชื่อ, ชนิด (`run`, `sleep`, `event` หรือ `value`), สถานะ และ JSON ที่มันคืนมา เมื่อฟังก์ชันเรียก `step.run('charge', fn)` และ step แรกที่บันทึกไว้คือ `charge` ที่เสร็จแล้ว engine คืนผลที่เก็บไว้และ**ไม่เรียก `fn`** การตัดเงินผ่าน Stripe จึงเกิดครั้งเดียว ไม่ว่าฟังก์ชันจะถูก replay กี่รอบ

พอ replay ไปถึง step ที่ยังไม่เคยเกิด มันรัน step นั้น บันทึกผล แล้วไปต่อ พอถึงสิ่งที่ต้องรอ เช่น sleep ที่ยังไม่ครบเวลาหรือ event ที่ยังไม่มา มันบันทึกการรอแล้ว throw ค่าภายในชื่อ `Suspend` ค่านี้คลายฟังก์ชันของคุณกลับมาที่ engine ซึ่งบันทึก run เป็น `sleeping` หรือ `waiting` พร้อมเวลาที่ต้องตื่น ฟังก์ชันของคุณหายไปจากหน่วยความจำ เหลือแค่แถวในตาราง

![หนึ่งรอบที่ run เดินต่อ: replay ตั้งแต่ต้น คืนค่าที่ตาราง step มีอยู่แล้ว รัน step ถัดไปแล้วบันทึก และหยุดที่การรอครั้งแรก](/images/blog/durable-workflows/diagram-1.th.png)

มีรายละเอียดหนึ่งที่ผมชอบ ถ้าโค้ดของคุณครอบ step ด้วย `try/catch` แล้วเผลอจับ `Suspend` ไว้ ก็ไม่พัง เพราะเมื่อ run ถูก suspend แล้ว การเรียก `step.*` ครั้งต่อไปจะ throw ซ้ำ และ engine หยุด run ไม่ว่าโค้ดของคุณจะคืนค่าอะไร

## สามตารางกับหนึ่ง task

ทุกอย่างอยู่ในสามตาราง ซึ่งจะถูกสร้างเฉพาะเมื่อ config มี workflow:

- `workflow-runs`: หนึ่งแถวต่อหนึ่ง run มี id, ชื่อ, version, สถานะ, input และ output, สิ่งที่รอ, เวลาที่ต้องตื่น และ lease
- `workflow-steps`: หนึ่งแถวต่อหนึ่ง step ของ run ตามที่เล่าไปข้างบน
- `workflow-events`: event ที่ถูกส่งมา เก็บไว้ 7 วัน

ทั้งหมดเป็นตารางธรรมดาที่ adapter เดียวกับ collection ของคุณสร้าง จึงอยู่ใน backup, migration และ SQL client ของคุณ

สิ่งที่ทำให้ run เดินคือ [task queue](/th/docs/jobs#tasks) ที่มาพร้อมกันใน release เดียวกัน workflow เพิ่ม task ภายในหนึ่งตัวชื่อ `easy-cms:workflow` payload คือ id ของ run และหน้าที่คือ "พา run นี้เดินต่อ" การเริ่ม run, การส่ง event หรือการ retry จะใส่ task นี้เข้าคิวให้รันทันที และเพราะคิวรัน task ใน process เดียวกันหลังเข้าคิวเลย (หลัง commit ถ้าอยู่ใน transaction) run ที่ไม่มีการรอจึงวิ่งจากต้นจนจบทันที ส่วน sleep, timeout หรือการ retry ของ step จะใส่ task พร้อม `runAt` ในอนาคต แล้ว job runner มาหยิบไป ทุกนาทีบน server ที่รันตลอด หรือเมื่อ cron เรียก `<api>/jobs/run` บน serverless

## สอง worker แย่ง run เดียว

สอง process อาจพยายามพา run เดียวกันเดินต่อพร้อมกัน เช่น app server สองตัว หรือ cron ทำงานตอนที่ webhook มาพอดี run ต้องไม่เดินซ้อนกันสองทาง ไม่อย่างนั้น step อาจรันซ้ำพร้อมกัน

บน Postgres คำตอบตามตำราคือ `SELECT … FOR UPDATE SKIP LOCKED` เราไม่ใช้ และไม่ใช่เพราะ SQLite ทั้ง task queue และ run จับแถวด้วย compare-and-set:

```sql
UPDATE workflow_runs
SET status = 'running', lease_until = now() + 5 minutes, updated_at = …
WHERE id = ? AND status = 'waiting' AND updated_at = ?   -- ค่าที่เพิ่งอ่านมา
RETURNING id
```

ได้ศูนย์แถวกลับมาแปลว่ามีคนได้ไปก่อน worker นี้ก็ปล่อย run ไว้ SQL ชุดนี้เหมือนกันทั้ง SQLite และ Postgres โค้ดเส้นเดียวจึงถูกทดสอบบนทั้งสองตัว decision record ของคิวงานเคยพิจารณา `SKIP LOCKED` แล้วเลือก compare-and-set ต่อ เพราะความถูกต้องเท่ากัน `SKIP LOCKED` ช่วยแค่ตอนแย่งกันหนักระดับหลายพัน job ต่อวินาที และ API ของ adapter ฐานข้อมูลเป็นสัญญาของ 1.0 ที่ผมไม่อยากขยายเพื่อเรื่องนี้

## เมื่อ process ตายกลาง step

การจับแถวมาพร้อม **lease 5 นาที** ถ้า process ที่กำลังพา run เดินตายไป run จะค้างเป็น `running` แต่พอ lease หมด job runner รอบถัดไปจับมันได้อีกครั้งและ replay ต่อ

ผลคือ step เป็นแบบ **at-least-once** ไม่ใช่ exactly-once ถ้า process ตายหลัง `stripe.charge()` คืนค่าแล้ว แต่ก่อนผลถูกบันทึก ตอน replay มันไม่รู้ว่าเกิดไปแล้ว และตัดเงินอีกรอบ ไม่มี engine ไหนสัญญาได้มากกว่านี้โดยไม่มีความช่วยเหลือจากสิ่งที่มันเรียก คู่มือจึงขอให้ step รันซ้ำได้อย่างปลอดภัย และส่ง idempotency key ของผู้ให้บริการถ้ามี Stripe มี ส่งไปด้วย

integration test ของเรื่องนี้จำลอง crash โดยปล่อย run ค้างเป็น `running` พร้อม lease แล้วพาเดินต่อหลัง lease หมด step ที่เสร็จแล้วไม่รันซ้ำ ส่วนที่เหลือรันต่อ เหมือนเทสต์ workflow ทุกตัว มันรันบน SQLite, PGlite และ adapter แบบ in-memory ทุก pull request

## เมื่อโค้ดเปลี่ยนใต้ run ที่ยังทำงานอยู่

นี่คือคำถามที่ engine แบบ replay ทุกตัวต้องตอบ และเป็นจุดที่ผมคิดว่าใช้เวลาออกแบบมากที่สุด deploy วันอังคารแก้ workflow ตอนที่มี run สี่สิบตัวกำลังรอ webhook ชำระเงิน พอพวกมันเดินต่อ จะเกิดอะไรขึ้น

step ถูกจับคู่**ตามลำดับ ชื่อ และชนิด** ถ้า step ที่สามที่ run บันทึกไว้คือ `stock` แต่ step ที่สามในโค้ดตอนนี้คือ `reserve-stock` engine ไม่เดา run หยุดด้วยสถานะ `needs_attention` และ error ที่บอกตรงๆ:

> Step 3 is "stock" in this run but "reserve-stock" in the code now: the steps changed. Retry to go on with the code as it is, or cancel

จากนั้นผู้ดูแลกด **Retry** ได้ ซึ่งจะลบ step ที่บันทึกไว้ตั้งแต่ลำดับนั้นแล้วไปต่อด้วยโค้ดใหม่ หรือกด **Cancel** ทั้งสองปุ่มอยู่ที่ **Settings → Jobs → Workflows** สำหรับผู้ดูแลระดับทั้งเว็บ และถูกบันทึกใน audit log

ถ้าเป็นการเปลี่ยนที่วางแผนไว้ ใช้ version ตั้ง `version: 2` ให้ workflow และเก็บ version 1 ไว้ใน config จนกว่า run ของมันจะจบ run จะ replay ด้วย version ที่มันเริ่ม ส่วน run ใหม่ใช้ version สูงสุด ผมเคยคิดจะผูก run กับ hash ของโค้ดแทน จะได้ลืมไม่ได้ แต่ตัดทิ้ง เพราะ bundler ให้ hash ใหม่ทุก build ทุกการ deploy จะดูเหมือนโค้ดเปลี่ยนหมด

## โค้ดนอก step รันทุกรอบ

กฎอีกข้อของการ replay คือ อะไรที่ฟังก์ชันทำ**นอก** step จะรันใหม่ทุกครั้งที่ replay การตัดสินใจว่าจะไปทางไหนไม่เป็นไร แต่การเรียก `new Date()` หรือ `Math.random()` แล้วทำตามผลนั้นไม่ได้ เพราะรอบ replay อาจไปคนละทางกับรอบแรก นี่คือเหตุผลที่มี `step.now()` และ `step.random()` มันถูกบันทึกเหมือน step รอบ replay จึงเห็นค่าเดิม

engine ยังไม่ช่วยจับเรื่องนี้ให้ คำเตือนตอนพัฒนาเมื่อ workflow เรียก `Date.now()` อยู่ในแผนแต่ยังไม่ได้ทำ ถ้าพลาด อาการที่มักเจอคือ run ที่เป็น `needs_attention` เพราะ step ไม่ตรงกัน โดยอธิบายไม่ได้ว่าทำไม

## การรอ event และ event ที่มาก่อน

`waitForEvent` คืน payload ของ event ที่ตรงเงื่อนไข หรือคืน `null` เมื่อเลยเวลา timeout ส่วน `match` เทียบ key ระดับบนสุด `{ chargeId: 'ch_1' }` จึงไม่สนใจ event ของการตัดเงินรายการอื่น

กรณีที่เขียนเองแล้วมักพลาดคือ webhook ที่มา**ก่อน**ที่โค้ดจะรอ ในตัวอย่างนี้ step charge คืนค่า แล้ว webhook ของผู้ให้บริการมาถึงก่อนที่ run จะบันทึกการรอ ถ้า `sendEvent` ปลุกเฉพาะ run ที่กำลังรออยู่ event นั้นจะหายไป และคำสั่งซื้อถูกยกเลิกในวันรุ่งขึ้น

event จึงถูกเก็บ ไม่ใช่แค่ส่งผ่าน `sendEvent` เขียน event ลง `workflow-events` แล้วปลุกทุก run ที่กำลังรอชื่อนั้น (แต่ละ run เช็ก `match` เอง ค่าที่คืนจึงนับ run ที่ถูกปลุก ไม่ใช่ run ที่ตรงเงื่อนไข) และเมื่อ run มาถึง `waitForEvent` มันหา event ที่ตรงเงื่อนไขซึ่งถูกส่ง**ตั้งแต่ run เริ่ม**ก่อน webhook ที่มาก่อนจึงถูกเจอ และ run ไม่ต้องรอเลย

## ล้มเหลว ลองใหม่ และย้อนกลับ

step ที่ throw จะถูกลองใหม่ทีหลัง ค่าเริ่มต้น 5 ครั้ง หลัง 1 นาที, 5 นาที, 30 นาที, 2 ชั่วโมง และ 12 ชั่วโมง ระหว่างนั้น run เป็น `pending` พร้อมเวลาตื่น ไม่ได้กิน process ไว้ ถ้า throw `NonRetryableError` จะข้ามการลองใหม่ ("บัตรถูกปิด" ลองใหม่ยังไงก็ไม่หาย)

เมื่อ step ล้มเหลวถาวร engine จะ throw `StepFailedError` เข้าไปในฟังก์ชันที่ step นั้น ถ้าไม่จับ run ล้มเหลว ถ้าจับ ก็ย้อนสิ่งที่ step ก่อนหน้าทำไว้ได้ด้วย step ของมันเอง:

```ts
try {
  await step.run('ship', () => createShipment(order))
} catch (error) {
  if (!(error instanceof StepFailedError)) throw error
  await step.run('refund', () => refund(charge.id))
}
```

นี่คือ saga pattern และเราตั้งใจไม่ทำ DSL ให้มัน มันคือ `try/catch` ที่คุณรู้จักอยู่แล้ว

## บั๊กสองตัวที่เจอระหว่างเขียน และการแก้

### event เดียว ผ่านการรอสองครั้ง

ตอนเขียนหัวข้อ event ผมอ่านโค้ดที่หา event ที่มาก่อน แล้วรู้สึกว่ามีอะไรไม่ถูก มันหา event ที่ตรงเงื่อนไข**ตั้งแต่ run เริ่ม** และไม่เคยทำเครื่องหมายว่า event ไหนถูกใช้แล้ว ถ้า run เดียวรอ event เดิมสองครั้งจะเป็นยังไง

เรื่องนี้ไม่ได้แปลก การสั่งซื้อที่ต้องอนุมัติสองขั้นก็รอ `approved` สองครั้ง ผมเลยเขียนเทสต์:

```ts
const twoApprovals = defineWorkflow({
  name: 'two-approvals',
  run: async ({ step }) => {
    const first = await step.waitForEvent('approved', { match: { doc: 'a' } })
    const second = await step.waitForEvent('approved', { match: { doc: 'a' } })
    return { first, second }
  },
})

// เริ่ม run แล้วส่งการอนุมัติแค่ครั้งเดียว
await cms.workflows.sendEvent('approved', { doc: 'a', by: 'manager' })
// คาดว่า: ยังรอการอนุมัติครั้งที่สอง
// ได้จริง: completed โดย first และ second เป็น event เดียวกัน
```

ทั้งบน SQLite, PGlite และ memory event เดียวทำให้การรอทั้งสองครั้งจบ การรอครั้งที่สองไปหา event ตั้งแต่ run เริ่ม เจอการอนุมัติครั้งแรก แล้วหยิบไปใช้อีกรอบ (comment ของฟังก์ชันยังบอกว่าคืนค่าที่ใหม่ที่สุด แต่จริงๆ คืนค่าที่เก่าที่สุด)

แก้แล้วใน [PR #562](https://github.com/maritonx/easy-cms/pull/562) ตอนนี้การรอแต่ละครั้งจะได้เฉพาะ event ที่การรอครั้งก่อนๆ ใน run เดียวกันยังไม่ได้หยิบไป โดยเริ่มจากตัวที่เก่าที่สุด ทางแก้ที่เห็นชัดที่สุดคือเพิ่มคอลัมน์บันทึกว่าการรอแต่ละครั้งได้ event ตัวไหน แต่แบบนั้นทุกแอปต้องสร้าง migration เพื่อ patch release เดียว ทางแก้จึงหาคำตอบจากข้อมูลที่เก็บไว้อยู่แล้วแทน ตอน replay การรอครั้งก่อนๆ ที่รอ event ชื่อเดียวกันจะถูกจับคู่กลับไปหา event ที่เก่าที่สุดซึ่งมี payload ตรงกับที่การรอครั้งนั้นเก็บไว้ แล้วข้าม event เหล่านั้น event ที่ส่งมาหลัง run เริ่มแต่ก่อนถึงการรอยังนับเหมือนเดิม เทสต์ข้างบนอยู่ในชุดเทสต์แล้วและรันบนทุกฐานข้อมูล ส่วน comment ก็บอกตรงกับที่โค้ดทำแล้ว

### event ที่มาตอน run กำลังจะหยุดรอ

เทสต์เวอร์ชันแรกผ่านในเครื่องผม แต่ fail ใน CI แค่ job เดียว คือ Postgres ที่ต่อผ่าน PgBouncer run ค้างอยู่ที่ `waiting` ทั้งที่การอนุมัติอยู่ในตารางแล้ว

เทสต์ส่ง event รวดเดียวโดยไม่รอให้ run เดินเสร็จก่อน และตอนนั้น run กำลังเดินอยู่เบื้องหลังพอดี มีสองอย่างเกิดพร้อมกัน:

1. run หา event ที่ตรงเงื่อนไข ไม่เจอ และกำลังจะหยุดรอ
2. `sendEvent` บันทึก event แล้วปลุกทุก run ที่สถานะเป็น `waiting`

ถ้าข้อ 2 เกิดระหว่างที่ run หาเสร็จแล้วแต่ยังไม่ได้บันทึกตัวเองเป็น `waiting` สถานะ run ตอนนั้นยังเป็น `running` `sendEvent` จึงไม่เจอใครให้ปลุก แล้ว run ก็หลับรอ event ที่มาถึงแล้ว นี่คือ lost wakeup และมีมาตั้งแต่ 1.58 บนโน้ตบุ๊กช่องนี้กว้างแค่ไมโครวินาที แต่พอผ่าน connection pooler ที่ทุกคำสั่งต้องวิ่งไปกลับทางเครือข่าย เทสต์ก็เจอ ใน production ก็เจอได้ถ้า webhook มาผิดจังหวะพอดี และการรอที่ไม่มี `timeout` จะค้างจนกว่าจะมี event ชื่อเดียวกันมาอีกตัว

ทางแก้เป็นแบบที่ใช้กับ lost wakeup ทั่วไป คือเช็กอีกรอบหลังประกาศว่ารอแล้ว เมื่อ run ถูกบันทึกเป็น `waiting` มันจะนับ event ชื่อนั้นอีกครั้ง ถ้ามากกว่าตอนที่การรอหาไว้ ก็ตั้งให้ตัวเองเดินต่อ ใช้การนับแทนการเทียบเวลา เพราะ event กับ run อาจถูกเขียนจาก server ที่นาฬิกาไม่ตรงกัน ถ้ารอบที่เพิ่มมาไม่เจอ event ที่ตรงเงื่อนไข run ก็แค่หยุดรอเหมือนเดิม

race ทดสอบให้แน่นอนได้ยากถ้าไม่พึ่งดวง แต่ตัวนี้มีจุดให้แทรก engine หยุด run ด้วยการ throw เข้าไปในฟังก์ชันของคุณ workflow จึงจับมันแล้วส่ง event ตรงจังหวะที่แย่ที่สุดได้พอดี:

```ts
run: async ({ step, cms }) => {
  try {
    return await step.waitForEvent('late')
  } catch (error) {
    // หลัง run หา event แล้ว แต่ก่อนบันทึกว่า waiting
    await cms.workflows.sendEvent('late', { n: 1 })
    throw error
  }
}
```

ถ้าไม่มีการแก้ เทสต์นี้ fail บนทุกฐานข้อมูลทุกครั้ง พอแก้แล้วก็ผ่าน ส่วนเทสต์ two-approvals ตอนนี้ส่ง event ที่มาก่อนระหว่างที่ run กำลัง sleep จึงไม่ขึ้นกับจังหวะเวลาแล้วเช่นกัน

การแก้ทั้งสองอยู่ใน [PR #562](https://github.com/maritonx/easy-cms/pull/562) และออกใน 1.61.1 ถ้าใช้ 1.58 ถึง 1.61.0 ให้ตั้งชื่อ event ของการรอ event เดียวกันสองครั้งให้ต่างกัน เช่น `approved.manager` และ `approved.finance` และใส่ `timeout` ให้ทุกการรอ เมื่อถึง timeout run จะหา event อีกรอบก่อนยอมแพ้ event ที่หลุดไปจึงถูกเจอตอนนั้น แทนที่จะไม่ถูกเจอเลย ผมดีใจที่เทสต์เจอทั้งสองตัว ไม่ใช่ระบบอนุมัติการสั่งซื้อของใครสักคน

## สิ่งที่ยังไม่มี

ณ 1.61.0:

- **ยังไม่มี step แบบขนาน** ใช้ `Promise.all` กับ step ไม่ได้ และรอ event หนึ่งในหลายตัวไม่ได้
- **ยังไม่มี child workflow** workflow เริ่มอีกตัวแล้วรอให้จบไม่ได้
- **ยังไม่มี priority หรือ rate limit** ของ run
- **ยังไม่มีงบเวลาบน serverless** run ที่ต้องตามหลาย step จะวิ่งต่อจนถึงการรอครั้งถัดไป ไม่สนว่า function ของคุณมีเวลาจำกัดเท่าไร
- **ยังไม่มีตัวช่วยเทสต์ที่มีนาฬิกาปลอม** ตอนนี้ใช้ `cms.runJobs(new Date(Date.now() + …))` ปลุก sleep และ timeout ราวกับเวลานั้นมาถึงแล้ว และ `await cms.jobs.idle()` เพื่อรอให้งานเสร็จ
- **ยังไม่มีปุ่ม "send event" ในหน้า admin** สำหรับสะกิด run ที่ค้างด้วยมือ

ส่วนข้อจำกัดที่ตั้งใจไว้คือ step เป็น at-least-once, event เก็บไว้ 7 วัน และบน serverless sleep จะตื่นได้ถี่เท่าที่ cron เรียก job runner เท่านั้น

## ลองดู

[คู่มือ workflow](/th/docs/workflows) มี API ครบ และ[คู่มือ jobs](/th/docs/jobs) อธิบาย task queue ที่อยู่ข้างใต้ ถ้าคุณใช้ Temporal หรือ Inngest อยู่แล้ว ผมอยากรู้ว่าคุณจะขาดอะไรถ้าย้ายมาที่นี่ นอกจากที่อยู่ในรายการข้างบน รายการนั้นจะสั้นลงได้ก็เพราะคำตอบแบบนี้ คุยกันได้ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
