---
title: "หลายเว็บในฐานข้อมูลเดียว: ตัวกรอง tenant อยู่ตรงไหน และ query ที่ข้ามมันโดยตั้งใจ"
slug: multi-tenant-one-database-th
language: th
category: Engineering
publishedAt: 2027-01-26
coverText: "WHERE tenant_id = ?"
excerpt: "Easy CMS แยกหลายแบรนด์หรือหลายลูกค้าออกจากกันในฐานข้อมูลเดียวอย่างไร ด้วยคอลัมน์ tenant หนึ่งคอลัมน์ และจุดเดียวที่ใส่มันให้ทุกการอ่าน ผลตอนที่ผม query จากสคริปต์ สิ่งที่หลุดหลังปล่อยรุ่นแรก และกฎสำหรับโค้ดฝั่ง server ที่ตัวกรองบังคับแทนคุณไม่ได้"
---
เอเจนซีหนึ่งดูแลเว็บลูกค้ายี่สิบเว็บ บริษัทหนึ่งมีสี่แบรนด์ ทั้งคู่อยากได้ admin เดียว deploy เดียว ฐานข้อมูลเดียว และทั้งคู่ต้องการสัญญาข้อเดียวกัน: ลูกค้ารายหนึ่งต้องไม่เห็นฉบับร่าง ผู้ใช้ หรือค่าตั้งของลูกค้ารายอื่น

วิธีทำให้สัญญานี้พังเป็นที่รู้จักกันดี ที่ไหนสักแห่งในโค้ดมี query ที่ลืม `WHERE tenant_id = ?` แล้วข้อมูลของคนอื่นก็โผล่ให้ลูกค้าเห็น Easy CMS มี plugin multi-tenant และการออกแบบทั้งหมดมีไว้เพื่อไม่ให้มีเป็นพันจุดที่ลืม `WHERE` นั้นได้ มันมีจุดเดียว บทความนี้จะชี้ว่าอยู่ตรงไหน ผลตอนที่ผม query จากสคริปต์ อะไรหลุดไปหลังปล่อยรุ่นแรก และ query แบบเดียวที่ข้ามตัวกรองโดยตั้งใจ

## ฐานข้อมูลเดียว คอลัมน์เดียว

จะให้แต่ละ tenant มีฐานข้อมูลของตัวเองก็ได้ เราตัดสินใจไม่ทำแบบนั้นใน ADR-0047: มันต้องมี CMS หลาย instance ใน process เดียว และต้องรัน migration ทุก tenant บันทึกการตัดสินใจเขียนไว้ตรงๆ ว่าถ้าลูกค้าห้ามใช้ฐานข้อมูลร่วมกันเลย ให้แยก CMS ไปเลย

จึงเป็นการแยกระดับแถว แบบเดียวกับ plugin multi-tenant ของ Payload config ระบุ collection ที่เป็นของ tenant:

```ts
import { multiTenantPlugin } from '@easy-cms/plugin-multi-tenant'

export default defineConfig({
  // …
  plugins: [
    multiTenantPlugin({
      collections: ['posts', 'pages', 'media'], // each document belongs to one tenant
      globals: ['site-settings'], // one value per tenant
    }),
  ],
})
```

ได้ collection `tenants` (ชื่อ, slug, โดเมน) เพิ่มมา ได้ relationship `tenant` พร้อม index บนทุก collection ที่ระบุ และได้รายการ `{ tenant, role }` บนผู้ใช้แต่ละคน คนหนึ่งเป็น editor ในแบรนด์หนึ่งและเป็น admin อีกแบรนด์ได้ ADR-0047 ระบุสามอย่างที่เราทำเพิ่มจากแบบของ Payload: ค่า unique ต่อ tenant, บทบาทต่อ tenant และ global ต่อ tenant

## request ได้ tenant มาจากไหน

request บอก tenant ของมันได้สี่ทาง ตรวจตามลำดับนี้:

1. header `x-easy-cms-tenant`
2. `?tenant=` ใน URL
3. cookie ของ admin ที่ตัวสลับ tenant ตั้งไว้
4. host ของ request เทียบกับโดเมนของแต่ละ tenant

plugin หาค่านี้ใน `onRequest` ซึ่งเป็น hook ของ core ที่แปลง request เป็น `context` และปรับผู้ใช้ไปพร้อมกัน สมาชิกที่ขอ tenant ที่ตัวเองไม่ได้อยู่จะได้ tenant ของตัวเองแทน บทบาทของเขาจะกลายเป็นบทบาทใน tenant นั้น และถูกทำเครื่องหมาย `scoped` ซึ่งกันไม่ให้เข้าค่าตั้งระบบ backup และบทบาท ผู้ใช้ที่เข้าถึงได้ทุก tenant (บทบาท `admin` โดยค่าเริ่มต้น) เห็นทั้งหมด หรือเห็นเฉพาะ tenant ที่เลือก

ใน core ไม่มีคำว่า tenant เลย `onRequest`, `context`, ผู้ใช้แบบ `scoped`, `scope` ของ global, `uniqueWithin` และ `admin.switcher` เป็น hook กลางทั้งหมด plugin เป็นโค้ดเดียวที่รู้ว่า tenant คืออะไร

## ตัวกรองคือกฎสิทธิ์

plugin ไม่ได้เติม `WHERE` ลงใน query มันห่อกฎสิทธิ์ (access) ของแต่ละ collection ที่เป็นของ tenant และกฎสิทธิ์นั้นคืนค่า `WHERE` ออกมา:

```ts
const tenantFilter = (args: AccessArgs, op: Op): boolean | Where => {
  const { tenant } = tenantOf(args.context)
  // Writing without a tenant takes access to all tenants; reading every tenant doesn't.
  if (op === 'create') return tenant !== null || superUser(args.user, args.context)
  if (tenant !== null) return { [TENANT_FIELD]: { equals: tenant } }
  if (op === 'read') return everywhere(args.user, args.context) ? true : NOTHING
  return superUser(args.user, args.context)
}
```

อ่านเป็นสามกรณี ถ้ามี tenant คำตอบคือ `tenant = tenant นั้น` ทั้งการอ่าน แก้ และลบ ถ้าไม่มี tenant คนที่เข้าถึงได้ทุก tenant อ่านได้ทั้งหมด ส่วนคนอื่นได้ `NOTHING`:

```ts
/** Matches no document: for reads that name no tenant. */
export const NOTHING: Where = {
  and: [{ [TENANT_FIELD]: { exists: true } }, { [TENANT_FIELD]: { exists: false } }],
}
```

เงื่อนไขที่ไม่มีวันจริง ผู้เยี่ยมชมที่ request ไม่ได้ระบุ tenant จะได้รายการว่าง ไม่ใช่โพสต์ของทุก tenant มันพังไปทางปิด

แล้ว core ใช้สิทธิ์ในฟังก์ชันเดียว ทุกเส้นทางการอ่านเรียกมัน: `find`, `findById`, `count`, `aggregate`, การโหลดเอกสารที่เกี่ยวข้อง และการจับคู่ event แบบ realtime กับผู้ติดตาม

```ts
private async readWhere(config: CollectionConfig, guard: Guard, where: Where | undefined) {
  // …
  if (!guard.enforce) {
    checkVirtualQuery(config, wherePaths(where))
    return values(where)
  }
  const own = await this.checkGrant(guard, { collection: config.slug }, 'read')
  const access = await evaluateAccess(config.access?.read, {
    user: guard.user,
    context: guard.context,
  })
  if (access === false) throw deny(guard.user)
  await this.checkQueryFields(config, guard, where)
  return values(andWhere(andWhere(where, access), own))
}
```

`where` ของผู้เรียก AND ของกฎสิทธิ์ AND สิทธิ์ของบทบาท ตัวกรอง tenant อยู่ในตัวกลาง REST, GraphQL, การค้นหาและแดชบอร์ดของ admin, การ export CSV และ stream แบบ realtime ล้วนผ่าน Local API พร้อมผู้ใช้และ context ของ request จึงมาจบที่นี่ทั้งหมด การแก้และลบผ่านสิทธิ์ชุดเดียวกัน และเอกสารของ tenant อื่นตอบ 404 เหมือนไม่มีอยู่ ไม่ใช่ 403

นั่นคือจุดเดียว ทีนี้ดูบรรทัดแรกๆ ของมันอีกที: `if (!guard.enforce)`

## query ที่ข้ามมัน

`enforce` มาจากตรงนี้:

```ts
function guardOf(options: AccessOptions): Guard {
  return {
    enforce: options.overrideAccess === false,
    user: options.user ?? null,
    context: options.context ?? NO_CONTEXT,
  }
}
```

Local API เชื่อถือผู้เรียกโดยค่าเริ่มต้น โค้ดฝั่ง server ที่เรียก `cms.find()` โดยไม่ใส่ `overrideAccess: false` จะข้ามกฎสิทธิ์ทั้งหมด และตัวกรอง tenant ก็คือกฎสิทธิ์

ผมตั้งโปรเจกต์บน 1.61.2 มีสอง tenant คือ `brand-a` และ `brand-b` แต่ละ tenant มีโพสต์ชื่อ "Hello" และ `brand-b` มีเพิ่มอีกหนึ่ง แล้วขอรายการโพสต์ห้าแบบจากสคริปต์:

| การเรียก | โพสต์ |
| --- | --- |
| `cms.find('posts')` | 3: ทั้งสอง tenant |
| `cms.find('posts', { context: a })` | 3: ทั้งสอง tenant |
| `… { overrideAccess: false, user: null, context: a }` | 1: "Hello" ของ brand-a |
| `… { overrideAccess: false, user: null, context: b }` | 2: ของ brand-b |
| `… { overrideAccess: false, user: null }` | 0 |

แถวที่สองคือแถวที่ควรจำ แค่ส่ง tenant ไปไม่พอ ถ้าไม่มี `overrideAccess: false` context ถูกส่งต่อไปเฉยๆ โดยไม่มีใครดู

นี่ตั้งใจ migration, การ import, `tenants:assign`, scheduled job และงานดูแลของ plugin เองต้องเห็นทุก tenant และรันโดยไม่มี request ไม่มีผู้ใช้ ค่าเริ่มต้นเหมาะกับงานพวกนั้น แต่ไม่เหมาะกับหน้าเว็บบน `brand-a.com` ตัวอย่าง frontend ในคู่มือจึงเขียนแบบนี้ และโค้ดของคุณก็ควรเขียนแบบนี้:

```ts
import { tenantContext } from '@easy-cms/plugin-multi-tenant'

const context = await tenantContext(cms, { host: request.headers.get('host') ?? '' })
const posts = await cms.find('posts', { overrideAccess: false, user: null, context })
```

ดังนั้นถ้าพูดให้ตรง "มีจุดเดียว" หมายถึงมีจุดเดียวสำหรับทุกอย่างที่เข้ามาเป็น request โค้ดที่คุณเขียนเองฝั่ง server ตัดสินเองทุกครั้ง นี่คือ query ในชื่อบทความ และไม่มีอะไรใน framework จับให้คุณได้ เพราะการเรียกแบบเชื่อถือที่เห็นทุกอย่างคือสิ่งที่ migration ต้องทำได้

การเขียนก็มีขอบแบบเดียวกัน plugin เติม tenant จาก request ตอนสร้าง และปฏิเสธ tenant ที่ผิด หรือการย้ายไป tenant อื่น:

```ts
// Trusted calls without a user or a tenant (imports, `tenants:assign`) choose freely.
if (!user && tenant === null) return data
```

ผมสร้างโพสต์จากสคริปต์เดียวกันโดยไม่ใส่ context เลย มันถูกบันทึกโดยที่ `tenant` ว่าง ผู้เยี่ยมชมของ `brand-a` ไม่เห็น ของ `brand-b` ก็ไม่เห็น มีแต่ผู้ใช้ที่เข้าถึงได้ทุก tenant ที่เห็น ไม่มีอะไรหลุด แค่เอกสารหนึ่งไม่ไปอยู่ที่ไหนเลย ถ้าคุณ import เนื้อหาจากสคริปต์ ให้ส่ง context ของ tenant หรือใส่ field `tenant` เอง

![สองทางไปที่ตาราง posts เดียวกัน ซ้ายคือมาจาก request: tenant มาจาก header, ?tenant=, cookie หรือ host และ find รันด้วย overrideAccess: false ทำให้ readWhere เติม tenant = 1 หรือ NOTHING ถ้าไม่ระบุ tenant ได้เฉพาะโพสต์ของ brand-a ขวาคือโค้ดฝั่ง server ของคุณ: find พร้อม context แต่เชื่อถือโดยค่าเริ่มต้น readWhere จึงข้ามกฎสิทธิ์และคืนโพสต์ของทุก tenant คือ 3 จาก 3 ตอนที่ผมลอง](/images/blog/multi-tenant-one-database/diagram-1.th.png)

## unique ต่อ tenant

โพสต์ "Hello" ทั้งสองมี slug `hello` plugin เพิ่ม `tenant` ลงใน `uniqueWithin` ของทุก field ที่ unique ใน collection ของ tenant และฐานข้อมูลได้ index แบบหลายคอลัมน์:

```text
ecms_posts_tenant_idx
ecms_posts_tenant_slug_unique
```

`brand-a.com/posts/hello` กับ `brand-b.com/posts/hello` จึงมีพร้อมกันได้ และใน tenant เดียวกัน "Hello" ตัวที่สองจะได้ `hello-2` มีข้อจำกัดหนึ่ง: ใช้ได้กับ field ระดับบนสุด `unique` ที่อยู่ใน group หรือ array เคยถูกเมินเงียบๆ จนถึง 0.66 ซึ่งตอนนี้เตือนตอนเริ่ม server

## สิ่งที่หลุดไปอยู่ดี

plugin ออกใน 0.44.0 วันที่ 9 ตุลาคม 2026 ต่อไปนี้คือสิ่งที่ตามมา จาก changelog และรายงานการตรวจความปลอดภัยใน repo

**70 นาทีต่อมา 0.45.0** ADR ฉบับต่อมาระบุช่องที่พบทันทีหลังปล่อย field upload บันทึก id ของสื่อจาก tenant อื่นได้ถ้ายิง API ตรงๆ การแก้เพิ่ม `filterOptions` บน field upload เข้าไปใน core ซึ่งตรวจตอนบันทึก ไม่ใช่แค่ในตัวเลือกของ admin key ของโฟลเดอร์สื่อใช้ร่วมกันทุก tenant plugin หน้าย่อย, redirect และฟอร์มหาข้ามทุก tenant เพราะมันรัน query แบบเชื่อถือของตัวเอง และเอกสารที่ plugin พวกนั้นเขียนไม่มี tenant ทุกข้อคือความผิดพลาดแบบเดียวกัน: โค้ดที่อยู่นอกกฎสิทธิ์

**วันเดียวกัน 0.47.3 ระดับวิกฤต** การตรวจโค้ดเทียบ OWASP ASVS เจอข้อนี้ เมื่อ `publicReads: 'all'` สมาชิกที่สมัครเอง (เช่นลูกค้าร้านค้า) และไม่ได้ระบุ tenant ถูกนับว่าเข้าถึงได้ทุก tenant พวกเขาแก้ผู้ใช้คนอื่นได้ รวมถึงรหัสผ่านของ admin และสร้างหรือลบ tenant ได้ บั๊กอีกข้อจากการตรวจครั้งเดียวกัน: สมาชิกดูรายชื่อ staff ของ tenant ไหนก็ได้

ต้นเหตุไม่ใช่ `WHERE` ที่หายไป predicate ตัวเดียวตอบสองคำถาม: "request นี้อ่านทุก tenant ได้ไหม" กับ "คนนี้เป็น staff ที่เข้าถึงได้ทุกอย่างไหม" `publicReads: 'all'` ทำให้ข้อแรกเป็นจริงสำหรับทุกคน และข้อที่สองก็ติดมาด้วย การแก้คือแยกมันออกจากกัน:

```ts
const superUser = (user: AuthUser | null, _context?: RequestContext) =>
  !!user && user.member !== true && user.scoped !== true && isSuper(user)
```

นี่คือเหตุผลที่ `tenantFilter` ข้างบนเขียนว่า "Writing without a tenant takes access to all tenants; reading every tenant doesn't" การแก้มาพร้อมเทสต์ 143 บรรทัดที่รันทุกกรณีภายใต้ `publicReads` ทั้งสองค่า

**0.47.4 และ 0.48.0** admin ของ tenant ดึงบัญชีไหนก็ได้เข้ามาใน tenant ของตัวเอง และระหว่างนั้นรู้ได้ว่าอีเมลไหนมีบัญชี admin ของ tenant แก้ข้อมูลที่ทุก tenant ใช้ร่วมกันได้ 0.48.0 จึงเพิ่ม `editShared` เพื่อระบุว่า collection ที่ใช้ร่วมกันตัวไหนที่พวกเขาแตะได้ หน้ารายการส่ง webhook ไม่ได้แยกตาม tenant ตอนนี้ให้เฉพาะ admin ของระบบ

**0.66.0** การเป็นสมาชิกถูกแสดงข้าม tenant, admin ของ tenant รันการตรวจ audit log ทั้งระบบได้ และไม่มีคำเตือนเมื่อ collection ของ plugin หนึ่งแยกตาม tenant แค่บางส่วน (ฟอร์มแยกตาม tenant แต่ข้อมูลที่ส่งมาใช้ร่วมกัน)

ไม่มีข้อไหนเป็น `WHERE` ที่ลืมในการอ่านของ core เส้นทางหลักของ core ไม่รั่ว ที่พังคือทุกอย่างรอบๆ: predicate ที่มีสองความหมาย, plugin ที่มี query ของตัวเอง, ค่าที่กรองใน UI แต่ไม่ได้กรองที่ server

อีกข้อหนึ่งจากสัปดาห์นี้ และมันพังไปทางปลอดภัย ใน Studio ซึ่งเป็น Easy CMS ที่รันในเบราว์เซอร์ การเลือก tenant ในตัวสลับไม่เปลี่ยนอะไรเลย ([#535](https://github.com/maritonx/easy-cms/pull/535)) เบราว์เซอร์ไม่ใส่ cookie ใน request ของ Service Worker และ `Cookie` เป็น header ที่ `new Request()` ทิ้งเงียบๆ cookie ของตัวสลับจึงไม่เคยมาถึง ผู้ใช้ Studio เป็น admin และ admin ที่ยังไม่เลือก tenant จะเห็นทุก tenant ส่วนผู้เยี่ยมชมที่ไม่มี tenant จะไม่เห็นอะไรเลย input ที่หายไปแบบเดียวกันพังไปทางเปิดสำหรับคนที่มีสิทธิ์เห็นทุกอย่างอยู่แล้ว และพังไปทางปิดสำหรับคนอื่นทั้งหมด นั่นคือความไม่สมมาตรที่เราต้องการ

## เทสต์ครอบคลุมอะไร และไม่ครอบคลุมอะไร

เทสต์ของ plugin ครอบคลุมเอกสารต่อ tenant, ตัวเลขบนแดชบอร์ด, ผู้เยี่ยมชมที่ไม่มี tenant ได้ `totalDocs: 0`, การแก้จาก tenant อื่นได้ 404, unique ต่อ tenant, relationship, ไฟล์, โฟลเดอร์, การเขียนของ plugin, global, บทบาท, สมาชิก, API key, audit log และการลบ tenant มีเทสต์ของหน้าย่อย redirect และฟอร์ม, ของเลขออร์เดอร์ร้านค้า (ทั้งสอง tenant เริ่มที่ 1001) และเทสต์ end-to-end ของตัวสลับ

สิ่งที่ผมไม่เจอ: เทสต์ที่ไล่ทุก endpoint แล้วเช็กตัวกรองทีละตัว หรือ lint ที่พังเมื่อมีเส้นทางใหม่ที่อ่านโดยไม่ผ่านสิทธิ์ เทสต์ multi-tenant ไม่ได้ผ่าน GraphQL, realtime, การค้นหา หรือการ export CSV เส้นทางพวกนั้นปลอดภัยเพราะเรียก `readWhere` ตัวเดียวกัน และเทสต์เรื่องสิทธิ์ของ core ครอบคลุมส่วนนั้น เป็นฟังก์ชันเดียวที่ต้องเชื่อใจแทนที่จะเป็นสี่สิบ แต่ก็ยังเป็นความเชื่อใจ เทสต์ที่ไล่ทุก route จะคุ้มที่จะมี

## ข้อจำกัด

- **ฐานข้อมูลเดียว ไม่มี row-level security ของ Postgres** การแยกบังคับในระดับแอป คนที่มีรหัสผ่านฐานข้อมูลอ่านได้ทุกอย่าง
- **backup เป็นของทั้งฐานข้อมูล** ทำโดย admin ของระบบ รายการ "ยังไม่มี" ในคู่มือคือ backup หรือ export ทีละ tenant, webhook ต่อ tenant, tenant ที่สมัครเอง และ single sign-on ที่เลือก tenant จากโดเมนของอีเมล
- **id นับต่อตาราง** ไม่ใช่ต่อ tenant id ของ tenant อื่นได้ 404 แต่ id ไม่ใช่ความลับ
- **โค้ดฝั่ง server เป็นของคุณ** ทุก `cms.find` ในหน้าเว็บ server route หรือ job เป็นแบบเชื่อถือ ถ้าไม่ได้บอกเป็นอย่างอื่น

## สรุป

multi-tenancy ใน Easy CMS คือคอลัมน์ที่มี index หนึ่งคอลัมน์ กับกฎสิทธิ์หนึ่งข้อ ที่ใช้ในฟังก์ชันเดียวกับทุกการอ่านที่มาจาก request นั่นคือสิ่งที่ทำให้เส้นทางหลักของ core ไม่รั่ว ที่รั่วในสัปดาห์แรกคือโค้ดรอบๆ และทุกการแก้คือการย้ายอะไรสักอย่างกลับเข้าไปในกฎนั้น หรือแยก predicate ที่มีสองความหมาย

สิ่งที่มันทำไม่ได้คือเข้าไปในโค้ดฝั่ง server ของคุณ ถ้าคุณเขียน `cms.find` ในหน้าเว็บ ให้ใส่ `overrideAccess: false, user: null, context` แค่ส่ง `context` อย่างเดียวไม่พอ

[คู่มือ multi-tenant](/th/docs/multi-tenant) มีรายละเอียดที่เหลือ ถ้าคุณดูแลหลายลูกค้าจากฐานข้อมูลเดียว อยากรู้ว่าคุณจัดการกับ query แบบเชื่อถืออย่างไร
