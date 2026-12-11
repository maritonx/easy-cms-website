---
title: "สมาชิกของเว็บไซต์: สมัคร ลิงก์ทางอีเมล และหน้าที่สมาชิกเท่านั้นอ่านได้"
slug: site-members-th
language: th
category: Guide
publishedAt: 2026-12-15
coverText: "members only"
excerpt: "คนที่เข้าสู่ระบบบนหน้าเว็บ ไม่ใช่ในระบบจัดการ ทำเว็บ \"เฉพาะสมาชิก\" เล็กๆ ทีละขั้น ทั้งการสมัคร ลิงก์ทางอีเมล และหน้าที่สมาชิกเท่านั้นอ่านได้ ดูว่าผู้เยี่ยมชม สมาชิก และ admin แต่ละคนเห็นอะไร พร้อมคำตอบจริงของ API"
---
Easy CMS มีคนสองแบบที่เข้าสู่ระบบ แบบแรกคือทีมงานที่ใช้ระบบจัดการ (admin) เช่น editor, ผู้เขียน, คนดูแลเว็บ แบบที่สองคือ**สมาชิก** (member) เช่น ลูกค้า ผู้ติดตาม หรือสมาชิกชมรม ที่เข้าสู่ระบบบนหน้าเว็บเอง [บทความก่อนหน้า](/th/blog/who-can-sign-in-th) พูดถึงแบบแรก ว่าใครเข้า admin ได้ ด้วยรหัสผ่านหรือผู้ให้บริการไหน บทความนี้พูดถึงแบบที่สอง

จบบทความ คุณจะได้เว็บ "เฉพาะสมาชิก" เล็กๆ ที่ผู้เยี่ยมชมสมัครได้ ยืนยันอีเมล เข้าและออกจากระบบ ตั้งรหัสผ่านใหม่เมื่อลืม และอ่านบทเรียนที่ผู้เยี่ยมชมอ่านไม่ได้ ผมรันทุกขั้นบน Easy CMS 1.61.4 ในเครื่องตัวเอง โดยให้อีเมลพิมพ์ลง log ของ server แทนการส่งจริง ผลลัพธ์ทั้งหมดด้านล่างมาจากการรันครั้งนั้น พอ 1.63.0 ออก ผมสร้างเว็บแบบเดียวกันใหม่บน 1.63.0 แล้วรันการเรียก API และหน้าของ admin ซ้ำ จุดที่ยังไม่เรียบร้อยสองจุดที่เจอบน 1.61.4 หายไปตั้งแต่ 1.61.5 ข้อ 8, 11, 13 และ 14 แสดงว่าอะไรเปลี่ยน ส่วนที่เหลือที่รันซ้ำได้คำตอบเหมือน 1.61.4 ทุกอย่าง

ต้องมี Node 22.12 ขึ้นไป และเวลาประมาณยี่สิบนาที

## 1. สร้างเว็บ

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npx easy-cms admin:create --email admin@example.test --name Admin
```

นั่นคือบัญชีแรกของทีมงาน ที่เหลือในบทความนี้อยู่ใน `easy-cms.config.ts` ทั้งหมด

## 2. บทบาทสำหรับสมาชิก

สมาชิกกับทีมงานใช้ collection `users` ตัวเดียวกัน และเข้าสู่ระบบทางเดียวกัน สิ่งที่ทำให้ใครสักคนเป็นสมาชิกคือบทบาท (role):

```ts
import { consoleEmail, defineConfig, isSignedIn } from '@easy-cms/core'

export default defineConfig({
  // …
  // อีเมลพิมพ์ลง log ของ server เว็บจริงใช้ smtp() หรือผู้ให้บริการอีเมล
  email: consoleEmail({ from: 'Cooking club <no-reply@example.test>' }),
  auth: {
    roles: ['admin', 'editor', 'member'],
    members: {
      roles: ['member'],
      signUp: { role: 'member' },
      pages: { verifyEmail: '/account/verify', resetPassword: '/account/reset' },
    },
  },
})
```

- `roles` คือบทบาททั้งหมด `members.roles` บอกว่าบทบาทไหนเป็นสมาชิก ใส่ `admin` ไม่ได้ config จะไม่ยอมเริ่มทำงาน
- `signUp` ให้ผู้เยี่ยมชมสร้างบัญชีเองได้ ด้วยบทบาทนั้น
- `pages` คือหน้า**บนเว็บของคุณ**ที่ลิงก์ในอีเมลของสมาชิกจะเปิด ตั้งไว้ด้วย ข้อ 13 แสดงว่าถ้าไม่ตั้งจะเป็นอย่างไร

การสมัครต้องมี `email` ใน config และใน production ต้องมี URL ของเว็บสำหรับลิงก์ด้วย คือ `serverURL` หรือ `admin.siteURL` แบบ URL เต็ม

## 3. เนื้อหาที่สมาชิกเท่านั้นอ่านได้

```ts
collections: [
  {
    slug: 'lessons',
    useAsTitle: 'title',
    access: { read: isSignedIn },
    fields: [
      { name: 'title', type: 'text', required: true },
      { name: 'summary', type: 'textarea' },
    ],
  },
],
```

ตั้งแค่ `read` กฎอื่นใช้ค่าเริ่มต้นคือ `isStaff` หมายถึงคนที่เข้าสู่ระบบแล้วและ**ไม่ใช่**สมาชิก สมาชิกจึงอ่านบทเรียนได้ แต่เขียนได้เฉพาะทีมงาน ถ้าไม่ตั้ง `read` เลย สมาชิกก็อ่านไม่ได้เหมือนกัน นี่คือจุดประสงค์ของค่าเริ่มต้น: การมีบัญชีสมาชิกไม่ควรเปิดทุก collection ให้แบบเงียบๆ

ผมเพิ่มบทเรียนสองบทใน admin แล้วลองขอแบบผู้เยี่ยมชม:

```
$ curl -i http://localhost:4121/api/cms/lessons
HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8
www-authenticate: Bearer
{"errors":[{"message":"You must be logged in","code":"UNAUTHORIZED"}]}
```

`/api/cms/lessons/1` ก็ตอบแบบเดียวกัน ผู้เยี่ยมชมไม่รู้เลยว่ามีบทเรียนอะไรบ้าง ส่วนคนที่เข้าสู่ระบบแล้วแต่ไม่มีสิทธิ์จะได้ `403` แทน

## 4. หน้าเว็บหนึ่งหน้า

สมาชิกต้องมีหน้าให้ใช้ ได้แก่ฟอร์มสมัคร ฟอร์มเข้าสู่ระบบ และสองหน้าที่ลิงก์ในอีเมลเปิด ถ้าใช้ Nuxt หรือ Next.js หน้าพวกนี้คือ route ของแอปคุณเอง แต่กับ server แบบ standalone (`easy-cms serve`) ซึ่งเป็นสิ่งที่ `npm create easy-cms` ให้มา ผมใช้ **root endpoint** ที่เสิร์ฟ path จาก root ของเว็บ:

```ts
import { readFileSync } from 'node:fs'

const page = () =>
  new Response(readFileSync(new URL('./site/account.html', import.meta.url), 'utf8'), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })

endpoints: [
  { path: '/account', method: 'get', root: true, handler: page },
  { path: '/account/verify', method: 'get', root: true, handler: page },
  { path: '/account/reset', method: 'get', root: true, handler: page },
],
```

`site/account.html` เป็นหน้าเดียวที่ตั้งใจทำให้เรียบที่สุด HTML กับ JavaScript ธรรมดาราว 150 บรรทัด อยู่ origin เดียวกับ API ทำให้ cookie ของ session ใช้ได้เลย มีไว้ให้เห็นขั้นตอน ไม่ใช่ดีไซน์ให้ลอก ทุก request ที่มันส่งอยู่ในขั้นตอนด้านล่าง (หน้านี้มีแต่ภาษาอังกฤษ)

![หน้า /account ในมุมผู้เยี่ยมชม: "Cooking club" ข้อความ "Not signed in: a visitor." ใต้หัวข้อ "Lessons (members only)" เขียนว่า "The API answered 401: You must be logged in. Sign in to read them." แล้วมีฟอร์มสมัคร (ชื่อ อีเมล รหัสผ่าน) ฟอร์มเข้าสู่ระบบ และฟอร์มขอลิงก์เมื่อลืมรหัสผ่าน](/images/blog/site-members/site-visitor.png)

## 5. การสมัคร

การสมัครมีสอง request เริ่มจากฟอร์มขอ token ตอนที่แสดงขึ้นมา:

```
$ curl http://localhost:4121/api/cms/auth/signup
{"token":"1796728649562.Qtb8…","turnstile":null,"verifyEmail":true}
```

token บอกเวลาที่ฟอร์มถูกโหลด และเซ็นด้วย secret ของเว็บ ตอนสมัครให้ส่ง token กลับไปพร้อมข้อมูล และช่อง `website` ว่างๆ ที่คนมองไม่เห็น:

```js
await fetch('/api/cms/auth/signup', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name, email, password, token, website: '' }),
})
```

นี่คือตัวกันสแปม แบบเดียวกับของ form builder ผมลองสามแบบ:

```
# ส่งทันทีพร้อม token
400 {"errors":[{"message":"could not be sent","field":"form","code":"VALIDATION_ERROR"}]}
# รอสามวินาที แต่กรอก "website"
400 {"errors":[{"message":"could not be sent","field":"form","code":"VALIDATION_ERROR"}]}
# รอสามวินาที "website" ว่าง
202 {"verify":true,"message":"Check your email for a link to confirm it."}
```

token ที่อายุไม่ถึง 2 วินาทีเร็วเกินกว่าจะเป็นคน ส่วนที่เก่ากว่าหนึ่งวันจะถูกปฏิเสธด้วย "was open too long: reload the page" ถ้าต้องการมากกว่านี้ เพิ่ม Cloudflare Turnstile ด้วย `signUp.turnstile: { siteKey, secretKey }`

`202` ได้เหมือนกันไม่ว่าอีเมลนั้นมีบัญชีอยู่แล้วหรือไม่ ไม่มีใครรู้ได้ว่าใครเป็นสมาชิกด้วยการลองอีเมลไปเรื่อยๆ ตอนผมสมัครด้วยอีเมลของ Ana อีกครั้งหลังเธอยืนยันแล้ว ก็ได้ `202` เหมือนเดิม และไม่มีอีเมลส่งออกไป

อีเมลขึ้นใน log ของ server:

```
Email to ana@example.test
From: Cooking club <no-reply@example.test>
Subject: Confirm your email

Thanks for signing up. Confirm your email to sign in.
The link works within 7 day(s). If you didn't sign up, ignore this email.

http://localhost:4121/account/verify?token=eyJ1IjoiMiIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3MzMzNDYyMTIyfQ.K6GX…
```

(ตามโค้ด อีเมลจะเป็นภาษาไทยถ้าส่ง `locale: 'th'` มากับคำขอสมัคร หรือ `admin.locale` เป็น `th` ส่วนนี้ผมไม่ได้ลอง)

token นี้เซ็นไว้ แต่ไม่ได้เข้ารหัส ส่วนก่อนจุดคือ JSON แบบ base64 ที่อ่านได้: `{"u":"2","p":"verify","e":1797333462122}` คือ id ของบัญชี จุดประสงค์ และเวลาหมดอายุ (7 วัน ตามค่าเริ่มต้นของ `auth.inviteExpiration`) ส่วนที่ปลอมไม่ได้คือลายเซ็นหลังจุด

## 6. ก่อนยืนยันอีเมล

บัญชีมีอยู่แล้ว แต่ยังเข้าสู่ระบบไม่ได้:

```
# รหัสผ่านที่ถูกของ Ana
401 {"errors":[{"message":"Confirm your email first: follow the link we sent you","code":"UNAUTHORIZED"}]}
# รหัสผ่านผิด
401 {"errors":[{"message":"Invalid email or password","code":"UNAUTHORIZED"}]}
```

ข้อความที่ช่วยบอกทางจะขึ้นเฉพาะเมื่อรหัสผ่านถูก คนแปลกหน้าจึงไม่ได้ข้อมูลอะไร ตั้งแต่ 1.61.5 หน้าเข้าสู่ระบบของ admin ก็แสดงข้อความนี้ด้วย (ข้อ 13)

ถ้ามีคนสมัครซ้ำด้วยอีเมลที่ยังรอยืนยันล่ะ ผมสมัครให้ Ben สองครั้ง ด้วยรหัสผ่านต่างกัน ได้ `202` ทั้งสองครั้ง และ Ben ได้อีเมลสองฉบับ ลิงก์แรกใช้ไม่ได้แล้ว:

```
400 {"errors":[{"message":"This link has expired or is not valid","field":"token","code":"VALIDATION_ERROR"}]}
```

บัญชีที่รออยู่จะรับรหัสผ่านของการสมัครครั้งล่าสุด และลิงก์เก่าจะหมดผล ตั้งใจให้เป็นอย่างนั้น ไม่อย่างนั้นใครก็สมัครด้วยอีเมลของคุณพร้อมรหัสผ่านของเขา แล้วรอให้คุณกดลิงก์ได้ แบบนี้คนที่ยืนยันอีเมลคือคนที่เลือกรหัสผ่าน

บัญชีที่ไม่ยืนยันจะค้างอยู่จนกว่าจะมีคนลบ Easy CMS ไม่ลบให้เอง

## 7. ยืนยันอีเมล

ลิงก์ของ Ana เปิด `/account/verify?token=…` บนเว็บ หน้านั้นส่ง token ต่อ:

```js
const token = new URLSearchParams(location.search).get('token')
const r = await fetch('/api/cms/auth/verify-email', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ token }),
})
```

คำตอบเดียวทั้งยืนยันอีเมลและพาเข้าสู่ระบบ user ของ session มี `member: true`:

```json
{"id":2,"email":"ana@example.test","name":"Ana","role":"member","active":true,"emailVerified":true,…,"member":true}
```

ลิงก์ยืนยันได้ครั้งเดียว ใช้ลิงก์เดิมซ้ำได้ `400` แบบเดียวกับข้างบน

![หน้า /account เมื่อเข้าสู่ระบบเป็นสมาชิก: "Signed in as ana@example.test · role member · member: true" ใต้ "Lessons (members only)" มีบทเรียนสองบท Stocks and sauces และ Knife skills และปุ่ม Sign out](/images/blog/site-members/site-member.png)

## 8. สมาชิกทำอะไรได้บ้าง

ด้วย cookie ของ Ana:

| Request | คำตอบ |
|---|---|
| `GET /lessons` | `200` ได้ทั้งสองบท |
| `POST /lessons` | `403` "You are not allowed to do this" |
| `GET /posts?draft=true` | `200` เฉพาะ post ที่เผยแพร่แล้ว |
| `GET /users` | `200` เอกสารเดียว คือ Ana |
| `GET /users/1` (admin) | `404` |
| `PATCH /users/2` `{"role":"admin","name":"Ana P."}` | `200` ชื่อเปลี่ยน บทบาทยังเป็น `member` |
| `GET /admin/backups` และ `/admin/*` อื่นๆ | `403` |

มีสองแถวที่ควรอธิบาย กฎ `read` ของ `posts` ใน template คือ `user ? true : published` ซึ่งถือว่าทุกคนที่เข้าสู่ระบบเป็นเหมือน editor แต่ยังปลอดภัยสำหรับสมาชิก เพราะสมาชิกไม่มีทางอ่าน draft ได้ ไม่ว่าจะขออย่างไร อีกแถวคือการเปลี่ยนบทบาทตัวเองไม่ได้ถูกปฏิเสธ แต่ถูกเพิกเฉย `role`, `active` และ `emailVerified` เปลี่ยนได้เฉพาะ admin

จากนั้นผมลองใช้อีเมลและรหัสผ่านของ Ana ที่หน้าเข้าสู่ระบบของ admin:

![หน้าเข้าสู่ระบบของ admin ภาษาไทย กรอก ana@example.test ไว้ และมีข้อความ "บัญชีนี้ใช้กับหน้าเว็บ เข้าระบบจัดการไม่ได้"](/images/blog/site-members/admin-member-login.th.png)

admin ไม่ยอม admin รู้ว่าเธอเป็นสมาชิกจากคำตอบของการเข้าสู่ระบบที่**สำเร็จ**ไปแล้ว cookie ของ session จึงถูกตั้งไปแล้ว บน 1.61.4 cookie นั้นค้างอยู่ หลังจากนั้น `/api/cms/auth/me` ในเบราว์เซอร์นั้นตอบว่าเป็น Ana ไม่มีอันตราย เพราะทุกอย่างใต้ `/admin` ปฏิเสธเธอ แต่ถ้าเว็บกับ admin อยู่โดเมนเดียวกัน สมาชิกที่พิมพ์รหัสผ่านในหน้า admin ก็กลายเป็นเข้าสู่ระบบบนเว็บไปแล้ว ตั้งแต่ 1.61.5 admin พาเธอออกจากระบบให้ บน 1.63.0 ข้อความยังเหมือนเดิม และ `/api/cms/auth/me` ในเบราว์เซอร์นั้นตอบ `{"user":null}` ไม่มี cookie เหลือ

## 9. ออกจากระบบ

การเขียนที่ใช้ cookie ของ session ต้องส่ง header `x-csrf-token` ที่ได้จาก `GET /api/cms/auth/me` และการออกจากระบบก็นับเป็นการเขียน:

```
$ curl -X POST -b ana.jar http://localhost:4121/api/cms/auth/logout
403 {"errors":[{"message":"CSRF check failed: send the x-csrf-token header from GET /auth/me","code":"FORBIDDEN"}]}

$ curl -X POST -b ana.jar -H "x-csrf-token: $CSRF" http://localhost:4121/api/cms/auth/logout
HTTP/1.1 200 OK
clear-site-data: "cache"
set-cookie: ecms-session=…; Path=/; SameSite=Lax; HttpOnly; Max-Age=0
set-cookie: ecms-csrf=; Path=/; SameSite=Lax; Max-Age=0
{"message":"Logged out"}
```

`clear-site-data: "cache"` บอกเบราว์เซอร์ให้ทิ้งหน้าที่เก็บไว้ของ user คนนี้ แต่ไม่แตะ storage ตะกร้าของผู้เยี่ยมชมใน `localStorage` จึงยังอยู่

## 10. ลืมรหัสผ่าน

```
POST /api/cms/auth/forgot-password {"email":"ana@example.test"}
200 {"message":"If an account has this email, a link is on its way."}
POST /api/cms/auth/forgot-password {"email":"nobody@example.test"}
200 {"message":"If an account has this email, a link is on its way."}
```

มีแต่ Ana ที่ได้อีเมล:

```
Subject: Reset your password

Someone asked to reset the password of your account.
The link works once, within 1 hour(s). If it wasn't you, ignore this email: your password stays the same.

http://localhost:4121/account/reset?token=eyJ1IjoiMiIsInAiOiJyZXNldCIsImUiOjE3OTY3MzIzNTU1Nzl9.O_HX…
```

เพราะ Ana เป็นสมาชิก ลิงก์จึงเปิด `pages.resetPassword` บนเว็บ ไม่ใช่ admin หน้านั้นขอรหัสผ่านใหม่ แล้วส่งพร้อม token ไปที่ `POST /api/cms/auth/reset-password` จากนั้น:

- หน้าเว็บเข้าสู่ระบบเป็น Ana และใน log มีอีเมลฉบับที่สอง "Your password was changed"
- session เก่าของ Ana ที่อยู่ใน cookie อีกชุด ตอนนี้ได้ `{"user":null}` session อื่นทั้งหมดจบลง
- ใช้ลิงก์เดิมซ้ำ: `400` "This link has expired or was already used" ลิงก์ผูกกับรหัสผ่านที่มันมาแทน พอรหัสผ่านเปลี่ยน ลิงก์ก็หมดผลทันที

ขอซ้ำไปเรื่อยๆ ก็ไม่ทำให้กล่องจดหมายท่วม ส่งอีเมลได้ 3 ครั้งต่ออีเมลและ IP ใน 15 นาที ครั้งต่อจากนั้นได้ `200` เหมือนเดิมแต่ไม่มีอีเมลส่ง ผมขอเพิ่มสามครั้ง ได้อีเมลสองฉบับ

## 11. การจำกัดจำนวนครั้ง

การเข้าสู่ระบบผิดได้ 5 ครั้งต่ออีเมลและ IP ใน 15 นาที (`auth.maxLoginAttempts`, `auth.lockWindow`) ผมใส่รหัสผ่านผิดให้บัญชี Ben ห้าครั้ง แล้วใส่รหัสที่ถูก:

```
HTTP/1.1 429 Too Many Requests
retry-after: 900
{"errors":[{"message":"Too many failed login attempts. Try again later.","code":"TOO_MANY_REQUESTS"}]}
```

รหัสที่ถูกก็ถูกปฏิเสธด้วยจนกว่าจะพ้นช่วงเวลา นั่นแหละที่ทำให้การเดารหัสช้า

การสมัครถูกจำกัดต่อ IP ด้วยตัวเลขเดียวกัน และนับ**ทุก**การสมัคร ไม่ใช่แค่ที่ล้มเหลว บน 1.61.4 การสมัครครั้งที่หกจากเครื่องผมใน 15 นาทีได้ `429` นี้เป๊ะ พร้อมข้อความ "failed login attempts" เดียวกัน ซึ่งชวนงงบนฟอร์มสมัคร ตั้งแต่ 1.61.5 มีข้อความของตัวเอง บน 1.63.0 พอครบโควตาแล้ว การสมัครครั้งต่อไปได้:

```
HTTP/1.1 429 Too Many Requests
retry-after: 900
{"errors":[{"message":"Too many sign-ups from this address. Try again later.","code":"TOO_MANY_REQUESTS"}]}
```

เข้าสู่ระบบจาก IP เดียวกันทันทีหลังจากนั้นยังได้ตามปกติ ถ้าอยู่หลัง proxy server ต้องเห็น IP ของผู้เยี่ยมชม กับ `easy-cms serve` ให้ใส่ `--trust-proxy` เมื่ออยู่หลัง proxy ที่คุณควบคุมเอง ไม่อย่างนั้นผู้เยี่ยมชมทุกคนจะใช้ IP ของ proxy ร่วมกัน และใช้โควตาสมัครห้าครั้งนั้นร่วมกันด้วย

ลิงก์ยืนยันและลิงก์ตั้งรหัสใหม่มีขีดจำกัดของตัวเอง: token ผิดได้ 5 ครั้งต่อ IP ใน 15 นาที

## 12. admin เห็นอะไร

สมาชิกอยู่ใน **ตั้งค่า → ผู้ใช้และสิทธิ์ → ผู้ใช้** ปนกับทีมงาน รายการแสดงอีเมลและวันที่ ไม่แสดงบทบาท ผมจึงเพิ่มแท็บสองแท็บให้ collection ใน config การประกาศ `users` เป็นการเพิ่มเข้าไปใน collection ที่มีมาให้ ไม่ใช่การแทนที่:

```ts
{
  slug: 'users',
  admin: {
    views: [
      { id: 'members', label: { en: 'Members', th: 'สมาชิก' }, where: { role: { equals: 'member' } }, columns: ['name', 'emailVerified'] },
      { id: 'team', label: { en: 'Team', th: 'ทีมงาน' }, where: { role: { not_equals: 'member' } }, columns: ['name', 'role'] },
    ],
  },
},
```

![ตั้งค่า → ผู้ใช้ → แท็บ สมาชิก: สมาชิกสองคน ana@example.test (Ana P., ยืนยันอีเมลแล้ว ใช่) และ ben@example.test (Ben, ยืนยันอีเมลแล้ว ไม่) เหนือรายการมีแท็บ ทั้งหมด สมาชิก และ ทีมงาน](/images/blog/site-members/members.th.png)

เปิดของ Ben จะเห็นช่อง **ยืนยันอีเมลแล้ว** ในแผงด้านข้าง ยังไม่ได้ติ๊ก ช่องนี้มีเฉพาะเมื่อตั้ง `signUp`:

![หน้าแก้ไขของ ben@example.test: อีเมล ชื่อ บทบาท "member" ติ๊ก ใช้งาน ช่องรหัสผ่านใหม่ และปุ่ม "ส่งลิงก์ตั้งรหัสผ่านทางอีเมล" ด้านขวาใต้ รายละเอียด ช่อง "ยืนยันอีเมลแล้ว" ยังไม่ได้ติ๊ก](/images/blog/site-members/member-edit.th.png)

admin ติ๊กให้ได้ ถ้าอีเมลของใครไม่มาถึงสักที ผมทำแบบนั้นให้สมาชิกคนที่สาม Cai ผ่าน API (`PATCH /users/4 {"emailVerified":true}`) เธอเข้าสู่ระบบได้ทันที และลิงก์ที่ยังไม่ได้ใช้ก็หมดผล การเอาติ๊ก **ใช้งาน** ออกทำให้ session ของ Cai จบทันที (`/auth/me` ตอบ `{"user":null}`) และการเข้าสู่ระบบครั้งต่อไปได้ "Invalid email or password"

**ตั้งค่า → อีเมล** แสดงทุกอีเมลที่ส่ง รวมถึงฉบับเหล่านี้ ในชนิด "ยืนยันอีเมล" และ "รีเซ็ตรหัสผ่าน" โดยไม่เก็บเนื้อความ

## 13. ไม่ตั้ง `pages`

guide บอกว่าถ้าไม่ตั้ง `pages` "links open the admin's pages" บน 1.61.4 นี่คือจุดที่ยังไม่เรียบร้อยที่ควรรู้ก่อนขึ้นจริง

### บน 1.61.4: ทางตัน

ผมเอา `pages` ออกแล้วสมัครให้ Cai อีเมลของเธอลิงก์ไปที่:

```
http://127.0.0.1:4121/admin/verify-email?token=eyJ1IjoiNCIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3MzMzNjkyNTY0fQ.0PhK…
```

admin ไม่มีหน้า `verify-email` ลิงก์พาเธอไปที่ `/admin/login?redirect=/verify-email?token=…` และพอเข้าสู่ระบบที่นั่นด้วยรหัสผ่านที่ถูก ได้แบบนี้:

![บน 1.61.4: หน้าเข้าสู่ระบบของ admin ภาษาไทย กรอก cai@example.test ไว้ และมีข้อความ "อีเมลหรือรหัสผ่านไม่ถูกต้อง"](/images/blog/site-members/verify-default-1.61.4.th.png)

API ตอบว่า "Confirm your email first" แต่ admin แสดงข้อความทั่วไปสำหรับ `401` ทุกแบบ ดังนั้นถ้าไม่ตั้ง `pages.verifyEmail` สมาชิกใหม่จะไม่มีทางยืนยันอีเมล และไม่มีคำใบ้ว่าทำไมเข้าไม่ได้ Easy CMS เตือนเรื่อง `pages` ที่ขาดไปเฉพาะเมื่อปิด admin (`admin.enabled: false`)

ส่วนลิงก์ตั้งรหัสใหม่เมื่อไม่ตั้ง `pages.resetPassword` จะเปิดหน้าของ admin ที่มีอยู่จริงและใช้งานได้ รหัสผ่านเปลี่ยนและสมาชิกเข้าสู่ระบบแล้ว แต่หน้านั้นพาไปที่ `/` ของ admin ซึ่งก็คือหน้าเข้าสู่ระบบ โดยไม่มีข้อความอะไรเลย

สรุปคือ บน 1.61.4 ถ้าใช้ `signUp` ให้ตั้ง `pages` ทั้งสองค่าเสมอ

### บน 1.63.0: admin มีหน้าของตัวเอง

1.61.5 เพิ่มหน้า `verify-email` ให้ admin ผมสร้างเว็บใหม่บน 1.63.0 ไม่ตั้ง `pages` แล้วสมัครให้ Cai:

```
$ npm create easy-cms@latest my-site -- --db sqlite --yes
$ npm ls @easy-cms/core --depth=0
`-- @easy-cms/core@1.63.0
```

อีเมลของเธอลิงก์ไปที่อยู่แบบเดิม:

```
http://127.0.0.1:4131/admin/verify-email?token=eyJ1IjoiNCIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3NTAwMDAwMjIyfQ.COzT…
```

ก่อนเธอยืนยัน ผมลองใส่รหัสผ่านของเธอที่หน้าเข้าสู่ระบบของ admin ตอนนี้หน้านั้นบอกตรงกับที่ API บอก:

![บน 1.63.0: หน้าเข้าสู่ระบบของ admin ภาษาไทย กรอก cai@example.test ไว้ และมีข้อความ "ยืนยันอีเมลก่อน: กดลิงก์ในอีเมลที่เราส่งไปให้"](/images/blog/site-members/admin-unconfirmed.th.png)

ลิงก์เปิดหน้าของมันเอง โดยไม่ต้องเข้าสู่ระบบก่อน:

![หน้า "ยืนยันอีเมล" ของ admin ภาษาไทย: "ยืนยันอีเมลของบัญชีเพื่อสมัครให้เสร็จ" และปุ่ม "ยืนยันอีเมล"](/images/blog/site-members/verify-default.th.png)

แค่เปิดหน้ายังไม่ยืนยันอะไร หน้านี้รอให้กดปุ่มก่อน เพราะตัวสแกนอีเมลบางตัวเปิดทุกลิงก์ในอีเมล ลิงก์ที่ใช้ได้ครั้งเดียวจะถูกใช้ไปก่อนสมาชิกจะเห็น พอกด **ยืนยันอีเมล** หน้าขึ้นว่า "ยืนยันอีเมลแล้ว" และ "ยืนยันอีเมลแล้ว และเข้าสู่ระบบบนหน้าเว็บให้แล้ว" `/api/cms/auth/me` ในเบราว์เซอร์นั้นตอบว่าเป็น Cai พร้อม `member: true` ส่วน `/admin` ยังพาเธอไปหน้าเข้าสู่ระบบเหมือนเดิม ใช้ลิงก์เดิมซ้ำ หน้าบอกว่า "ลิงก์นี้หมดอายุหรือถูกใช้ไปแล้ว" และให้เข้าสู่ระบบหรือสมัครใหม่

ลิงก์ตั้งรหัสใหม่ยังเปิด `/admin/reset-password` เหมือนเดิม แต่พอตั้งรหัสผ่านใหม่แล้ว หน้านั้นขึ้นว่า "เปลี่ยนรหัสผ่านแล้ว" และ "ตั้งรหัสผ่านใหม่แล้ว และเข้าสู่ระบบบนหน้าเว็บให้แล้ว" แทนการพาไปหน้าเข้าสู่ระบบ

ทั้งสองหน้าไม่มีลิงก์กลับไปที่เว็บของผม ตามโค้ด ปุ่ม "ไปที่หน้าเว็บ" จะขึ้นเฉพาะเมื่อตั้ง `admin.siteURL` ซึ่งผมไม่ได้ตั้ง ลิงก์แบบค่าเริ่มต้นจึงใช้งานได้แล้ว แต่เป็นหน้าของ admin ไม่ใช่หน้าของคุณ ผมยังแนะนำให้ตั้ง `pages` ทั้งสองค่า

![แถวบน: สมัคร (GET /auth/signup เพื่อรับ token รออย่างน้อย 2 วินาที แล้ว POST ได้ 202 คำตอบเดิมไม่ว่าอีเมลไหน) อีเมล (/account/verify?token=… ใช้ได้ 7 วัน ครั้งเดียว เข้าระบบก่อนยืนยันได้ 401) ยืนยันแล้ว (POST /auth/verify-email เข้าระบบแล้วในฐานะสมาชิก member: true) ลืมรหัสผ่าน (/account/reset?token=… 1 ชั่วโมง ครั้งเดียว session อื่นทั้งหมดจบ) แถวล่าง: ผู้เยี่ยมชมได้ 401 กับ lessons และเห็นแค่ post ที่เผยแพร่ สมาชิกได้ 200 กับ lessons (isSignedIn) สร้างได้ 403 เห็นแค่บัญชีตัวเองใน users ไม่เคยได้ draft และได้ 403 กับ admin และ /admin/* ส่วน admin อ่านและเขียน lessons ได้ เห็นสมาชิกทุกคน ติ๊ก ยืนยันอีเมลแล้ว หรือ ใช้งาน ได้ เข้าระบบผิด 5 ครั้งต่ออีเมลและ IP ใน 15 นาที แล้วได้ 429 อีก 15 นาที สมัคร 5 ครั้งต่อ IP ใน 15 นาที อีเมลตั้งรหัสใหม่ 3 ฉบับต่ออีเมลและ IP](/images/blog/site-members/diagram-1.th.png)

## 14. ไม่ยืนยันอีเมล

ถ้าตั้ง `signUp: { role: 'member', verifyEmail: false }` การสมัครจะพาเข้าสู่ระบบทันที ได้ `200` พร้อม user และ session เหมือนทุก request ที่เริ่ม session บน 1.61.4 guide บอกว่า `201` ทั้งที่คำตอบจริงก็เป็น `200` อยู่แล้ว ตั้งแต่ 1.61.5 guide ก็บอก `200` เหมือนกัน ส่วนโค้ดไม่ได้เปลี่ยน บน 1.63.0:

```
200 {"user":{"id":6,"email":"dan@example.test","name":"Dan","role":"member","active":true,"emailVerified":true,…,"member":true},"exp":"2026-12-17T09:34:43.672Z","csrfToken":"…"}
```

ถึงอย่างนั้น ให้เช็กว่าเป็น `2xx` อย่าเช็กเลขเดียว ผมแนะนำให้เปิดการยืนยันอีเมลไว้ ไม่อย่างนั้นใครก็สร้างบัญชีในชื่อคนอื่นได้

## สิ่งที่บทความนี้ไม่ได้พูดถึง

- **เอกสารของสมาชิกเอง** เช่น wishlist หรือสูตรที่บันทึกไว้ ที่เจ้าของเห็นคนเดียว ใช้กฎ `read` ที่คืน `{ owner: { equals: user.id } }` ดูรูปแบบใน [guide เรื่อง access control](https://easycms.dev/guide/access-control)
- **เข้าสู่ระบบด้วย Google หรือผู้ให้บริการอื่น** (ไม่ได้รัน) สมาชิกถูกจับคู่ด้วยอีเมล สมาชิกที่ยังไม่ยืนยันการสมัครแล้วเข้าสู่ระบบด้วยผู้ให้บริการ จะถูกนับว่ายืนยันแล้ว และรหัสผ่านจากการสมัครจะถูกลบ ดู [guide เรื่อง single sign-on](https://easycms.dev/guide/sso)
- **Turnstile** (ไม่ได้รัน) ตั้งค่าเดียวคือ `signUp.turnstile` แล้ว request ขอ token จะคืน site key มาด้วย
- **ผู้ให้บริการอีเมลจริง** ทุกอย่างในบทความนี้ไปลง log ของ server [guide เรื่อง email](https://easycms.dev/guide/email) มีทั้ง SMTP และผู้ให้บริการ
- **หลายเว็บ** กับ plugin multi-tenant สมาชิกไม่ได้อยู่ใน tenant ไหน บัญชีเดียวใช้ได้กับเว็บของทุก tenant
- **`admin.siteURL` กับหน้าสมาชิกของ admin** (ไม่ได้รัน) ถ้าตั้งไว้ หน้ายืนยันอีเมลและหน้าตั้งรหัสใหม่ของ admin จะมีปุ่ม "ไปที่หน้าเว็บ"

## สรุปทั้งหมด

1. เพิ่มบทบาทสมาชิกใน `auth.roles` และใส่ไว้ใน `auth.members.roles`
2. ตั้ง `signUp: { role }` และ `email` ใน config เปิด `verifyEmail` ไว้
3. ตั้ง `pages.verifyEmail` และ `pages.resetPassword` **ทั้งคู่** เป็นหน้าบนเว็บของคุณ ถ้าไม่ตั้ง บน 1.61.4 ลิงก์ยืนยันจะพาไปทางตัน ตั้งแต่ 1.61.5 ลิงก์เปิดหน้า **ยืนยันอีเมล** ของ admin เอง ซึ่งใช้งานได้ แต่ไม่ใช่เว็บของคุณ
4. ให้สิทธิ์สมาชิกอย่างตั้งใจ: `read: isSignedIn` กับสิ่งที่เขาอ่านได้ ที่เหลือเป็นของทีมงาน
5. หน้าเว็บของคุณ: ขอ token ตอนแสดงฟอร์มสมัคร ส่งกลับพร้อม `website` ว่าง ส่ง `?token=` ต่อไปที่ `verify-email` หรือ `reset-password` และส่ง `x-csrf-token` กับการเขียน รวมถึงการออกจากระบบ
6. คาดไว้เลยว่าผู้เยี่ยมชมได้ `401` สมาชิกได้ `403` ในที่ที่ไม่มีสิทธิ์ และได้ `429` พร้อม `retry-after` หลังผิดห้าครั้ง ตั้งแต่ 1.61.5 การสมัครที่เกินโควตาได้ `429` พร้อมข้อความของตัวเอง
7. ถ้าอยู่หลัง proxy ให้แน่ใจว่า server เห็น IP ของผู้เยี่ยมชม
8. ใน admin เพิ่มแท็บ สมาชิก ให้ `users` พร้อมคอลัมน์ **ยืนยันอีเมลแล้ว** และใช้ **ใช้งาน** เพื่อปิดบัญชี
9. บน 1.61.4 สมาชิกที่เข้าสู่ระบบในหน้าของ admin จะยังเข้าสู่ระบบบนเว็บค้างไว้ ตั้งแต่ 1.61.5 admin พาออกจากระบบให้ ถ้าอัปเกรดได้ก็ควรอัปเกรด
