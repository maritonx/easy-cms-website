---
title: "หน้าจอของคุณเองใน admin ที่สร้างอัตโนมัติ: ตัวกรอง, forecast, ปุ่ม และฟอร์ม ด้วย Web Component ธรรมดา"
slug: admin-screens-of-your-own-th
language: th
category: Guide
publishedAt: 2026-12-28
coverText: "customElements.define"
excerpt: "เพิ่มตัวกรองลัดเหนือรายการ, มุมมอง forecast แทนตาราง, list action, ปุ่มข้าง Save และฟอร์มของคุณเองให้ template CRM ด้วย Web Component ธรรมดา ไม่ต้อง build และการค้นหา ตัวกรอง การเลือก Save กับ validation ยังเป็นของ admin ทั้งหมด"
---
admin ที่ Easy CMS สร้างจาก config ของคุณพาไปได้ไกล: รายการพร้อมค้นหาและตัวกรอง, ฟอร์มพร้อม validation, บอร์ดสำหรับ state machine, dashboard ตามบทบาท แล้ววันหนึ่งทีมก็ขอหน้าจอที่ config บรรยายไม่ได้ ฝ่ายขายอยากเห็นดีลแยกตามเดือนที่จะปิด พร้อมยอดรวมแต่ละเดือน เจ้าของบริษัทอยากได้ปุ่มเดียวที่รวมมูลค่า pipeline ที่กำลังดูอยู่

Easy CMS 1.61 ให้เพิ่มสิ่งเหล่านี้เป็น Web Component ได้สี่ที่:

- **เหนือรายการ** เพื่อเปลี่ยนตัวกรองของมัน
- **แทนตาราง** เป็นอีกวิธีแสดงเอกสารชุดเดียวกัน
- **ข้างปุ่ม Save** บนหน้าเอกสาร
- **แทนฟอร์ม**

บทความนี้เพิ่มอย่างละหนึ่งให้ [template CRM](https://studio.easycms.dev/?template=crm) และ list action อีกหนึ่งตัวซึ่งเป็น config ล้วน ผมเขียนบทความนี้บน 1.61.0 และรันซ้ำทั้งหมดบน 1.64.2 ก่อนโพสต์ บน 1.61.0 มีสองเรื่องที่ไม่เป็นไปตามที่ docs บอก ทั้งสองแก้แล้วใน 1.61.2 ท้ายบทความเล่าว่าตอนนั้นเป็นอย่างไร และตอนนี้เป็นอย่างไร

## เริ่ม

```bash
npm create easy-cms@latest -- my-crm --template crm
cd my-crm && npm run dev
```

template นี้มีบริษัท ผู้ติดต่อ และดีล ดีลเดินผ่าน pipeline: lead, qualified, proposal แล้ว won หรือ lost ([บทความก่อน](/th/blog/crm-from-one-file-th) สร้างมันขึ้นมา)

สร้างไฟล์สำหรับ component แล้วบอก admin ให้โหลด:

```ts
// easy-cms.config.ts
admin: {
  modules: ['./admin/crm.js'],
  // …
},
```

module คือ ES module หนึ่งไฟล์ที่ไม่มี import Easy CMS เสิร์ฟมันจาก origin เดียวกับ admin Content Security Policy ของ admin จึงไม่ต้องเปลี่ยน ไฟล์ถูกอ่านใหม่ทุก request แก้แล้ว reload ได้เลยโดยไม่ต้อง restart ส่วน URL ของเว็บอื่นจะถูกปฏิเสธ

component คือ custom element admin สร้างมัน ตั้ง property ให้ และฟัง event จากมัน สัญญาทั้งหมดมีแค่นั้น:

```js
// admin/crm.js
const send = (el, type, detail) => el.dispatchEvent(new CustomEvent(type, { detail }))
```

ทำไมเป็น Web Component ไม่ใช่ component ของ Vue หรือ React? admin เป็นแอป Vue ที่ build มาแล้ว ถ้ายื่น component Vue ให้มันได้ ไส้ในของ admin จะกลายเป็น API ที่ผมแก้ไม่ได้อีกเลย property เข้า event ออก เล็กพอที่จะรักษาให้คงที่ได้ ส่วนข้างในคุณจะเขียนแบบไหนก็ได้

## 1. ตัวกรองลัดเหนือรายการ

ฝ่ายขายขอ "ปิดภายใน 7 วัน" กับ "ภายใน 30 วัน" แบบคลิกเดียว ตัวกรองของรายการทำได้อยู่แล้ว แต่ต้องคลิกหกครั้ง

```ts
// on the deals collection
admin: {
  list: { header: ['crm-close-filter'] },
},
```

component ได้ `query` ของรายการ (`{ where, sort, search, page, limit }`) และส่ง `query` กลับไปเพื่อเปลี่ยนมัน:

```js
class CloseFilter extends HTMLElement {
  set query(q) {
    this._query = q
    this.render()
  }
  render() {
    // The user's own conditions, without ours on closeDate.
    const others = (this._query?.where?.and ?? []).filter((c) => !('closeDate' in c))
    const today = new Date()
    const day = (d) => d.toISOString().slice(0, 10)
    const until = (days) => day(new Date(today.getTime() + days * 86400000))
    const ranges = [['Any time', null], ['Closing in 7 days', until(7)], ['Closing in 30 days', until(30)]]
    this.replaceChildren(
      ...ranges.map(([label, end]) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label
        b.onclick = () => {
          const mine = end ? [{ closeDate: { gte: day(today), lte: end } }] : []
          send(this, 'query', { where: { and: [...others, ...mine] } })
        }
        return b
      }),
    )
  }
}
customElements.define('crm-close-filter', CloseFilter)
```

(ไฟล์เต็มยังใส่ `aria-pressed` ให้ปุ่มที่ใช้อยู่และจัดสไตล์ ผมตัดออกจากตรงนี้)

`where` ที่ส่งไป **แทนที่** ตัวกรองของรายการ ตั้งใจให้เป็นแบบนั้น: สิ่งที่คุณส่งจะขึ้นในแผงตัวกรองเป็น chip ที่ผู้ใช้ลบได้ และ address เปลี่ยนตาม (`?where[and][0][closeDate][gte]=2026-12-04&…`) saved view ก็เก็บไว้ได้ จึงต้องเก็บเงื่อนไขของผู้ใช้ไว้อย่างที่ `others` ทำ ไม่อย่างนั้นปุ่มของคุณจะลบตัวกรองที่เขาตั้งไว้ทิ้ง

## 2. forecast แทนตาราง

ตารางแสดงดีลเป็นแถว forecast จัดกลุ่มตามเดือนที่จะปิด พร้อมมูลค่าที่ยังเปิดอยู่ของแต่ละเดือน แบบนี้คือ **layout**: ปุ่มอีกปุ่มในตัวสลับ **Show as** ของรายการ ข้าง List และ Board

```ts
admin: {
  list: {
    header: ['crm-close-filter'],
    layouts: [
      {
        name: 'forecast', // ?show=forecast
        label: { en: 'Forecast', th: 'คาดการณ์' },
        icon: 'calendar',
        component: 'crm-forecast',
        limit: 100,
      },
    ],
  },
},
```

![รายการดีลแสดงเป็น forecast: ดีลจัดกลุ่มตามเดือนที่ปิดพร้อมมูลค่าที่ยังเปิดของแต่ละเดือน เลือกไว้หนึ่งดีล และแถบคำสั่งของ admin สำหรับรายการที่เลือกอยู่ด้านล่าง](/images/blog/admin-screens-of-your-own/forecast.png)

component ของคุณวาดแค่เอกสาร ช่องค้นหา ตัวกรอง saved view ปุ่ม **Total value** การเรียง และแถบคำสั่งสำหรับเอกสารที่เลือก ยังเป็นของ admin ทั้งหมด ในภาพมีดีลหนึ่งถูกติ๊ก และแถบด้านล่างเสนอ transition ของ pipeline ให้ ส่วนนี้ผมไม่ได้เขียนเลย

component ได้ `docs` (หน้าปัจจุบัน), `total`, `page`, `totalPages`, `selection` และ `loading` และส่ง `select` พร้อม id ที่เลือก, `open` พร้อม id หนึ่งตัว และ `query` สำหรับเปลี่ยนหน้า admin ตั้ง property เหล่านี้ติดกันหลายตัว จึงควรวาดครั้งเดียวหลังตัวสุดท้าย:

```js
class Forecast extends HTMLElement {
  set docs(v) { this._docs = v; this.later() }
  set selection(v) { this._selection = v; this.later() }
  set loading(v) { this._loading = v; this.later() }
  set api(fn) { this._api = fn }
  later() {
    if (this._pending) return
    this._pending = true
    queueMicrotask(() => { this._pending = false; this.render() })
  }
```

รายการโหลดด้วย `depth: 0` ค่า `company` ของดีลจึงเป็น id component ได้ `api` ซึ่งเรียก REST API ในฐานะผู้ใช้ที่ login อยู่ มันจึงขอชื่อบริษัทครั้งเดียว:

```js
  async companies(docs) {
    this._names ??= new Map()
    const missing = [...new Set(docs.map((d) => d.company))].filter((id) => id && !this._names.has(id))
    if (!missing.length || !this._api) return
    const q = `where[id][in]=${missing.join(',')}&limit=${missing.length}&depth=0`
    for (const c of (await this._api('GET', `/companies?${q}`)).docs) this._names.set(c.id, c.name)
  }
```

ต้องใส่ `limit` เพราะหน้าปกติของ REST API มี 10 รายการ `api` ใช้กฎการเข้าถึงของผู้ใช้ เซลส์ที่อ่านบริษัทไหนไม่ได้จะไม่ได้ชื่อบริษัทนั้น แต่ไม่เกิด error

ส่วนที่เหลือของ `render()` จัดกลุ่มด้วย `closeDate.slice(0, 7)` รวม `value` ของดีลที่ยังไม่ won หรือ lost แล้ววาดแถวละดีล แต่ละแถวมี checkbox กับปุ่มชื่อ:

```js
box.onchange = () => {
  const next = new Set(chosen)
  box.checked ? next.add(d.id) : next.delete(d.id)
  send(this, 'select', [...next])
}
name.onclick = () => send(this, 'open', d.id) // opens it as a table row would
```

ถ้าไม่มีเอกสาร `docs` จะว่าง layout ต้องบอกเอง ของผมเขียนว่า "No deals match."

สไตล์ใช้แค่ CSS variable ของ admin: `var(--surface)`, `var(--border)`, `var(--accent-soft)` สำหรับแถวที่เลือก, `var(--text-muted)` ตัวแปรพวกนี้คือส่วนที่คงที่ของหน้าตา admin และเปลี่ยนตามธีมสว่างและมืด ชื่อ class ของ admin (`btn`, `card`) ก็ใช้ได้ แต่เปลี่ยนได้ทุก release

## 3. list action: ยอดรวมของสิ่งที่กำลังดู

ตัวนี้เป็น config ล้วน ไม่มี component **list action** คือปุ่มบนหัวรายการที่รันบน server ครั้งเดียว ด้วยตัวกรองของรายการ ณ ตอนที่กด:

```ts
listActions: [
  {
    name: 'total',
    label: { en: 'Total value', th: 'มูลค่ารวม' },
    default: 'editors',
    run: async ({ cms, user, where }) => {
      const seen = { where, user, overrideAccess: false }
      const count = await cms.count('deals', seen)
      const sum = await cms.aggregate('deals', { sum: 'value', ...seen })
      return { message: `${count} deals in this list, ฿${(sum ?? 0).toLocaleString('en-US')} in all` }
    },
  },
],
```

เปิด "Closing in 30 days" ไว้แล้วกด ได้ข้อความ **3 deals in this list, ฿750,000 in all** คือ 210,000 + 60,000 + 480,000 ถูกต้อง

`where` คือตัวกรองและคำค้นของรายการ action จึงทำงานกับสิ่งที่ผู้ใช้เห็น `user` คู่กับ `overrideAccess: false` ซ้อนกฎการอ่านของผู้ใช้คนนั้นเข้าไปอีกชั้น ยอดรวมของเซลส์จึงไม่รวมดีลที่เขาอ่านไม่ได้ `cms.aggregate` รวมยอดในฐานข้อมูล ไม่ใช่ใน JavaScript ใครกดได้ค่าเริ่มต้นคือคนที่แก้ collection ได้ ส่วน `default: 'editors'` มีผลเฉพาะเมื่อจัดการบทบาทจาก admin ทุกครั้งที่รันจะลง audit log เป็น `action.total` พร้อมตัวกรอง

## 4. ปุ่มข้าง Save

"Called today" ตั้ง `lastContact` ของดีลเป็นตอนนี้ เพิ่ม field และ component:

```ts
fields: [
  // …
  { name: 'lastContact', type: 'date', admin: { position: 'sidebar' } },
],
admin: {
  edit: { header: ['crm-log-call'] },
},
```

```js
class LogCall extends HTMLElement {
  set doc(v) { this._doc = v; this.render() }
  set readOnly(v) { this._readOnly = v; this.render() }
  render() {
    // A won deal is locked (`lock: true`): the server would refuse the change.
    const locked = this._readOnly === true || this._doc?.stage === 'won'
    this._button ??= Object.assign(document.createElement('button'), { type: 'button', textContent: 'Called today' })
    this._button.disabled = locked
    this._button.onclick = () =>
      send(this, 'set-field', { path: 'lastContact', value: new Date().toISOString() })
    if (!this._button.isConnected) this.append(this._button)
  }
}
```

`set-field` เปลี่ยนฟอร์มเหมือนการพิมพ์ ยังไม่มีอะไรถูกบันทึกจนกว่าผู้ใช้จะกด Save

สองเรื่องที่ได้เรียนจากการรันจริง:

- **ส่ง timestamp เต็ม** เวอร์ชันแรกของผมส่ง `'2026-12-04'` สตริงที่มีแต่วันที่คือเที่ยงคืน UTC ใน admin เวลากรุงเทพจึงขึ้นเป็น 07:00
- **`readOnly` หมายถึงทั้งเอกสาร ไม่ใช่ field เดียว** ใน template ดีลที่ won ถูกล็อกด้วย state (`won: { lock: true }`) ช่อง input ของ field นั้นถูก disable แต่ปุ่มของผมไม่ เพราะดีลที่ won ยังเป็นเอกสารที่ผู้ใช้แก้ได้ ผมกดแล้ว Save server ปฏิเสธ และ admin แสดง error ข้าง field ว่า *Last contact: can't change while "won"* ข้อมูลปลอดภัย เพราะ server เป็นคนตัดสิน แต่ปุ่มที่กดแล้วเจอ error คือปุ่มที่ไม่ดี ผมจึงเช็ก `doc.stage` เพิ่ม

## 5. ฟอร์มของคุณเอง

ช่องสุดท้ายแทนตัวฟอร์มเลย: title, field และ tab ที่เหลือยังอยู่ครบ: Save, ลบ, version, คอลัมน์ข้าง, แถบ "unsaved changes" ฟอร์มบริษัทเป็นตัวอย่างเล็กๆ ที่ดี:

```ts
// on companies
admin: {
  edit: { component: 'crm-company-form' },
},
```

![หน้าแก้ไขบริษัทที่ใช้ฟอร์มของเราเอง: ชื่อว่างขึ้น "is required" ใต้ช่อง และ error summary ของ admin ด้านบนแสดงรายการนี้](/images/blog/admin-screens-of-your-own/company-form.png)

component ได้ `doc` (ฟอร์มตามที่แก้อยู่) และ `errors` (path ของ field → ข้อความ หลังการบันทึก) และเปลี่ยน field ด้วย `set-field` มีกฎสามข้อที่ทำให้มันทำงานดี:

**สร้าง input ครั้งเดียว แล้วอัปเดตอย่างเดียว** ถ้าวาดใหม่ทุกครั้งที่ `doc` เปลี่ยน input ที่กำลังพิมพ์จะถูกแทน และเคอร์เซอร์จะหลุดออกทุกครั้งที่กดแป้น

```js
update() {
  if (!this._inputs) this.build()
  for (const f of FIELDS) {
    const input = this._inputs[f.name]
    const value = this._doc?.[f.name] ?? ''
    // Never under the user's cursor: the form follows the input, not the other way round.
    if (input !== document.activeElement && input.value !== value) input.value = value
    const message = this._errors?.[f.name] ?? ''
    this._errorOf[f.name].textContent = message
    input.setAttribute('aria-invalid', String(!!message))
    if (message) input.setAttribute('aria-describedby', this._errorOf[f.name].id)
    else input.removeAttribute('aria-describedby')
  }
}
```

**ให้ทุก input มี `id="field-<path>"`** error summary ของ admin เหนือฟอร์มจะลิงก์มาและ focus ให้

**accessibility เป็นของคุณแล้ว** label, `aria-invalid` และข้อความ error ข้าง input admin เติมสิ่งเหล่านี้ให้ฟอร์มที่มันไม่ได้วาดไม่ได้

ข้อความมาแบบแปลแล้ว ตั้งแต่ 1.61 error ของ validation มีชื่อกฎและพารามิเตอร์ติดมา (`required`, `minLength` พร้อม `{ min: 3 }`) admin แปลเป็นภาษาของผู้ใช้ก่อนส่งให้คุณ admin ภาษาไทยจึงส่งข้อความภาษาไทยให้ component โดยไม่ต้องมีโค้ดสักบรรทัด

## บั๊กสองตัว ที่แก้แล้วใน 1.61.2

**layout ที่ `limit` เกิน 100 ไม่แสดงอะไรเลย** config รับ `limit` ได้ถึง 1000 และ docs ก็บอกแบบนั้น forecast เวอร์ชันแรกของผมตั้ง `limit: 200` บน 1.61.0 รายการขึ้นว่า *limit must be an integer from 1 to 100* เพราะ layout ขอเอกสารทั้งหน้าจาก REST API ในครั้งเดียว และ REST API จำกัดหนึ่งหน้าไว้ที่ 100 ตั้งแต่ 1.61.2 admin โหลดหน้าที่ใหญ่กว่านั้นเป็นช่วงละไม่เกิน 100 บน 1.64.2 ผมลองกับดีล 154 รายการและ `limit: 200` forecast แสดงครบทั้ง 154 รายการ จาก request สองครั้ง ครั้งละ 100 และ 54

**ลิงก์ใน summary ไม่ focus ช่อง title ของฟอร์มที่เขียนเอง** ชื่อบริษัทคือ `useAsTitle` ของ collection ในฟอร์มที่ระบบสร้าง title คือช่องหัวเรื่องตัวใหญ่ที่มี id ของมันเอง `doc-title` บน 1.61.0 ลิงก์ใน summary มองหา id นั้น แม้ component ของคุณจะแทนฟอร์มไปแล้ว ของผมเป็น `field-name` คลิก **Name** ใน summary จึงไม่เกิดอะไร ตั้งแต่ 1.61.2 ถ้าหน้านั้นไม่มีช่องหัวเรื่อง ลิงก์จะไปที่ `field-<path>` แทน บน 1.64.2 คลิก **Name** แล้วเคอร์เซอร์ไปอยู่ในช่องชื่อที่ว่างอยู่

ทั้งสองแก้ออกมาใน 1.61.2 เมื่อ 4 ธันวาคม วันเดียวกับที่ผมเจอ ตอนนี้ `limit` ตั้งได้ถึง 1000 จริง และฟอร์มที่เขียนเองต้องการแค่ `id="field-<path>"` ให้ลิงก์ใน summary ทำงาน

## สิ่งที่ยังทำไม่ได้

- **แทนหน้าแก้ไขทั้งหน้า** ตั้งใจไว้แบบนั้น: Save, ฉบับร่าง, version และการล็อกต้องเป็นของระบบ component จะได้บันทึกเลี่ยงกฎไม่ได้ ถ้าอยากได้หน้าของตัวเองทั้งหน้า ใช้ `admin.pages`
- **ใช้ Vue, React หรือ Svelte กับช่องเหล่านี้** สร้าง component ของ admin ด้วย framework ได้ (`@easy-cms/admin-build`) แต่จนถึง 1.64.2 ตัวที่ build ยังได้แค่ property ชุดเก่า: ไม่มี `query`, `docs`, `selection` หรือ `errors` และส่ง `query`, `select` หรือ `open` ไม่ได้ Web Component ธรรมดาได้ครบทุกอย่าง
- **เห็น component ของคุณใน Studio** Studio รัน admin module ของ package ของ Easy CMS เท่านั้น ของคุณจะขึ้นข้อความแจ้งจนกว่าจะ export โปรเจกต์
- **ใส่ list action ให้ global** global มี `edit.header` และ `edit.component` แต่ยังไม่มี action
- **พึ่งปุ่มให้กันการกดซ้ำ** admin ปิดปุ่ม list action ระหว่างที่รัน แต่ server ไม่กัน action ที่รันซ้ำไม่ได้ควร claim อะไรสักอย่างก่อน

## ทั้งหมด

component สี่ตัวรวมเป็น JavaScript ธรรมดาราว 200 บรรทัด ไม่ต้อง build และ config เพิ่มราว 30 บรรทัด [คู่มือ plugin](/th/docs/plugins#list-layouts) มีทุก property และ event ส่วน [คู่มือ action](/th/docs/actions#list-actions) อธิบาย list action

ถ้าคุณสร้าง layout ขึ้นมา ผมอยากเห็น โดยเฉพาะแบบที่ไม่ใช่การ์ด: แผนที่, timeline, ผังที่นั่ง คุยกันได้ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
