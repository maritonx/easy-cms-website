---
title: "ยอดรวมที่ไม่เพี้ยน: computed field และคำสั่งที่ต้องรันหลังแก้สูตร"
slug: computed-fields-th
language: th
category: Guide
publishedAt: 2026-12-29
coverText: "easy-cms recompute"
excerpt: "ยอดต่อแถวและยอดรวมของใบเสนอราคาที่ CMS คำนวณให้ทุกครั้งที่บันทึก แสดงสดในหน้า admin และ filter ใน SQL ได้ ผลตอนที่ผมแก้สูตรกับใบเสนอราคาที่บันทึกไว้ห้าใบ ทำไมทางแก้เป็นคำสั่ง ไม่ใช่ migration และสูตรที่ throw ทำอะไรกับการบันทึก"
---
ใบเสนอราคามีหลายแถว แต่ละแถวมีราคา จำนวน และยอดของแถว ใต้แถวมีส่วนลดและยอดรวม ไม่ควรมีใครต้องพิมพ์ยอดเอง และทุกหน้ารายการใบเสนอราคาก็อยากกรองด้วยยอดพวกนี้ เช่น "ใบที่เกิน ฿10,000" หรือ "เรียงจากยอดมากไปน้อย"

ก่อน 1.58.0 Easy CMS มีสูตรสำเร็จให้สองแบบ และทั้งสองแบบคุณต้องทำให้ถูกเอง แบบแรกคือ hook `beforeChange` คำนวณยอดตอนบันทึก ถ้าจำได้ว่าต้องทำทั้งตอนสร้างและตอนแก้ แบบที่สองคือ hook `afterRead` คำนวณตอนอ่าน ซึ่ง filter ด้วยค่านั้นไม่ได้ และคนแก้เนื้อหาจะเห็นยอดใหม่ต่อเมื่อกด Save แล้วเท่านั้น

ตั้งแต่ 1.58.0 ตัว field บอกเองว่าค่าของมันคำนวณอย่างไร แล้ว CMS ทำส่วนที่เหลือ บทความนี้คือสิ่งที่ผมได้ตอนลองบน 1.61.2: config, ใบเสนอราคาที่บันทึกแล้วห้าใบ, การแก้สูตร, สูตรที่ throw และส่วนที่ยังเป็นหน้าที่ของคุณ ก่อนโพสต์ผมรันทุกขั้นซ้ำบน 1.64.2 ซึ่งเป็นเวอร์ชันปัจจุบัน ผลออกมาเหมือนเดิมทุกตัว มีอยู่ขั้นเดียวรอบๆ นั้นที่ง่ายขึ้น คือการรัน `easy-cms migrate` กับฐานข้อมูลที่สคริปต์ของคุณเปิดในโหมดพัฒนาด้วย ผมเล่าไว้ในหัวข้อเรื่อง migration

## Config

```ts
const num = (v: unknown) => (typeof v === 'number' ? v : 0)

{
  slug: 'quotes',
  fields: [
    { name: 'title', type: 'text' },
    {
      name: 'items',
      type: 'array',
      fields: [
        { name: 'price', type: 'number' },
        { name: 'qty', type: 'number' },
        {
          name: 'lineTotal',
          type: 'number',
          computed: {
            mode: 'stored',
            deps: ['price', 'qty'],
            compute: ({ siblingData }) => num(siblingData.price) * num(siblingData.qty),
          },
        },
      ],
    },
    { name: 'discount', type: 'number' },
    {
      name: 'total',
      type: 'number',
      index: true,
      computed: {
        mode: 'stored',
        deps: ['items', 'discount'],
        compute: ({ data }) =>
          (data.items ?? []).reduce((sum, row) => sum + num(row.lineTotal), 0) - num(data.discount),
      },
    },
    {
      name: 'label',
      type: 'text',
      computed: {
        mode: 'virtual',
        deps: ['title', 'total'],
        compute: ({ data }) => `${data.title} · ฿${num(data.total).toLocaleString('en')}`,
      },
    },
  ],
}
```

ในนี้มีสามเรื่องที่ควรดูใกล้ๆ

**`siblingData` กับ `data`** `lineTotal` อยู่ในแถว จึงอ่านแถวของตัวเอง (`siblingData`) ส่วน `total` อยู่ระดับบนสุด จึงอ่านทั้งเอกสาร (`data`) CMS คำนวณแถวก่อน แล้วค่อยคำนวณระดับบน `total` จึงรวมยอดต่อแถวที่เพิ่งคำนวณเสร็จได้

**`deps` เขียนเอง** เป็นรายชื่อ field ข้างๆ ที่ค่านี้ขึ้นอยู่ CMS ใช้มันสองอย่าง คือลำดับการคำนวณ (`label` ต้องใช้ `total` จึงคำนวณ `total` ก่อน) และจังหวะที่หน้า admin ต้องขอค่าใหม่ มันไม่ได้ใช้ตัดสินว่าจะคำนวณใหม่ตอนบันทึกหรือไม่ ค่าแบบ stored คำนวณใหม่ทุกครั้งที่บันทึก ไม่ว่าอะไรจะเปลี่ยน

เราเลือกให้ track dependency อัตโนมัติก็ได้ ด้วย proxy ที่จดว่า `compute` อ่าน field ไหนบ้าง แต่ ADR ปัดตกไป เพราะไม่มีทางรู้ว่าฟังก์ชันขึ้นกับอะไรจนกว่ามันจะรัน และโค้ดที่อ่าน `shipping` เฉพาะบางประเทศจะพลาดประเทศอื่นแบบเงียบๆ ในทางกลับกัน ถ้าพิมพ์ชื่อผิดในรายการที่เขียนเอง จะพังตั้งแต่ตอน boot:

```
Invalid Easy CMS config (1 problem):
  • collections.quotes.fields.total.computed.deps: no field named "prise" beside it
    → deps name fields in the same list (the document, the group, or the row)
```

ถ้าขึ้นต่อกันเป็นวงก็เช่นกัน:

```
  • collections.quotes.fields.a.computed.deps: computed fields depend on each other: a → b → a
```

**`stored` กับ `virtual`** ตัวเลือกนี้คือเนื้อหาที่เหลือของบทความ

## Stored: คอลัมน์จริง คำนวณทุกครั้งที่บันทึก

ผมสร้างใบเสนอราคาห้าใบจากสคริปต์ และตั้งใจส่ง `total: 1` ไปกับทุกใบ:

```ts
await cms.create('quotes', {
  title: 'Website redesign',
  discount: 2000,
  items: [{ price: 40000, qty: 1 }, { price: 1500, qty: 6 }],
  total: 1,
})
```

สิ่งที่ได้กลับมา:

```
quote 1: {"items":[{"price":40000,"qty":1,"lineTotal":40000},{"price":1500,"qty":6,"lineTotal":9000}],
          "discount":2000,"total":47000,"label":"Website redesign · ฿47,000"}
```

เลข `1` ที่ส่งไปถูกตัดทิ้งโดยไม่มี error ตั้งใจให้เป็นแบบนี้ คุณอ่านเอกสาร แก้ field เดียว แล้วส่งทั้งก้อนกลับไปได้ โดยไม่ต้องลบ field ที่คำนวณออกก่อน ราคาที่ต้องจ่ายคือ สคริปต์ที่คิดว่าตัวเองกำลังตั้งค่า `total` จะไม่ได้รับสัญญาณอะไรเลยว่ามันไม่ได้ตั้ง

ยอดรวมทั้งห้าใบออกมาเป็น 47000, 8000, 4000, 19000 และ 9600 เพราะ `total` เป็นคอลัมน์จริงที่มี index การกรองนี้จึงเป็น SQL filter ธรรมดา:

```ts
await cms.find('quotes', { where: { total: { gte: 10000 } } })
// → id 1 และ 4
```

ในขั้นตอนการบันทึก ค่าที่คำนวณจะถูกคำนวณหลัง `beforeValidate` และก่อน `beforeChange` hook `beforeChange` ของคุณจึงเห็นยอดที่คำนวณเสร็จแล้ว และตรวจได้เลย (เช่น "ใบเสนอราคาเกิน ฿1M ต้องมีคนอนุมัติ") โดยไม่ต้องคำนวณซ้ำ

## Virtual: คำนวณตอนอ่าน ไม่มีคอลัมน์

`label` ไม่มีคอลัมน์ มันถูกคำนวณทุกครั้งที่อ่านใบเสนอราคา ใช้แสดงผลได้ดี แต่ถ้า filter หรือ sort ด้วยมันจะได้ error ที่บอกว่าต้องทำอะไร:

```
"label" can't be filtered or sorted by: "label" is a virtual computed field
(worked out when read, no column). Use computed: { mode: 'stored' } to filter and sort by it
```

คำขอจาก API เจอ error นี้ตอนรัน ส่วน config ที่ใช้ field virtual ใน view ของหน้ารายการใน admin, การเรียงเริ่มต้น หรือ badge จะเจอตั้งแต่ตอน boot

สรุปคือ `virtual` สำหรับค่าที่แค่แสดง และ `stored` สำหรับทุกอย่างที่จะ filter, sort, ทำ index หรือออกรายงาน

## ในหน้า admin: server คำนวณให้ระหว่างที่พิมพ์

หน้า admin เป็นแอป Vue ที่ build ไว้ล่วงหน้า ส่วนฟังก์ชัน `compute` อยู่ใน config ของคุณฝั่ง server เราไม่อยากมีสูตรสองชุด คือ TypeScript สำหรับตอนบันทึก กับภาษา expression อะไรสักอย่างสำหรับ browser หน้า admin จึงถาม server

300ms หลังจาก field ใน `deps` เปลี่ยน หน้า admin ส่งค่าในฟอร์มไปที่ `POST /api/cms/quotes/1/compute` server รัน `compute` ตัวเดียวกับที่ใช้ตอนบันทึก ไม่เขียนอะไรลงฐานข้อมูล แล้วส่งค่ากลับมา คำขอนี้ใช้สิทธิ์ update ของคนที่กำลังแก้ ผมเปลี่ยนจำนวนในแถวที่ 2 จาก 6 เป็น 10:

![หน้าแก้ไขใบเสนอราคา #1 ใน admin ของ Easy CMS ภาษาไทย ช่อง Qty ของแถวที่ 2 กำลังถูกแก้และเป็น 10 ช่อง Line total สีเทาของแถวนั้นเป็น 15000 ข้างล่าง Total เป็น 53000 และ Label เป็น "Website redesign · ฿53,000" แถบล่างบอกว่ายังมีการแก้ไขที่ยังไม่บันทึก](/images/blog/computed-fields/live.th.png)

ยอดของแถวเป็น 15000 ยอดรวมเป็น 53000 label อัปเดตตาม และแถบล่างยังบอกว่ายังไม่บันทึก ไม่มีอะไรถูกบันทึก field ที่คำนวณไม่มีช่องให้พิมพ์ มีแค่ค่าสีเทา

ราคาที่ต้องจ่ายคือการคุยกับ server ทุกครั้งที่หยุดพิมพ์ ถ้าเน็ตช้า ยอดจะตามหลังสิ่งที่พิมพ์ และถ้าคำตอบมาถึงหลังจากมีการแก้ที่ใหม่กว่า หน้า admin จะไม่ใช้คำตอบนั้น

![ฟังก์ชัน compute ตัวเดียวในสามที่ บันทึก: หลัง beforeValidate คำนวณแถวก่อนแล้วตามลำดับ deps คือ lineTotal แล้ว total ก่อน beforeChange ลงคอลัมน์จริงที่ filter, sort และทำ index ได้ อ่าน: field virtual อย่าง label คำนวณจากข้อมูล ไม่มีคอลัมน์ where หรือ sort ด้วยมันได้ error หน้า admin: 300ms หลัง field ใน deps เปลี่ยน ส่ง POST /quotes/1/compute เปลี่ยน qty 6 เป็น 10 ได้ total 53000 และไม่เขียนอะไร ข้างล่าง: หลังแก้สูตร รัน npx easy-cms recompute quotes ทีละ 100 ตาม id เขียนเฉพาะที่เปลี่ยนถ้า updatedAt ยังเท่าเดิม คง updatedAt ไม่รัน hook หรือ webhook](/images/blog/computed-fields/diagram-1.th.png)

## แก้สูตรกับใบเสนอราคาที่บันทึกแล้วห้าใบ

ส่วนนี้คือที่คนพลาดกัน เราตัดสินใจบวก VAT 7% เข้าไปในยอดรวม หลังหักส่วนลด:

```ts
compute: ({ data }) =>
  Math.round(((data.items ?? []).reduce((sum, row) => sum + num(row.lineTotal), 0) - num(data.discount)) * 1.07),
```

ผม restart ด้วยสูตรใหม่ แล้วอ่านใบเสนอราคาอีกรอบโดยไม่บันทึกอะไร:

```
all → [{"id":1,"total":47000},{"id":2,"total":8000},{"id":3,"total":4000},{"id":4,"total":19000},{"id":5,"total":9600}]
total >= 10000 → ids 1, 4
```

ไม่มีอะไรเปลี่ยน ค่าแบบ stored คือค่าที่เขียนไว้ตอนบันทึกครั้งล่าสุด สูตรใหม่จะรันก็ต่อเมื่อใบนั้นถูกบันทึกอีกครั้ง ผมบันทึกใบที่ 2 ใบเดียว:

```
quote 2 saved: 8000 → 8560
```

ตอนนี้มีใบหนึ่งที่ใช้สูตรใหม่ และอีกสี่ใบที่ยังใช้สูตรเก่า รายงานที่รวมยอดจะปนกันทั้งสองแบบ และใบที่ 5 (9600 ก่อน VAT, 10272 หลัง VAT) ไม่อยู่ในรายการ "เกิน ฿10,000" ทั้งที่ตอนนี้ควรอยู่

CMS ไม่มีทางรู้เรื่องนี้เอง สูตรคือฟังก์ชัน และฐานข้อมูลไม่ได้จดไว้ว่าค่าแต่ละค่าเขียนโดยฟังก์ชันไหน ใน ADR วางแผนไว้ว่าจะเตือนตอน boot เมื่อ `deps` เปลี่ยน แต่ใน 1.61.2 ผมไม่เจอคำเตือนนั้น ใน 1.64.2 ก็ยังไม่มี และการแก้แบบนี้ที่เปลี่ยนแค่เลขคณิตก็จะไม่ทำให้มันเตือนอยู่ดี

ทางแก้คือคำสั่ง:

```
$ npx easy-cms recompute quotes
5 checked, 4 updated (last id 5)
Done: 5 document(s) of quotes checked, 4 updated.
```

อัปเดตสี่ใบ ไม่ใช่ห้า เพราะใบที่ 2 ถูกอยู่แล้ว หลังรัน:

```
all → 50290, 8560, 4280, 20330, 10272
total >= 10000 → ids 1, 4, 5
```

รันรอบที่สองได้ `0 updated` จะรันกี่รอบก็ได้ เพราะมันเขียนเฉพาะค่าที่ต่างจากเดิม

สิ่งที่ `recompute` ทำ ตามโค้ด:

- อ่าน collection ทีละ batch ละ 100 เรียงตาม id
- คำนวณ stored computed field ของแต่ละเอกสาร แล้วเทียบกับค่าในแถว
- เขียนเฉพาะเอกสารที่เปลี่ยน และเขียนก็ต่อเมื่อ `updatedAt` ยังเป็นค่าเดิมที่อ่านมา (compare and swap) ถ้ามีคนบันทึกใบเสนอราคาระหว่างที่คำสั่งรัน การบันทึกของเขาชนะ เพราะการบันทึกนั้นคำนวณค่าใหม่ไปแล้ว
- คง `updatedAt` ไว้ตามเดิม เนื้อหาไม่ได้เปลี่ยน รายการ "แก้ไขล่าสุด" จึงไม่เต็มไปด้วยใบเสนอราคาทุกใบ ผมเช็กในตารางแล้ว มีแค่ใบที่ 2 ที่ผมบันทึกเองที่ `updated_at` ใหม่กว่าเดิม
- ไม่รัน hook ไม่ใช้กฎสิทธิ์ ไม่สร้าง version และไม่ส่ง webhook

ข้อสุดท้ายมีสองด้าน ไม่มีอะไรได้รับ webhook เรื่องยอดใหม่ ถ้าคุณล้าง cache จาก webhook หน้าเว็บจะยังแสดงยอดเก่าจนกว่าคุณจะล้างเอง

## ทำไมเป็นคำสั่ง ไม่ใช่ migration

migration ใน Easy CMS เป็นไฟล์ SQL บวก data step ที่ใส่หรือไม่ใส่ก็ได้ ซึ่งได้แค่ตัวรัน SQL ส่วนสูตรเป็น TypeScript ใน config ของคุณ migration เพิ่มคอลัมน์ `total` ได้ แต่รัน `compute` ของคุณเพื่อเติมค่าไม่ได้

สองขั้นนี้จึงแยกกัน และ `migrate:create` จะบอกขั้นที่สองให้ ผมเพิ่ม `itemCount` แบบ stored ให้ใบเสนอราคาที่มีอยู่แล้ว:

```
$ npx easy-cms migrate:create item-count
Created …/migrations/20261204103753_item_count.sql (1 statements).
Review it, commit it, then run `easy-cms migrate` where you deploy.
New stored computed field(s) itemCount of quotes: after `easy-cms migrate`, run `easy-cms recompute quotes` to fill them in existing documents.
```

จากนั้นรัน `easy-cms migrate` บน 1.64.2 จบแค่นั้น: `Applied 1 migration(s).` และคอลัมน์ใหม่ก็มาแล้ว

บน 1.61.2 ขั้นเดียวกันนี้ไปติดที่ `migrate` ผมลองบน 1.61.2 ที่ติดตั้งใหม่ โดยฐานข้อมูลตั้งต้นจาก migration ตั้งแต่แรก:

```
$ npx easy-cms migrate
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

สคริปต์ที่ผมใช้สร้างใบเสนอราคาโหลด config ผ่าน Local API จึงเป็นการเปิด CMS ในโหมดพัฒนา คือไม่มี `NODE_ENV=production` บน 1.61.2 การเปิดแบบนั้นจะจดว่ามีการ push schema ในโหมดพัฒนา แม้ไม่มีอะไรให้ push ก็ตาม และหลังจากนั้น `migrate` ก็ไม่ยอมรันกับฐานข้อมูลนี้อีก ตั้งแต่ 1.64.1 การเปิดในโหมดพัฒนาจะไม่แตะฐานข้อมูลที่ตั้งจาก migration ถ้า config ตรงกับ migration อยู่แล้ว ถ้าไม่ตรงจะเตือนก่อน push ฉะนั้นให้รัน `migrate:create` กับ `migrate` ก่อนเปิดอะไรในโหมดพัฒนาที่มี field ใหม่

ก่อน recompute คอลัมน์ใหม่ว่างทั้งห้าแถว คำเตือนนี้ขึ้นเฉพาะตอนที่ migration เพิ่มคอลัมน์ การแก้สูตรไม่ได้เพิ่มคอลัมน์ จึงไม่มีอะไรเตือนคุณ ใส่ `recompute` ไว้ใน pull request เดียวกับที่แก้สูตร และในโน้ตของการ deploy

## สูตรที่ throw

เพื่อดูว่าอะไรพังบ้าง ผมทำให้ `itemCount` throw สำหรับใบเดียว คือ "Hosting, one year" (id 3)

บันทึกใบนั้น:

```
Error: computed field "itemCount" failed: no count for hosting
```

การบันทึกถูกปฏิเสธ ไม่มีอะไรถูกเขียน ใบนั้นยังมีส่วนลดค่าเดิม error บอกชื่อ field และ path ถ้ามันอยู่ในแถว (`items.0.lineTotal`) คุณจึงรู้ว่าต้องไปดูสูตรไหน

recompute ทั้ง collection:

```
$ npx easy-cms recompute quotes
computed field "itemCount" failed: no count for hosting
exit 1
```

ใบที่ 1 และ 2 ถูกเขียนไปแล้ว ส่วน 3, 4 และ 5 ยังว่าง ไม่มีบรรทัดความคืบหน้าขึ้นมาก่อน เพราะมันพิมพ์หลังจบแต่ละ batch และทั้งห้าใบอยู่ใน batch แรก ถ้ามีเอกสารเป็นพันจะเห็นบรรทัด `last id …` และ `--after <id>` จะเริ่มต่อจาก batch สุดท้ายที่เสร็จ ถ้ามีไม่กี่ใบ ก็แก้สูตรแล้วรันใหม่ตั้งแต่ต้อง ซึ่งปลอดภัยเพราะมันเขียนเฉพาะที่เปลี่ยน หลังแก้: `5 checked, 3 updated (last id 5)`

สูตรที่ throw กับเอกสารแปลกๆ ใบเดียว จะทำให้บันทึกเอกสารใบนั้นไม่ได้เลย และหยุด recompute ไว้ตรงนั้น ให้ถือว่าค่าที่ไม่มีเป็นศูนย์หรือ `null` ใน `compute` (`num()` มีไว้เพื่อเรื่องนี้) แทนที่จะปล่อยให้ throw

## เทสต์ครอบคลุมอะไร

- `packages/integration/test/computed.test.ts`: ค่าแบบ stored ตอนสร้างและแก้ (แถวก่อน ตามลำดับ dependency), ค่าที่ส่งมาถูกตัดทิ้ง, filter และ sort ด้วยค่า stored และปฏิเสธค่า virtual, ค่า virtual ตอนอ่าน, `compute` ที่ไม่เขียนอะไร, global, `recompute` ที่ไม่แตะ `updatedAt` และ error ตอน boot
- `packages/admin/test/computed.test.ts`: ฟอร์มหา computed field อย่างไร ถามใหม่เมื่อไหร่ (เฉพาะตอนที่ dependency เปลี่ยน) และคัดลอกคำตอบเข้าแถวอย่างไร
- `packages/cli/test/cli.test.ts`: คำเตือนของ `migrate:create` และ `recompute` ทั้งแบบมีและไม่มี `--after`

ที่ผมหาเทสต์ไม่เจอ: สูตรที่ throw ระหว่าง `recompute` และการที่หน้า admin ไม่ใช้คำตอบที่มาถึงหลังการแก้ที่ใหม่กว่า เรื่องแรกผมเช็กด้วยมือไว้ข้างบนแล้ว

## ข้อจำกัด

- **ภายในเอกสารเดียวเท่านั้น** `deps` ชี้ได้แค่ field ของเอกสารเดียวกัน รวม group และแถว "ยอดรวมของออเดอร์ทั้งหมดของลูกค้าคนหนึ่ง" ไม่ใช่ computed field ให้ทำด้วย `afterChange` กับ job หรือ workflow
- **แก้สูตรแล้วต้องรัน `recompute` เอง** ไม่มีการเก็บ hash ของสูตร และ 1.64.2 ก็ยังไม่เตือนตอน boot
- **Draft** `recompute` เขียนแถวที่เผยแพร่แล้ว draft ที่ค้างอยู่จะได้ค่าใหม่ตอนบันทึกครั้งถัดไป
- **recompute ไม่รัน hook หรือ webhook** อะไรที่คุณ sync ไว้ด้วย hook หรือ webhook ต้อง refresh แยกเอง
- **ค่าที่ส่งมาถูกตัดทิ้งแบบเงียบๆ** ดีสำหรับการอ่านแล้วส่งกลับ แต่ทำให้สคริปต์ import ที่ตั้งค่า `total` งงได้
- **`compute` รันทุกครั้งที่บันทึก และทุกครั้งที่อ่านสำหรับ field virtual** ใช้แค่ข้อมูลในเอกสารเอง ถ้าเรียกบริการภายนอกในนั้น ทุกการบันทึกและทุกการพิมพ์ในหน้า admin จะช้าลง
- **Type** ได้ค่าเดียวแบบธรรมดา: text, textarea, number, boolean, date, email, json หรือ select computed field ตั้ง localized ไม่ได้ ถ้า field ที่มันขึ้นอยู่เป็น localized `compute` จะได้ค่าเป็น `{ [locale]: value }`

## สรุปทั้งหมด

- ใส่สูตรไว้ที่ field: `computed: { mode, deps, compute }`
- ใช้ `stored` กับทุกอย่างที่จะ filter, sort หรือออกรายงาน ใช้ `virtual` เมื่อแค่แสดงผล
- เขียน `deps` เอง ชื่อผิดและการขึ้นต่อกันเป็นวงจะพังตั้งแต่ตอน boot
- หน้า admin แสดงค่าสดด้วยการถาม server จึงมีสูตรชุดเดียว ไม่ใช่สองชุด
- แก้สูตร stored แล้วให้รัน `npx easy-cms recompute <collection>` รันซ้ำได้ปลอดภัย และคง `updatedAt` ไว้
- อย่าให้ `compute` throw กับข้อมูลแปลกๆ มันจะทำให้บันทึกเอกสารนั้นไม่ได้ และหยุด recompute

computed field มีอธิบายไว้ใน[คู่มือ computed fields](/th/docs/computed-fields) และเหตุผลของการตัดสินใจอยู่ใน ADR-0075 ใน repository
