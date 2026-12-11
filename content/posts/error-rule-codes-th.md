---
title: "error ตรวจข้อมูลเป็นภาษาของหน้า admin: field เดียวบน error และข้อความที่ยังแปลไม่ได้"
slug: error-rule-codes-th
language: th
category: Engineering
publishedAt: 2027-01-14
coverText: "\"rule\": \"email\""
excerpt: "หน้า admin ของ Easy CMS เป็นภาษาไทย แต่ error ตอนตรวจข้อมูลมาจาก server เป็นภาษาอังกฤษ ทางแก้ไม่ใช่การแปลที่ server แต่เป็นการใส่ชื่อกฎกับตัวเลขของมันไว้ในทุก error แล้วให้ฝั่ง client พูดเอง หน้าตาบน REST, กฎ 11 ข้อ และทุกข้อความที่ยังมาเป็นภาษาอังกฤษ"
---
หน้า admin ของเรามีคำแปลภาษาไทย และแปลไว้ดี แต่จนถึง 1.61.0 คนแก้เนื้อหาที่ใช้ภาษาไทยแล้วพิมพ์อีเมลผิด จะเห็นข้อความนี้ใต้ช่อง:

```
must be a valid email address
```

เมนู ปุ่ม และคำอธิบายรอบๆ เป็นภาษาไทยหมด มีแค่ error ที่เป็นภาษาอังกฤษ เพราะมันมาจาก server และ server ไม่รู้ว่าหน้า admin ใช้ภาษาอะไร หน้า admin เก็บตัวเลือกนั้นไว้ใน browser

ทางแก้มีสองทาง บทความนี้เล่าทางที่เราเลือก หน้าตาของมันตอนส่งข้ามเครือข่าย และข้อความที่หลังแก้แล้วก็ยังมาเป็นภาษาอังกฤษ

## แปลที่ server หรือบอกว่ากฎข้อไหนไม่ผ่าน?

ความคิดแรกคือแปลที่ server หน้า admin ส่ง `Accept-Language: th` แล้ว server ตอบกลับมาว่า "ต้องเป็นอีเมลที่ถูกต้อง"

เราไม่ทำแบบนั้น ด้วยเหตุผลสามข้อ:

- **server จะต้องรู้ภาษาของทุก client** หน้า admin เป็นแค่ client ตัวหนึ่ง เว็บ Next.js แอปมือถือ และสคริปต์ก็เป็น client เหมือนกัน แต่ละตัวมีข้อความของตัวเอง และมีวิธีเลือกภาษาของตัวเอง ข้อความไทยบน server ช่วยหน้า admin ได้ตัวเดียว
- **`message` มีทั้งคนและโปรแกรมอ่าน** log, เทสต์ และ client ที่มีอยู่แล้วเทียบข้อความ "is required" กันอยู่ ถ้าทำให้มันเปลี่ยนตาม header จะพังแบบที่ไม่มีใครสังเกตทันที
- **หน้า admin มีคำแปลของตัวเองอยู่แล้ว** ภาษาละประมาณ 1,400 ข้อความ สิ่งที่ขาดคือวิธีรู้ว่าการตรวจข้อไหนที่ไม่ผ่าน

server จึงยังพูด `message` เป็นภาษาอังกฤษเหมือนเดิม แล้วเพิ่ม field สองตัว คือการตรวจในตัวข้อไหนที่ไม่ผ่าน (`rule`) และตัวเลขของมัน (`params`) ฝั่ง client เป็นคนแปลงเป็นข้อความ ส่วน `code` ยังเป็น `VALIDATION_ERROR` ทุกอย่างที่เช็ก code จึงทำงานเหมือนเดิม

## หน้าตาบน REST

ผมตั้ง collection `contacts` เล็กๆ บน 1.61.2:

```ts
{
  slug: 'contacts',
  fields: [
    { name: 'name', type: 'text', required: true, minLength: 2 },
    { name: 'email', type: 'email', required: true, unique: true },
    { name: 'age', type: 'number', min: 18 },
    { name: 'plan', type: 'select', options: ['basic', 'pro'] },
    {
      name: 'phone',
      type: 'text',
      validate: (value) =>
        value == null || /^[0-9]{9,10}$/.test(String(value)) ? true : 'use 9 or 10 digits',
    },
  ],
}
```

แล้วส่งค่าผิดไปช่องละหนึ่งค่า:

```
POST /api/cms/contacts
{ "name": "A", "email": "not-an-email", "age": 15, "plan": "gold", "phone": "12-34" }
```

```json
400
{ "errors": [
  { "message": "must be at least 2 characters", "field": "name",
    "code": "VALIDATION_ERROR", "rule": "minLength", "params": { "min": 2 } },
  { "message": "must be a valid email address", "field": "email",
    "code": "VALIDATION_ERROR", "rule": "email" },
  { "message": "must be at least 18", "field": "age",
    "code": "VALIDATION_ERROR", "rule": "min", "params": { "min": 18 } },
  { "message": "must be one of: basic, pro", "field": "plan",
    "code": "VALIDATION_ERROR", "rule": "option" },
  { "message": "use 9 or 10 digits", "field": "phone",
    "code": "VALIDATION_ERROR" }
] }
```

ทุก error ยังมี `message` ภาษาอังกฤษ สี่ตัวมี `rule` ด้วย ตัวสุดท้ายไม่มี rule เพราะมาจากฟังก์ชัน `validate` ของ field เอง เดี๋ยวเล่าข้างล่าง

GraphQL คืน object ชุดเดียวกันใน `extensions.fields` ส่วน Local API มีอยู่ใน `ValidationError.errors`

## กฎ 11 ข้อ

| `rule` | `params` | อังกฤษ | ไทย |
|---|---|---|---|
| `required` | | is required | ต้องกรอก |
| `email` | | must be a valid email address | ต้องเป็นอีเมลที่ถูกต้อง |
| `number` | | must be a number | ต้องเป็นตัวเลข |
| `date` | | must be a valid date | ต้องเป็นวันที่ที่ถูกต้อง |
| `option` | | must be one of the options | ต้องเป็นหนึ่งในตัวเลือก |
| `minLength` | `min` | must be at least {min} characters | ต้องมีอย่างน้อย {min} ตัวอักษร |
| `maxLength` | `max` | must be at most {max} characters | ต้องมีไม่เกิน {max} ตัวอักษร |
| `min` | `min` | must be at least {min} | ต้องไม่น้อยกว่า {min} |
| `max` | `max` | must be at most {max} | ต้องไม่เกิน {max} |
| `minItems` | `min` | must have at least {min} | ต้องมีอย่างน้อย {min} รายการ |
| `maxItems` | `max` | must have at most {max} | ต้องมีไม่เกิน {max} รายการ |

รายการนี้ตั้งใจให้สั้น แต่ละข้อเป็นการตรวจที่ CMS ทำเอง และมีตัวเลขอย่างมากหนึ่งตัว มันยังเป็น union type (`ValidationRule`) client ที่เขียนด้วย TypeScript จึงได้ error ตอน compile ถ้าลืมข้อไหนไป

`minItems` และ `maxItems` ใช้กับ array, block และ relationship เหมือนกัน ข้อความอังกฤษจาก server บอกว่า "rows", "blocks" หรือ "items" ส่วนข้อความของหน้า admin บอกแค่ "รายการ"

## ในหน้า admin: ยี่สิบบรรทัด

ฝั่งหน้า admin เป็นแค่การเปิดตาราง:

```ts
const RULES: Record<ValidationRule, MessageKey> = {
  required: 'validation.required',
  email: 'validation.email',
  // … กฎละหนึ่งบรรทัด
}

/** An error's text: a built-in rule in the admin's language, anything else as the server said. */
function errorText(e: ApiErrorItem): string {
  const key = e.rule ? RULES[e.rule] : undefined
  return key ? t(key, e.params ?? {}) : e.message
}
```

`Record<ValidationRule, MessageKey>` คือสิ่งที่ทำให้มันครบ ถ้าเพิ่มกฎข้อที่สิบสองใน core หน้า admin จะ compile ไม่ผ่านจนกว่าจะมีข้อความให้มัน

ฟอร์มเดียวกัน ตอนตั้งหน้า admin เป็นภาษาไทย:

![ฟอร์ม "สร้าง Contact" ในหน้า admin ภาษาไทยหลังกดบันทึก กล่องสีแดงข้างบนบอกให้แก้ 4 ช่อง Name, Email และ Age มีข้อความภาษาไทย: ต้องมีอย่างน้อย 2 ตัวอักษร, ต้องเป็นอีเมลที่ถูกต้อง, ต้องไม่น้อยกว่า 18 ส่วน Phone บอกว่า "use 9 or 10 digits" เป็นภาษาอังกฤษ ข้อความเดียวกันขึ้นเป็นสีแดงใต้แต่ละช่องด้วย](/images/blog/error-rule-codes/errors.th.png)

ชื่อ อีเมล และอายุเป็นภาษาไทย ส่วนเบอร์โทรยังเป็นภาษาอังกฤษ และนั่นถูกแล้ว หน้า admin แสดงสิ่งที่ฟังก์ชันของผมเองคืนมา

![ซ้ายคือ server: การตรวจในตัว (required, email, number, date, option, ความยาวต่ำสุดและสูงสุด, ค่าต่ำสุดและสูงสุด, จำนวนรายการต่ำสุดและสูงสุด) ตอบ 400 VALIDATION_ERROR พร้อม message, field, rule และ params ขวาคือหน้า admin: rule ? t(RULES[rule], params) : message อายุที่ min 18 กลายเป็น "ต้องไม่น้อยกว่า 18" error ที่ไม่มี rule แสดงตามที่ส่งมา: validate ของคุณเอง, must be unique และ error เรื่อง type](/images/blog/error-rule-codes/diagram-1.th.png)

## สิ่งที่ยังมาเป็นภาษาอังกฤษ

ส่วนนี้คือสิ่งที่ผมอยากรู้ก่อนจะพึ่งมัน

**`validate` ของคุณเอง** string ที่คุณคืนมาจะแสดงตามนั้นในทุกภาษา ตั้งใจให้เป็นแบบนี้ CMS แปลข้อความของคุณไม่ได้ ถ้าหน้า admin เป็นภาษาไทยและไม่มีอะไรอื่นอ่าน API ก็คืนภาษาไทยได้เลย ถ้ามี client อื่นอ่าน API ด้วย คุณต้องเลือกภาษาเดียวให้ทุกคน ตอนนี้ยังไม่มีวิธีคืน rule ของคุณเอง

**field ที่ unique** contact คนที่สองที่ใช้อีเมลซ้ำได้แบบนี้:

```json
{ "message": "must be unique", "field": "email", "code": "VALIDATION_ERROR" }
```

ไม่มี rule หน้า admin ภาษาไทยจึงแสดง "must be unique" เป็นภาษาอังกฤษ การตรวจ unique ไม่ได้อยู่ในชุดการตรวจ field ที่ได้ rule มันรันในขั้นตอนของตัวเองที่ถามฐานข้อมูลว่าค่านี้มีคนใช้แล้วหรือยัง และรายงาน error โดยไม่มี rule แบบเดียวกันกับ "is already used" ของ key ของ role และชื่อโฟลเดอร์ และข้อความ "already a connection named…" ในหน้า Integrations

**รายการตัวเลือก** ข้อความอังกฤษของ `plan` บอกชื่อตัวเลือก ("must be one of: basic, pro") แต่ rule ไม่มี `params` เพราะตัวเลือกเป็น string และ `params` เก็บได้แค่ตัวเลข ข้อความไทยจึงบอกแค่ "ต้องเป็นหนึ่งในตัวเลือก" โดยไม่บอกชื่อ ในหน้า admin มี dropdown แสดงให้อยู่แล้ว แต่ client ของ API ที่แปล `option` เองจะเสียรายการนั้นไป

**ข้อความที่ไม่มี rule เลย** "must be a string", "must be true or false", "must be an array", "must be JSON-serializable" และการตรวจรูปร่างของ rich text ส่วนใหญ่จะเจอจากสคริปต์ที่ส่ง type ผิด ไม่ใช่จากหน้า admin ที่ช่องกรอกสร้างค่าแบบนั้นไม่ได้

**หน้าจอที่แสดงข้อความแรกตรงๆ** ฟอร์มแก้ไขใช้ `errorText` แต่ในหน้า admin ยังมีอีกประมาณสิบที่ที่แสดง `e.errors[0]?.message` ตรงๆ เช่น view แบบ board และปฏิทิน การอัปโหลด backup, role, API key และหน้าตั้งค่าอีกนิดหน่อย การบันทึกจากหน้าพวกนั้นที่ไม่ผ่านการตรวจในตัว จะแสดงข้อความภาษาอังกฤษ ทั้งที่ error มี rule อยู่ เรื่องนี้ผมเจอในโค้ด ไม่ได้เห็นบนหน้าจอ

**client อื่น** TypeScript client กำหนด type ของ error เป็น `{ message, code? }` ค่า `rule` และ `params` อยู่ใน object ตอนรัน แต่ TypeScript ไม่รู้จัก จึงต้อง cast เอง ส่วน MCP server ส่งให้ assistant แค่ `field: message` ซึ่งเหมาะกับ language model อยู่แล้ว

## เทสต์ครอบคลุมอะไร

- `packages/core/test/document.test.ts`: rule และ params บน error จากการตรวจเอง
- `packages/integration/test/rest.test.ts`: `rule` ในคำตอบของ REST
- `packages/plugin-graphql/test/graphql.test.ts`: `rule` ใน `extensions.fields` ของ GraphQL
- `packages/admin/test/lib.test.ts`: `errorText` เป็นภาษาไทยเมื่อมี rule และข้อความของ field เองยังเหมือนเดิม

ไม่มีเทสต์ว่า error ของ unique หรือของ board มาถึงหน้า admin เป็นภาษาไทย เพราะมันไม่ได้มาเป็นภาษาไทย

## สรุปทั้งหมด

- เก็บ `message` เป็นภาษาเดียวไว้สำหรับ log, เทสต์ และ client เก่า แล้วเพิ่มรายชื่อกฎชุดเล็กที่ปิดไว้ข้างๆ พร้อมตัวเลขของมัน
- ให้แต่ละ client พูดกฎเป็นภาษาของตัวเอง ใน TypeScript ใช้ `Record<Rule, Text>` แล้วการลืมข้อไหนจะเป็น error ตอน compile
- รู้ไว้ว่ารายการนี้ไม่ครอบคลุมอะไร: ข้อความ `validate` ของคุณเอง, ค่าที่ซ้ำ, รายการตัวเลือก, error เรื่อง type และหน้าจอ admin ที่แสดงข้อความแรกตรงๆ

ขั้นต่อไปเห็นได้จากรายการข้างบน: rule สำหรับค่าที่ซ้ำ วิธีให้ `validate` คืน rule และให้หน้าจอ admin ที่เหลือใช้ `errorText` ทั้งหมดนี้ยังไม่มีใน 1.61.2
