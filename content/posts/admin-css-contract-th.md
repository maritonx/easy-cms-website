---
title: "แต่งธีม admin ที่สร้างอัตโนมัติโดยไม่พังตอนอัปเกรด: ตัวแปร CSS 28 ตัว, hook 12 ตัว และไม่มีอย่างอื่น"
slug: admin-css-contract-th
language: th
category: Guide
publishedAt: 2026-12-31
coverText: "28 vars · 12 hooks"
excerpt: "Easy CMS ให้คุณแต่ง admin ด้วย stylesheet ของตัวเองได้อย่างไร และทำไมสัญญาครอบคลุมตัวแปร CSS 28 ตัวกับ hook data-ecms 12 ตัว แต่ไม่ครอบคลุมชื่อ class โหมดมืดที่ตั้งสองที่ สีแบรนด์ที่ตัวอักษรยังอ่านออก ฟอนต์กับ CSP และเทสต์ที่รักษาสัญญานี้ไว้"
---
CMS ทุกตัวที่มี admin สร้างอัตโนมัติจะเจอคำขอเดียวกันไม่ช้าก็เร็ว: *ทำให้หน้าตาเหมือนแบรนด์เราได้ไหม* และทุกตัวที่ตอบว่าได้ ก็จะเจอปัญหาเดียวกันในอีกไม่กี่รุ่น มีคนเขียน `.sidebar > ul li:nth-child(3) a { … }` แล้ว markup ของ sidebar เปลี่ยน admin ของเขาดูพังหลังอัปเกรดรุ่นที่ไม่ได้พูดถึง sidebar เลย

Easy CMS 1.60 เพิ่มการแต่งธีม: ชื่อ, โลโก้ และสี, ฟอนต์, favicon และ stylesheet ของคุณเอง ส่วนที่น่าสนใจไม่ใช่ stylesheet แต่เป็นประโยคใน docs ที่บอกว่าส่วนไหนของ admin ที่คุณพึ่งพาได้ และรายการที่ยาวกว่ามากของสิ่งที่ไม่ได้อยู่ในนั้น

ผมเขียนบทความนี้ครั้งแรกตอน 1.61.1 จากโค้ดและเอกสาร วันที่ 12 ธันวาคม 2026 ผมสร้างธีมข้างล่างบน Easy CMS 1.64.3 แล้วรันจริง ตัวแปร 28 ตัวและ hook 12 ตัวยังเหมือนเดิม มีเพิ่มมาอย่างเดียวคือหน้าจอก่อน login หน้าที่ห้า (`verify-email` ตั้งแต่ 1.61.5) output ข้างล่างมาจากการรันครั้งนั้น

## สิ่งที่คุณเขียน

```ts
// easy-cms.config.ts
admin: {
  brand: {
    name: 'Acme Coffee',
    logo: '/acme-logo.svg',
    color: '#b45309',
    favicon: '/favicon.svg',
    font: {
      family: 'IBM Plex Sans Thai',
      stylesheet: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;600&display=swap',
    },
  },
  css: ['./admin/theme.css'],
},
```

```css
/* admin/theme.css */
:root {
  --radius: 6px;
  --radius-sm: 4px;
  --font: "Brand Sans", var(--font-base);
}

[data-ecms="sidebar"] {
  background: var(--surface-2);
}
```

นั่นคือ API ทั้งหมด ใช้ได้เหมือนกันบน Nuxt, Next.js และ server แบบ standalone และหน้า login ก็ได้ธีมด้วย พอใช้ config นี้ `:root` ของ admin มี `--radius: 6px` ในทุกหน้าที่ผมเปิด รวมถึงหน้า login และ `--font` ขึ้นต้นด้วย `"Brand Sans"` ตามด้วยฟอนต์ของ admin เอง

## สัญญาในประโยคเดียว

จากคู่มือ:

> markup ของ admin เปลี่ยนไปในแต่ละรุ่น มีสองอย่างที่ไม่เปลี่ยนโดยไม่มีบันทึกใน changelog คือ **ตัวแปร CSS** และ **hook `data-ecms`**

ต่อจากนั้นทันที ในกล่องคำเตือน: ชื่อ class, ลำดับ element และ selector อื่นใช้ได้ แต่ไม่ได้สัญญา รุ่นไหนก็เปลี่ยนได้

แคบโดยตั้งใจ admin เป็นแอป Vue ที่เราแก้อยู่ตลอด ถ้าทุกชื่อ class เป็นของสาธารณะ ทุกการ refactor จะเป็น breaking change แล้วเราจะเลิก refactor เราจึงเลือกพื้นผิวเล็กๆ สองอย่างที่รักษาให้คงที่ได้ และบอกตรงๆ ว่าที่เหลือเป็นของเรา

![วงสามชั้น ชั้นในคือสิ่งที่สัญญา: ตัวแปร CSS 28 ตัวและ hook data-ecms 12 ตัว เปลี่ยนได้เฉพาะเมื่อมีบันทึกใน changelog ชั้นกลางคือใช้ได้แต่ไม่ได้สัญญา: ชื่อ class, ลำดับ element, selector อื่นๆ ชั้นนอกคือของ admin เอง: --kind-*, --accent-hover, --accent-text และ markup](/images/blog/admin-css-contract/diagram-1.th.png)

## ทำไมต้องเป็นตัวแปร

admin แต่งตัวเองด้วย CSS custom property ที่อยู่ในสัญญามี 28 ตัว:

| | |
|---|---|
| แบรนด์ | `--brand` |
| สีเน้น | `--accent`, `--accent-ink`, `--accent-soft` |
| พื้นผิว | `--bg`, `--surface`, `--surface-2` |
| ตัวอักษร | `--text`, `--text-muted`, `--faint` |
| เส้น | `--border`, `--border-strong`, `--focus` |
| สถานะ | `--danger`, `--danger-soft`, `--ok`, `--success-soft`, `--info`, `--info-soft`, `--warning-text`, `--warning-soft` |
| รูปทรง | `--radius`, `--radius-sm`, `--shadow`, `--shadow-sm` |
| ฟอนต์ | `--font`, `--font-base`, `--mono` |

การทับตัวแปรไม่ใช่สิ่งเดียวกับการทับ selector เมื่อคุณตั้ง `--radius: 6px` คุณไม่ต้องรู้ว่า element ไหนบ้างที่มุมโค้ง การ์ดและ dialog ทุกตัวที่ admin วาดด้วย `var(--radius)` จะตามไปด้วย รวมถึงตัวที่เพิ่มในรุ่นถัดไป การทับ selector ครอบคลุม element ที่มีอยู่ตอนคุณเขียน การทับตัวแปรครอบคลุมการตัดสินใจด้านการออกแบบ

และยังทำให้สัญญาเล็กพอจะรักษาได้ ชื่อ 28 ชื่อเป็นรายการที่เทสต์ตรวจได้ และคน review ก็ตรวจได้ ชื่อ class หลายพันชื่อตรวจไม่ได้

ไม่ใช่ทุกตัวแปรใน stylesheet ที่เป็นของสาธารณะ `--kind-*` (สีของประเภทไฟล์), `--accent-hover` และ `--accent-text` ถูกระบุในคู่มือว่าเป็นของ admin เอง `--accent-text` คำนวณจากสีแบรนด์ของคุณ ถ้าทับมันก็จะไปขัดกับโค้ดที่ทำให้ตัวอักษรอ่านออก (อยู่ข้างล่าง)

## ทำไมเป็น `data-ecms` ไม่ใช่ class

จะพูดถึง "sidebar" ได้ต้องมี selector เราสัญญา `.sidebar` ได้ แต่ไม่ทำ เพราะ class ทำสองหน้าที่: style ของเราใช้มัน และของคุณก็จะใช้ด้วย วันที่เราเปลี่ยนชื่อมันด้วยเหตุผลของเราเอง stylesheet ของคุณก็พัง

attribute `data-ecms` มีไว้ให้คุณอย่างเดียว CSS ของเราไม่ได้ใช้มัน เราจึงไม่มีเหตุผลจะไปแตะมัน มีอยู่ 12 ตัว:

- **โครง:** `app`, `topbar`, `sidebar`, `nav`, `main`
- **หน้า:** `page-header`, `edit-sidebar`, `auth`
- **ที่วาง component ของคุณ:** `list-header`, `list-layout`, `edit-header`, `edit-component`

attribute คู่หูสองตัวบอกว่าตอนนี้อยู่ที่ไหน `data-ecms-view` บน `main` บอกว่าเป็นหน้าอะไร (`dashboard`, `list`, `create`, `edit`, `global`, `page`) และบน `auth` บอกว่าเป็นหน้าจอไหนก่อน login (`login`, `setup`, `forgot-password`, `reset-password`, `verify-email`) คุณจึงแต่งหน้าประเภทเดียวได้โดยไม่ต้องสนว่า router ตั้งชื่อหน้าอย่างไร:

```css
[data-ecms="main"][data-ecms-view="list"] {
  background: var(--surface-2);
}
[data-ecms="main"][data-ecms-view="edit"] [data-ecms="page-header"] {
  border-bottom: 1px solid var(--border);
}
```

สัญญาโตขึ้นมาแล้วหนึ่งครั้ง ตามทางที่ตั้งใจไว้ 1.60 ออกมาพร้อม hook แปดตัว 1.61 เพิ่ม `list-header`, `edit-header`, `list-layout` และ `edit-component` สำหรับที่ใหม่ที่ component ของคุณไปวางได้ และ changelog ก็บอกไว้: *New hooks … join the CSS contract* การเพิ่มทำได้ง่าย การลบหรือเปลี่ยนชื่อต่างหากที่ต้องมีบันทึก

แล้วก็โตขึ้นอีกนิดใน 1.61.5 สมาชิกเว็บได้หน้าใน admin สำหรับยืนยันอีเมล `auth` จึงมีค่า `data-ecms-view` ตัวที่ห้า คือ `verify-email` คู่มือระบุค่านี้ไว้แล้ว เทสต์ข้างล่างก็เช่นกัน โดยเทสต์ตรวจ view ในคู่มือกับชื่อ route ใน router ส่วน changelog พูดถึงหน้าใหม่ แต่ไม่ได้พูดถึงค่าใหม่นี้

บน 1.64.3 เมื่อใส่ component ของผมเองไว้ครบทั้งสี่ที่ hook ในแต่ละหน้าเป็นแบบนี้:

```text
login            auth=login
verify-email     auth=verify-email
dashboard        app topbar sidebar nav main=dashboard page-header
list             app topbar sidebar nav main=list page-header list-header
?show=cards      … main=list page-header list-header list-layout
create           … main=create page-header edit-header
edit             … main=edit page-header edit-header edit-sidebar
edit, own form   … main=edit page-header edit-component edit-sidebar
global           … main=global page-header edit-sidebar
admin page       … main=page page-header
```

ครบทั้ง 12 ตัว แต่ละตัวอยู่ตรงที่คู่มือบอก

## โหมดมืดตั้งไว้สองที่

ส่วนนี้คนมักพลาดในครั้งแรก รวมถึงเราด้วย

admin มีการตั้งค่าธีมสามแบบ: สว่าง, มืด และตามระบบ "มืด" ตั้ง `data-theme="dark"` บน `<html>` "ตามระบบ" เอา attribute ออกแล้วตาม `prefers-color-scheme` สีโหมดมืดจึงอยู่ในสองกฎ:

```css
:root[data-theme="dark"] {
  --surface: #17171b;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --surface: #17171b;
  }
}
```

ถ้าตั้งพื้นผิวโหมดมืดไว้แค่กฎแรก คุณอาจเดาว่าผู้ใช้ที่ระบบปฏิบัติการเป็นโหมดมืดและไม่เคยแตะการตั้งค่า จะได้พื้นผิวสว่างของคุณ ผมก็เดาแบบนั้น แต่ไม่ใช่ ผมลองบน 1.64.3 ด้วยพื้นผิวโหมดมืด `#2a1d10` ใน browser บนระบบที่เป็นโหมดมืด:

```text
only the first rule        system: #141417   picked Dark: #2a1d10   picked Light: #fff
both rules, as the guide   system: #2a1d10   picked Dark: #2a1d10   picked Light: #fff
```

`#141417` คือพื้นผิวโหมดมืดของ admin เอง กฎ `:root:not([data-theme="light"])` ของ admin เจาะจงกว่า `:root` เฉยๆ เมื่อตั้งเป็น "ตามระบบ" กฎของ admin จึงชนะ และสีโหมดมืดของคุณไม่ขึ้นเลย มีแค่คนที่เลือก "มืด" ในเมนูเท่านั้นที่เห็นธีมของคุณ คู่มือบอกไว้สั้นๆ ว่า "change dark colors in both" พร้อมตัวอย่างคู่นี้

ส่วน `:not([data-theme="light"])` ก็สำคัญ ผมลองเขียนกฎใน media บน `:root` เฉยๆ แล้วเลือก "สว่าง" บนระบบที่มืดเครื่องเดิม พื้นผิวเป็นสีมืด `#2a1d10` ของผม แต่ `--text` เป็น `#18181b` ของโหมดสว่าง ได้ตัวอักษรสีเข้มบนพื้นสีเข้ม

บางตัวแปรไม่มีค่าโหมดมืดเลย: `--brand`, `--radius` และฟอนต์ เฉดของสีเน้นคำนวณจาก `--brand` ด้วย `color-mix()` แยกกันสำหรับสว่างและมืด สีแบรนด์สีเดียวจึงได้ทั้งสองโหมด

## สีแบรนด์ที่ตัวอักษรยังอ่านออก

`brand.color` คือสีเดียวที่คุณเลือก ปุ่มใช้สีนี้เป็นพื้น และมีตัวอักษรอยู่บน ถ้าเลือกสีเหลืองอ่อน ตัวอักษรสีขาวจะอ่านไม่ออก

admin จึงไม่เชื่อสีนั้นเฉยๆ มันคำนวณ relative luminance ของสีแบบเดียวกับ WCAG ดูว่าตัวอักษรขาวบนสีนั้นได้ contrast ถึง 4.5:1 หรือไม่ ถ้าไม่ถึงก็ใช้ตัวอักษรสีเข้ม ผลลัพธ์อยู่ใน `--accent-text` ซึ่งเป็นหนึ่งในตัวแปรที่เราเก็บไว้เป็นของเรา กับ `#b45309` ได้ `#ffffff` พอผม restart server แล้วตั้งเป็นสีเหลืองอ่อน `#fde047` ได้ `#18181b`

นี่เป็นการตรวจ contrast อย่างเดียวที่มี ถ้าคุณตั้ง `--surface` เป็นสีเข้มใน stylesheet ของคุณแล้วปล่อย `--text` เป็นสีเข้มไว้ ก็ไม่มีอะไรห้าม admin ตรวจสีเดียวที่มันขอได้ แต่ตรวจ stylesheet ไม่ได้

## ฟอนต์กับ Content Security Policy

admin ส่ง Content Security Policy ที่เข้มงวด: ฟอนต์มาจาก origin ของตัวเองเท่านั้น ฟอนต์จาก Google Fonts หรือ Bunny ต้องเปิดให้ และเปิดเฉพาะ origin ที่คุณระบุ origin ของ `brand.font.stylesheet` ถูกเพิ่มใน `style-src`, `brand.font.origins` ถูกเพิ่มใน `font-src` และสำหรับ stylesheet ของ Google Fonts จะเพิ่ม `https://fonts.gstatic.com` ให้เอง กับ config ข้างบน header มี `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` และ `font-src 'self' data: https://fonts.gstatic.com` ทุกค่าถูกตรวจกับรูปแบบ origin ที่เข้มงวดก่อนไปถึง header และมีเทสต์ที่ยืนยันว่าค่าอย่าง `; script-src 'unsafe-inline'` แอบใส่ directive เข้าไปไม่ได้ การตรวจ config กันไว้ตั้งแต่ก่อนนั้นอีก: ใส่ค่านั้นใน `brand.font.origins` แล้ว server ไม่ยอม start (*must be an https origin, without a path*)

`brand.font.family` อยู่หน้าฟอนต์ของ admin เอง ซึ่งมีฟอนต์ไทยอยู่ด้วย ฟอนต์แบรนด์ที่มีแต่ตัวละตินจึงยังแสดงข้อความไทยด้วยฟอนต์ไทยของ admin แทนที่จะตกไปใช้ฟอนต์อะไรก็ได้ที่ระบบมี ตัวแปรของส่วนนั้นคือ `--font-base` ใหม่ใน 1.60 คุณจึงเขียน `--font: "Brand Sans", var(--font-base)` ใน stylesheet ของคุณเองได้ด้วย

## stylesheet ของคุณถูกเสิร์ฟ ไม่ใช่ถูกลิงก์

`admin.css` รับ path ของไฟล์และ export ของ package ไม่รับ URL ถ้าใส่ URL ภายนอกจะไม่ผ่านการตรวจ config:

```text
Invalid Easy CMS config (1 problem):
  • admin.css[0]: must be a package export or a file path, not a URL
    → they are served from your server, e.g. './admin/theme.css'
```

API เสิร์ฟแต่ละไฟล์เอง ที่ `/api/cms/admin/ui/css/0.css` เป็นต้น พร้อม ETag เสิร์ฟเฉพาะไฟล์ที่ระบุใน config จึงใช้เป็นช่องอ่านไฟล์อื่นไม่ได้ และเพราะมาจาก origin ของ admin เอง จึงไม่ต้องแก้ CSP ไฟล์ที่แก้ระหว่าง server รันอยู่จะเห็นผลในการโหลดหน้าครั้งถัดไป บน 1.64.3 `0.css` ตอบ `200` พร้อม ETag และ request ที่สองที่ส่ง ETag นั้นได้ `304` ส่วน `1.css` ที่ config ไม่ได้ระบุได้ `404` บรรทัดที่ผมเพิ่มในไฟล์ขึ้นมาใน request ถัดไป พร้อม ETag ใหม่

plugin เพิ่ม stylesheet ได้เหมือนกัน ของ plugin โหลดก่อน ของ config โหลดทีหลัง ถ้าเท่ากัน ของคุณชนะ

## ตอนนี้รักษาสัญญาไว้อย่างไร

สัญญาดีได้แค่เท่ากับสิ่งที่กันไม่ให้เราผิดสัญญา ในรุ่นแรกๆ ของสัญญานี้ ตัวแปรรักษาไว้ด้วย code review และกฎเรื่อง changelog เท่านั้น ถ้ามีคนเปลี่ยนชื่อ `--surface-2` ก็ไม่มีเทสต์ไหนพัง ตอนนี้มีเทสต์รักษาไว้แล้ว และเทสต์เอารายการมาจาก docs

**คู่มือคือ input ของเทสต์** unit test ตัวหนึ่งอ่านตารางสองตารางในคู่มือธีม admin ซึ่งเป็น Markdown ไฟล์เดียวกับที่ใช้ build เว็บ docs แล้วตรวจกับโค้ด:

- ตัวแปรทั้ง 28 ตัวต้องถูกกำหนดบน `:root` ใน stylesheet ของ admin
- ตัวที่มีสีโหมดมืดต้องถูกกำหนดในกฎโหมดมืดทั้งสองที่ คือ `[data-theme="dark"]` และบล็อก `prefers-color-scheme` ด้วยค่าเดียวกัน ซึ่งก็คือความผิดพลาดในหัวข้อโหมดมืด ที่ตอนนี้จับได้ใน stylesheet ของเราเอง
- hook ทุกตัวในตารางต้องอยู่ใน component Vue ของ admin และ attribute `data-ecms` ทุกตัวใน component ก็ต้องอยู่ในตาราง hook ใหม่จึงออกไปโดยไม่มีในคู่มือไม่ได้
- ค่า `data-ecms-view` ในคู่มือต้องเป็นชื่อ route เพราะ attribute นี้เอาค่ามาจากชื่อ route

เทสต์นี้ไม่ใช้ browser บนโค้ดของ 1.64.3 มันตรวจ 67 ข้อใน 160 มิลลิวินาที ส่วนใหญ่เป็นเวลาโหลดไฟล์

![ซ้ายคือตารางสองตารางในคู่มือ: ตัวแปร 28 ตัว และ hook 12 ตัวพร้อมค่า data-ecms-view ขวาคือโค้ดของ admin: styles.css ที่มีกฎโหมดสว่างและกฎโหมดมืดสองที่, attribute data-ecms ใน component Vue และชื่อ route ใน router.ts ทั้งสองฝั่งส่งเข้า css-contract.test.ts ตรงกลาง ซึ่งเป็น unit test ไม่ใช้ browser: ตัวแปรทุกตัวอยู่บน :root, สีโหมดมืดตั้งเหมือนกันในทั้งสองกฎ, hook ตรงกันทั้งสองทาง, view เป็นชื่อ route และยังเป็น 28 กับ 12 ด้านล่างคือเทสต์ end-to-end ที่ตรวจ hook ของโครงรวม topbar และ view หกแบบบนหน้าจริง และสิ่งที่ยังไม่ได้ตรวจ: ว่า admin ยังใช้ตัวแปรอยู่](/images/blog/admin-css-contract/diagram-2.th.png)

**การลบแถวก็นับ** เทสต์ตรวจด้วยว่ามีตัวแปร 28 ตัวและ hook 12 ตัว การเอาตัวแปรออกจากคู่มือผิดสัญญาพอๆ กับการเอาออกจาก stylesheet จึงพังเหมือนกัน ผมลบแถว `--mono` ออกจากคู่มือฉบับที่ copy มา:

```text
AssertionError: expected [ '--brand', '--accent', …(25) ] to have a length of 28 but got 27
```

ส่วนการเพิ่มหนึ่งตัวต้องแก้ตัวเลขในเทสต์ อย่างตั้งใจ ถ้าเอา `verify-email` ออกจากแถว `auth` ในคู่มือก็พังเหมือนกัน ในข้อที่ตรวจว่า view เป็นชื่อ route

**แก้แค่ docs ก็ยังรันเทสต์** ใน CI ของเรา pull request ที่แก้แค่ docs จะได้ lint อย่างเดียว ตอนนี้คู่มือธีมเป็นข้อยกเว้น เพราะมันคือสัญญา pull request ที่แก้แค่ตารางในคู่มือจึงยังรันเทสต์ทั้งชุด

**เทสต์ end-to-end ตรวจตัวหน้าจริง** hook ที่อยู่ในซอร์สไม่ได้พิสูจน์ว่ามันอยู่ในหน้าที่ถูก เทสต์การแต่งธีม login โดยโหลดธีมไว้ แล้วตรวจว่า hook ของโครงอยู่ในหน้าครบ รวมถึง `topbar` และ `main` บอกว่าเป็น `dashboard`, `list`, `create`, `edit`, `global` และ `page` ในหน้าเหล่านั้น (ตัวสุดท้ายใช้หน้า admin ที่ plugin form builder เพิ่มเข้ามา) และยังอ่าน computed style กลับมาด้วย: `--radius` ต้องเป็น `10px` ตามที่ธีมทดสอบตั้งไว้ และ `--font` ต้องขึ้นต้นด้วยฟอนต์ของธีม hook สี่ตัวของ 1.61 ถูกตรวจในเทสต์ของฟีเจอร์ที่มันเป็นส่วนหนึ่ง

**สิ่งที่เทสต์ยังบอกไม่ได้** เทสต์ตรวจว่าตัวแปรถูกกำหนดไว้ ไม่ได้ตรวจว่า admin ยังใช้มันอยู่ ถ้า refactor ครั้งไหนเลิกวาดการ์ดด้วย `var(--radius)` แล้วเขียน `12px` ตรงๆ แทน ตัวแปรก็ยังอยู่ การทับของคุณจะไม่มีผลอะไรโดยไม่มีใครรู้ และไม่มีเทสต์ไหนพัง ส่วนนี้ยังต้องพึ่ง review

## สิ่งที่ยังทำไม่ได้

- **ไม่มีตัวแก้ธีม** การแต่งธีมคือไฟล์ config กับ stylesheet ไม่มีตัวเลือกสีใน admin
- **ใส่ class ของ Tailwind ใน markup ของ admin ไม่ได้** markup ไม่ใช่ของคุณ stylesheet ที่ build ด้วย Tailwind ใช้ได้ ถ้าเขียนกฎด้วย `@apply` บน hook และไม่ใส่ preflight ของ Tailwind ซึ่งจะ reset ทั้ง admin
- **ยังไม่มีภาพหน้าจอใน docs** คู่มือแสดงโค้ด ไม่ได้แสดง admin ที่แต่งธีมแล้ว
- **ไม่ตรวจ contrast ของ stylesheet ของคุณ** ตามที่บอกข้างบน admin ตรวจ `brand.color` อย่างเดียว

## สรุป

ตัวเลือก config สองตัว, stylesheet หนึ่งไฟล์ และรายการชื่อสั้นๆ ที่เราสัญญาว่าจะไม่เปลี่ยน: ตัวแปร 28 ตัวและ hook 12 ตัว [คู่มือธีม admin](/th/docs/admin-theme) มีตารางครบ และตัวอย่างสำหรับฟอนต์ โหมดมืด และ Tailwind

ถ้าคุณเคยดูแลธีมของ admin ตัวอื่นข้ามการอัปเกรดหลายรุ่น อยากรู้ว่าส่วนไหนพังบ่อยที่สุด มันบอกเราว่าเราขีดเส้นไว้ถูกที่หรือเปล่า
