---
title: "CMS ในแท็บเบราว์เซอร์: Service Worker, SQLite ใน WebAssembly และ admin ตัวจริง โดยไม่มี server"
slug: studio-in-the-browser-th
language: th
category: Engineering
publishedAt: 2027-02-04
coverText: "Service Worker + WASM"
excerpt: "Easy CMS Studio รัน core ของ CMS ตัวจริง, REST API และ admin ในเบราว์เซอร์ได้อย่างไรโดยไม่ต้องติดตั้งอะไร Service Worker ที่ส่งต่อ request, ทำไม CMS ไม่อยู่ใน worker, sql.js, sucrase, ลิงก์แชร์ใน URL hash และบั๊กที่ทำให้ admin ขึ้นจอว่างหลัง deploy"
---
ก่อนเดือนพฤศจิกายน การจะได้เห็น admin ของ Easy CMS ใช้เวลาราวสิบนาที: `npm create easy-cms` เลือกฐานข้อมูล เปิด dev server สร้าง user แล้ว login ถ้าตัดสินใจแล้วก็ไม่เป็นไร แต่สำหรับคนที่เปิดอยู่สามแท็บ Payload, Strapi และ Directus แท็บละตัว และอยากรู้ว่าจะลองตัวไหนจริงจัง แบบนี้ถือว่าขอเยอะ

ทางแก้ที่ทำกันทั่วไปคือ admin สาธิตบน server ที่ reset ทุกชั่วโมง ผมจดไว้เป็นแผนสำรอง ใช้เวลาทำไม่กี่วัน แต่มันโชว์ผิดเรื่อง Easy CMS เป็น code first คุณบรรยาย collection, กฎการเข้าถึง และ workflow ไว้ในไฟล์ TypeScript admin สาธิตโชว์ได้แค่ admin โชว์ไม่ได้ว่าเกิดอะไรขึ้นเมื่อคุณแก้ไฟล์

[Studio](https://studio.easycms.dev) จึงทำอีกแบบ config อยู่ทางซ้ายใน code editor และ admin ที่ได้จาก config นั้นอยู่ทางขวา แก้ field แล้วฟอร์มเปลี่ยนตามในราวหนึ่งในสามวินาที ไม่ต้องติดตั้ง ไม่ต้องมีบัญชี และสิ่งที่คุณพิมพ์ไม่ถูกส่งไป server ไหน เพราะไม่มี server core ของ CMS ตัวจริง, REST API, ฐานข้อมูล และ admin รันอยู่ในแท็บของคุณทั้งหมด

บทความนี้เล่าว่ามันทำงานอย่างไร กินพื้นที่กี่เมกะไบต์ และบั๊กที่ทำให้ admin ขึ้นจอว่างหลัง deploy

## สิ่งที่ได้

- **template สิบแบบ** ให้เริ่ม: บล็อก, เว็บบริษัท, ร้านค้า, ระบบจอง, CRM, รับสมัครงาน, ร้านอาหาร, คอร์สเรียน, อสังหาฯ และ SaaS แบบ multi-tenant แต่ละแบบมีข้อมูลตัวอย่าง collection ละหกรายการ เปิดตรงๆ ได้ด้วย `?template=crm`
- **ดูในฐานะบทบาท (View as)** Studio สร้าง user ให้ทุกบทบาทใน config และ login ไว้ทุกคน เลือก `sales` จาก toolbar แล้ว admin จะ reload เป็น user คนนั้น เห็นเมนู ปุ่ม และแถวข้อมูลแบบที่คนนั้นเห็น
- **diagram ของ state machine** วาดจาก config ไว้ใต้โค้ด คลิก state แล้ว editor กระโดดไปที่บรรทัดนั้น
- **ลิงก์สำหรับแชร์** address bar เก็บโค้ดของคุณไว้ตลอด คัดลอก URL ก็คือแชร์ ⌘S คัดลอกให้
- **"Use in a project"** ให้คำสั่งเดียว `npm create easy-cms@latest -- --from "<ลิงก์>"` ซึ่งเขียน config ลงโปรเจกต์ใหม่หรือโปรเจกต์ที่มีอยู่ และติดตั้ง package `@easy-cms/*` ที่ config import

## ข้อจำกัด: ไม่มี backend

มีกฎสองข้อมาก่อนอย่างอื่น Studio ใช้ฟรีและไม่ต้อง login จึงต้องรันได้ในราคาถูก และต้องไม่รันโค้ดของคุณบน server ของเรา config คือ TypeScript ที่ทำอะไรก็ได้ การรัน TypeScript ของคนแปลกหน้าบนเครื่องเราเป็นงานด้าน security ที่ผมไม่อยากรับ

สองข้อนี้เหลือทางเดียว CMS ต้องรันในเบราว์เซอร์ ไม่ใช่เขียน logic ของ schema ใหม่อีกชุดสำหรับฝั่ง front end ซึ่งไม่ถึงเดือนก็จะเพี้ยนจากของจริง แต่ต้องเป็น `createEasyCMS` และ `createRestHandler` ตัวเดียวกับที่ server Node รัน และ admin ทางขวาต้องเป็น `@easy-cms/admin` ตัวจริงที่ไม่รู้จัก Studio เลย มันเรียก `fetch('/api/cms/...')` เหมือนทุกที่

## สามหน้าและ Service Worker หนึ่งตัว

![หน้า editor ฝัง sandbox ที่อยู่บน origin ของตัวเอง ซึ่งฝัง admin ตัวจริงไว้อีกชั้น fetch ของ admin ไปถึง Service Worker ซึ่งส่งต่อให้หน้า sandbox ที่รัน CMS](/images/blog/studio-in-the-browser/diagram-1.th.png)

มีสามหน้า:

1. **editor** ที่ `studio.easycms.dev`: Monaco, toolbar และ diagram
2. **sandbox** ที่ `sandbox.easycms.dev` อยู่ใน iframe หน้านี้รัน CMS: compile config ของคุณ เปิดฐานข้อมูล และตอบ API request
3. **admin** อยู่ใน iframe ใน sandbox อีกชั้นที่ `/admin/` จึงใช้ origin เดียวกับ sandbox

request ของ admin ต้องไปถึง CMS ในหน้า sandbox โดยไม่มีเครือข่าย Service Worker ทำได้ เพราะมันเห็นทุก `fetch` จากหน้าใน scope ของมัน worker ของ Studio ดัก request ที่ origin เดียวกันใต้ `/api/cms` แล้วส่งแต่ละอันให้หน้า sandbox ผ่าน `MessageChannel`:

```ts
// studio/src/sw.ts
const channel = new MessageChannel()
const reply = new Promise<ApiResponse>((resolve) => {
  channel.port1.onmessage = (e) => resolve(e.data as ApiResponse)
})
host.postMessage(message, [channel.port2, ...(body ? [body] : [])])
const response = await reply
return new Response(NO_BODY.has(response.status) ? null : response.body, {
  status: response.status,
  headers: response.headers,
})
```

body ของ request ถูกอ่านเป็น `ArrayBuffer` แล้ว transfer ไป ไม่ได้ copy หน้า sandbox สร้าง `Request` จริงขึ้นมาใหม่ ส่งผ่าน handler ของ core แล้ว post คำตอบกลับทาง port `NO_BODY` เก็บ 101, 204, 205 และ 304 เพราะ constructor ของ `Response` จะ throw ถ้าให้ body กับ status เหล่านี้ แม้แต่ body ว่าง

**ทำไมไม่รัน CMS ใน Service Worker เลย** แบบนั้นง่ายกว่า ไม่ต้องส่งต่อ ไม่ต้องมีหน้าที่สอง แต่เบราว์เซอร์หยุด Service Worker เมื่อมันว่าง ใน Chrome ราว 30 วินาที และฐานข้อมูลอยู่ในหน่วยความจำ worker หยุดเมื่อไรเอกสารของคุณก็หายไปด้วย หน้าเว็บอยู่ตราบที่แท็บยังเปิด CMS จึงอยู่ในหน้า ส่วน worker เป็นแค่ตู้สลับสาย

**worker ก็ลืมได้เหมือนกัน** มันต้องรู้ว่าหน้า sandbox ไหนรับใช้ admin ตัวไหน sandbox จึงถาม client id ของตัวเองจาก worker แล้วใส่ไว้ใน URL ของ admin เป็น `/admin/?host=<id>` และ worker เก็บเป็น map เมื่อเบราว์เซอร์ restart worker map ก็หาย worker จึงถอยไปใช้หน้า `/sandbox.html` ใดก็ได้ที่เปิดอยู่ ซึ่งในทางปฏิบัติมีอยู่หน้าเดียว

## ทีละ request

บน Node, Easy CMS เก็บ context ของ request ปัจจุบัน (user, transaction, ภาษา) ไว้ใน `AsyncLocalStorage` hook ที่อยู่ลึกในการบันทึกจึงรู้ว่าใครกำลังบันทึก เบราว์เซอร์ไม่มี `AsyncLocalStorage` core ฉบับเบราว์เซอร์เก็บ context ในตัวแปรธรรมดา ซึ่งถูกต้องก็ต่อเมื่อรันทีละ request

sandbox จึงรันทีละอัน:

```ts
let queue: Promise<unknown> = Promise.resolve()
function oneAtATime<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn)
  queue = run.catch(() => {})
  return run
}
```

สำหรับคนคนเดียวที่คลิกใน admin ของตัวเอง คิวแบบนี้ไม่ทำให้ช้าจนรู้สึกได้ และมันคือเหตุผลที่ Studio เป็นที่ preview ไม่ใช่ที่ host อะไรจริง

การใช้ config ใหม่ก็ผ่านคิวเดียวกัน ถ้าพิมพ์เร็ว config ที่ใหม่กว่าจะแทนอันที่ยังรออยู่ CMS จึงไม่ restart เพื่อเวอร์ชันที่คุณพิมพ์เลยไปแล้ว และ config ที่ compile ไม่ผ่าน validate ไม่ผ่าน หรือ start ไม่ขึ้น จะไม่แทนตัวที่รันอยู่ admin ตัวล่าสุดที่ใช้ได้ยังอยู่ทางขวา พร้อมแถบ error บอกบรรทัด

## login โดยไม่มี cookie

ปกติ admin เก็บ session ไว้ใน cookie แบบ HTTP-only Service Worker สร้าง `Response` ได้ แต่ทำให้เบราว์เซอร์เก็บ `Set-Cookie` จาก response นั้นไม่ได้ ใน Studio หน้า sandbox จึง login ด้วย bearer token และใส่ `Authorization: Bearer …` ให้ทุก request ที่มันรับ

"View as" ได้มาแทบฟรีจากตรงนี้ sandbox สร้าง user หนึ่งคนต่อหนึ่งบทบาท login ไว้ครั้งเดียว และเก็บ token ไว้บทบาทละอัน การสลับบทบาทคือเปลี่ยนว่า token ไหนจะไปกับ request ถัดไป แล้วบอก admin ให้โหลด session ใหม่ในที่เดิม Studio ซ่อนปุ่ม "Log out" เพราะไม่มีอะไรให้ log out

## SQLite ใน WebAssembly และฐานข้อมูลที่มีชื่อ

ฐานข้อมูลคือ `@easy-cms/db-memory`: [sql.js](https://sql.js.org) ซึ่งเป็น SQLite ที่ compile เป็น WebAssembly หุ้มด้วย client แบบ libSQL ตัวเดียวกับที่ `@easy-cms/db-sqlite` ใช้ dialect เดียวกัน SQL ที่สร้างก็เหมือนกัน query ที่ Studio รันจึงเป็นตัวเดียวกับที่โปรเจกต์ SQLite ของคุณจะรัน

มีสองรายละเอียด:

- **wasm ฝังอยู่ในโค้ด** โหลดจาก build ของ sql.js ที่ฝัง binary ไว้ใน JavaScript จึงไม่ต้องเสิร์ฟไฟล์ `.wasm` พร้อม MIME type ที่ถูก ส่วนนี้คือขนาดส่วนใหญ่ของ sandbox 1.45 MB
- **ฐานข้อมูลมีชื่อ** Studio เปิด `memory({ name: 'studio' })` ทุกครั้งที่แก้จะได้ CMS instance ใหม่ ซึ่งต่อเข้าฐานข้อมูลชื่อเดิมแล้ว push schema ใหม่ทับ เพิ่ม field แล้วเอกสารของคุณยังอยู่ ฐานข้อมูลถูกทิ้งก็ต่อเมื่อเลือก template หรือกด reset

ตัวสร้าง migration คือ drizzle-kit ซึ่งใหญ่ มันเป็น `import()` แบบ dynamic โหลดเฉพาะตอนที่ schema เปลี่ยน

## core ในเบราว์เซอร์

core import `node:crypto` อ่านไฟล์ด้วย `node:fs` โหลด config TypeScript ด้วย jiti และย่อรูปด้วย sharp ใน build สำหรับเบราว์เซอร์ ทั้งหมดนี้ถูกแทนด้วยตัวแทนผ่าน export condition ของ package

condition ชื่อ `easy-cms-browser` ไม่ใช่ `browser` เพราะ Cloudflare Workers และ Vercel Edge ก็ resolve condition `browser` เหมือนกัน และสองที่นั้นควรได้ build ของ server การตั้งชื่อเองทำให้มีแค่ bundler ของ Studio ที่ขอ build เบราว์เซอร์

ส่วนที่น่าสนใจคือ crypto hash, MAC และการเข้ารหัสของ core เป็นแบบ synchronous ส่วน Web Crypto เป็น async อย่างเดียว ถ้าเปลี่ยนเป็น async ต้องแก้ฟังก์ชันทั่ว core เพื่อผู้ใช้รายเดียว build เบราว์เซอร์จึงใช้ [@noble/hashes](https://github.com/paulmillr/noble-hashes) และ @noble/ciphers ซึ่งเป็น synchronous, ผ่านการ audit และเป็น JavaScript ล้วน มี test ที่รันฟังก์ชันของทั้งสอง build ด้วย input เดียวกันแล้วเช็กว่าผลตรงกัน

## compile TypeScript ของคุณ

config ของคุณถูก compile ด้วย [sucrase](https://github.com/alangpierce/sucrase) ไม่ใช่ esbuild-wasm ตัว wasm ของ esbuild ขนาดราว 10 MB ส่วน sucrase เล็กกว่ามาก และรักษาเลขบรรทัด มันลบ type ทิ้งโดยไม่ย้ายโค้ดไปบรรทัดอื่น error บรรทัด 42 ในโค้ดที่ compile แล้วจึงอยู่บรรทัด 42 ใน editor ของคุณ

CommonJS ที่ได้รันผ่าน `new Function('require', 'module', 'exports', 'process', js)` โดย `process.env` เป็น object ว่าง `new Function` เพิ่มสองบรรทัดไว้ข้างบน Studio จึงลบสองออกจากเลขบรรทัดใน stack trace

`require` ที่โค้ดได้เป็นของ Studio เอง มันจัดทุก import เข้าหนึ่งในสี่กลุ่ม:

- **ของจริง:** core, fields, SEO, redirects, multi-tenant, nested docs, form builder และ plugin social รันเหมือนบน server
- **ถูกแทน:** `db-sqlite` และ `db-postgres` กลายเป็นฐานข้อมูลในหน่วยความจำ S3, Vercel Blob และ Netlify Blobs กลายเป็น `Map` SMTP ไปออกที่แผง Console OAuth ถูกปิด
- **เป็นตัวเปล่า:** AI, analytics, backups, ecommerce, email, GraphQL, MCP และ notify กลายเป็น plugin ที่ไม่ทำอะไรและบอกไว้ใน Console
- **อย่างอื่น** เช่น package npm อื่นหรือ import แบบ relative เป็น error

package ที่ถูกแทนคืนค่าเป็น `Proxy` ทุก export เป็นฟังก์ชันที่คืนค่าที่ติดป้ายไว้ แล้วขั้น `prepare()` หาค่าที่ติดป้ายใน config แล้วสลับเป็นของที่รันในเบราว์เซอร์ได้ config ที่เขียนไว้สำหรับ Postgres และ S3 จึงรันใน Studio ได้โดยไม่ต้องแก้ และโค้ดที่คุณ export ออกไปคือโค้ดเดียวกับที่จะรันบน production

## รันโค้ดของคนแปลกหน้าอย่างปลอดภัย

Studio รันอะไรก็ตามที่อยู่ใน editor และลิงก์หนึ่งลิงก์ใส่โค้ดของคนอื่นลง editor ได้ โค้ดนั้นจึงรันบน origin ของมันเอง `sandbox.easycms.dev` ไม่มี cookie และเข้าถึง storage ของ editor ไม่ได้

subdomain ปลอดภัยได้เพราะ cookie session ของเว็บไซต์เป็น cookie แบบ `__Host-` ซึ่งแชร์ให้ subdomain ไม่ได้ กฎที่ทำให้มันปลอดภัยต่อไปเขียนไว้ใน README: easycms.dev ต้องไม่ตั้ง `Domain=easycms.dev` เด็ดขาด

แต่ละหน้ามี Content Security Policy ของตัวเอง สร้างจากไฟล์เดียว:

| หน้า | eval | ใครฝังได้ |
|---|---|---|
| editor | ไม่ได้ | ไม่มีใคร |
| sandbox | `'unsafe-eval'` (สำหรับ `new Function`) และ `'wasm-unsafe-eval'` (สำหรับ sql.js) | editor เท่านั้น |
| admin | ไม่ได้ | sandbox และ editor |

`connect-src 'self'` บน sandbox ทำให้โค้ดใน editor เรียกออกไปข้างนอกไม่ได้ด้วย ลิงก์ที่คนอื่นส่งมาจึงส่งสิ่งที่คุณพิมพ์ไป server ของเขาไม่ได้ ข้อความระหว่างหน้าเช็กทั้ง origin และหน้าต่างต้นทาง มี test ที่เสิร์ฟ build บนสอง origin ในเครื่องพร้อม header จริง แล้วเช็กว่าไม่มีอะไรถูกปฏิเสธ และไม่มีใครอื่นฝัง sandbox ได้

## ลิงก์แชร์ใน hash

ลิงก์แชร์คือ config ของคุณที่บีบอัดด้วย `CompressionStream('deflate-raw')` เข้ารหัสเป็น base64url แล้วใส่ไว้ใน URL hash: `#v=1.61.0&c=…` hash ไม่ถูกส่งไป server และ analytics ตั้งไว้ให้ไม่เก็บ hash (มี test เช็กว่า config ไม่หลุดไปถึง) ไม่มีตัวย่อลิงก์ เพราะตัวย่อลิงก์ต้องมีฐานข้อมูลและระบบกันสแปม และ Studio ไม่มี backend

`CompressionStream` มีทั้งในเบราว์เซอร์และใน Node โมดูลเดียวกันจึงถอดลิงก์ใน `create-easy-cms` ได้ `--from` เขียน `easy-cms.config.ts` หรือ `easy-cms.config.studio.ts` ถ้ามีไฟล์แรกอยู่แล้ว และติดตั้ง package ที่ config import อย่างน้อยเวอร์ชันเดียวกับตอนสร้างลิงก์

## admin ที่ขึ้นจอว่างหลัง deploy

HTML shell ของ admin เสิร์ฟโดย Service Worker เพราะต้องใส่ค่าตั้งของ Studio ลงไป ในเวอร์ชันแรก worker ดึง shell ครั้งเดียวแล้วเก็บไว้ตลอดอายุของมัน

Service Worker อยู่นานกว่าที่คิด ข้ามการ reload และข้ามการ deploy Studio deploy ใหม่ทุก release หลังครั้งหนึ่ง worker ที่ยังรันอยู่เสิร์ฟ shell ที่เก็บไว้ ซึ่งอ้างชื่อไฟล์ asset ที่มี hash ของ build เก่า บางไฟล์ถูกแทนไปแล้ว admin จึงขึ้นจอว่าง

ทางแก้: worker ขอ `/admin/shell.html` ใหม่ด้วย `cache: 'no-cache'` ทุกครั้งที่เปิดหน้า admin server ตอบ 304 ถ้าไม่มีอะไรเปลี่ยน เสียแค่ round trip เล็กๆ หนึ่งรอบ worker เก็บสำเนาล่าสุดไว้ใช้เฉพาะตอนเครือข่ายล่ม การ deploy ก็ copy ไฟล์ใหม่โดยไม่ลบไฟล์เก่า หน้าที่ยังเปิดอยู่จึงโหลด chunk ที่มันรู้จักได้ test ของเรื่องนี้ deploy build ใหม่ทับ Studio ที่เปิดอยู่แล้วเช็กว่า admin ยังโหลดขึ้น

## ต้นทุน

ส่วนนี้คือส่วนที่ผมพอใจน้อยที่สุด ขนาดจาก build วันที่ 4 ธันวาคม 2026:

| chunk | ขนาดดิบ | gzip |
|---|---|---|
| Monaco editor | 2.8 MB | 717 KB |
| TypeScript worker ของ Monaco (ตัว compiler) | 7.0 MB | 1.49 MB |
| sandbox: core, sucrase, sql.js พร้อม wasm | 1.45 MB | 575 KB |
| editor ของ Studio พร้อม `.d.ts` ของทุก package สำหรับ autocomplete | 662 KB | 176 KB |
| drizzle-kit โหลดเมื่อ schema เปลี่ยน | 737 KB | 182 KB |

Monaco โหลดตั้งแต่แรก ไม่ได้ lazy load Studio ตัดทุกภาษาของ Monaco ออกยกเว้น TypeScript และ asset มี hash ในชื่อและ cache ได้หนึ่งปี เข้าครั้งที่สองจึงเร็ว แต่ครั้งแรกต้องดาวน์โหลดหลายเมกะไบต์ก่อนจะพิมพ์ได้ บนมือถือจึงได้ admin กับ template โดยไม่มี editor ส่วนหนึ่งก็เพราะเรื่องนี้

## สิ่งที่ใช้ใน Studio ไม่ได้

- **ข้อมูลอยู่ในหน่วยความจำ** reload แล้วโค้ดยังอยู่เพราะอยู่ใน address แต่ข้อมูลกลับไปเป็นตัวอย่าง
- **ไม่มี environment variable** `process.env` ว่าง config ที่ไม่มี secret ยาว 32 ตัวอักษรจะได้ของ Studio
- **ไฟล์ upload อยู่ในหน่วยความจำ** ไม่ย่อรูป (ไม่มี sharp) ไม่มี upload จาก URL (เบราว์เซอร์เช็กไม่ได้ว่า host ไม่ใช่ที่อยู่ภายใน) และไม่มี backup
- **อีเมลไปออกที่แผง Console** และการ login ด้วย Google, Microsoft หรือ GitHub ถูกปิด
- **ไม่มี live update** server-sent events ถูกตอบด้วย 204 และ admin ใน Studio ใช้การ reload แทน
- **component ของ admin ที่คุณเขียนเองไม่แสดง** Studio รันเฉพาะ admin module ของ package ตัวเอง ส่วนของคุณจะขึ้นข้อความว่า component จะแสดงเมื่อ export โปรเจกต์แล้ว
- **import ได้จำกัด** เฉพาะ package `@easy-cms/*`

## ลองดู

เปิด [studio.easycms.dev](https://studio.easycms.dev) เลือก template แล้วลองทำให้พังสักที่ แถบ error จะบอกบรรทัด และ admin ยังคงเวอร์ชันล่าสุดที่ใช้ได้ไว้ [คู่มือ Studio](/th/docs/studio) มีรายการ template และข้อจำกัด

ถ้าคุณเคยสร้างอะไรแบบนี้ ผมอยากรู้ว่าคุณจัดการเรื่อง context โดยไม่มี `AsyncLocalStorage` อย่างไร คิวใช้ได้สำหรับคนคนเดียว แต่ผมไม่อยากพึ่งมันไปตลอด คุยกันได้ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
