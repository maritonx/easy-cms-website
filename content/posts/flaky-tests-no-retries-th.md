---
title: "เทสต์สี่ตัวที่พังเฉพาะบน CI และเหตุผลที่ไม่มีตัวไหนได้ retry"
slug: flaky-tests-no-retries-th
language: th
category: Engineering
publishedAt: 2027-02-25
coverText: "0 retries"
excerpt: "timeout บน runner macOS ที่ CPU ไม่พอ, เทสต์ที่อ่านฐานข้อมูลเร็วไปนิดเดียว, cache ที่หมดอายุระหว่างการรันช้าๆ บน Windows และ race จริงในผลิตภัณฑ์ที่มีแต่ PgBouncer จับได้ แต่ละครั้งคืออะไร แก้อย่างไร และกฎเบื้องหลัง: ไม่มี retry และการรันซ้ำเดียวที่มีทำงานเฉพาะตอน crash"
---
ชุดเทสต์ของ Easy CMS รันบน Linux, macOS และ Windows บน Node 22 และ 24 กับ SQLite, PGlite, Postgres และ Postgres หลัง PgBouncer เป็นที่ที่เทสต์จะพังครั้งหนึ่งแล้วผ่านในครั้งถัดไปได้เยอะมาก

config ของ vitest ทั้ง 32 ไฟล์ใน repository ไม่มี `retry` และไม่เคยมี ใน CI มีการรันซ้ำอยู่อย่างเดียว คือเมื่อ test worker บน Windows ตายด้วย exit code 3221225477 ซึ่งเป็นการ crash ตอนปิดตัวของ native code ใน libSQL script จะรัน package นั้นใหม่ comment ในไฟล์บอกว่าทำไมอันนี้ยอมได้: *ถ้าพังจริง รันซ้ำก็พังอีก* การ crash หลังเทสต์ผ่านครบทุกตัวไม่ใช่ผลของเทสต์

ดังนั้นเมื่อเทสต์พังเฉพาะบน CI ต้องมีคนไปหาว่าทำไม นี่คือสี่ครั้งจากสองเดือนที่ผ่านมา เรียงคร่าวๆ ตามว่าสอนอะไรผมมากแค่ไหน

## 1. timeout บน macOS: เอางานออก

**อาการ** วันที่ 28 พฤศจิกายน job ของ macOS พังด้วย:

```
× loads a TypeScript config that uses defineConfig 98897ms
TestTimeoutError: Test timed out in 90000ms.
 ❯ test/load-config.test.ts:11:3
```

tree ของ commit เดียวกันเพิ่งผ่านบนทุก OS ไปเมื่อไม่กี่นาทีก่อน รันซ้ำก็ผ่าน แล้ววันเดียวกันก็พังอีกที่ 100.9 วินาที

**ทางแก้ที่เห็นชัดๆ** issue ที่ผมเขียนไว้ (#500) มีสองทาง: อุ่น cache ของการ transpile ใน `beforeAll` หรือให้ไฟล์นี้มี timeout ยาวขึ้นเฉพาะบน macOS ทั้งสองทางทำให้สีแดงหายได้

**สาเหตุจริง** เทสต์นี้โหลด config ตัวอย่างที่เขียนด้วย TypeScript แบบเดียวกับโปรเจกต์ของผู้ใช้ ไฟล์ตัวอย่าง import `defineConfig` จาก `../../../src/index.js` คือ source ของ core ก่อนจะโหลด config 20 บรรทัดได้ jiti จึงต้อง transpile core ทั้งหมด ราวร้อยไฟล์ บนเครื่องผมแบบ cache เย็นใช้ 1,698 ms ส่วนเมื่อ import จาก package ที่ build แล้ว แบบที่โปรเจกต์จริงทำ ใช้ 79 ms

runner macOS ของ GitHub มีสาม core Turbo รันชุดเทสต์ของหลาย package พร้อมกัน บางตัวกำลังเปิด PGlite การ transpile แบบ cache เย็นที่กิน CPU หนักๆ เบียดเข้าไประหว่างนั้น จากไม่ถึงสองวินาทีจึงยืดเป็นเกินเก้าสิบวินาที

**การแก้** คือ import บรรทัดเดียว:

```ts
// The built package, as a project's config imports it (tests run after the build): importing
// ../src made jiti transpile all of core's source first, 20x slower, and past the 90s timeout
// on starved macOS CI runners (#500).
import { type Config, defineConfig, isAdmin } from '@easy-cms/core'
```

ตอนนี้เทสต์ใช้ราว 130 ms และทดสอบสิ่งที่ผู้ใช้ทำจริง ส่วนนี้ที่ผมชอบ: แบบเดิมไม่ได้แค่ช้า แต่ยังทดสอบการตั้งค่าที่ไม่มีผู้ใช้คนไหนใช้

**บทเรียน** เมื่อเทสต์ช้าบนแพลตฟอร์มเดียว ให้ถามก่อนว่ามันทำอะไรอยู่ แล้วค่อยถามหาเวลาเพิ่ม timeout ที่ยาวขึ้นเก็บงานไว้และซ่อนต้นทุน ครั้งนี้งานนั้นไม่จำเป็นต้องมีตั้งแต่แรก

## 2. เทสต์ที่อ่านเร็วเกินไป: รอเงื่อนไข

**อาการ** วันที่ 4 พฤศจิกายน เฉพาะบน macOS:

```
× tells each connection about the events it wants, escaped and linked 4951ms
AssertionError: expected false to be true // Object.is equality
 ❯ test/notify.test.ts:214:64
```

**สาเหตุ** plugin notify ส่ง event ของระบบ (เช่น backup ล้มเหลว) ไป Telegram, Slack และอื่นๆ การส่งแต่ละครั้งเป็นแถวที่มีสถานะ เทสต์ตั้ง Telegram ปลอม ยิง event รอจนตัวปลอมได้รับสามข้อความ แล้วเช็กว่าทุกแถวเป็น `sent`

`deliver()` ของ plugin ทำตามลำดับนี้:

```ts
await channel.send(...)          // ตัวปลอมบันทึกการเรียกทันทีที่ request มาถึง
await cms.db.update(... { state: 'sent' } ...)
```

"ได้รับสามข้อความแล้ว" เป็นจริงก่อน "สามแถวเป็น sent" ชั่วขณะหนึ่ง บนเครื่องเร็วเทสต์ไม่เคยตกลงไปในช่องนั้น บน runner ที่ CPU ไม่พอ มันตกลงไป

**การแก้** คือรอสิ่งที่เทสต์ตรวจจริงๆ:

```ts
// The row is marked sent once Telegram has answered: a moment after the message arrives.
await vi.waitFor(async () =>
  expect((await rows(cms)).every((r) => r.state === 'sent')).toBe(true),
)
```

`vi.waitFor` เช็กเงื่อนไขซ้ำจนเป็นจริง ภายในเวลาจำกัด ไม่ใช่การรันเทสต์ซ้ำ และไม่ใช่การ sleep ถ้าแถวไม่เคยเป็น `sent` เทสต์ก็ยังพัง

**บทเรียน** เทสต์ที่รอ A แล้วตรวจ B มี race ทุกครั้งที่ B เกิดหลัง A ให้รอ B และอย่า `await sleep(100)` "เผื่อไว้" sleep แบบตายตัวยาวเกินไปบนเครื่องเร็ว และสั้นเกินไปบนเครื่องช้า

## 3. cache ที่หมดอายุระหว่างรันช้าๆ: ปลอมนาฬิกา

**อาการ** วันที่ 19 พฤศจิกายน บน Windows:

```
expected 6 to be 4
```

หลังผ่านไป 14 วินาที ในเทสต์ที่ตรวจการนับเอกสารของหน้า list

**สาเหตุ** การนับแถวใหม่ทุกครั้งในทุกหน้าของ list ช้าบนตารางใหญ่ Easy CMS จึงใช้ยอดรวมของ query เดียวกันซ้ำไม่กี่วินาที (`countCacheSeconds` ค่าเริ่มต้น 5) เทสต์ตรวจทั้งสองด้าน: เห็นยอดที่ cache ไว้หลังสร้างเอกสารใหม่สองตัว รอให้ cache หมดอายุ แล้วเห็นยอดใหม่ เทสต์ตั้ง cache ไว้ 0.3 วินาทีและรอด้วย `setTimeout(r, 400)`

บน runner Windows ที่ช้า การสร้างสองครั้งใช้เวลาเกิน 0.3 วินาที พอเทสต์ถามยอด "ที่ cache ไว้" cache ก็หมดอายุไปแล้ว ยอดที่ได้จึงเป็นยอดใหม่ เทสต์กำลังวัดความเร็วของ runner

**การแก้** เอาการรอเวลาจริงออกทั้งหมด ในเทสต์ cache อยู่ได้ 60 วินาที และเทสต์เลื่อนเวลาเองแทนการรอ:

```ts
vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 61_000)
```

ก่อนบรรทัดนั้น ยอดต้องมาจาก cache ไม่ว่าเครื่องจะช้าแค่ไหน หลังบรรทัดนั้นต้องเป็นยอดใหม่ ในเทสต์ไม่มีการรอเวลาจริงเหลืออยู่ runner ที่ช้าจึงไม่มีอะไรให้ยืด

**บทเรียน** ถ้าเทสต์เป็นเรื่องเวลา เทสต์ควรเป็นเจ้าของนาฬิกา การรอให้เวลาจริงผ่านไปทำให้ผลขึ้นกับว่าเครื่องยุ่งแค่ไหน

## 4. race จริงที่ PgBouncer จับได้: ทำให้ race เกิดทุกครั้ง

สามเรื่องแรกเป็นบั๊กในเทสต์ เรื่องนี้เป็นบั๊กในตัวผลิตภัณฑ์ และเป็นเหตุผลที่ผมดีใจที่สามเรื่องแรกได้รับการจัดการแบบเดียวกัน แทนที่จะได้ retry

**อาการ** วันที่ 4 ธันวาคม เทสต์ใหม่ของ durable workflow พังใน job ของ PgBouncer: run ที่ควรจบแล้วยังรอ event ที่เทสต์ส่งไปแล้ว นี่คือความล้มเหลวแบบที่ retry ถูกสร้างมาให้กลืน

**สาเหตุ** workflow หยุดรอ event ได้:

```ts
const approval = await step.waitForEvent('approved', { match: { doc: id } })
```

`sendEvent('approved', …)` ทำสองอย่าง: บันทึก event แล้วปลุกทุก run ที่สถานะเป็น `waiting` run ที่รออยู่ เมื่อเริ่มใหม่ก็เจอ event แล้วไปต่อ

ช่องโหว่อยู่ใน run เมื่อถึง `waitForEvent` มันหา event ที่ตรงกัน ยังไม่มี มันจึงหยุด การหยุดคือการบันทึก run เป็น `waiting` ระหว่าง "หาแล้วไม่เจอ" กับ "บันทึกเป็น waiting" run ยังมีสถานะ `running` event ที่ส่งมาในช่วงนั้นถูกบันทึก แต่ `sendEvent` ไม่เจอ run ที่รออยู่ให้ปลุก จากนั้น run ก็บันทึกตัวเองว่ารอ event ที่มาแล้วและผ่านไปแล้ว เมื่อการรอนั้นไม่มี timeout มันก็รอไปตลอด

![สองเส้นเวลา คือ run กับ sendEvent: run หา event แล้วไม่เจอ; sendEvent บันทึก event แล้วหา run ที่รออยู่ ไม่เจอเพราะ run ยัง running; จากนั้น run ถูกบันทึกเป็น waiting และไม่มีใครปลุก หลังแก้ run นับ event อีกครั้งหลังถูกบันทึกเป็น waiting เห็นว่ามีเพิ่มหนึ่งตัว จึงตั้งเวลาให้ตัวเองไปต่อ](/images/blog/flaky-tests-no-retries/diagram-1.th.png)

ผมเดาว่า PgBouncer ในโหมด transaction เพิ่ม latency ให้ทุก query พอที่จะทำให้ช่องนั้นกว้างพอจะโดน บั๊กนี้อยู่มาตั้งแต่ workflow ออกใน 1.58

**การแก้** เมื่อ run หา event มันจำไว้ว่าตอนนั้นมี event ชื่อนี้กี่ตัว หลังถูกบันทึกเป็น waiting มันนับอีกครั้ง ถ้ามากขึ้น แปลว่ามีอะไรมาในช่องนั้น มันจึงตั้งเวลาให้ตัวเองไปต่อ:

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

ตั้งใจใช้การนับแทนการเทียบเวลา workflow เดียวกันรันบนหลาย server ได้ และนาฬิกาของแต่ละเครื่องไม่ตรงกันถึงระดับมิลลิวินาที การนับไม่สนเรื่องนั้น

**เทสต์** คือส่วนที่ผมอยากให้ลอกไปใช้ race ที่เกิดครั้งหนึ่งในสามสิบรอบเป็นเทสต์กันถอยหลังที่ไม่ดี เทสต์นี้จึงไม่รอโชค มันส่ง event ตรงจังหวะที่แย่ที่สุด เมื่อ workflow หยุดรอ Easy CMS จะ throw error พิเศษเพื่อคลายการทำงาน workflow ในเทสต์ catch error นั้น ส่ง event จากใน `catch` (หลังหา ก่อนบันทึก) แล้ว throw ต่อ:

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

ถ้าไม่มีตัวแก้ เทสต์นี้พังทุกครั้ง ทั้งบน SQLite, PGlite และฐานข้อมูลในหน่วยความจำ ไม่ต้องมี PgBouncer ถ้ามีตัวแก้ก็ผ่านทุกครั้ง ตัวแก้อยู่ใน 1.61.1

**บทเรียน** ถ้าบอกได้ว่าช่องโหว่อยู่ตรงไหน ก็ยัด event ลงไปในช่องนั้นได้ เทสต์ที่ชน race โดยตั้งใจมีค่ากว่าการรันกี่รอบก็ได้ที่อาจจะชนโดยบังเอิญ

## ครั้งเดียวที่เราเพิ่ม timeout

เพื่อความยุติธรรมกับอีกฝั่ง: มี timeout 90 วินาทีหนึ่งค่า ใช้กับ `testTimeout` และ `hookTimeout` ของทุก package ใส่ตั้งแต่วันแรกของ CI เพราะ runner macOS บางครั้งใช้เกิน 30 วินาทีแค่เปิด PGlite หรือ libSQL commit บอกสิ่งที่เราเรียนรู้ไว้: *เพิ่ม timeout ทีละ package แค่ย้ายความล้มเหลวไปที่อื่น*

นั่นเป็นข้อความเกี่ยวกับเครื่อง ใช้กับทุกที่พร้อมกัน ไม่ใช่การปะเทสต์ตัวเดียวที่พัง และเป็นเหตุผลที่เรื่องแรกไม่ได้แก้ด้วยตัวเลขที่ใหญ่ขึ้น ขีดจำกัดใจกว้างอยู่แล้ว เทสต์ที่ต้องใช้เกิน 90 วินาทีเพื่อโหลด config กำลังบอกอะไรบางอย่าง

## สิ่งที่เราทำตอนนี้

เมื่อเทสต์พังเฉพาะบน CI คำถามตามลำดับคือ:

1. **พังซ้ำบน commit เดิมไหม** รันซ้ำเพื่อหาคำตอบได้ แต่ไม่ใช่การแก้ และไม่ทำให้ issue หายไป ทั้งสี่เรื่องนี้รันซ้ำทุกเรื่อง
2. **เทสต์รออะไร และตรวจอะไร** ถ้าสองอย่างนี้ต่างกัน นั่นคือ race (เรื่องที่ 2)
3. **ขึ้นกับเวลาจริงไหม** ถ้าใช่ เทสต์ควรเป็นเจ้าของนาฬิกา (เรื่องที่ 3)
4. **ช้าเพราะแพลตฟอร์ม หรือเพราะสิ่งที่มันทำ** เอางานออกก่อนเพิ่มเวลา (เรื่องที่ 1)
5. **ตัวผลิตภัณฑ์มีช่องโหว่แบบเดียวกันได้ไหม** เรื่องที่ 4 ดูเหมือนอีกสามเรื่องทุกอย่างอยู่หนึ่งวัน ถ้าเรามี `retry: 2` มันจะผ่าน ถูกปล่อยออกไป แล้วทำให้ flow อนุมัติของใครสักคนค้างใน production

ข้อสุดท้ายคือเหตุผลทั้งหมดที่ไม่ใช้ retry เทสต์ที่ผ่านบ้างพังบ้างกินเวลา และ retry ช่วยคืนเวลานั้น แต่มันทำได้ด้วยการทำให้ race ในผลิตภัณฑ์ดูเหมือน race ในเทสต์ และคุณจะรู้ว่าเป็นแบบไหนก็ต่อเมื่อมันถูกปล่อยออกไปแล้ว

config ของ CI, script รันซ้ำเฉพาะตอน crash และตัวแก้ทั้งสี่อยู่ใน [repository](https://github.com/maritonx/easy-cms) ถ้าคุณมีเรื่องเทสต์ที่ผ่านบ้างพังบ้างที่สาเหตุทำให้แปลกใจ อยากอ่านครับ ที่ comment ข้างล่าง
