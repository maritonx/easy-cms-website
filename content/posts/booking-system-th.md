---
title: "ระบบจองคิวร้านเสริมสวยจาก config ว่าง: บริการ พนักงาน และการจองที่ซ้อนกันไม่ได้"
slug: booking-system-th
language: th
category: Guide
publishedAt: 2027-01-05
coverText: "no double booking"
excerpt: "หลังบ้านของร้านเสริมสวยหรือคลินิก สร้างทีละขั้นใน config ไฟล์เดียวของ Easy CMS แล้วทำให้ระบบไม่ยอมรับการจองซ้อน hook ให้ข้อความที่หน้าร้านอ่านรู้เรื่อง trigger ของ SQLite กันไว้ได้แม้มีคำขอเข้ามายี่สิบครั้งพร้อมกัน และรายการสิ่งที่คลินิกจริงยังต้องเพิ่ม"
---
ร้านเสริมสวยหรือคลินิกเล็กๆ ต้องการหลังบ้านไม่กี่อย่าง รายการบริการพร้อมเวลาและราคา พนักงานและบริการที่แต่ละคนทำได้ การจองที่ลูกค้าทำจากหน้าเว็บแล้วหน้าร้านเป็นคนยืนยัน และกฎข้อเดียวที่สำคัญกว่าทุกอย่าง: **คนคนเดียวนั่งอยู่สองเก้าอี้พร้อมกันไม่ได้**

Easy CMS มีคู่มือ [Build a booking system](https://easycms.dev/guide/build-a-booking-system) ที่สร้างหลังบ้านแบบนี้จาก config ว่างในเจ็ดขั้น ผมทำตามบน Easy CMS 1.61.3 (ภาพปฏิทินถ่ายบน 1.61.4 ดูข้อ 5) แล้วลองจองช่างคนเดิมซ้ำสองครั้ง ระบบก็รับไว้ทั้งคู่ บทนี้คือเส้นทางตามคู่มือ การตรวจที่ผมเพิ่มเข้าไป สิ่งที่เกิดขึ้นเมื่อมีคำขอยี่สิบครั้งเข้ามาพร้อมกัน และสิ่งที่คลินิกจริงยังต้องการ

ทุกอย่างข้างล่างผมรันวันที่ 8 ธันวาคม 2026 บนเครื่องตัวเอง ผลที่เห็นคัดลอกมาจากการรันครั้งนั้น

## 1. โปรเจกต์ว่างกับ collection สามตัว

```bash
npm create easy-cms@latest salon -- --db sqlite --yes
cd salon
```

ได้ server แบบ standalone บนไฟล์ SQLite พร้อม collection `posts` ตัวอย่าง ผมแทน config ทั้งไฟล์ด้วยขั้นแรกของคู่มือ: บริการที่มีความยาวเป็นนาที พนักงานที่ทำบริการบางอย่าง และการจอง

```ts
collections: [
  {
    slug: 'services',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'minutes', type: 'number', required: true, min: 15 },
      { name: 'price', type: 'number', min: 0 },
    ],
  },
  {
    slug: 'staff',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'services', type: 'relationship', to: 'services', hasMany: true },
    ],
  },
  {
    slug: 'bookings',
    useAsTitle: 'customer',
    fields: [
      { name: 'customer', type: 'text', required: true },
      { name: 'phone', type: 'text', required: true },
      { name: 'service', type: 'relationship', to: 'services', required: true },
      { name: 'staff', type: 'relationship', to: 'staff' },
      { name: 'startsAt', type: 'date', required: true },
      {
        name: 'status',
        type: 'select',
        options: ['requested', 'confirmed', 'done', 'cancelled'],
        defaultValue: 'requested',
      },
      { name: 'notes', type: 'textarea' },
    ],
  },
],
```

`npm run dev -- --port 4102` push schema ให้ (42 คำสั่ง) แล้วผมสร้าง admin ด้วย `npx easy-cms admin:create` ตอนนี้ทุกอย่างต้องล็อกอิน การจองจากหน้าเว็บจึงโดนปฏิเสธ:

```
POST /api/cms/bookings → 401 {"errors":[{"message":"You must be logged in","code":"UNAUTHORIZED"}]}
```

## 2. ใครก็จองได้ แต่มีแค่พนักงานที่เห็นการจอง

ขั้นที่ 2 เปิดประตูสามบาน ใครก็อ่านบริการและพนักงานได้ ฟอร์มบนเว็บจะได้แสดงให้เลือก ใครก็สร้างการจองได้ แต่อ่านการจองได้เฉพาะพนักงานที่ล็อกอินแล้ว:

```ts
{ slug: 'services', access: { read: () => true }, /* … */ },
{ slug: 'staff', access: { read: () => true }, /* … */ },
{
  slug: 'bookings',
  access: { create: () => true, read: ({ user }) => !!user },
  // …
},
```

ถ้าไม่ล็อกอิน `POST /api/cms/bookings` ตอบ 201 ส่วน `GET /api/cms/bookings` ยังตอบ 401 คู่มือบอกว่าการจองใหม่เริ่มเป็น `requested` ซึ่งจริง ถ้าคำขอไม่ได้บอกเป็นอย่างอื่น ผมลองส่ง `"status": "confirmed"` มาโดยไม่มี session มันก็บันทึกเป็น confirmed ให้ ฟอร์มสาธารณะไม่ควรยืนยันการจองของตัวเองได้ ผมจึงให้ field นี้มีกฎสิทธิ์ของมันเอง:

```ts
{
  name: 'status',
  type: 'select',
  options: ['requested', 'confirmed', 'done', 'cancelled'],
  defaultValue: 'requested',
  // The public form can't book itself in as confirmed.
  access: { create: ({ user }) => !!user },
},
```

field ที่ผู้เรียกไม่มีสิทธิ์ตั้งค่าจะถูกตัดออกจาก input คำขอเดิมจึงได้การจองสถานะ `requested` พนักงานยังเปลี่ยนทีหลังได้ เพราะ `update` ไม่ได้จำกัดไว้

## 3. หน้า admin ที่ร้านใช้ได้จริง

ขั้นที่ 3 ถึง 7 ของคู่มือไม่แตะข้อมูลเลย แต่เปลี่ยน admin ทั่วไปให้เป็นของร้าน:

- `timeZone: 'Asia/Bangkok'` และ `admin.calendar` บน bookings: ได้ **ปฏิทิน** ข้างรายการ ตามเวลาร้านไม่ว่า browser จะอยู่เขตไหน
- แบรนด์ (Lotus Salon) และเมนูตามงาน: **การจอง** แล้วตามด้วย **บริการและพนักงาน**
- role `reception` และมุมมองที่บันทึกไว้ **รอยืนยัน**: คำขอตั้งแต่วันนี้ เรียงจากใกล้สุด
- แดชบอร์ด: **รอยืนยัน** **ตั้งแต่วันนี้** **เสร็จเดือนนี้** (เจ้าของร้านเท่านั้น) และ **คิวตั้งแต่วันนี้**
- `admin.home`: reception ล็อกอินแล้วไปที่ปฏิทินของวันนี้เลย

ตรงนี้ผมวาง config ทั้งไฟล์ของคู่มือลงไปทีเดียว dev server โหลดใหม่ให้เองตอนบันทึก พอมีบริการสามอย่าง พนักงานสองคน และการจองสิบรายการ แดชบอร์ดของเจ้าของร้านเป็นแบบนี้:

![แดชบอร์ดของ Lotus Salon สำหรับ admin การ์ดตัวเลข: รอยืนยัน 5, ตั้งแต่วันนี้ 9, เสร็จเดือนนี้ 1 ข้างล่างคือ "คิวตั้งแต่วันนี้" แสดงเวลา บริการ พนักงาน และสถานะ: Pim Arun 8 ธ.ค. 2569 10:00 Haircut Sam Rivera confirmed, Ann Lee 13:00 Colour Maya Chen requested, Tom Baker 15:30 Head massage Sam Rivera requested และอีกห้ารายการ กล่องสีเหลือง "ต้องดูแล" บอกว่ายังไม่ได้ตั้งค่าอีเมล](/images/blog/booking-system/dashboard.th.png)

ตัวเลขนับโดยฐานข้อมูลตาม `where` ใน config และ `$today` คือเที่ยงคืนตาม `timeZone` "วันนี้" จึงเป็นวันนี้ของร้าน กล่องสีเหลืองคือ admin เตือนว่าเว็บนี้ยังส่งอีเมลไม่ได้ ตั้งผู้ให้บริการอีเมลแล้วมันจะหายไป

ล็อกอินเป็น `reception@example.test` แล้วผมไปลงที่ `/admin/collections/bookings?calendar=day&date=2026-12-08` คือมุมมองรายวันของวันนี้ ใช้ได้ แต่ตารางของวันเริ่มที่ 00:00 หน้าแรกที่หน้าร้านเห็นจึงเป็นช่องว่างสิบชั่วโมง ต้องเลื่อนลงไปถึงจะเจอคิว

[บทความ CRM](/blog/crm-from-one-file) อธิบายเรื่อง board มุมมอง และแดชบอร์ดแยกตาม role ไว้ละเอียดกว่านี้ ผมขอหยุดตรงนี้ ส่วนที่น่าสนใจของระบบจองคิวคือกฎ

## 4. จองช่างคนเดิมซ้ำ

พอใส่ config ทั้งไฟล์ของคู่มือแล้ว ผมจอง Sam ตัดผมตอน 10:00 แล้วจอง Sam อีกครั้งตอน 10:00 ให้อีกคน ทั้งสองครั้งไม่ได้ล็อกอิน:

```
POST /api/cms/bookings  {"customer":"Pim Arun", "service":2, "staff":2, "startsAt":"2026-12-09T10:00:00+07:00"}  → 201
POST /api/cms/bookings  {"customer":"Tom Baker", "service":2, "staff":2, "startsAt":"2026-12-09T10:00:00+07:00", "status":"confirmed"}  → 201
```

บันทึกทั้งคู่ และรายการที่สองยังยืนยันตัวเองได้ด้วย เพราะตอนนั้นผมยังไม่ได้ใส่กฎของ `status` ในคู่มือและ template ไม่มีอะไรกันเรื่องนี้ และ Easy CMS เองก็กันไม่ได้ เพราะมันไม่รู้ว่าการจองคืออะไร `unique` บน field ก็ช่วยไม่ได้ การจอง 10:00 กับ 10:30 ไม่ได้มีค่าซ้ำกัน แต่ใช้เวลาซ้ำกัน

กฎนี้จึงต้องเขียนเอง และต้องมีสองอย่างที่ config ของคู่มือยังไม่มี: การจองจบเมื่อไร และที่สำหรับตรวจ

## 5. การจองจบเมื่อไร และการตรวจ

การจองจบเมื่อบริการจบ ตัดผม 45 นาทีตอน 10:00 จบ 10:45 ผมเพิ่ม field `endsAt` ที่ไม่มีใครพิมพ์เอง:

```ts
// Set by the hook below; shown, never typed in.
{ name: 'endsAt', type: 'date', access: { update: () => false } },
```

`update: () => false` ทำให้ช่องนี้อ่านอย่างเดียวใน admin และถูกตัดทิ้งเมื่อส่งมากับคำขอ ปฏิทินก็ใช้ด้วย `calendar: { start: 'startsAt', end: 'endsAt', color: 'status' }` ทำสีผมสองชั่วโมงก็วาดยาวสองชั่วโมง

จากนั้นใส่ hook `beforeChange` บน bookings มันรันหลังตรวจ field และก่อนบันทึก ทุกทางที่เข้ามา: คำขอ REST จากเว็บ ฟอร์มใน admin การลากในปฏิทิน และโค้ดฝั่ง server ของคุณเอง

```ts
import { type BeforeChangeHook, defineConfig, ValidationError } from '@easy-cms/core'

const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number }).id : (v as number))
const timeZone = 'Asia/Bangkok'
const hhmm = (iso: unknown) =>
  new Date(String(iso)).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })

// One booking per staff member at a time. Works out when the booking ends from the service's
// length, and refuses it if it overlaps another of theirs that isn't cancelled.
const noOverlap: BeforeChangeHook = async ({ data, previousDoc, cms }) => {
  const booking = { ...previousDoc, ...data }
  const service = await cms.findById('services', idOf(booking.service), { depth: 0 })
  const start = new Date(String(booking.startsAt))
  const end = new Date(start.getTime() + Number(service?.minutes) * 60_000)
  if (booking.staff && booking.status !== 'cancelled') {
    const { docs } = await cms.find('bookings', {
      where: {
        staff: { equals: idOf(booking.staff) },
        status: { not_equals: 'cancelled' },
        startsAt: { lt: end.toISOString() },
        endsAt: { gt: start.toISOString() },
        ...(previousDoc ? { id: { not_equals: previousDoc.id } } : {}),
      },
      limit: 1,
    })
    const other = docs[0]
    if (other) {
      const who = (other.staff as { name: string }).name
      throw new ValidationError('bookings', [
        { field: 'startsAt', message: `${who} is booked from ${hhmm(other.startsAt)} to ${hhmm(other.endsAt)}` },
      ])
    }
  }
  return { ...data, endsAt: end.toISOString() }
}
```

แล้วใส่ `hooks: { beforeChange: [noOverlap] }` ที่ collection และส่ง `timeZone` ตัวเดียวกันให้ `defineConfig` ข้อความกับ config จะได้ใช้เขตเวลาเดียวกัน

การจองสองรายการซ้อนกันเมื่อต่างฝ่ายต่างเริ่มก่อนอีกฝ่ายจบ `where` ทั้งหมดมีแค่นั้น: พนักงานคนเดียวกัน ไม่ถูกยกเลิก `startsAt < end` และ `endsAt > start` การจองที่จบ 10:45 ไม่ชนกับรายการที่เริ่ม 10:45 เพราะใช้การเทียบแบบไม่รวมเท่ากับ ตอนแก้ไข hook จะไม่นับการจองตัวเอง และอ่าน field ที่ไม่ได้เปลี่ยนจาก `previousDoc`

คำขอชุดเดิม Sam มีคิวตัดผมตั้งแต่ 10:00:

```
Tom, head massage, Sam, 10:30 → 400 {"errors":[{"message":"Sam Rivera is booked from 10:00 to 10:45","field":"startsAt","code":"VALIDATION_ERROR"}]}
Tom, head massage, Sam, 10:45 → 201
```

ข้อความบอกชื่อ field ไว้ admin จึงแสดงไว้ใต้ช่อง **Starts at** ผมเปิดการจองหนึ่งรายการ เลื่อนไป 16:15 ทับคิวตัดผม 16:00 ของ Sam แล้วกด **บันทึก**:

![หน้าแก้ไขการจองของ Jin Park ใน admin ภาษาไทย กล่องสีแดงด้านบนเขียนว่า "แก้ 1 ช่องก่อนบันทึก:" ตามด้วย "Starts at: Sam Rivera is booked from 16:00 to 16:45" ช่อง Starts at 09/12/2026 16:15 มีขอบแดงและข้อความเดียวกันอยู่ข้างใต้ ช่อง Ends at แสดง 17:30 เป็นสีเทา ข้อความด้านบนเขียนว่า "กรุณาแก้ไขช่องที่ทำเครื่องหมายไว้"](/images/blog/booking-system/overlap-error.th.png)

ข้อความยังเป็นภาษาอังกฤษอยู่ในกล่องภาษาไทย เรื่องนี้ผมเล่าต่อในหัวข้อท้ายๆ จากนั้นผมลองกรณีรอบๆ ผ่าน REST ในฐานะ admin:

```
PATCH /bookings/11  {"startsAt": "…16:15+07:00"}   → 400 Sam Rivera is booked from 16:00 to 16:45
PATCH /bookings/10  {"status": "cancelled"}         → 200   (the 16:00 haircut)
PATCH /bookings/11  {"startsAt": "…16:15+07:00"}   → 200   (the slot is free now)
PATCH /bookings/10  {"status": "confirmed"}         → 400 Sam Rivera is booked from 16:15 to 17:00
PATCH /bookings/11  {"endsAt": "…"}                 → 200, endsAt unchanged
```

การจองที่ยกเลิกแล้วคืนเวลาให้ และการดึงกลับมาก็ตรวจใหม่ บรรทัดสุดท้ายคือ error ที่หน้าร้านจะเจอเมื่อลูกค้าที่ยกเลิกไปแล้วโทรกลับมา ข้อความขึ้นใต้ **Starts at** ไม่ใช่ **Status** แปลกนิดหน่อยแต่ก็บอกได้ว่าติดอะไร

ปฏิทินแสดงสัปดาห์ด้วยความยาวจริงแล้ว คิวของ Sam วันที่ 9 สองรายการต่อกันพอดี 16:00 ถึง 16:45 และ 16:45 ถึง 17:30:

![ปฏิทินการจองแบบสัปดาห์ 6 ถึง 12 ธ.ค. 2569 ตั้งแต่ 07:00 การจองแต่ละรายการเป็นแท่งยาวเท่าบริการ: Mali Srisuk 11:00–13:00 และ Ann Lee 13:00–15:00 ทำสี, Pim Arun และ Nok Suda 10:00–10:45 ตัดผม วันพุธ Fah Chai 16:00–16:45 ต่อด้วย Jin Park 16:45–17:30 สีตามสถานะ: เขียว confirmed, น้ำเงิน requested, ส้ม done, ชมพู cancelled](/images/blog/booking-system/week.th.png)

และแบบกำหนดการ พร้อมการ์ดของวันด้านข้าง:

![ปฏิทินการจองแบบกำหนดการของสัปดาห์เดียวกัน เขตเวลา: เวลาอินโดจีน (GMT+7) แต่ละรายการมีเวลาเริ่มและจบ: วันจันทร์ 11:00–11:30 Lukas Weber, วันอังคาร 10:00–10:45 Pim Arun, 13:00–15:00 Ann Lee, 15:30–16:00 Tom Baker, วันพุธ 10:00–10:45 Nok Suda, 11:00–13:00 Mali Srisuk, 16:00–16:45 Fah Chai, 16:45–17:30 Jin Park การ์ดของวันพุธที่ 9 ธันวาคมแสดงสี่รายการเดียวกันพร้อมเวลา และปุ่ม "สร้างในวันนี้"](/images/blog/booking-system/calendar.th.png)

ภาพนี้ถ่ายบน 1.61.4 ส่วนบน 1.61.3 การ์ดของวันแสดงป้ายสีเทา "ฉบับร่าง" ใต้ทั้งสี่รายการ ทั้งที่การจองไม่มีฉบับร่าง ปฏิทินเอา field `status` ของ collection เองไปเป็นสถานะฉบับร่าง 1.61.4 แก้แล้ว รายละเอียดอยู่ตอนท้าย

## 6. สองคนในวินาทีเดียวกัน

การตรวจที่อ่านก่อนแล้วค่อยเขียนมีช่องโหว่: คำขอสองรายการอาจอ่านแล้วเห็นว่าว่างทั้งคู่ แล้วเขียนทั้งคู่ ลูกค้าสองคนบนเว็บกดคิวสุดท้ายของวันเสาร์พร้อมกันคือกรณีนี้พอดี ผมจึงลอง: ส่งคำขอแบบไม่ล็อกอินยี่สิบครั้ง จอง Sam ตอน 13:00 พร้อมกันด้วย `Promise.all`

```
2026-12-14: 1 × 201, 19 × 400
2026-12-15: 1 × 201, 19 × 400
2026-12-16: 1 × 201, 19 × 400
```

ทุกรอบได้การจองหนึ่งรายการ และอีกสิบเก้ารายการถูกปฏิเสธพร้อมเหตุผล ดูเหมือนรับประกันได้ แต่ไม่ใช่ และต้องอ่านโค้ดถึงจะเห็นว่าทำไม

คู่มือเขียนไว้ตรงๆ ว่า hook รันนอก transaction ของฐานข้อมูล ระหว่าง `find` ใน hook ของผมกับการ insert ไม่มีอะไรล็อกไว้ ที่รอดมาได้เพราะ driver ของ SQLite `@libsql/client` กับไฟล์ในเครื่องรันแต่ละคำสั่งแบบ synchronous อยู่หลังฟังก์ชัน `async` คำขอที่ไม่มี I/O จริงๆ ระหว่างตรวจกับ insert จึงรันจนจบก่อนที่ Node จะเริ่มคำขอถัดไป คำขอไม่เคยสลับกันเลย

อะไรก็ตามที่ต้องรอจริงจะเปลี่ยนเรื่องนี้: Postgres ที่อยู่อีกเครื่อง การเรียก HTTP ใน hook หรือ server process ที่สองบนไฟล์เดียวกัน เพื่อจำลองแบบนั้น ผมเพิ่มบรรทัดเดียวใน hook คือหน่วง 50 ms หลัง `find`:

```ts
await new Promise((r) => setTimeout(r, 50)) // a round trip, as to a database server
```

```
2026-12-21: 20 × 201, 0 × 400
2026-12-22: 20 × 201, 0 × 400
```

ช่างคนเดียว เวลาเดียว ยี่สิบคิว hook เป็นที่ที่ถูกสำหรับข้อความ แต่ไม่พอสำหรับการรับประกัน

state machine แบบ pipeline ของ CRM ก็ไม่ช่วยตรงนี้ มันคุมการเปลี่ยนสถานะของเอกสารหนึ่งด้วย compare-and-set บนแถวของเอกสารนั้น แต่การจองซ้อนเกิดระหว่างสองแถว และแถวใหม่ยังไม่มีอยู่เลย

![ซ้าย ข้อมูล: services มี minutes, staff, และ bookings มี startsAt endsAt status กลาง ทุกทางที่เข้ามา (ฟอร์มบนเว็บผ่าน REST ฟอร์มใน admin ลากในปฏิทิน Local API) ผ่านการตรวจ field แล้วเข้า hook beforeChange ชื่อ noOverlap ซึ่งตั้ง endsAt จาก minutes ของบริการ และหาการจองของพนักงานคนเดียวกันที่ไม่ถูกยกเลิก ที่เริ่มก่อนเวลาจบและจบหลังเวลาเริ่ม ถ้าเจอ ตอบ 400 VALIDATION_ERROR "Sam Rivera is booked from 16:00 to 16:45" ขึ้นใต้ช่อง Starts at ขวา hook อยู่นอก transaction สองคำขออาจหาไม่เจอทั้งคู่ พอหน่วง 50 ms เข้าได้ 20 จาก 20 trigger ของ SQLite บน INSERT และ UPDATE โยน error ถ้าแถวซ้อน แข่งกันแบบเดิมได้ 1 × 201 และ 19 × 500 บน Postgres ใช้ exclusion constraint ได้ผลแบบเดียวกัน](/images/blog/booking-system/diagram-1.th.png)

## 7. การรับประกันในฐานข้อมูล

ที่เดียวที่ "ตรวจแล้วเขียน" แยกออกจากกันไม่ได้คือข้างในการเขียนเอง ใน SQLite นั่นคือ trigger มันรันเป็นส่วนหนึ่งของ `INSERT` ระหว่างที่ฐานข้อมูลถือ write lock ตัวเดียวของมันอยู่ จึงไม่มีการเขียนอื่นแทรกระหว่างการตรวจกับแถวใหม่ได้ Easy CMS ให้ใส่ SQL ของคุณเองเป็น migration:

```bash
npx easy-cms migrate:create init                    # the schema, if you haven't yet
npx easy-cms migrate:create no-double-booking --empty
```

คำสั่งที่สองเขียนไฟล์ `…_no_double_booking.sql` ว่างๆ ให้ ผมเติมแบบนี้:

```sql
CREATE TRIGGER bookings_no_overlap_insert
BEFORE INSERT ON ecms_bookings
WHEN NEW.staff IS NOT NULL AND NEW.status IS NOT 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'bookings: overlaps another booking of this staff member')
  WHERE EXISTS (
    SELECT 1 FROM ecms_bookings b
    WHERE b.staff = NEW.staff AND b.status IS NOT 'cancelled'
      AND b.starts_at < NEW.ends_at AND b.ends_at > NEW.starts_at
  );
END;
--> statement-breakpoint
CREATE TRIGGER bookings_no_overlap_update
BEFORE UPDATE OF staff, starts_at, ends_at, status ON ecms_bookings
WHEN NEW.staff IS NOT NULL AND NEW.status IS NOT 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'bookings: overlaps another booking of this staff member')
  WHERE EXISTS (
    SELECT 1 FROM ecms_bookings b
    WHERE b.staff = NEW.staff AND b.id <> NEW.id AND b.status IS NOT 'cancelled'
      AND b.starts_at < NEW.ends_at AND b.ends_at > NEW.starts_at
  );
END;
```

วันที่เก็บเป็นข้อความ ISO แบบ UTC รูปแบบเดียวกันหมด เทียบเป็นข้อความก็คือเทียบเวลา บนฐานข้อมูลใหม่ `npx easy-cms migrate` พิมพ์ `Applied 2 migration(s).` และการ insert ที่ซ้อนกันตรงๆ เข้า SQLite โดนปฏิเสธ:

```
Error: stepping, bookings: overlaps another booking of this staff member (19)
```

ตอนพัฒนา schema ถูก push ไม่ได้ migrate บนฐานข้อมูล dev ผมจึงรัน SQL ชุดเดียวกันหนึ่งครั้งด้วย `sqlite3` push schema อีกสองครั้งหลังจากนั้น (เพิ่มและลบ field บน bookings) trigger ก็ยังอยู่

แข่งกันแบบเดิม โดยยังหน่วง 50 ms ใน hook:

```
2026-12-23: 1 × 201, 0 × 400, other: 500 × 19
2026-12-24: 1 × 201, 0 × 400, other: 500 × 19
```

ได้การจองหนึ่งรายการเสมอ อีกสิบเก้าได้ 500 เพราะ Easy CMS ไม่รู้ว่า error จาก trigger หมายถึงอะไร ผมรัน server ด้วย `NODE_ENV=production` เพื่อดูว่า browser ของลูกค้าจะได้อะไร:

```json
{"errors":[{"message":"Internal Server Error","code":"INTERNAL_SERVER_ERROR"}]}
```

นี่คือสิ่งที่แลกกัน hook ตอบการชนเกือบทุกครั้งด้วยประโยคที่หน้าร้านอ่านรู้เรื่อง trigger จับกรณีหายากที่หลุดมา ด้วย error ทั่วไปที่ฟอร์มจองควรแปลงเป็น "เวลานี้เพิ่งมีคนจองไป เลือกเวลาอื่นนะคะ" ถ้าไม่หน่วงและมี SQLite server เดียว ผมไม่เคยเห็น 500 เลย

ข้อควรระวังสองข้อ log ของ server สำหรับ 500 พวกนั้นแสดง `insert` ที่ล้มพร้อมค่าทั้งหมด รวมชื่อและเบอร์โทรของลูกค้า แต่ไม่มีข้อความของ trigger และ Easy CMS ดูแลแค่คอลัมน์ของตารางตัวเอง ถ้าวันหน้าการเปลี่ยน config ทำให้มันสร้าง `ecms_bookings` ใหม่ ให้เช็กว่า trigger ยังอยู่ (`select name from sqlite_master where type = 'trigger'`)

บน Postgres การรับประกันแบบเดียวกันคือ exclusion constraint `EXCLUDE USING gist (staff WITH =, tstzrange(starts_at, ends_at) WITH &&)` กับ extension `btree_gist` เขียนใน migration แบบ `--empty` เหมือนกัน ผมไม่ได้รันส่วนนี้

## ทางลัด: template

config ทั้งไฟล์ของคู่มือเป็น template ด้วย และเป็นไฟล์เดียวกันทุกไบต์:

```bash
npm create easy-cms@latest my-salon -- --template booking --yes
cd my-salon && npm run seed
```

บนเครื่องผมใช้ 46 วินาที ส่วนใหญ่คือ `npm install` seed push schema เพิ่มบริการสาม พนักงานสอง และการจองห้ารายการใกล้ๆ วันนี้ ("Added 10 sample documents.") และผู้ใช้ role ละคน `admin@example.com` กับ `reception@example.com` เป็นทางที่เร็วที่สุดที่จะได้เห็น admin แต่มันคือ config ของคู่มือ ช่องโหว่จึงเหมือนกัน: ไม่มี `endsAt` ไม่มีการตรวจจองซ้อน และฟอร์มสาธารณะยืนยันการจองตัวเองได้ หัวข้อ 2, 5 และ 7 ใช้กับมันได้ทันที

## สิ่งที่คลินิกจริงยังต้องมี

คู่มือบอกตรงๆ ว่านี่คือหลังบ้านในสามสิบนาที นี่คือสิ่งที่ผมจะเพิ่มก่อนให้คลินิกใช้จริง ส่วนใหญ่ผมลองแล้ว:

- **เวลาเปิดร้านและกะงาน** Sam รับคิวตัดผมตอนตีสามได้ ระบบไม่รู้ว่าร้านเปิดกี่โมง ใครทำงานวันไหน หรือวันหยุด ที่ที่เหมาะคือ hook ตัวเดิม: global `hours` หรือ collection `shifts` แล้ว `find` อีกครั้ง
- **พนักงานที่ทำบริการนั้นได้** พนักงานแต่ละคนมีรายการบริการ แต่ไม่มีอะไรใช้รายการนั้น Maya ถูกจองนวดศีรษะซึ่งเธอไม่ได้ทำ เพิ่มการตรวจใน hook อีกข้อ
- **การจองที่ไม่ระบุพนักงาน** `staff` ไม่บังคับ การจองแบบ "ใครว่างก็ได้" จึงข้ามการตรวจไปเลย ผมจองหนึ่งรายการเวลาเดียวกับ Pim ได้ จะทำให้บังคับ หรือให้หน้าร้านเลือกคนตอนยืนยันก็ได้
- **เขตเวลาของข้อมูลขาเข้า** `timeZone` ทำให้ admin ปฏิทิน และ `$today` ถูกต้อง แต่ไม่ได้กำหนดว่า API อ่านวันที่ที่ไม่มี offset อย่างไร บนเครื่องผม (+07) `"2026-12-15T10:00"` ถูกเก็บเป็น 10:00 เวลาไทย แต่พอเปิด server ด้วย `TZ=UTC` ข้อความเดียวกันกลายเป็น 10:00 UTC ซึ่งคือ 17:00 ที่ร้าน ให้ฟอร์มส่ง offset (`+07:00`) หรือ UTC มาเสมอ
- **เวลาเผื่อ** ทำสีจบ 13:00 แล้วตัดผม 13:00 กับช่างคนเดิมได้ ร้านจริงอยากได้ 10–15 นาทีไว้เก็บของ เพิ่มเข้าไปที่ `end` ทั้งใน hook และ trigger
- **แจ้งเตือนและยืนยัน** คู่มือแนะนำ hook `afterChange` หรือ task สำหรับส่ง SMS ตอนยืนยัน และ workflow ที่รอจนถึงวันก่อนนัดเพื่อเตือน ผมไม่ได้ลองทั้งสองอย่าง
- **ลูกค้า** ลูกค้าคือชื่อกับเบอร์โทรในแต่ละการจอง ไม่มีประวัติ ไม่มีนับครั้งที่ไม่มา ไม่มีความยินยอม สำหรับคลินิกในไทยนี่คือข้อมูลส่วนบุคคลตาม PDPA collection `customers` ที่มีสิทธิ์ระดับ field และกฎการเก็บรักษาข้อมูลคือจุดเริ่ม
- **ตัวฟอร์มสาธารณะ** `create` แบบไม่ล็อกอินเชิญบอตเข้ามา config ของโปรเจกต์ตั้งต้นมี `rateLimit: {}` (300 คำขอต่อนาทีต่อ IP) แต่ config ของคู่มือที่เขียนจากศูนย์ไม่มี ใส่กลับเข้าไป แล้วเพิ่มการกันบอตที่ฟอร์ม

## จุดที่ยังไม่เรียบร้อย

- **"ฉบับร่าง" บนทุกการจองในปฏิทิน บน 1.61.3** การ์ดของวันข้างปฏิทินแสดงป้ายสีเทา **ฉบับร่าง** (ภาษาอังกฤษคือ **Draft**) ใต้ทุกการจอง ทั้งที่ bookings ไม่มีฉบับร่าง ปฏิทินถือว่า `status` ที่เป็นข้อความคือสถานะฉบับร่างเสมอ และ select field ของ collection นี้บังเอิญชื่อ `status` 1.61.4 แก้แล้ว ปฏิทินเก็บสถานะไว้เฉพาะ collection ที่มีฉบับร่าง ถ้ายังใช้ 1.61.3 เปลี่ยนชื่อ field เป็น `state` ก็เลี่ยงได้
- **ข้อความจองซ้อนยังเป็นภาษาอังกฤษใน admin ภาษาไทย** `ValidationError` เก็บข้อความเป็นสตริงธรรมดา และ hook ไม่รู้ภาษาของผู้ใช้ หน้าร้านจึงอ่าน "Sam Rivera is booked from 16:00 to 16:45" ในกล่อง **แก้ 1 ช่องก่อนบันทึก**
- **ชื่อ field เป็นภาษาอังกฤษใน admin ภาษาไทยด้วย** เพราะคู่มือให้ชื่อไทยกับกลุ่มเมนู แต่ไม่ได้ให้กับ collection และ field ใส่ `label: { en: 'Starts at', th: 'เวลาเริ่ม' }` ทีละ field ก็หาย และปุ่มอย่าง **เพิ่มBooking** หรือช่อง **ค้นหาจากCustomer** จะอ่านเป็น **เพิ่มการจอง** และ **ค้นหาจากลูกค้า**

## สรุปทั้งหมด

1. `npm create easy-cms@latest salon -- --db sqlite --yes` แล้วทำตามเจ็ดขั้นของคู่มือ หรือใช้ `--template booking` ได้ครบทั้งเจ็ดในทีเดียว
2. ใส่กฎสิทธิ์ให้ `status` คือ `create: ({ user }) => !!user` ฟอร์มสาธารณะจะได้ยืนยันตัวเองไม่ได้
3. เพิ่ม `endsAt` แบบอ่านอย่างเดียว และ `end: 'endsAt'` ในปฏิทิน
4. เพิ่ม hook `noOverlap`: ตั้ง `endsAt` จาก minutes ของบริการ และปฏิเสธการจองซ้อนพร้อมข้อความใต้ **Starts at**
5. เพิ่ม trigger ใน migration `migrate:create … --empty` ให้ฐานข้อมูลปฏิเสธสิ่งที่ hook มองไม่ทัน
6. ให้ฟอร์มจองส่งวันที่พร้อม offset และแปลง 500 เป็น "เวลานี้เพิ่งมีคนจองไป"
7. จากนั้นค่อยใส่กฎของคลินิกเอง: เวลาเปิด ใครทำอะไรได้ เวลาเผื่อ การแจ้งเตือน

hook ใช้ไม่กี่สิบบรรทัด การรู้ว่ามันไม่พอใช้คำขอยี่สิบครั้งกับ `setTimeout` บรรทัดเดียว ถ้าคุณสร้างระบบจองคิวบน Easy CMS ลองยิงทดสอบแบบนี้กับระบบของคุณก่อนที่ลูกค้าจะเป็นคนเจอ
