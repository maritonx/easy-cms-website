---
title: "เมื่อ CMS ทำให้ไม่ได้: ทางออกหกทางในร้านซ่อมมือถือ และวิธีย้ายออกไปทั้งหมด"
slug: escape-hatches-th
language: th
category: Guide
publishedAt: 2026-12-29
coverText: "6 escape hatches"
excerpt: "ถ้า Easy CMS ทำสิ่งที่เราต้องการไม่ได้ จะเกิดอะไรขึ้น ผมทำร้านซ่อมเล็กๆ เจอข้อจำกัดจริงหกจุด แล้วใช้ escape hatch หนึ่งทางต่อหนึ่งจุด ได้แก่ hook, กฎสิทธิ์, endpoint ของเราเองสองตัว, SQL ตรงๆ และหน้า admin ของเราเอง ตามด้วยสิ่งที่หนีไม่พ้น และวิธีเอาข้อมูลออกไป"
---
CMS ทุกตัวมีจุดที่ทำสิ่งที่เราต้องการไม่ได้ คำถามคือถึงจุดนั้นแล้วเราทำอะไรได้บ้าง จะเปิด issue แล้วรอ จะบิดโครงสร้างเนื้อหาจนเจ็บ หรือจะเขียนส่วนนั้นเอง

Easy CMS เลือกทางสุดท้าย ในคู่มือมีหน้าชื่อ [Escape hatches](https://easycms.dev/th/guide/escape-hatches) ที่รวบรวมทุกจุดที่ TypeScript ของเราเข้ามาทำงานแทนได้ ในโปรเจกต์เดียวกัน ใช้ผู้ใช้ บทบาท และข้อมูลชุดเดียวกัน ผมอยากรู้ว่าใช้จริงแล้วเป็นอย่างไร เลยทำเว็บเล็กๆ ที่ใกล้ของจริง ชนข้อจำกัดจริง แล้วใช้ทางออกหนึ่งทางต่อหนึ่งข้อจำกัด

เว็บนี้เป็นร้านซ่อมมือถือและโน้ตบุ๊ก มีใบงานซ่อม ช่างสองคน และเจ้าของร้าน ผมรันทั้งหมดบน Easy CMS 1.61.6 กับ SQLite ในเครื่องตัวเอง ผลลัพธ์ทุกอย่างข้างล่างมาจากการรันครั้งนั้น รวมถึงส่วนที่พังด้วย พอ 1.62.0 และ 1.63.0 ออก ผมอัปเกรดร้านเดิมเป็น 1.63.0 แล้วเปิดหน้าจอดูอีกรอบ hook, access rule และหน้า admin ของผมทำงานเหมือนเดิม จากนั้น 1.64.1 เปลี่ยนสามเรื่องที่บทความนี้แสดง: ค่าที่ชนกันใน field แบบ unique ได้ `400` แทน `500`, error ของ query ที่พังบอกสาเหตุแล้ว และการเปิด server ตอนพัฒนาไม่ทำให้ `migrate` ใช้ไม่ได้อีก ผมสร้างร้านใหม่บน 1.64.1 แล้วรันส่วนเหล่านั้นซ้ำ ตรงไหนที่คำตอบเปลี่ยน จะมีให้ดูทั้งสองแบบ

## 1. ร้านซ่อม

```bash
npm create easy-cms@latest repair-shop -- --db sqlite --yes
cd repair-shop
npx easy-cms admin:create --email admin@example.test --name Admin
```

มี collection เดียวคือ `tickets` (ใบงานซ่อม) เก็บชื่อเครื่อง ลูกค้าและเบอร์โทร ช่าง (relationship ไปที่ `users`) สถานะ อะไหล่ที่ใช้ (array ของชื่อกับราคาทุน) ค่าแรง และยอดรวม บทบาทมีสองแบบ: `auth: { roles: ['admin', 'tech'] }`

สิ่งแรกที่ผมต้องการยังไม่ใช่ทางออกด้วยซ้ำ ยอดรวมคืออะไหล่บวกค่าแรง ซึ่ง config ทำเองได้ด้วย [computed field](/th/blog/computed-fields-th):

```ts
{
  name: 'total',
  type: 'number',
  computed: {
    mode: 'stored',
    deps: ['parts', 'labour'],
    compute: ({ data }) =>
      (data.parts ?? []).reduce((sum, row) => sum + num(row.cost), 0) + num(data.labour),
  },
},
```

นี่คือบทเรียนแรก: ดู config ให้ครบก่อนจะหยิบโค้ด ทุกอย่างข้างล่างคือสิ่งที่ config บอกเองไม่ได้

## 2. ทางออกที่ 1: hook ที่ออกเลขใบงาน

ลูกค้าต้องบอกเลขใบงานที่หน้าร้านได้ เช่น `R-2612-0007` คือปีและเดือน ตามด้วยลำดับในเดือนนั้น ไม่มี field ชนิดไหนทำแบบนี้ได้ เพราะเลขถัดไปขึ้นกับเอกสารอื่น งานนี้จึงเป็นของ hook `beforeChange`

เวอร์ชันแรกของผมอ่านเลขที่มากที่สุดด้วย `cms.sql` แล้วบวกหนึ่ง ตั้ง field เป็น `unique: true` และปิดไม่ให้ส่งค่าเข้ามาด้วยสิทธิ์ราย field เพื่อไม่ให้ใครพิมพ์เลขเอง:

```ts
{ name: 'number', type: 'text', unique: true,
  access: { create: () => false, update: () => false }, admin: { position: 'sidebar' } },
```

ผ่าน REST ใช้ได้ เลขที่ client ส่งมาถูกทิ้ง ผมส่ง `R-2612-0001` ไปแต่ได้ `R-2612-0007` กลับมา สร้างห้าใบพร้อมกันผ่าน REST ก็ได้เลขไม่ซ้ำกันทั้งห้าใบ บน 1.64.1 ลอง 10, 20 และ 50 ใบพร้อมกันก็เหมือนกัน request ไม่เคยซ้อนกันพอจะชน

จากนั้นผมสร้างสิบใบพร้อมกันผ่าน Local API ใน process เดียว บน 1.61.6 ได้:

```
ok     R-2612-0013
failed Error  SQLITE_CONSTRAINT: UNIQUE constraint failed: ecms_tickets.number
failed Error  SQLITE_CONSTRAINT: UNIQUE constraint failed: ecms_tickets.number
… (ล้มเก้าใบ)
```

บน 1.64.1 ทดสอบแบบเดียวกันในร้านที่สร้างใหม่ ได้:

```
ok     R-2612-0012
failed ValidationError 400 Invalid data for "tickets": number: must be unique
failed ValidationError 400 Invalid data for "tickets": number: must be unique
… (ล้มเก้าใบ ทุกใบมี errors [{"field":"number","message":"must be unique","rule":"unique"}])
```

error เปลี่ยน แต่ race ยังอยู่ ทั้งสิบใบอ่าน "เลขที่มากที่สุด" ตัวเดียวกันก่อนที่ใบไหนจะบันทึก เรื่องนี้มีในคู่มือถ้าตั้งใจหา: hook ทำงานนอก transaction ของฐานข้อมูล ในโค้ด การ create ผ่านสิทธิ์ราย field, `beforeValidate`, computed field, การตรวจข้อมูล, `beforeChange` แล้วจึง insert ทุกขั้นเป็น await การบันทึกอื่นจึงแทรกเข้ามาระหว่างนั้นได้ การตรวจ `unique` เกิดตอนตรวจข้อมูล ก่อนที่ hook ของผมจะตั้งเลข สิ่งเดียวที่จับการชนได้คือ unique index ของฐานข้อมูล

บน 1.61.6 error จาก index ออกมาเป็น `Error` ธรรมดา ตั้งแต่ 1.64.1 Easy CMS แปลงมันเป็น `ValidationError` ตัวเดียวกับที่การตรวจก่อนบันทึกให้ คือ `400` บอก field และมี `rule: 'unique'` ถ้าจะดูผ่าน REST ผมต้องทำให้ request ซ้อนกันก่อน เลยใส่การหน่วง 50 ms หลัง hook อ่านเลข (เฉพาะการทดสอบนี้) แล้วส่งห้าใบพร้อมกัน บน 1.64.1 ได้:

```
201 R-2612-0114
400 {"errors":[{"message":"must be unique","field":"number","code":"VALIDATION_ERROR","rule":"unique"}]}
… (400 สี่ใบ)
```

ทดสอบแบบเดียวกันบน 1.61.6 ได้ `500` สี่ใบ ตอนพัฒนา body เป็นคำสั่ง insert ที่พังพร้อมค่าที่ส่งไป แต่ไม่มีสาเหตุ:

```
500 {"errors":[{"message":"Failed query: insert into \"ecms_tickets\" (…) values (…) returning \"id\"\nparams: …,R-2612-0007,REST slow 2,,,,received,,0","code":"INTERNAL_SERVER_ERROR"}]}
```

`400` ที่บอก field ดีกว่า `500` ก็จริง แต่การบันทึกก็ยังถูกปฏิเสธอยู่ดี แถมชี้ไปที่ `number` ซึ่งไม่มีใครพิมพ์เองได้ ลูกค้าที่หน้าร้านก็ยังไม่ได้ใบงาน

ทางแก้คือเอาเลขด้วยคำสั่งเดียวที่ใช้ร่วมกันไม่ได้ ซึ่งต้องมีตารางของเราเอง หน้า escape hatches บอกวิธีไว้: เขียนลงใน migration เปล่า และไม่ใส่ prefix `ecms_` เพราะ Easy CMS ไม่แตะตารางที่ไม่มี prefix นี้

```bash
npx easy-cms migrate:create init
npx easy-cms migrate:create ticket-counter --empty
```

```sql
-- Our own table: Easy CMS never touches tables without its prefix.
CREATE TABLE ticket_counters (month text PRIMARY KEY, last integer NOT NULL)
```

`easy-cms migrate` ไม่ยอมรันกับฐานข้อมูลตอนพัฒนาของผม:

```
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

1.64.1 ก็ตอบแบบเดียวกันทุกคำ ฐานข้อมูลนั้นสร้างด้วย schema push จึงรับ migration ไม่ได้อยู่ดี ก็สมเหตุสมผล พอมีตารางของเราเองแล้ว ฐานข้อมูลตอนพัฒนาก็ต้องสร้างจาก migration เหมือนกัน ผมเริ่มฐานข้อมูลใหม่ (`Applied 2 migration(s).`)

บน 1.61.6 ฐานข้อมูลนี้กลับไปติดปัญหาเดิมได้ง่ายๆ แค่เปิด server ตอนพัฒนาบนฐานข้อมูลนี้ ก็มีการบันทึกว่าทำ schema push แล้ว ทั้งที่ไม่มีอะไรต้อง push หลังจากนั้น `migrate` ก็ปฏิเสธด้วยข้อความข้างบน บน 1.64.1 การเปิดตอนพัฒนาไม่แตะฐานข้อมูลนี้ถ้า config ตรงกับ migration หลังเปิดแล้ว `easy-cms migrate` ยังบอกว่า `No pending migrations.` ถ้า config ไม่ตรง มันยัง push อยู่ แต่เตือนก่อน ผมลองเพิ่ม field `notes` ดู:

```
[easy-cms] Schema push on a database set up by migrations (1 statements): `easy-cms migrate` refuses it from now on. Run with NODE_ENV=production to use migrations here, or migrate:create for these changes.
```

ดังนั้นแก้ config แล้วให้รัน `migrate:create` และ `migrate` ก่อนเปิด server ผมลองทำตามลำดับนี้ การเปิดตอนพัฒนาก็ไม่เจออะไรต้อง push และ `migrate` ยังใช้ได้ จากนั้นผมเปลี่ยน hook เป็น:

```ts
async ({ data, operation, cms }) => {
  if (operation !== 'create') return data
  const now = new Date()
  const month = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`
  // One statement takes the next number, so two saves at once can't get the same one.
  const [row] = await cms.sql<{ last: number }>`
    insert into ticket_counters (month, last) values (${month}, 1)
    on conflict (month) do update set last = ticket_counters.last + 1
    returning last`
  return { ...data, number: `R-${month}-${String(row.last).padStart(4, '0')}` }
},
```

ทดสอบสิบใบพร้อมกันแบบเดิม ได้ `R-2612-0001` ถึง `R-2612-0010` บันทึกครบทุกใบ

ใน list เดียวกันผมใส่ hook อีกตัว: ใบงานจะเป็น **collected** (ลูกค้ารับของแล้ว) ไม่ได้ถ้ายังไม่มีราคา นี่เป็นกฎที่ข้ามสอง field ส่วนการตรวจข้อมูลของ config ทำทีละ field:

```ts
({ data, previousDoc }) => {
  const status = data.status ?? previousDoc?.status
  const total = data.total ?? previousDoc?.total
  if (status === 'collected' && !total)
    throw new ValidationError('tickets', [{ field: 'status', message: 'Add the parts or labour before it is collected' }])
  return data
},
```

ตอน update `data` เป็นเอกสารทั้งก้อนตามที่จะบันทึกอยู่แล้ว `previousDoc` ในกฎนี้จึงเป็นแค่ค่าสำรอง (คู่มือเรื่อง hook เคยบอกว่า `data` มีแค่ค่าที่เปลี่ยน จนถึง 1.62.0 ซึ่งผิดที่เอกสาร ผมลองแล้ว 1.61.6 ก็ส่งเอกสารทั้งก้อนมาเหมือนกัน) ส่วน `total` ที่เป็น computed field มีอยู่ใน `data` แล้วตอน `beforeChange` ทำงาน ผมลองแล้ว ใบงานใหม่ที่มีค่าแรง 250 และสถานะ collected บันทึกได้

ลำดับของ hook มีผล ถ้าให้ hook ออกเลขทำก่อน การบันทึกที่ถูกปฏิเสธจะกินเลขไปแล้ว ใบถัดไปได้ `0009` ส่วน `0008` หายไปเลย พอสลับให้กฎทำก่อน การบันทึกที่ถูกปฏิเสธก็ไม่กินเลข แต่ถ้าการบันทึกไปล้มทีหลังที่ฐานข้อมูล เลขก็ยังข้ามได้อยู่ดี ถ้าฝ่ายบัญชีต้องการเลขที่ไม่ขาดช่วงเลย ตัวนับที่อยู่นอก transaction รับประกันให้ไม่ได้

หน้า admin แสดง error ของ hook ไว้ข้าง field เหมือน error ของมันเอง:

![หน้าแก้ไขใบงาน R-2612-0006 ในหน้า admin ภาษาไทย เป็น Lenovo ThinkPad ของลูกค้าชื่อ Dao ไม่มีอะไหล่และค่าแรง ตั้ง Status เป็น collected แล้วกดบันทึก มี toast ว่า "กรุณาแก้ไขช่องที่ทำเครื่องหมายไว้" กล่องสีแดงด้านบนเขียนว่า "แก้ 1 ช่องก่อนบันทึก:" ลิงก์ Status ไปยังข้อความ "Add the parts or labour before it is collected" และใต้ช่อง Status มีข้อความเดียวกันเป็นสีแดง ทางขวาใต้ รายละเอียด ช่อง Number แสดง R-2612-0006 เป็นสีเทา](/images/blog/escape-hatches/edit-error.th.png)

ในหน้า admin ภาษาไทย ทุกอย่างรอบๆ เป็นภาษาไทยหมด แต่ข้อความของผมยังเป็นอังกฤษ error หนึ่งตัวมี `message` เป็นข้อความเดียว มีแค่การตรวจในตัวเท่านั้นที่ส่งชื่อกฎมาให้ admin แปลเองได้ ตั้งแต่ 1.64.1 `unique` ก็เป็นหนึ่งในนั้น ไม่ว่าการตรวจก่อนบันทึกหรือฐานข้อมูลจะเป็นตัวจับได้ หน้า admin ภาษาไทยจะขึ้นว่า มีรายการอื่นใช้ค่านี้แล้ว (อ่านจากคำแปลของ admin ภาพในบทความนี้ไม่มีภาพไหนที่มี error เรื่อง unique) ถ้าคนแก้เนื้อหาอ่านภาษาไทย ข้อความของเราเองก็เขียนเป็นภาษาไทยไปเลย

## 3. ทางออกที่ 2: กฎสิทธิ์ที่คืน `where`

ช่างควรเห็นแค่ใบงานของตัวเอง `true` หรือ `false` บอกแบบนั้นไม่ได้ แต่ฟังก์ชันสิทธิ์ที่คืน `where` บอกได้:

```ts
const ownTickets = ({ user }) =>
  !user ? false : user.role === 'admin' ? true : { technician: { equals: user.id } }

access: { read: ownTickets, update: ownTickets, create: isStaff, delete: isAdmin },
```

เข้าระบบเป็น Nok แล้วเรียกผ่าน REST:

```
GET /tickets as Nok: 200 totalDocs 4 R-2612-0010 (tech 2), R-2612-0005 (tech 2), R-2612-0003 (tech 2), R-2612-0001 (tech 2)
GET /tickets/2 (Ploy's) as Nok: 404 {"errors":[{"message":"No document with id \"2\" in \"tickets\"","code":"NOT_FOUND"}]}
PATCH /tickets/2 as Nok: 404
GET /tickets?where[technician][equals]=3 as Nok: 200 totalDocs 0
```

ใบงานที่เขาอ่านไม่ได้ตอบ `404` เหมือนใบที่ไม่มีอยู่จริง และหน้า admin ก็เป็นแค่ client อีกตัวของ API เดียวกัน รายการของเขาจึงมีแต่ใบงานของเขา (ภาพนี้ถ่ายทีหลังเล็กน้อย หลังมีใบงานของเขาเพิ่มอีกใบ):

![รายการ Tickets ในหน้า admin ภาษาไทย เข้าระบบเป็น Nok (มุมล่างเขียนว่า NO) "5 รายการ" ได้แก่ R-2612-0012, 0005, 0003, 0010 และ 0001 ทุกใบมีช่างเป็น nok@example.test สถานะ repairing และ collected พร้อมยอดรวม ด้านบนมีปุ่ม ส่งออก CSV และ เพิ่ม Ticket เมนูมีแค่ Tickets 5 ไม่มี รายงานร้านซ่อม](/images/blog/escape-hatches/nok-list.th.png)

แล้วผมก็เจอรู Nok แก้ใบงานของตัวเองได้ เขาจึงเปลี่ยนช่างของใบงานได้ด้วย:

```
PATCH /tickets/5 {technician: 3} as Nok: 200 3
GET /tickets/5 as Nok afterwards: 404
```

`where` ของ `update` ตรวจเอกสารตามที่เป็นอยู่ ไม่ใช่ตามที่จะเป็นหลังแก้ เขายกใบงานให้ Ploy แล้วใบงานก็หายจากรายการของเขา ทางแก้คือใส่สิทธิ์ราย field ให้ `technician`: ทุกคนในทีมตั้งได้ตอนสร้างใบงานใหม่ แต่เปลี่ยนทีหลังได้เฉพาะ admin

```ts
access: { create: () => true, update: ({ user }) => user?.role === 'admin' },
```

ส่ง request เดิมอีกครั้งได้ `200` แต่ช่างยังเป็น `2` เหมือนเดิม field ที่เราแก้ไม่ได้จะถูกเมิน ไม่ได้ถูกปฏิเสธ

อีกครึ่งของทางออกนี้คือกับดัก Local API เชื่อโค้ดของเรา กฎสิทธิ์จึงทำงานก็ต่อเมื่อเราขอเท่านั้น:

```ts
await cms.count('tickets')                                      // 8
await cms.count('tickets', { user: nok, overrideAccess: false }) // 4
```

ทางออกทุกทางข้างล่างได้ `cms` ไปใช้ และทุกครั้งเราต้องตัดสินใจเองว่าจะทำในนามของระบบ หรือในนามของคนที่ถามมา

## 4. ทางออกที่ 3: หน้าสาธารณะจาก root ของเว็บ

ลูกค้าอยากเช็กว่ามือถือซ่อมเสร็จหรือยังโดยไม่ต้องมีบัญชี ใบงานไม่ได้เปิดสาธารณะ และไม่ควรเปิดด้วย เพราะมีชื่อและเบอร์โทร ผมจึงเขียน endpoint ตัวหนึ่งที่ตั้งใจอ่านใบงานหนึ่งใบแล้วแสดงแค่สี่ค่า `root: true` ทำให้มันอยู่ที่ root ของเว็บแทนที่จะอยู่ใต้ `/api/cms`:

```ts
{
  path: '/status/:number',
  method: 'get',
  root: true,
  handler: async ({ params, url, cms }) => {
    const phone = url.searchParams.get('phone') ?? ''
    const { docs } = await cms.find('tickets', { where: { number: { equals: params.number } }, limit: 1, depth: 0 })
    const ticket = docs[0]
    // The last four digits of the phone number, so ticket numbers can't be walked through.
    if (!ticket || phone.length < 4 || !String(ticket.phone).endsWith(phone))
      return Response.json({ error: 'No ticket with that number and phone' }, { status: 404 })
    return { number: ticket.number, device: ticket.device, status: ticket.status, total: ticket.total }
  },
},
```

```
$ curl -i "http://localhost:4127/status/R-2612-0001?phone=5671"
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json; charset=utf-8
…
{"number":"R-2612-0001","device":"iPhone 13, cracked screen","status":"collected","total":3700}
```

เบอร์ผิดกับไม่ส่งเบอร์ได้ `404` ข้อความเดียวกัน `POST` ได้ `405` พร้อม `allow: GET` ส่วน `GET /api/cms/tickets` ในฐานะผู้เยี่ยมชมยังได้ `401` เหมือนเดิม

นี่คือ "การอ้อมกฎสิทธิ์" ตามที่คู่มือเขียนไว้ และมองเห็นได้ในโค้ด คือเรียก `cms.find` โดยไม่ส่ง user ซึ่งตั้งใจแบบนั้น แต่ตัวเลขสี่หลักไม่ได้มากนัก ผมลองเดา 320 ครั้งจาก IP เดียว:

```
 293 404
  27 429
HTTP/1.1 429 Too Many Requests
retry-after: 37
```

root endpoint นับรวมกับ rate limit เดียวกับ API คือ 300 request ต่อนาทีต่อ IP ตามค่าเริ่มต้น ช่วยให้เดาช้าลง แต่หยุดไม่ได้ เลขท้ายสี่หลัก 10,000 แบบใช้เวลาราวครึ่งชั่วโมงจาก IP เดียว ถ้าเป็นข้อมูลลูกค้าจริง ผมจะส่ง token สุ่มยาวๆ ไปทาง SMS แทน

root endpoint ใช้ได้เฉพาะ standalone server (`easy-cms serve`) ถ้าเป็นแอป Nuxt หรือ Next.js แอปเป็นเจ้าของ root เอง ก็เขียนเป็น route ของแอปที่เรียก Local API ตัวเดียวกัน

## 5. ทางออกที่ 4 และ 5: endpoint รายงานที่มี SQL อยู่ข้างใน

เจ้าของร้านอยากดูภาพรวมรายเดือน: ใบงานของช่างแต่ละคน ยังค้างกี่ใบ รายได้จากงานที่ลูกค้ารับของแล้ว และอะไหล่ที่ใช้บ่อย

Local API มี `cms.aggregate` (อยู่ใน reference แต่ยังไม่อยู่ในคู่มือ) ซึ่งหาผลรวมหรือค่าเฉลี่ยของ field ตัวเลขได้หนึ่ง field:

```ts
for (const tech of techs) {
  const revenue = await cms.aggregate('tickets', {
    sum: 'total',
    where: { technician: { equals: tech.id }, status: { equals: 'collected' } },
  })
}
// Ploy 3890, Nok 6390

await cms.aggregate('tickets', { sum: 'parts.cost' })
// QueryError "parts.cost" of "tickets" is not a top-level number field
```

ต้องเรียกหนึ่งครั้งต่อช่างหนึ่งคน และเข้าไปในแถวของ array ไม่ได้ ไม่มี group by ไม่มี join ไปเอาชื่อผู้ใช้ นี่แหละกรณีที่คู่มือให้ใช้ `` cms.sql`…` `` ผมใส่ไว้ใน endpoint ของเราเอง โดยมี `access` ตรวจก่อน handler จะทำงาน:

```ts
{
  path: '/workshop/report',
  method: 'get',
  access: ({ user }) => user?.role === 'admin',
  handler: async ({ cms }) => {
    const since = new Date(Date.now() - 30 * 86400_000).toISOString()
    const technicians = await cms.sql`
      select u.name as technician,
             count(*) as tickets,
             sum(case when t.status in ('received', 'repairing') then 1 else 0 end) as open,
             sum(case when t.status = 'collected' then t.total end) as revenue
      from ecms_tickets t
      left join ecms_users u on u.id = t.technician
      where t.created_at >= ${since}
      group by u.name
      order by revenue desc`
    const parts = await cms.sql`
      select p.name as part, count(*) as used, sum(p.cost) as cost
      from ecms_tickets_parts p
      group by p.name
      order by used desc
      limit 5`
    return { since, technicians, parts }
  },
},
```

เรียกครั้งแรกพัง บน 1.61.6 คำตอบมีแค่ SQL กับพารามิเตอร์ ไม่บอกเลยว่าพังเพราะอะไร:

```
500 {"errors":[{"message":"Failed query: \n          select p.name as part, count(*) as used, sum(p.cost) as cost\n          from ecms_tickets_parts p\n …\nparams: ","code":"INTERNAL_SERVER_ERROR"}]}
```

บน 1.64.1 เรียกแบบเดียวกัน ท้ายข้อความมีสาเหตุจากฐานข้อมูลต่อหลังลูกศร:

```
500 {"errors":[{"message":"Failed query: \n          select p.name as part, count(*) as used, sum(p.cost) as cost\n          from ecms_tickets_parts p\n …\nparams:  → SQLITE_ERROR: no such table: ecms_tickets_parts","code":"INTERNAL_SERVER_ERROR"}]}
```

log ของ server ก็มีสาเหตุเดียวกัน: `REST request failed: Failed query: … → SQLITE_ERROR: no such table: ecms_tickets_parts` ส่วนบน 1.61.6 log ก็จบที่ `params:` เหมือนกัน

คู่มือบอกว่าชื่อตารางคือ prefix ตามด้วยชื่อ collection และชื่อคอลัมน์คือชื่อ field แบบ snake_case แต่ไม่ได้บอกว่าแถวของ array ไปอยู่ไหน ผมเลยถาม SQLite:

```
$ sqlite3 cms.db ".schema ecms_tickets__parts"
CREATE TABLE `ecms_tickets__parts` (
	`id` text PRIMARY KEY NOT NULL,
	`_parent_id` integer NOT NULL,
	`_order` integer NOT NULL,
	`name` text,
	`cost` real
);
```

ขีดล่างสองตัว และมี `_parent_id` ชี้กลับไปที่ใบงาน สังเกตด้วยว่าตอนพัฒนา SQL ที่พัง และบน 1.64.1 รวมถึงสาเหตุจากฐานข้อมูล ถูกส่งกลับไปถึง client ทั้งก้อน ส่วนใน production `500` ยังบอกแค่ "Internal Server Error" ผมลองบน 1.64.1 ด้วย `NODE_ENV=production` แล้ว สาเหตุอยู่ใน log ของ server ซึ่งมีแค่เราที่เห็น พอแก้ชื่อตาราง และ join อะไหล่กับใบงานให้นับช่วง 30 วันเดียวกัน ก็ได้:

```json
{
  "since": "2026-11-10T02:45:12.264Z",
  "technicians": [
    { "technician": "Nok", "tickets": 5, "open": 1, "revenue": 6390 },
    { "technician": "Ploy", "tickets": 5, "open": 3, "revenue": 3890 },
    { "technician": null, "tickets": 1, "open": 1, "revenue": null }
  ],
  "parts": [
    { "part": "Battery iPhone 11", "used": 3, "cost": 2670 },
    { "part": "iPhone 13 screen", "used": 2, "cost": 6400 },
    …
  ]
}
```

ถ้าเรียกในฐานะ Nok endpoint เดียวกันตอบ `403` บรรทัด `access` นั้นทำงานแทนทุกอย่าง เพราะ `cms.sql` อ้อมกฎสิทธิ์ hook การตรวจข้อมูล และเวอร์ชันทั้งหมด query นี้จะส่งรายได้ของ Ploy ให้ใครก็ได้ถ้าไม่มีมัน และ `access` ของ endpoint ต้องคืน `true` เท่านั้น จะคืน `where` แบบกฎของ collection ไม่ได้

ราคาที่ต้องจ่ายเมื่อลงไปเขียน SQL:

- **เรากำลังเขียนทับเรื่องภายใน** `ecms_tickets__parts` กับ `_parent_id` ไม่มีในคู่มือ คำสัญญาเรื่องเวอร์ชันของ Easy CMS ครอบคลุม Local API, REST และ config และระบุว่า `cms.db` กับ `@easy-cms/drizzle` ไม่อยู่ในคำสัญญา ส่วนโครงสร้างตารางไม่ได้พูดถึงเลย หลังอัปเกรด `easy-cms migrate:create upgrade` จะบอกว่า schema เปลี่ยนอะไรบ้าง แต่ไม่มีอะไรตรวจ SQL ที่เป็น string ของเรา ควรมีเทสต์ที่รัน query ทุกตัว
- **เป็นภาษา SQL ของฐานข้อมูลนั้นๆ** `order by revenue desc` บน SQLite เอาแถวที่เป็น `null` ไว้ท้าย แต่ Postgres เอา null ไว้หน้าเมื่อเรียงจากมากไปน้อย ถ้ามีโอกาสย้ายไป Postgres ก็ต้องเทสต์ที่นั่นด้วย (ไม่ได้รันในบทความนี้)
- **type เป็นสัญญาที่เราให้เอง** `cms.sql<{ revenue: number }>` เป็นแค่การ cast ไม่ได้ตรวจจริง

## 6. ทางออกที่ 6: หน้า admin ของเราเอง

รายงานควรอยู่ในหน้า admin ไม่ใช่ใน JSON `admin.pages` เพิ่มหน้าที่ `/admin/p/<path>` ซึ่งวาดด้วย Web Component:

```ts
admin: {
  modules: ['./admin/workshop.js'],
  pages: [
    {
      path: 'workshop-report',
      label: { en: 'Workshop report', th: 'รายงานร้านซ่อม' },
      icon: 'chart-column',
      component: 'shop-workshop-report',
      access: ({ user }) => user.role === 'admin',
    },
  ],
},
```

`admin/workshop.js` ยาว 86 บรรทัด เป็น JavaScript ล้วนไม่ใช้ framework หน้า admin วาดส่วนหัวให้ ส่วนที่เหลือ element วาดเอง มันได้ `api()` ซึ่งเรียก REST API ในฐานะคนที่เข้าระบบอยู่ และได้ `uiLocale` เพื่อเลือกคำของตัวเอง:

```js
set api(fn) {
  if (this.#loaded) return
  this.#loaded = true
  fn('GET', '/workshop/report').then((data) => {
    this.#data = data
    this.render()
  })
}
```

มันใช้ CSS variable ของหน้า admin (`--surface`, `--border`, `--text-muted`) จึงเข้ากับหน้าตาเดิมโดยไม่ต้อง import อะไร:

![หน้า รายงานร้านซ่อม ในหน้า admin ภาษาไทย เข้าระบบเป็น admin เมนู เนื้อหา มี Tickets 11 และ รายงานร้านซ่อม ข้อความใต้หัวเรื่องว่า "งานซ่อมที่รับเข้ามาใน 30 วันล่าสุด แยกตามช่าง รายได้นับเฉพาะงานที่ลูกค้ารับของแล้ว" ตารางคอลัมน์ ช่าง, งานซ่อม, ยังไม่เสร็จ, รายได้: Nok 5 ใบ ค้าง 1 ใบ ฿6,390; Ploy 5 ใบ ค้าง 3 ใบ ฿3,890; ยังไม่มอบหมาย 1 ใบ ค้าง 1 ใบ ไม่มีรายได้ ด้านล่างคือ อะไหล่ที่ใช้บ่อย คอลัมน์ อะไหล่, ใช้ไป, ต้นทุน: Battery iPhone 11 ใช้ 3 ครั้ง ฿2,670; iPhone 13 screen 2 ครั้ง ฿6,400; iPhone 11 screen 1 ครั้ง ฿2,100; USB-C board 1 ครั้ง ฿1,800; Joy-Con stick 1 ครั้ง ฿350](/images/blog/escape-hatches/report.th.png)

ชื่อภาษาไทยที่ผมใส่ใน `label` ขึ้นทั้งในเมนูและหัวเรื่อง และ component ก็เปลี่ยนคำของตัวเองตามภาษาของหน้า admin

เมนูของ Nok ในภาพของหัวข้อ 3 ไม่มี รายงานร้านซ่อม เพราะ `access` ของหน้าถูกตรวจที่ server แต่มันแค่ซ่อนหน้าไว้ คู่มือบอกให้ตรวจซ้ำใน endpoint ที่ส่งข้อมูลให้หน้านั้น ซึ่ง `403` ข้างบนก็คือการตรวจซ้ำนั้น

ทางออกทั้งหกเสียบเข้าตรงไหนบ้าง:

![แผนภาพสามคอลัมน์ ซ้าย: request (ใครถาม แล้วจึง rate limit) ต่อด้วย endpoint ของเรา /workshop/report (4) ที่ตรวจ access ก่อน คืนได้แค่ true หรือ false ไม่รับ where และใช้ cms.sql ข้างใน (5); root endpoint /status/:number (3) อยู่นอก /api/cms ใช้ได้เฉพาะ standalone อ่านใบงานในฐานะระบบ; หรือ route ในตัว POST /tickets กลาง: การบันทึก เริ่มจากสิทธิ์ของ collection (2) ที่คืน { technician: { equals: user.id } } สิทธิ์ราย field ทิ้ง number และ technician ของช่าง จากนั้น beforeValidate, computed total, ตรวจข้อมูลและตรวจ unique แล้ว beforeChange (1) ที่มีกฎรับของได้ต่อเมื่อมีราคาและเลขใบงานจากตารางนับของเราเอง แล้วจึง insert, afterChange, webhook และ realtime ขวา: ฐานข้อมูลที่มี ecms_tickets, ecms_tickets__parts และ ticket_counters ของผม กล่องสีแดงบอกว่า cms.sql อ้อมกฎสิทธิ์ hook การตรวจข้อมูล เวอร์ชัน และ webhook และชื่อตารางเป็นเรื่องภายในของ Easy CMS และหน้า admin ของเรา (6) เป็น Web Component ที่เรียก endpoint ที่ 4 ผ่าน api() หมายเหตุด้านล่าง: Local API ที่เรียกจากโค้ดของเราข้ามสิทธิ์ของ collection และสิทธิ์ราย field เว้นแต่ส่ง { user, overrideAccess: false } ส่วน hook และการตรวจข้อมูลยังทำงาน](/images/blog/escape-hatches/diagram-1.th.png)

## 7. สิ่งที่หนีไม่พ้น

ทางออกให้เราเพิ่มโค้ดข้างๆ Easy CMS ได้ แต่ไม่ได้ให้เราแก้ตัว Easy CMS เอง นี่คือข้อจำกัดที่ผมชนเองหรือไปตรวจในโค้ดมา:

- **ลำดับของการบันทึก** โค้ดของเราทำงานที่จุดที่กำหนดไว้ hook `beforeChange` เข้าไปอยู่ใน transaction ของ insert ไม่ได้ การ "อ่านแล้วค่อยเขียน" ใน hook จึง race ได้เสมอ ตั้งแต่ 1.64.1 ฝั่งที่แพ้ race ใน field แบบ `unique` จะได้ `400` ที่บอก field นั้นแทน `500` แต่การบันทึกก็ยังถูกปฏิเสธ ให้ใช้ SQL คำสั่งเดียวแบบหัวข้อ 2 หรือถ้าเรียกจากโค้ดของเราเอง ก็ห่อการบันทึกทั้งหมดด้วย `cms.transaction()` ซึ่งการบันทึกจากหน้า admin และ REST ไม่ได้ห่อให้
- **โครงสร้างตาราง** Easy CMS สร้างและแก้ตาราง `ecms_` ทุกตัวจาก config เราอ่านมันได้ และสร้างตารางของเราไว้ข้างๆ ได้ แต่เลือกไม่ได้ว่า array จะเก็บแบบไหน
- **ภาษา query** `where` มองเข้าไปในเอกสารที่เชื่อมอยู่ไม่ได้ (`technician.name`) `aggregate` ได้แค่ผลรวมหรือค่าเฉลี่ยของ field ตัวเลขชั้นบนสุดหนึ่ง field มากกว่านั้นต้องเป็น SQL พร้อมราคาที่ว่าไว้ข้างบน
- **ข้อความ error** error จาก hook เป็นข้อความเดียว ภาษาเดียว
- **หน้าจอของ admin เอง** เราเพิ่มหน้า แผง ช่องกรอกของ field layout ของรายการ และฟอร์มแก้ไขทั้งฟอร์มของเราเองได้ (`admin.edit.component` ใหม่ใน 1.61) แต่แก้รายการในตัว หน้า ตั้งค่า หรือหน้า login ไม่ได้ เลยจากนั้นไป ทางออกสุดท้ายในคู่มือคือ `admin: { enabled: false }` แล้วทำหน้า admin เองบน REST API ตัวเดียวกัน
- **ฐานข้อมูล** มี adapter ให้แค่ SQLite กับ Postgres interface `Database` ที่ adapter ต้องเขียนมีราว 25 ส่วน รวม migration ด้วย มันเป็น interface ก็จริง แต่ในทางปฏิบัติไม่ใช่ทางออก ส่วน storage ต่างกัน `StorageAdapter` มีแค่ `put`, `get` และ `delete` (กับส่วนเสริมที่ไม่บังคับ) เขียนเองได้ในบ่ายเดียว (ไม่ได้รันในบทความนี้)

## 8. ถ้าจะย้ายออก

อีกทางออกหนึ่งคือออกไปเลย เราเอาอะไรติดตัวไปได้บ้าง

**แต่ละ collection เป็น CSV** จากปุ่ม **ส่งออก CSV** ของหน้ารายการ หรือผ่าน REST:

```
GET /api/cms/tickets/export.csv?columns=all&headers=names
200 text/csv; charset=utf-8 attachment; filename="tickets-2026-12-10.csv"
id,number,device,customer,phone,technician,status,parts,labour,total,createdAt,updatedAt
1,R-2612-0001,"iPhone 13, cracked screen",Somchai,081-234-5671,nok@example.test,collected,"[{""id"":""cab8…"",""name"":""iPhone 13 screen"",""cost"":3200}]",500,3700,…
```

เหมาะกับการเปิดใน spreadsheet แต่ถ้าจะย้ายระบบจะเสียข้อมูลบางส่วน relationship ออกมาเป็นชื่อแสดงของผู้ใช้ (อีเมล) ไม่ใช่ id และ array ออกมาเป็น JSON ในเซลล์เดียว

**ทั้งฐานข้อมูล** เป็นไฟล์ SQLite ไฟล์เดียว ทำได้ระหว่างที่ server ยังรันอยู่:

```
$ npx easy-cms backup ../leave/repair-shop.db
Backed up the database to …/leave/repair-shop.db
```

เป็นไฟล์ SQLite ธรรมดา อ่านได้โดยไม่ต้องมี Easy CMS:

```
$ sqlite3 -header -column repair-shop.db "select t.number, t.device, u.email as technician, t.status, p.name as part, p.cost
    from ecms_tickets t left join ecms_users u on u.id = t.technician
    left join ecms_tickets__parts p on p._parent_id = t.id order by t.number, p._order limit 6"
number       device                      technician         status     part               cost
-----------  --------------------------  -----------------  ---------  -----------------  ------
R-2612-0001  iPhone 13, cracked screen   nok@example.test   collected  iPhone 13 screen   3200.0
R-2612-0002  MacBook Air 2020, no power  ploy@example.test  collected  USB-C board        1800.0
R-2612-0003  Samsung A54, battery        nok@example.test   collected  Battery A54        950.0
R-2612-0004  iPad 9, charging port       ploy@example.test  repairing
R-2612-0005  iPhone 11, battery          nok@example.test   collected  Battery iPhone 11  890.0
R-2612-0006  Lenovo ThinkPad, keyboard                      received
```

ตาราง `ticket_counters` ของผมก็อยู่ในไฟล์ด้วย เพราะ SQLite คัดลอกทั้งไฟล์ แต่บน Postgres จะต่างออกไป (ไม่ได้รัน) backup คือการคัดลอกข้อมูลลงไฟล์ SQLite ใหม่ทีละตาราง และโค้ดคัดลอกเฉพาะตารางของ Easy CMS ตารางของเราเองต้องใช้ `pg_dump` ไฟล์นี้ยังมี hash ของรหัสผ่านอยู่ด้วย จึงต้องเก็บให้ปลอดภัยเท่ากับฐานข้อมูล

ถ้าจะย้ายระหว่าง SQLite กับ Postgres โดยยังใช้ Easy CMS อยู่ มี `easy-cms copy` ซึ่งก็คัดลอกเฉพาะตารางของ Easy CMS เช่นกัน ไฟล์ที่อัปโหลดไม่เคยอยู่ใน backup มันเป็นไฟล์ธรรมดาใน `uploads/` หรือใน bucket ไม่ว่าทางไหน ข้อมูลของเราอยู่ในตารางธรรมดาที่ชื่ออ่านออก ในฐานข้อมูลที่เราดูแลเอง

## สิ่งที่บทความนี้ไม่ได้พูดถึง

- **field ชนิดใหม่ของเราเอง** (`defineFieldType()`) และ **component ของ field** (`admin.component`, `admin.after`) คือช่องกรอกของเราเองสำหรับ field หนึ่งตัว บทความ [หน้าจอของคุณเองใน admin](/th/blog/admin-screens-of-your-own-th) มีตัวกรอง layout ของรายการ ปุ่ม และฟอร์มแก้ไข
- **job, event, action และคำสั่ง CLI** ส่วนที่เหลือของตารางฝั่ง server ในคู่มือ ทุกตัวได้ `cms` ตัวเดียวกัน และต้องตอบคำถามเรื่อง `overrideAccess` เหมือนกัน
- **hook ที่ใช้ `outbox: true`** ซึ่งทำงานหลังส่งคำตอบและลองใหม่เมื่อล้ม บทความ [Webhook ที่รอดการรีสตาร์ต](/th/blog/webhooks-that-survive-restarts-th) อธิบายไว้
- **plugin** ทุกอย่างในบทความนี้ห่อเป็น `(config) => config` เพื่อใช้กับร้านที่สองได้ แต่ผมเก็บไว้ใน config ไฟล์เดียว

## สรุปทั้งหมด

1. ดู config ก่อน ยอดรวมคือ computed field ไม่ใช่ hook
2. **hook:** `beforeChange` สำหรับค่าที่ขึ้นกับเอกสารอื่น hook ทำงานนอก transaction ของ insert ดังนั้นเลขที่ใช้ร่วมกันให้เอาด้วย SQL คำสั่งเดียวจากตารางของเราเองที่สร้างด้วย `migrate:create --empty` field แบบ `unique` จับการชนได้ (เป็น `400` ตั้งแต่ 1.64.1) แต่กันไม่ให้ชนไม่ได้ และวางกฎที่ปฏิเสธการบันทึกไว้ก่อน hook ที่ใช้ของบางอย่างไป
3. **สิทธิ์ที่คืน `where`:** ฟังก์ชันเดียวทำให้ช่างแต่ละคนเห็นแค่ใบงานของตัวเองทุกที่ ทั้ง REST หน้า admin และตัวกรอง `where` ตรวจเอกสารตามที่เป็นอยู่ จึงต้องปิด field อย่าง `technician` ด้วยสิทธิ์ราย field
4. **root endpoint:** หน้าสาธารณะที่ตั้งใจอ่านข้อมูลส่วนตัว แสดงเท่าที่จำเป็น rate limit ทำให้เดาช้าลงแต่หยุดไม่ได้
5. **endpoint + `cms.sql`:** สำหรับ group by และ join ที่ Local API ทำไม่ได้ ตรวจ `access` เอง เพราะ SQL ข้ามกฎทุกข้อ แถวของ array อยู่ใน `<prefix><collection>__<field>` ซึ่งคู่มือไม่ได้บอก เทสต์ SQL ทุกครั้งที่อัปเกรด และกับทุกฐานข้อมูลที่ใช้
6. **หน้า admin:** Web Component ธรรมดาที่ใช้ `api()`, `uiLocale` และ CSS variable ของหน้า admin `access` ของหน้าแค่ซ่อนมันไว้
7. **ย้ายออก:** CSV ต่อ collection สำหรับคนอ่าน `easy-cms backup` สำหรับทุกอย่าง เป็นไฟล์ SQLite ที่เครื่องมือไหนก็เปิดได้ ไฟล์อัปโหลด และตารางของเราเองบน Postgres ต้อง backup แยก
