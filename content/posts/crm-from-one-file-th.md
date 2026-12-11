---
title: "CRM จาก TypeScript ไฟล์เดียว: pipeline ที่ข้ามขั้นไม่ได้, บอร์ด Kanban และ dashboard ตามบทบาท"
slug: crm-from-one-file-th
language: th
category: Guide
publishedAt: 2026-12-29
coverText: "144 lines → a CRM"
excerpt: "คำสั่งเดียวสร้าง CRM จาก template ของ Easy CMS พร้อมข้อมูลตัวอย่างและผู้ใช้ทุกบทบาท ไล่ดู config 144 บรรทัด, state machine ที่คุม pipeline, บอร์ด, dashboard และกฎที่ผมต้องเพิ่มเองเพื่อให้เซลส์แก้ได้เฉพาะดีลของตัวเอง"
---
บริษัทเกือบทุกแห่งที่ผมเคยทำเว็บให้ สุดท้ายอยากได้ระบบภายในเล็กๆ สักตัว รายชื่อลูกค้า pipeline ของดีล ใครตามลูกค้ารายไหนอยู่ ส่วนใหญ่จบที่ spreadsheet หรือ CRM แบบ SaaS ที่คิดเงินต่อหัวทั้งที่ทีมมีสี่คน หรือโปรเจกต์สุดสัปดาห์ที่มีหน้า login เอง บทบาทเอง หน้า admin เอง แล้วไม่มีใครอยากดูแลต่อ

Easy CMS เริ่มจากการเป็น CMS แต่ตั้งแต่ 1.58 ใช้ config TypeScript ชุดเดียวกันสร้างระบบแบบนี้ได้ มี state machine สำหรับ pipeline, บอร์ด Kanban และ dashboard ตามบทบาท และตั้งแต่ 1.59 มี template ให้เริ่มได้เลย บทความนี้สร้าง CRM จาก template นั้น ไล่ดู config ที่มันเขียนให้ แล้วลองยิง REST ดูว่ากฎไหนคุมได้จริง ปิดท้ายด้วยกฎหนึ่งข้อที่ template ยังไม่มี แต่คุณจะอยากได้

ผมรันทุกอย่างข้างล่างครั้งแรกเมื่อ 4 ธันวาคม 2026 กับ Easy CMS 1.61.0 ก่อนโพสต์ผมรันใหม่ทั้งหมดจากโฟลเดอร์ว่างบน 1.64.2 ผลลัพธ์ข้างล่างมาจากรอบนั้น มีอย่างเดียวที่หน้าตาต่างไป คือการ์ดบนบอร์ด

## คำสั่งเดียว

```bash
npm create easy-cms@latest -- my-crm --template crm
cd my-crm && npm run seed
npm run dev        # http://localhost:4000/admin
```

บนเครื่องผม บรรทัดแรกใช้ 27 วินาที ส่วนใหญ่เป็น `npm install` มันเขียนไฟล์สี่อย่าง คือ `easy-cms.config.ts`, `easy-cms/seed.ts`, `.env` ที่มี secret สุ่มให้ และ `package.json` ที่มี dependency สามตัว คือ `@easy-cms/core`, `@easy-cms/db-sqlite` และ CLI `easy-cms` ไม่มี frontend มีแค่ server แบบ standalone ที่มี admin อยู่ที่ `/admin` และ API อยู่ที่ `/api/cms` บนไฟล์ SQLite

`npm run seed` สร้างตาราง (48 statement), เอกสารตัวอย่างสิบชิ้นที่วันที่ใกล้กับวันนี้ และผู้ใช้หนึ่งคนต่อหนึ่งบทบาท คือ `admin@example.com`, `manager@example.com` และ `sales@example.com` มันพิมพ์รหัสผ่านให้ หรือใช้ `EASY_CMS_ADMIN_PASSWORD` ถ้าตั้งไว้ รันซ้ำก็ไม่เพิ่มอะไร เพราะ collection ที่มีเอกสารแล้วจะถูกข้าม

พอ login เป็น `sales@example.com` หน้า admin ไม่ได้เปิดที่ dashboard แต่เปิดที่ pipeline ในรูปแบบบอร์ดเลย

CRM เป็นหนึ่งในสิบ template ที่เหลือคือ `booking`, `shop`, `blog`, `jobs`, `restaurant`, `courses`, `real-estate`, `saas` และ `company` template ชุดเดียวกันนี้อยู่ใน [Studio](https://studio.easycms.dev) ด้วย ลองในเบราว์เซอร์ได้ก่อนติดตั้งอะไร

## ข้อมูล: 30 บรรทัดที่ยังไงก็ต้องเขียน

config ยาว 144 บรรทัด ส่วนแรกคือส่วนที่ backend ไหนก็ต้องเขียน:

```ts
collections: [
  {
    slug: 'companies',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'website', type: 'text' },
      { name: 'industry', type: 'select', options: ['retail', 'software', 'health', 'education'] },
    ],
  },
  {
    slug: 'contacts',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'email', type: 'email' },
      { name: 'company', type: 'relationship', to: 'companies' },
      { name: 'title', type: 'text' },
    ],
  },
  {
    slug: 'deals',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'company', type: 'relationship', to: 'companies', required: true },
      { name: 'contact', type: 'relationship', to: 'contacts' },
      { name: 'value', type: 'number', min: 0 },
      { name: 'closeDate', type: 'date' },
      { name: 'owner', type: 'relationship', to: 'users', admin: { position: 'sidebar' } },
    ],
    // …
  },
]
```

ทั้งหมดกลายเป็นตารางจริง ไม่ใช่ JSON ก้อนเดียว วันหลังจะ query ด้วย SQL ก็ได้ hook ของ deals ตั้ง `owner` เป็นคนที่สร้างดีล ถ้าเขาไม่ได้เลือกคนอื่น:

```ts
hooks: {
  beforeChange: [
    ({ data, operation, user }) =>
      operation === 'create' && !data.owner && user ? { ...data, owner: user.id } : data,
  ],
},
```

ถึงตรงนี้ยังเป็น CMS อยู่ ส่วนถัดไปคือจุดที่มันไม่ใช่แค่ CMS แล้ว

## Pipeline ที่ข้ามขั้นไม่ได้

ดีลเดินจาก lead ไป qualified ไป proposal ไป won หรือไป lost จากขั้นไหนก็ได้ก่อน won ในแอปส่วนใหญ่ นี่คือ select ชื่อ `stage` ส่วนกฎว่าเปลี่ยนจากไหนไปไหนได้ อยู่ใน `if` ไม่กี่บรรทัดใน API handler และไม่มีที่อื่น หน้า admin, script หรือ endpoint อีกตัวยังตั้ง stage อะไรก็ได้อยู่ดี

template ประกาศเป็น state machine แทน:

```ts
stateMachine: {
  field: 'stage',
  initial: 'lead',
  states: {
    lead: {},
    qualified: {},
    proposal: { lock: ['value'] },
    won: { lock: true, final: true },
    lost: {},
  },
  transitions: {
    qualify: { from: 'lead', to: 'qualified' },
    propose: { from: 'qualified', to: 'proposal', requires: ['value', 'contact'] },
    win: { from: 'proposal', to: 'won', confirm: true },
    lose: { from: ['lead', 'qualified', 'proposal'], to: 'lost', confirm: { danger: true } },
    reopen: { from: 'lost', to: 'lead' },
  },
},
```

อ่านทีละบรรทัดก็ตรงกับที่ฝ่ายขายพูดกัน ส่ง proposal ไม่ได้ถ้ายังไม่มีมูลค่าและผู้ติดต่อ ส่งแล้วมูลค่าถูกล็อก ดีลที่ปิดได้ถูกล็อกทั้งใบและอยู่ที่ won ตลอด จะปิดดีลว่าแพ้ต้องยืนยันก่อน และปุ่มเป็นสีแดง

ในหน้า admin ทุก transition ที่ดีลทำได้ตอนนี้เป็นปุ่มข้าง **Save** ดีลที่ qualified จะเห็นแค่ **Propose** กับ **Lose** คอลัมน์ข้างแสดง state machine ทั้งตัว ไฮไลต์สถานะปัจจุบัน และมีประวัติว่าใครย้ายเมื่อไร พอผมกด **Propose** ที่ "Patient booking portal" ประวัติขึ้นว่า *Propose, Qualified → Proposal, 11 Dec 2026, 15:58, by sales@example.com* และช่อง **Value** ถูกปิดไม่ให้แก้

ปุ่มเป็นส่วนที่ใช้ง่าย แต่ที่สำคัญคือกฎต้องคุมได้แม้จะเลี่ยงหน้า admin ผมเลยลองแบบนั้น login เป็นเซลส์ แล้วยิง REST API ด้วย `fetch`

**ข้ามขั้น** ปิดดีลที่ยังเป็น lead:

```http
POST /api/cms/deals/4/transitions/win
→ 409 "win" doesn't start from "lead" (it starts from proposal)
```

**เลี่ยง transition** ตั้ง stage ตรงๆ แบบ API สมัยก่อน:

```http
PATCH /api/cms/deals/4    { "stage": "won" }
→ 400 stage: changes only through a transition
```

**สองคนกดพร้อมกัน** ส่ง transition เดียวกันสองครั้งในเวลาเดียวกัน:

```js
await Promise.all([
  fetch('/api/cms/deals/4/transitions/qualify', { method: 'POST', … }),
  fetch('/api/cms/deals/4/transitions/qualify', { method: 'POST', … }),
])
// → 200 และ 409
```

คนหนึ่งชนะ อีกคนได้คำตอบว่าดีลไม่ใช่ lead แล้ว ข้อสุดท้ายนี้คือจุดที่คนเขียนเองมักพลาด สถานะใหม่จะถูกเขียนก็ต่อเมื่อสถานะที่เก็บอยู่ยังเป็นค่าที่ transition เริ่มต้น และแถวประวัติถูกเขียนใน transaction เดียวกัน ดังนั้นไม่มีทางมีประวัติ "qualified" สองแถวจากการย้ายครั้งเดียว ผมจะเขียนอีกบทว่าข้างในทำงานยังไง เพราะ "เช็กก่อนแล้วค่อยเขียน" เป็น race ที่ซ่อนอยู่ในโค้ดหลายที่

การตรวจชุดเดียวกันนี้ใช้กับทุกทางเข้า ทั้งปุ่มในหน้า admin, `cms.transition()` ในโค้ดฝั่ง server ของคุณเอง, REST, GraphQL และ MCP tool ที่ AI agent ใช้ โค้ดของคุณยังตั้งสถานะตรงๆ ได้ด้วย `overrideAccess: true` สำหรับ import ข้อมูล นั่นคือทางหนีไฟ และต้องเขียนออกมาให้เห็นชัด

[คู่มือ state machine](/th/docs/state-machines) มีส่วนที่เหลือ ทั้ง `guard`, `access` ราย transition, effect แบบ `before` และ `after` และฟอร์มรับข้อมูล เช่นเหตุผลที่แพ้ดีล

## บอร์ด

บรรทัดเดียวเปลี่ยนรายการเป็นบอร์ด Kanban:

```ts
admin: {
  board: { groupBy: 'stage', fields: ['company', 'value', 'owner'] },
}
```

จะได้ปุ่ม **Board** ข้าง **List** มีคอลัมน์ละสถานะ การ์ดแต่ละใบแสดง field ที่ระบุไว้แบบเดียวกับในรายการ การ์ด "Loyalty app" ขึ้นว่า *Company Northwind Retail, Value 90,000, Owner sales@example.com* บน 1.61.0 การ์ดใบเดียวกันขึ้นว่า *Company 1, Value 90000, Owner 3* คือเอกสารที่เชื่อมไว้เป็นแค่ id และตัวเลขไม่มีจุลภาคคั่น 1.61.1 แก้เรื่องนี้แล้ว การลากการ์ดคือ transition ตัวจริง มีประวัติและการตรวจครบ บอร์ดจึงทำอะไรที่ปุ่มทำไม่ได้ไม่ได้ ระหว่างลาก คอลัมน์ที่การ์ดไม่มี transition ไปถึง หรือที่ผู้ใช้ไม่มีสิทธิ์ทำ จะเป็นสีเทา transition ที่ต้องยืนยันก็ถามก่อน ส่วนคนที่ใช้คีย์บอร์ด การ์ดทุกใบมีปุ่ม **Move to…** เปิด dialog ที่แสดงทุกคอลัมน์ และบอกว่าทำไมการ์ดไปคอลัมน์ไหนไม่ได้ บอร์ดที่ย้ายการ์ดด้วยคีย์บอร์ดไม่ได้ คือบอร์ดที่ผู้ใช้บางคนของคุณใช้ไม่ได้

saved view ทำให้แต่ละคนเห็นเฉพาะของตัวเอง:

```ts
views: [{ id: 'mine', label: { en: 'Mine', th: 'ของฉัน' }, where: { owner: { equals: '$me' } }, board: true }],
```

`$me` คือคนที่กำลังดูอยู่ view เดียวจึงแสดง pipeline ของเซลส์แต่ละคนเอง และยังมี `$now`, `$today`, `$startOfWeek` และ `$startOfMonth` ใช้ได้ทุกที่ที่ใส่ `where`

## Dashboard ตามบทบาท และแต่ละบทบาทเริ่มที่ไหน

dashboard ก็อยู่ใน config:

```ts
dashboard: [
  { type: 'stat', label: 'My open deals', collection: 'deals',
    where: { owner: { equals: '$me' }, stage: { not_in: ['won', 'lost'] } } },
  { type: 'stat', label: 'Pipeline value', collection: 'deals', sum: 'value',
    where: { stage: { not_in: ['won', 'lost'] } }, roles: ['admin', 'manager'] },
  { type: 'stat', label: 'Won this month', collection: 'deals',
    where: { stage: { equals: 'won' }, updatedAt: { gte: '$startOfMonth' } },
    roles: ['admin', 'manager'] },
  { type: 'list', label: 'My deals, closing next', collection: 'deals',
    where: { owner: { equals: '$me' }, closeDate: { gte: '$today' } },
    sort: 'closeDate', fields: ['company', 'closeDate', 'stage'], roles: ['sales'] },
  // …
],
home: ({ user }) => (user.role === 'sales' ? '/collections/deals?board=1' : undefined),
```

ตัวเลขนับและผลรวมคำนวณในฐานข้อมูล ภายในสิทธิ์อ่านของผู้ใช้แต่ละคน widget จึงไม่มีทางแสดงตัวเลขจากเอกสารที่ผู้ใช้ไม่มีสิทธิ์เห็น ผู้จัดการเห็นมูลค่า pipeline ทั้งหมด เซลส์เห็นดีลที่ยังเปิดของตัวเองและดีลที่ใกล้ปิด ส่วน `home` กำหนดว่าแต่ละบทบาทเข้ามาแล้วไปหน้าไหน เซลส์ไปที่บอร์ดเลย

ที่เหลือเป็นเรื่องถ้อยคำ เมนูจัดกลุ่มตามงาน (**งานขาย**, **ลูกค้า**) แทน "Content" คลังสื่อย้ายไปอยู่ใต้ Settings และปุ่มสร้างเขียนว่า **New Deal** (ใน admin ภาษาไทยคือ **เพิ่ม Deal**) เรื่องเล็ก แต่เป็นความต่างระหว่าง "admin ที่ generate จาก schema" กับ "CRM ของเรา"

## กฎที่ template ยังไม่มี

ระหว่างลอง ผมเจอจุดหนึ่งที่ template ปล่อยไว้ เซลส์แก้ดีลไหนก็ได้ รวมถึงดีลของผู้จัดการ view และ dashboard แค่แสดงของตัวเอง ไม่ได้กันอะไร สำหรับ demo ไม่เป็นไร แต่ทีมจริงคงอยากให้เซลส์แก้ได้เฉพาะดีลที่ตัวเองเป็นเจ้าของ

ทำได้ด้วยกฎสิทธิ์ที่คืนค่าเป็น `where` แทน boolean:

```ts
{
  slug: 'deals',
  access: {
    // Salespeople change only their own deals; managers and admins change any.
    update: ({ user }) =>
      !user ? false : user.role === 'sales' ? { owner: { equals: user.id } } : true,
  },
  // …
}
```

ผมเพิ่มกฎนี้ในโปรเจกต์ที่รันอยู่ dev server โหลดใหม่ให้เอง แล้วลองเป็น `sales@example.com`:

```http
PATCH /api/cms/deals/1   (ดีลของตัวเอง)       → 200
PATCH /api/cms/deals/2   (ดีลของผู้จัดการ)     → 403 You are not allowed to do this
POST  /api/cms/deals/2/transitions/lose    → 403 You are not allowed to do this
```

บรรทัดสุดท้ายคือสิ่งที่ผมอยากเห็น transition ต้องผ่านสิทธิ์ update ของ collection ด้วย นอกจากสิทธิ์ของตัวมันเอง กฎข้อเดียวจึงคุมทั้ง field และ pipeline กฎรูปเดียวกันใช้กับ `read` ได้ ถ้าไม่อยากให้เซลส์เห็นดีลของกันและกันเลย บอร์ดและรายการก็จะไม่แสดงดีลเหล่านั้น

## ส่วนที่ยังไม่เรียบร้อย

บอกตรงๆ มีเรื่องเดียว: **รายการเริ่มต้นมีแค่คอลัมน์ Name กับ Updated** template ไม่ได้เลือกคอลัมน์ไว้ รายการดีลจึงดูโล่งจนกว่าจะเลือกคอลัมน์เอง (admin จำไว้ให้ต่อผู้ใช้) หรือใส่ `columns` ให้ saved view เช่น `columns: ['company', 'value', 'stage', 'closeDate']` ใน view **Mine**

และข้อจำกัดที่ตั้งใจไว้อีกหนึ่งข้อ template ใช้ SQLite ซึ่งพอสำหรับทีมหนึ่งทีม server ตัวเดียว และ backup ไป S3 หรือ Google Drive ถ้าต้องมี app server หลายตัว เปลี่ยน adapter เป็น `@easy-cms/db-postgres` ส่วนอื่นของ config ไม่ต้องแก้

## Deploy

`create-easy-cms` พิมพ์ขั้นตอนไว้ให้ตอนจบ:

```bash
npx easy-cms migrate:create init     # เขียน schema เป็น migration แล้ว commit
npx easy-cms migrate                 # บน server ก่อน start
NODE_ENV=production npm run start
```

ตอนพัฒนา schema ถูก push ให้อัตโนมัติ แต่บน production มันเปลี่ยนผ่าน migration ที่ commit และรีวิวแล้วเท่านั้น การแก้ config จึงโผล่เป็น SQL ใน pull request ก่อนจะไปแตะฐานข้อมูลจริง

## ลองดู

```bash
npm create easy-cms@latest -- my-crm --template crm
```

หรือเปิด template CRM ใน [Studio](https://studio.easycms.dev) แล้วใช้ **View as** ดูหน้า admin ในมุมของแต่ละบทบาท ไม่ต้องติดตั้งอะไร ถ้าอยากเขียน config เองมากกว่าอ่าน คู่มือ [สร้าง CRM](/th/docs/build-a-crm) พาสร้าง config ชุดเดียวกันทีละขั้น

ถ้าคุณสร้างอะไรต่อจากนี้ ผมอยากรู้ว่า template พลาดตรงไหนสำหรับทีมของคุณ เพราะนั่นคือวิธีที่เวอร์ชันถัดไปของมันจะถูกเขียน คุยกันได้ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
