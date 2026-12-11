---
title: "state machine ในแถวของฐานข้อมูล: ทำไมสองคนกด Approve พร้อมกันจึงชนะพร้อมกันไม่ได้"
slug: state-machine-race-th
language: th
category: Engineering
publishedAt: 2027-02-18
coverText: "2 × Approve → 1 wins"
excerpt: "Easy CMS รักษา state ของเอกสารให้ถูกต้องโดยไม่มี lock และไม่มีคอลัมน์ version ได้อย่างไร UPDATE แบบมีเงื่อนไขหนึ่งคำสั่งใน transaction, แถว history ใน transaction เดียวกัน, side effect หลัง commit ผลที่วัดได้ ทำไม Postgres ต้องเช็กชั้นที่สอง และอะไรที่ยังรันฝั่งคนที่แพ้"
---
ผู้จัดการสองคนเปิดใบเบิกค่าใช้จ่ายใบเดียวกัน ทั้งคู่เห็นปุ่ม **Approve** และกดภายในวินาทีเดียวกัน

โค้ดที่เขียนกันตามสัญชาตญาณสำหรับปุ่มนี้คือ อ่านเอกสาร เช็กว่ายัง pending แล้วเขียน `approved`:

```ts
const doc = await db.find(id)
if (doc.state !== 'pending') throw new Error('Not pending')
await db.update(id, { state: 'approved', approvedBy: user.email })
await history.insert({ id, from: 'pending', to: 'approved', by: user.email })
await sendEmail(doc.owner, 'Your claim was approved')
```

รันพร้อมกันสองครั้ง แล้วการอ่านทั้งสองครั้งอาจเห็น `pending` ก่อนที่การเขียนครั้งไหนจะลง ทั้งคู่ผ่านการเช็ก ทั้งคู่เขียน ได้ history สองแถว อีเมลสองฉบับ และ `approvedBy` เป็นของใครก็ตามที่เขียนทีหลัง ถ้าเป็นปุ่ม **Approve** ก็แค่น่าอาย ถ้าเป็นปุ่ม **Pay** คือเงินที่ต้องตามคืน

Easy CMS 1.58 เพิ่ม state machine ให้ collection คุณประกาศ state และ transition ไว้ใน config แล้ว state ของเอกสารจะเปลี่ยนได้ผ่าน transition เหล่านั้นเท่านั้น บทความนี้พูดถึงคุณสมบัติที่สำคัญที่สุดข้อเดียว: เมื่อสอง transition แข่งกัน ชนะได้แค่หนึ่ง โดยไม่ใช้ lock และไม่มีคอลัมน์ version ทั้งบน SQLite และ Postgres

## config

```ts
{
  slug: 'expenses',
  fields: [
    { name: 'title', type: 'text' },
    { name: 'amount', type: 'number' },
    { name: 'approvedBy', type: 'text' },
  ],
  stateMachine: {
    initial: 'draft',
    states: {
      draft: {},
      pending: { lock: ['amount'] },
      approved: { lock: true },
      paid: { lock: true },
      refunded: { lock: true, final: true },
    },
    transitions: {
      submit: { from: 'draft', to: 'pending', requires: ['amount', 'title'] },
      approve: {
        from: 'pending',
        to: 'approved',
        access: ({ user }) => user?.role === 'admin',
        guard: ({ doc }) => doc.amount < 50000 || 'Over 50,000 needs the CFO',
        before: ({ user }) => ({ approvedBy: user?.email ?? 'system' }),
      },
      pay: { from: 'approved', to: 'paid', effect: async ({ doc }) => { /* email */ } },
    },
  },
}
```

`access` คือใครกดได้ `guard` คือข้อมูลพร้อมหรือยัง ส่วน `requires` เป็นทางลัดของ "field เหล่านี้ต้องกรอกแล้ว" `before` คืน field ที่จะบันทึกไปพร้อมกับ state ใหม่ `effect` รันหลังการเปลี่ยนถูก commit แล้ว ใน admin ทุก transition กลายเป็นปุ่ม บนบอร์ด การลากการ์ดข้ามคอลัมน์คือการรัน transition ระหว่างสองคอลัมน์นั้น

## transaction เดียว เขียนแบบมีเงื่อนไขครั้งเดียว

`cms.transition('expenses', id, 'approve', { user })` คือทางเดียวที่ state จะเปลี่ยน ภายใน transaction ของฐานข้อมูลหนึ่งครั้ง มันจะ:

1. อ่านเอกสาร เอกสารที่บันทึกไว้ก่อนมี state machine นับว่าอยู่ใน state เริ่มต้น
2. เช็กว่า transition เริ่มจาก state นั้น ถ้าไม่ใช่: **409** `"approve" doesn't start from "approved"`
3. เช็ก `access` (ถ้าไม่มี ใช้สิทธิ์แก้เอกสารนั้นของผู้ใช้): **403**
4. เช็ก `requires` แล้วตามด้วย `guard`: **400** พร้อมข้อความของ guard
5. รัน `before`
6. เขียน state ใหม่ **เฉพาะเมื่อ state ที่เก็บอยู่ยังเป็นตัวเดียวกับที่อ่านมา**
7. เพิ่มแถว history

ข้อ 6 คือทั้งหมดของเคล็ดลับ:

```ts
const updated = await this.update(collection, id, { ...extra, [field]: transition.to }, {
  where: { [field]: { equals: from } },
  overrideAccess: true,
})
if (!updated) throw new EasyCMSError('Its state changed meanwhile: reload it and try again', 409)
```

`update` ที่มี `where` กลายเป็นคำสั่งเดียว `UPDATE … SET … WHERE id = ? AND state = 'pending' RETURNING id` ถ้ามี transition อื่นมาถึงก่อน แถวจะไม่ตรงเงื่อนไขแล้ว ได้กลับมาศูนย์แถว และ transaction ถูก rollback: state ไม่เปลี่ยน ไม่มีแถว history ไม่มี `approvedBy` จากนั้น `effect` รันเฉพาะตัวที่ commit สำเร็จ

นี่คือ compare-and-set ระดับแถว Easy CMS ใช้มันอยู่แล้วกับ job queue ที่ app สอง instance ต้องไม่หยิบงานเดียวกัน [บทความก่อนหน้า](/th/blog/postgres-job-queue-th) เล่าเรื่องนั้นไว้

## ผลที่วัดได้

ชุด integration test มี test สำหรับเรื่องนี้โดยตรง: `submit` สองครั้งพร้อมกัน ครั้งหนึ่งต้องสำเร็จ อีกครั้งต้องล้มด้วย 409 และ history ต้องมีแถวเดียว รันบน SQLite, PGlite และฐานข้อมูลในหน่วยความจำทุกครั้งที่ push และบน Postgres 17 ใน CI ทั้งแบบตรงและผ่าน PgBouncer

สองครั้งพร้อมกันดูเป็นเกณฑ์ที่ต่ำไป สำหรับบทความนี้ผมจึงให้แข่งกันสิบครั้ง และอยากรู้ด้วยว่าคนแพ้ได้ 409 *ตัวไหน* ในรายการข้างบนมีสองตัว และผมเข้าใจมาตลอดว่าตัวที่สอง ตัว compare-and-set คือตัวที่ทำงาน

| ฐานข้อมูล | กด | ชนะ | แพ้ด้วย "doesn't start from" | แพ้ด้วย "changed meanwhile" | แถว history |
|---|---|---|---|---|---|
| ไฟล์ SQLite | 10 | 1 | 9 | 0 | 1 |
| PGlite | 10 | 1 | 9 | 0 | 1 |
| ในหน่วยความจำ (sql.js) | 10 | 1 | 9 | 0 | 1 |
| สอง instance ไฟล์ SQLite เดียว | 10 | 1 | 9 | 0 | 1 |

เพิ่ม `before` แบบ async ที่ใช้เวลา 50 ms ก็ไม่เปลี่ยนอะไร compare-and-set ไม่เคยทำงานเลย

เหตุผลอยู่ที่วิธีที่ฐานข้อมูลเหล่านี้รัน transaction Easy CMS เปิด transaction เขียนของ SQLite ด้วย `BEGIN IMMEDIATE` ซึ่งจับ write lock ของฐานข้อมูลตั้งแต่ต้น transaction ที่สอง แม้จะมาจากอีก process ต้องรอจนตัวแรก commit แล้วจึงอ่านได้ `approved` และล้มที่ข้อ 2 ส่วน PGlite เป็น connection เดียว transaction จึงรันต่อกันทีละตัวเหมือนกัน บนสามตัวนี้ transaction อย่างเดียวก็พอแล้ว

## ทำไม Postgres ต้องมีข้อ 6

Postgres ต่างออกไป isolation level ค่าเริ่มต้นคือ READ COMMITTED และแอปมี pool ของ connection transaction สองตัวบนสอง connection อ่าน `pending` ได้ในเวลาเดียวกัน ยังไม่มีใครเขียนอะไร การอ่านธรรมดาจึงไม่จับ lock ที่จะกันอีกฝั่ง ทั้งคู่ผ่านทุกการเช็ก และทั้งคู่รัน `before`

![transaction สองตัวบน Postgres อ่าน "pending" และผ่านการเช็กทั้งคู่ UPDATE แบบมีเงื่อนไขของตัวที่สองรอ row lock ของตัวแรก แล้วเช็ก WHERE ใหม่กับแถวที่ commit แล้ว ไม่ตรง จึง rollback พร้อม 409](/images/blog/state-machine-race/diagram-1.th.png)

แล้วทั้งคู่ก็มาถึง `UPDATE` ตัวแรกจับ lock ของแถวแล้วเขียน `UPDATE` ของตัวที่สองรอ lock นั้น เมื่อตัวแรก commit แล้ว Postgres ไม่ได้เขียนต่อให้ตัวที่สองเฉยๆ ภายใต้ READ COMMITTED การ update ที่ต้องรออีกตัวจะเช็ก `WHERE` ใหม่กับแถวในสภาพปัจจุบัน state เป็น `approved` แล้ว `state = 'pending'` เป็นเท็จ ได้ศูนย์แถว นั่นคือ 409 "Its state changed meanwhile" และ transaction ที่สองถูก rollback

บน Postgres ข้อ 2 จับการกดที่มาถึงหลังตัวชนะ commit แล้ว ส่วนข้อ 6 จับการกดที่ซ้อนเวลากับตัวชนะ ถ้าไม่มีข้อ 6 การกดที่ซ้อนกันจะชนะไปด้วย

ผมยังไม่ได้รันการแข่งสิบครั้งบน Postgres จริงสำหรับบทความนี้ งาน CI รัน test แบบกดสองครั้งบน Postgres อยู่ ได้ตัวเลขเมื่อไรจะเพิ่มให้

## ทำไมไม่ใช้ lock หรือคอลัมน์ version?

**`SELECT … FOR UPDATE`** ที่ข้อ 1 ทำให้ transaction ที่สองรอตั้งแต่ตอนอ่านแทนที่จะรอตอนเขียน เป็นเครื่องมือที่ดีบน Postgres แต่ SQLite ไม่มี `FOR UPDATE` และ Easy CMS มี adapter API ชุดเดียวสำหรับทั้งสอง การ update แบบมีเงื่อนไขถูกต้องทั้งสองแบบโดยไม่ต้องแยกตาม dialect ตอนสร้าง job queue เราก็ดู `FOR UPDATE SKIP LOCKED` แล้ว และพบว่ามันไม่ได้ถูกต้องกว่า compare-and-set แค่เร็วกว่าเมื่อมีงานหลายพันงานต่อวินาทีแย่งกัน ปุ่มของ state machine ไม่มีใครกดหลายพันครั้งต่อวินาที

**คอลัมน์ version** (`WHERE version = 7`) คือ optimistic lock ที่ใช้กันทั่วไป มันคุมทั้งแถว การแก้อะไรก็ตาม เช่นแก้คำผิดใน title จะทำให้ transition ล้ม ตรงนี้ต้องคุมแค่ state และ state เป็นค่าที่เทียบได้อยู่แล้ว state จึงเป็น version ในตัว

## ทางอื่นที่เขียน state ได้

compare-and-set ช่วยได้ก็ต่อเมื่อไม่มีอะไรเขียน state ด้วยวิธีอื่น จึงมีกฎเหล่านี้:

- **บันทึกเอกสาร** ด้วย state อื่นจะถูกปฏิเสธด้วย **400** *changes only through a transition* field ที่ล็อกใน state ปัจจุบันจะถูกปฏิเสธด้วย *can't change while "approved"* ส่งค่าเดิมได้ ฟอร์มที่ส่งทุก field จึงยังบันทึกได้
- **สร้าง** เอกสารใน state อื่นนอกจาก state เริ่มต้นจะถูกปฏิเสธ
- **GraphQL** ตัด field ของ state ออกจาก input type และ **MCP** ตัดออกจากสิ่งที่ agent เขียนได้ ทั้งสองมี mutation หรือ tool `transition` ที่วิ่งผ่าน `cms.transition`
- **ปุ่มใน admin** เป็น action ที่มี `when` เป็น state เริ่มต้นของ transition การกดที่มาถึงหลังคนอื่น commit แล้วจะถูกปฏิเสธก่อนเริ่ม ด้วย *This doesn't apply to this document now* (400 ไม่ใช่ 409) บนบอร์ด การลากที่ถูกปฏิเสธจะขึ้นข้อความและคอลัมน์ reload
- **`cms.sql`** คือ SQL ดิบ และข้ามกฎทั้งหมดนี้ ตั้งใจไว้แบบนั้น trigger หรือ `CHECK` constraint ต่อฐานข้อมูลจะปิดช่องนี้ได้ แต่ก็หมายถึงกฎสองชุดในสอง dialect ของ SQL SQL ดิบคือทางหนีไฟ และ docs บอกไว้แบบนั้น

## history ใน transaction เดียวกัน

แถว history ถูกเพิ่มใน transaction เดียวกับการเปลี่ยน state ทั้งสองจึงขัดกันไม่ได้: ไม่มีแถว history ของ transition ที่ไม่ได้เกิดขึ้น และไม่มี transition ที่ไม่มีแถว history มันบันทึกว่าใคร จากไหนไปไหน และ input ของฟอร์มถ้า transition นั้นมี และยังอยู่หลังเอกสารถูกลบ

แถวเดียวกันนี้ติดตาม `effect` ด้วย effect รันหลัง commit ไม่เคยรันใน transaction เพราะอีเมลย้อนกลับไม่ได้ ถ้าล้ม จะลองใหม่หลัง 1 นาที แล้ว 5 นาที 30 นาที 2 ชั่วโมง และ 12 ชั่วโมง จากนั้นจึงบันทึกว่าล้มเหลว การลองใหม่ claim แถว history ด้วย compare-and-set ของมันเอง (บนสถานะและจำนวนครั้งของ effect) app สอง instance จึงไม่รันการลองใหม่ตัวเดียวกัน แต่ effect ก็ยังเป็น at-least-once: process ที่ตายหลังส่งอีเมลแต่ก่อนบันทึกผลจะส่งซ้ำ effect จึงต้อง idempotent

## สิ่งที่ยังรันอยู่ฝั่งคนแพ้

มีสองเรื่องที่ควรรู้

**บน Postgres `before` ของคนแพ้ได้รัน** transaction ทั้งสองผ่านการเช็กก่อนที่ตัวไหนจะเขียน ทั้งคู่จึงรัน `before` และ hook `beforeChange` ของ collection ด้วย ก่อนที่ `UPDATE` ของตัวที่สองจะได้ผลว่าง อะไรที่มันเขียนลงฐานข้อมูลถูก rollback ไปพร้อม transaction แต่อะไรที่ทำนอกฐานข้อมูลไม่ถูกย้อน การเรียกระบบอื่นจึงควรอยู่ใน `effect` ซึ่งรันเฉพาะตัวที่ชนะ

**409 ไม่ได้มีข้อความเดียว** คนแพ้ได้ *doesn't start from* หรือ *changed meanwhile* ขึ้นกับจังหวะเวลา ทั้งคู่เป็น 409 ให้เช็กที่ status ไม่ใช่ข้อความ code ของ error คือ `BAD_USER_INPUT` แบบทั่วไป ซึ่งบอกอะไรได้ไม่มาก ถ้ามี code ของตัวเองจะดีกว่า

## สิ่งที่มันไม่ทำ

- **หนึ่ง machine ต่อหนึ่ง collection** ไม่มี state ซ้อนชั้นหรือ state ขนาน
- **ไม่มีตัวจับเวลา** "ส่งต่อหัวหน้าถ้ายัง pending หลังสามวัน" ไม่ใช่ transition งานแบบนั้นใช้ [durable workflow](/th/blog/durable-workflows-th) กับ `step.sleep`
- **state ที่ไปไม่ถึงเป็นแค่คำเตือน** ใน diagram ไม่ใช่ error ของ config
- **แก้ machine ใน admin หรือ Studio ไม่ได้** มันคือโค้ด

## ลองดู

[template CRM](https://studio.easycms.dev/?template=crm) มี pipeline ให้ลากเล่นในเบราว์เซอร์ และ [คู่มือ state machine](/th/docs/state-machines) มีทุก option ถ้าคุณเคยทำเรื่องนี้ด้วย `FOR UPDATE` และเจอกรณีที่การ update แบบมีเงื่อนไขผิด ผมอยากรู้มาก คุยกันได้ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
