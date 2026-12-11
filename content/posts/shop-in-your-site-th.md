---
title: "ร้านค้าในเว็บของคุณเอง: สินค้าย่อย สองสกุลเงิน ตะกร้าของแขก และหนึ่งคำสั่งซื้อต่อหนึ่งการชำระเงิน"
slug: shop-in-your-site-th
language: th
category: Guide
publishedAt: 2027-01-12
coverText: "฿ · $ · exactly once"
excerpt: "ลองใช้ plugin ร้านค้าของ Easy CMS จริง ๆ เสื้อสองไซซ์ที่มีราคาทั้งบาทและดอลลาร์ ตะกร้าที่แขกเก็บไว้ได้โดยไม่ต้องมีบัญชี checkout แบบโอนเงิน แอดมินกดว่าได้รับเงินแล้ว และการยืนยันการชำระเงินเดียวกันห้าครั้งพร้อมกันที่ได้คำสั่งซื้อเดียว"
---
Easy CMS มี plugin ร้านค้า ติดตั้งลงในเว็บที่คุณมีอยู่แล้ว แล้ว CMS จะกลายเป็นหลังร้าน ทั้งสินค้า ตะกร้า การชำระเงิน คำสั่งซื้อ และลูกค้า พร้อม endpoint ให้หน้าเว็บเรียกใช้ บทความนี้สร้างร้านเล็ก ๆ ด้วย plugin นี้และรันจริง: เสื้อสองไซซ์ราคาเป็นบาทและดอลลาร์ ตะกร้าที่แขกเก็บไว้ได้โดยไม่ต้องสมัครสมาชิก checkout แบบโอนเงิน และแอดมินกดยืนยันว่าได้รับเงินแล้ว

ช่วงกลางของบทความว่าด้วยคำกล่าวหนึ่งในคู่มือ: คำสั่งซื้อจะถูกสร้าง **ครั้งเดียวเท่านั้น** ไม่ว่าการชำระเงินจะถูกยืนยันกี่ครั้ง ผมทดสอบแล้ว และมันเป็นจริง แต่บน 1.61.3 ผมก็เจอกรณีหนึ่งที่มันไม่ครอบคลุม คือส่ง checkout เดิมซ้ำแล้วได้สองคำสั่งซื้อ 1.61.4 แก้แล้ว บทความแสดงทั้งสองรอบพร้อมผลลัพธ์

เรื่องแรกที่ต้องรู้: คู่มือระบุว่า `@easy-cms/plugin-ecommerce` ยังเป็น **experimental** (ทดลอง) เลขเวอร์ชันเดียวกับ Easy CMS ส่วนอื่น แต่ option, endpoint และรูปแบบข้อมูลอาจเปลี่ยนได้ใน minor release แม้หลัง 1.0 แล้วก็ตาม และไม่อยู่ใต้คำสัญญาเรื่องความเสถียร อ่าน changelog ก่อนอัปเกรดทุกครั้ง และอย่าเอาธุรกิจจริงไปผูกไว้โดยไม่มีเทสต์ของคุณเอง

ทุกขั้นตอนรันบน Easy CMS 1.61.3 กับ SQLite บนเครื่องผม ไม่ได้ใช้บัญชีรับชำระเงินใด ๆ ส่วน Stripe และพร้อมเพย์อธิบายจากคู่มือและโค้ดไว้ท้ายบทความ โดยกำกับว่า "(ไม่ได้รัน)" พอ 1.61.4 ออก ผมอัปเกรดเว็บเดิมแล้วรันข้อ 8 ซ้ำ ส่วนอื่นของบทความทำงานเหมือนเดิมบน 1.61.4

## 1. เว็บกับ plugin

```bash
npm create easy-cms@latest my-shop -- --db sqlite --yes
cd my-shop
npm install @easy-cms/plugin-ecommerce
```

plugin เพิ่ม collection แปดตัว ฐานข้อมูลจึงต้องมี migration:

```
$ npx easy-cms migrate:create shop
Created …/easy-cms/migrations/20261208051640_shop.sql (107 statements).
$ npx easy-cms migrate
Applied 20261208051640_shop
```

## 2. config

```ts
import { consoleEmail, defineConfig } from '@easy-cms/core'
import { definePaymentAdapter, ecommercePlugin, manualAdapter } from '@easy-cms/plugin-ecommerce'

// A stand-in card provider for trying the shop locally: it says every payment went through.
// Never in production.
const testCard = definePaymentAdapter({
  name: 'test-card',
  label: 'Test card (always paid)',
  initiate: ({ transaction }) => ({ reference: `test_${transaction.id}` }),
  confirm: async ({ transaction }) => {
    console.log(`test-card: asked about payment ${transaction.id}`)
    // A real provider answers over the network: about as slow as this.
    await new Promise((r) => setTimeout(r, 300))
    return 'succeeded'
  },
})

export default defineConfig({
  // … secret, db, admin ตามที่สร้างมา
  email: consoleEmail(), // อีเมลคำสั่งซื้อไปอยู่ใน log ของ server
  plugins: [
    ecommercePlugin({
      currencies: { supported: ['THB', 'USD'] },
      payments: {
        methods: [
          manualAdapter({
            instructions: {
              en: 'Transfer to Kasikorn Bank 123-4-56789-0, then reply with the slip.',
              th: 'โอนเข้าบัญชีกสิกรไทย 123-4-56789-0 แล้วตอบกลับพร้อมสลิป',
            },
          }),
          ...(process.env.NODE_ENV === 'production' ? [] : [testCard]),
        ],
      },
      totals: ({ currency }) => [
        { label: 'Shipping', amount: currency.code === 'THB' ? 5_000 : 300 },
      ],
      emails: { notify: 'shop@example.test' },
    }),
  ],
})
```

แต่ละส่วนทำอะไร:

- **`currencies`**: แต่ละสกุลเงินเพิ่ม field ราคาหนึ่งตัว คือ `priceInTHB` และ `priceInUSD` ไม่มีอัตราแลกเปลี่ยน คุณตั้งราคาแต่ละสกุลเอง เป็นหน่วยที่เล็กที่สุดของสกุลนั้น: `89000` คือ ฿890.00 และ `2500` คือ $25.00
- **`manualAdapter`** คือการโอนเงิน คำสั่งซื้อถูกสร้างตอน checkout ในสถานะรอชำระเงิน แล้วพนักงานกดยืนยันเมื่อเงินเข้า เลขบัญชีเป็นตัวอย่างจากคู่มือ
- **`testCard`** ผมเขียนเอง เป็นตัวแทนผู้ให้บริการบัตร เพื่อทดสอบว่าการชำระเงินที่ยืนยันแล้วกลายเป็นคำสั่งซื้อได้อย่างไร โดยไม่ต้องมีบัญชีรับชำระเงินจริง `confirm` ของมันตอบว่าเงินเข้าแล้วเสมอ adapter จริงต้องถามผู้ให้บริการ และมันจะถูกตัดออกเมื่อ `NODE_ENV` เป็น `production`
- **`totals`** บวกค่าส่ง ฿50 หรือ $3 รันทั้งตอนแสดงตะกร้าและอีกครั้งตอน checkout
- **`consoleEmail()`** พิมพ์อีเมลลงใน log ของ server อ่านอีเมลคำสั่งซื้อได้โดยไม่ต้องส่งจริง

จากนั้น `npm run dev` และสร้างแอดมินด้วย `npx easy-cms admin:create`

## 3. แคตตาล็อกที่มีสินค้าย่อยและสองราคา

ในแอดมินจะมีเมนู **ร้านค้า** แบ่งเป็น แคตตาล็อก การขาย และลูกค้า ผมสร้างแคตตาล็อกด้วยสคริปต์สั้น ๆ ที่ล็อกอินเป็นแอดมินแล้ว POST เข้า REST API (ทำในแอดมินก็ได้ผลเหมือนกัน) ได้แก่:

- ประเภทตัวเลือก **Size** มีสองตัวเลือก **M** และ **L**
- **Linen shirt**: ฿890 / $25 มีตัวเลือก Size; สินค้าย่อย M สต็อก 5; สินค้าย่อย L ราคาของตัวเอง ฿950 / $27 สต็อก 2
- **Canvas tote**: ฿350 / $10 สต็อก 10
- **Thai tea, 250 g**: ฿180 ไม่มีราคาดอลลาร์

ราคาตั้งต้นของแต่ละสกุลอยู่ที่สินค้า ในแท็บ **ราคาและสต็อก**:

![สินค้า Linen shirt ในแอดมิน แท็บราคาและสต็อก ราคา (THB) ฿890.00 ราคา (USD) $25.00 SKU LS ช่องสต็อก (ว่าง: ไม่นับ) ว่างอยู่ สถานะเผยแพร่แล้ว เมนูร้านค้าด้านซ้ายมี สินค้า ประเภทตัวเลือก ตัวเลือก สินค้าย่อย ใต้แคตตาล็อก; ตะกร้า คำสั่งซื้อ การชำระเงิน ใต้การขาย; ที่อยู่ ใต้ลูกค้า](/images/blog/shop-in-your-site/shirt-prices.th.png)

สินค้าย่อยตั้งราคาของตัวเองได้ในแต่ละสกุล หรือเว้นว่างไว้เพื่อใช้ราคาของสินค้า ชื่อของมันสร้างจากตัวเลือก:

![สินค้าย่อย L ของ Linen shirt ตัวเลือก L ชื่อ L (ตั้งจากตัวเลือก) ราคา THB (ว่าง: ตามสินค้า) ฿950.00 ราคา USD (ว่าง: ตามสินค้า) $27.00 SKU LS-L สต็อก (ว่าง: ไม่นับ) 1](/images/blog/shop-in-your-site/variant.th.png)

(ภาพแสดงสต็อก 1 เพราะถ่ายหลังคำสั่งซื้อแรก)

ขายได้เฉพาะสินค้าที่เผยแพร่แล้ว และใครก็อ่านสินค้าได้ที่ `GET /api/cms/products` หน้าสินค้าจึงอ่านเหมือน content ทั่วไป

## 4. ตะกร้าของแขก

แขกคนหนึ่งใส่เสื้อไซซ์ L และขอราคาเป็นดอลลาร์ ไม่มีบัญชี ไม่มี cookie:

```
$ curl -s localhost:4101/api/cms/shop/cart/add -H 'content-type: application/json' \
    -d '{"product":1,"variant":2,"currency":"USD"}'
{"secret":"o8IysZrU…","cart":{"id":1,"currency":"USD","count":1,"subtotal":2700,
 "adjustments":[{"label":"Shipping","amount":300}],"total":3000}}
```

คำตอบมีตะกร้าและ `secret` หน้าเว็บเก็บทั้งคู่ไว้ (client เก็บใน `localStorage`) และทุกครั้งที่เรียกต่อจะส่ง `{ "cart": { "id": 1, "secret": "…" } }` ไปด้วย ราคาที่ใช้คือราคาดอลลาร์ของสินค้าย่อยเอง $27 และบวกค่าส่งแล้ว

การตรวจสอบเกิดขึ้นตอนใส่ของลงตะกร้า:

```
# ชาไม่มีราคาดอลลาร์
{"errors":[{"message":"has no price in USD","field":"product","code":"VALIDATION_ERROR"}]} 400
# เพิ่ม L อีกสองตัว ทั้งที่สต็อกมี 2 และในตะกร้ามีแล้ว 1
{"errors":[{"message":"only 2 left","field":"quantity","code":"VALIDATION_ERROR"}]} 400
# เสื้อแบบไม่เลือกไซซ์
{"errors":[{"message":"choose one of the product’s options","field":"variant","code":"VALIDATION_ERROR"}]} 400
```

เมื่อใส่กระเป๋าเพิ่ม:

```json
{
  "currency": "USD",
  "lines": [
    { "product": "Linen shirt", "variant": "L", "quantity": 1, "unitPrice": 2700, "stock": 2 },
    { "product": "Canvas tote", "variant": null, "quantity": 1, "unitPrice": 1000, "stock": 10 }
  ],
  "subtotal": 3700,
  "adjustments": [{ "label": "Shipping", "amount": 300 }],
  "total": 4000
}
```

ตะกร้าไม่ได้เก็บราคา ทุกครั้งที่แสดงตะกร้า ราคาจะอ่านจากสินค้า ถ้าเปลี่ยนราคา ตะกร้าก็เห็นทันที

ถ้า secret ผิด ก็เหมือนไม่มีตะกร้า:

```
$ curl … /shop/cart -d '{"cart":{"id":1,"secret":"guess"}}'
{"cart":null} 200
```

ในฐานข้อมูลเก็บแค่ hash ของ secret:

```
$ sqlite3 cms.db "select id, customer, currency, secret from ecms_carts"
1||USD|22176ee0ab4e02e8…
$ printf '%s' "$SECRET" | shasum -a 256
22176ee0ab4e02e8…
```

คนที่อ่านฐานข้อมูลได้ก็เอาค่านี้ไปสวมตะกร้าของแขกไม่ได้

## 5. checkout แบบโอนเงิน

```
$ curl -s localhost:4101/api/cms/shop/checkout -H 'content-type: application/json' -d '{
    "cart": {"id":1,"secret":"…"},
    "method": "bank-transfer",
    "email": "somchai@example.test",
    "locale": "en",
    "shippingAddress": {"name":"Somchai","line1":"99 Sukhumvit Rd","province":"Bangkok",
                        "postalCode":"10110","country":"TH"}
  }'
{"transaction":1,"payment":{"instructions":"Transfer to Kasikorn Bank 123-4-56789-0, then reply
with the slip."},"order":{"id":1,"orderNumber":"1001","status":"pending"}}
```

คำสั่งซื้อ 1001 เกิดขึ้นแล้ว รอเงินเข้า หน้าเว็บแสดง `payment.instructions` ใน log ของ server มีอีเมลสองฉบับ ฉบับหนึ่งถึงลูกค้า อีกฉบับถึง `shop@example.test`:

```
Email to somchai@example.test
Subject: Your order 1001

Thank you for your order 1001.
We will confirm it once your payment arrives.

Linen shirt (L) × 1: $27.00
Canvas tote × 1: $10.00
Shipping: $3.00
Total: $40.00

Transfer to Kasikorn Bank 123-4-56789-0, then reply with the slip.
```

(อีเมลเป็นภาษาอังกฤษเพราะผมส่ง checkout ด้วย `locale` เป็น `en` ถ้าส่ง `th` อีเมลจะเป็นภาษาไทยทั้งฉบับ รวมถึงข้อความโอนเงิน)

ในฐานข้อมูล:

```
order_number|status |currency|subtotal|total |payment_method|expires_at
1001        |pending|USD     |3700.0  |4000.0|bank-transfer |2026-12-11T05:23:36.896Z

title          |sku   |unit_price|quantity
Linen shirt (L)|LS-L  |2700.0    |1.0
Canvas tote    |TOTE  |1000.0    |1.0
```

สามเรื่องที่ควรสังเกต:

- **ตัดสต็อกทันที** ไม่ได้รอเงินเข้า: L จาก 2 เหลือ 1 กระเป๋าจาก 10 เหลือ 9
- **คำสั่งซื้อหมดอายุใน 3 วัน** ถ้ายังไม่จ่าย job ตามรอบจะยกเลิกและคืนสต็อก `manualAdapter({ expiresIn })` เปลี่ยนเวลาได้ (หน่วยวินาที) หรือ `false` ให้รอพนักงาน (เช่น เก็บเงินปลายทาง)
- **รายการถูกคัดลอก** ทั้งชื่อ SKU และราคา ถ้าแก้หรือลบสินค้าทีหลัง คำสั่งซื้อก็ไม่เปลี่ยน

ตะกร้าถูกปิดว่าซื้อแล้ว ส่ง checkout เดิมซ้ำจึงหาตะกร้าไม่เจอ:

```
{"errors":[{"message":"No document with id \"1\" in \"carts\"","code":"NOT_FOUND"}]} 404
```

## 6. ยืนยันว่าได้รับเงิน

เมื่อเงินโอนเข้า พนักงานเปิดคำสั่งซื้อที่ **ร้านค้า → คำสั่งซื้อ**:

![คำสั่งซื้อ 1001 ในแอดมิน อีเมล somchai@example.test สกุลเงิน USD รายการแรก Linen shirt สินค้าย่อย L รายการตอนซื้อ "Linen shirt (L)" SKU LS-L ราคา 27.00 แผงสถานะด้านขวาแสดง รอชำระเงิน US$40.00 พร้อมปุ่ม ได้รับเงินแล้ว และ ยกเลิกคำสั่งซื้อ](/images/blog/shop-in-your-site/order-pending.th.png)

ปุ่ม **ได้รับเงินแล้ว** ถามว่า "ยืนยันว่าได้รับเงินสำหรับคำสั่งซื้อนี้แล้ว? ลูกค้าจะได้รับอีเมล" กดตกลงแล้ว:

![คำสั่งซื้อเดิมหลังกดได้รับเงินแล้ว แผงสถานะแสดง ชำระแล้ว US$40.00 ปุ่มเปลี่ยนเป็น จัดส่งแล้ว และ คืนเงิน ช่องสถานะในรายละเอียดเป็นชำระแล้วและแก้ไขเองไม่ได้](/images/blog/shop-in-your-site/order-paid.th.png)

ลูกค้าได้อีเมล `Subject: Payment received: 1001` ปุ่มนี้คือการเรียก `POST /api/cms/shop/orders/:id/paid` ซึ่งเฉพาะพนักงานเรียกได้ การเปลี่ยนสถานะแต่ละแบบทำได้จากสถานะที่ถูกต้องเท่านั้น กดซ้ำ (เช่นจากอีกแท็บ) จะถูกปฏิเสธ:

```
$ curl -X POST … /api/cms/shop/orders/1/paid
{"errors":[{"message":"can’t be changed to paid from paid","field":"status",
 "code":"VALIDATION_ERROR"}]} 400
```

## 7. ครั้งเดียวเท่านั้น: การชำระเงินเดียว ยืนยันห้าครั้ง

ถ้าจ่ายด้วยบัตร คำสั่งซื้อจะยังไม่เกิดตอน checkout ลูกค้าจ่ายบนหน้าเว็บ แล้วจะมีสามทางที่บอกว่า "การชำระเงินนี้ผ่านแล้ว":

- หน้าเว็บ เรียก `confirm`
- webhook ของผู้ให้บริการ
- job ตามรอบ ที่ถามผู้ให้บริการเรื่องการชำระเงินที่ค้างอยู่เกินไม่กี่นาที

ทั้งหมดอาจมาพร้อมกัน และการ retry ก็ทำให้แต่ละทางซ้ำได้อีก คู่มือบอกว่าคำสั่งซื้อจะยังเกิดครั้งเดียว ผมทดสอบด้วยบัตรตัวแทน: checkout หนึ่งครั้ง แล้วยืนยันการชำระเงินเดียวกันห้าครั้งพร้อมกัน

```js
// once.mjs
const added = await post('/shop/cart/add', { product: 2, quantity: 2 })
const cart = { id: added.body.cart.id, secret: added.body.secret }
const started = await post('/shop/checkout', { cart, method: 'test-card', email: 'malee@example.test',
  shippingAddress: { name: 'Malee', line1: '7 Charoen Krung Rd', province: 'Bangkok', country: 'TH' } })
console.log('checkout', started.status, JSON.stringify(started.body))
const confirms = await Promise.all(
  Array.from({ length: 5 }, () => post('/shop/confirm', { transaction: started.body.transaction, cart })),
)
for (const c of confirms) console.log('confirm ', c.status, JSON.stringify(c.body))
```

```
$ node once.mjs
checkout 200 {"transaction":4,"payment":{},"order":null}
confirm  200 {"status":"succeeded","order":{"id":4,"orderNumber":"1004","status":"paid"}}
confirm  200 {"status":"succeeded","order":{"id":4,"orderNumber":"1004","status":"paid"}}
confirm  200 {"status":"succeeded","order":{"id":4,"orderNumber":"1004","status":"paid"}}
confirm  200 {"status":"succeeded","order":{"id":4,"orderNumber":"1004","status":"paid"}}
confirm  200 {"status":"succeeded","order":{"id":4,"orderNumber":"1004","status":"paid"}}
```

และใน log ของ server:

```
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
```

ผู้ให้บริการถูกถามห้าครั้ง ตอบว่า "จ่ายแล้ว" ห้าครั้ง แต่มีคำสั่งซื้อเดียวคือ 1004 และสต็อกกระเป๋าลดจาก 9 เหลือ 7 คือตัดครั้งเดียวสำหรับสองใบ

การหน่วง 300 ms ในตัวแทนสำคัญกับการทดสอบนี้ รอบแรกผมไม่ได้ใส่ไว้ log แสดงว่าผู้ให้บริการถูกถามแค่ครั้งเดียว เพราะแต่ละ request จบก่อนตัวถัดไปเริ่ม อีกสี่ตัวจึงเจอคำสั่งซื้อที่สร้างไว้แล้ว ซึ่งพิสูจน์อะไรเรื่อง race ไม่ได้เลย พอใส่การหน่วงที่ช้าประมาณผู้ให้บริการจริง ทั้งห้า request ก็ซ้อนกันจริง

กลไกอยู่ใน `finalize` ในไฟล์ `shop.ts` ของ plugin: ผู้เรียกทุกตัวที่ได้ยินว่า "จ่ายแล้ว" จะพยายามอ้างสิทธิ์แถวการชำระเงินด้วย update แบบมีเงื่อนไขครั้งเดียว:

```
update payment set status = 'processing'
 where id = 4 and status in ('pending', 'failed') and order is empty
```

update นี้ตรงได้แค่ครั้งเดียว ผู้เรียกที่ได้สิทธิ์เป็นคนสร้างคำสั่งซื้อ ที่เหลือไม่เจอแถวให้อ้างสิทธิ์ จึงคอยเช็กทุก 100 ms จนเจอคำสั่งซื้อแล้วคืนตัวเดียวกัน ถ้าการสร้างคำสั่งซื้อล้ม การชำระเงินจะกลับเป็น `pending` รอรอบถัดไป ถ้า process ตายกลางทาง job จะคืนการชำระเงินที่ค้าง `processing` นานเกิน 10 นาทีให้เป็น `pending`

ในจุดเดียวกันยังมีอีกสองชั้น การตัดสต็อกเป็น increment ครั้งเดียวที่ไม่ยอมให้ต่ำกว่า 0 ผู้ซื้อสองคนจึงแย่งชิ้นสุดท้ายพร้อมกันไม่ได้ และ `confirm` ตอบเฉพาะคนที่เริ่มการชำระเงินนั้น คือลูกค้าที่ล็อกอิน หรือแขกที่ถือ secret ของตะกร้า ถ้าไม่มี secret:

```
$ curl … /shop/confirm -d '{"transaction":1}'
{"errors":[{"message":"No document with id \"1\" in \"transactions\"","code":"NOT_FOUND"}]} 404
```

![จากตะกร้าถึงคำสั่งซื้อ ตะกร้าใน ecms_carts: รายการสินค้า สินค้าย่อย จำนวน หนึ่งสกุลเงินต่อตะกร้า ราคาอ่านสด browser เก็บ id กับ secret ฐานข้อมูลเก็บ sha256(secret) ลงชื่อเข้าใช้แล้วตะกร้าแขกรวมเข้าบัญชี การชำระเงินใน ecms_transactions: POST /shop/checkout ตรวจราคา สต็อก ยังขายอยู่ไหม แล้วรัน totals แถวมีสถานะ pending และ snapshot ของรายการ ยอด ที่อยู่ โอนเงินสร้างคำสั่งซื้อทันที บัตรยืนยันจากหน้าเว็บ webhook หรือ job ครั้งเดียวเท่านั้น: update payment set status = processing where status in (pending, failed) and order is empty ผู้เรียกคนเดียวชนะ คนอื่นได้คำสั่งซื้อเดียวกัน คำสั่งซื้อใน ecms_orders: รายการตามที่ซื้อ เลขจากตัวนับ ตัดสต็อกไม่ต่ำกว่า 0 อ้างสิทธิ์ตะกร้าก่อน (ปิดว่าซื้อแล้วเฉพาะเมื่อยังไม่ถูกปิด) หนึ่งต่อตะกร้าตั้งแต่ 1.61.4: checkout เดิมสองครั้งได้สองการชำระเงินแต่คำสั่งซื้อเดียว โอนเงินที่เกินเป็น failed และได้คำสั่งซื้อเดิม](/images/blog/shop-in-your-site/diagram-1.th.png)

## 8. checkout เดิมสองครั้ง

ครั้งเดียวในที่นี้นับต่อ **การชำระเงิน** ทุกครั้งที่เรียก checkout จะได้แถวการชำระเงินใหม่ แล้วถ้า checkout เดิมถูกส่งสองครั้งล่ะ เช่น ดับเบิลคลิก มือถือที่ retry เองตอนเน็ตไม่ดี หรือเปิดสองแท็บ

### บน 1.61.3: ตะกร้าเดียว ได้สองคำสั่งซื้อ

ผมส่ง checkout แบบโอนเงินของตะกร้าเดียวกันพร้อมกันหลายครั้ง:

```
$ node double.mjs bank-transfer 2
200 {"transaction":5,"order":{"id":5,"orderNumber":"1005","status":"pending"}}
404 "No document with id \"6\" in \"carts\""
$ node double.mjs bank-transfer 5
200 {"transaction":6,"order":{"id":6,"orderNumber":"1006","status":"pending"}}
404 "No document with id \"7\" in \"carts\""   (สี่ครั้ง)
```

ได้คำสั่งซื้อเดียวทุกครั้ง แต่นั่นเป็นเพราะจังหวะเวลาเข้าข้าง บนเครื่องผม checkout ใช้เวลาไม่กี่มิลลิวินาที ตัวแรกจบและปิดตะกร้าก่อนตัวที่สองจะมาดู ร้านจริงมักมี `totals` ที่ช้ากว่านั้น เช่นถามค่าส่งจาก API ของบริษัทขนส่ง ผมให้ของผมรอ 300 ms แล้วส่ง checkout เดิมสองครั้งอีกที:

```
$ node double.mjs bank-transfer 2
200 {"transaction":7,"order":{"id":7,"orderNumber":"1007","status":"pending"}}
200 {"transaction":8,"order":{"id":8,"orderNumber":"1008","status":"pending"}}
```

ได้สองคำสั่งซื้อจากตะกร้าเดียว (ตะกร้า 8) และสต็อกกระเป๋าถูกตัดสองรอบ ลูกค้าได้อีเมล "Your order" สองฉบับที่มีเลขบัญชีเดียวกัน พอกด **ยกเลิกคำสั่งซื้อ** ตัวที่เกินในแอดมิน สต็อกก็กลับมา (จาก 3 เป็น 4) และการชำระเงินของมันถูกตั้งเป็น failed พร้อมข้อความ "cancelled"

![รายการคำสั่งซื้อในแอดมิน: 1009 รอชำระเงิน (somchai@example.test ฿940.00); 1008 ยกเลิก และ 1007 รอชำระเงิน ทั้งคู่เป็น double@example.test ฿400.00 มาจากตะกร้าเดียวกัน; 1006 และ 1005 รอชำระเงิน; 1004 1003 1002 ชำระแล้ว (malee@example.test); 1001 ชำระแล้ว US$40.00 มีตัวกรองสถานะและสกุลเงินอยู่เหนือตาราง](/images/blog/shop-in-your-site/orders.th.png)

### บน 1.61.4: หนึ่งคำสั่งซื้อต่อตะกร้า

1.61.4 แก้เรื่องนี้ใน plugin แล้ว ตอนนี้การสร้างคำสั่งซื้อจะอ้างสิทธิ์ตะกร้าก่อน ด้วย update แบบมีเงื่อนไขครั้งเดียว แบบเดียวกับที่คำสั่งซื้ออ้างสิทธิ์การชำระเงินอยู่แล้ว คือปิดตะกร้าว่าซื้อแล้วเฉพาะเมื่อยังไม่ถูกปิด การชำระเงินที่แพ้จะไม่ได้สร้างคำสั่งซื้อ

ผมอัปเกรดเว็บเดิม ยังให้ `totals` รอ 300 ms เหมือนเดิม แล้วส่ง checkout ชุดเดิมอีกครั้ง:

```
$ npm install @easy-cms/core@1.61.4 @easy-cms/db-sqlite@1.61.4 \
    @easy-cms/plugin-ecommerce@1.61.4 easy-cms@1.61.4
$ node double.mjs bank-transfer 2
200 {"transaction":10,"order":{"id":10,"orderNumber":"1010","status":"pending"}}
200 {"transaction":11,"order":{"id":10,"orderNumber":"1010","status":"pending"}}
$ node double.mjs bank-transfer 5
200 {"transaction":12,"order":{"id":11,"orderNumber":"1011","status":"pending"}}
200 {"transaction":13,"order":{"id":11,"orderNumber":"1011","status":"pending"}}
…                                     (อีกสามครั้ง ได้คำสั่งซื้อ 1011 ทั้งหมด)
```

ทุก request ยังได้ 200 และทุกคำตอบมีคำสั่งซื้อเดียวกัน หน้าเว็บที่แสดงคำตอบสุดท้ายจึงแสดงเลขคำสั่งซื้อถูกต้อง แต่ละ checkout ยังสร้างแถวการชำระเงินของตัวเอง ตัวที่แพ้ถูกตั้งเป็น failed พร้อมเหตุผล:

```
$ sqlite3 cms.db "select id, status, cart, \"order\", error from ecms_transactions where id >= 10"
10|pending|12|10|
11|failed|12||The cart was already ordered (order 1010)
12|pending|13|11|
13|failed|13||The cart was already ordered (order 1011)
14|failed|13||The cart was already ordered (order 1011)
15|failed|13||The cart was already ordered (order 1011)
16|failed|13||The cart was already ordered (order 1011)
```

สต็อกกระเป๋าลดจาก 4 เหลือ 2 คือหนึ่งใบต่อหนึ่งคำสั่งซื้อ และใน log มีอีเมล "Your order" แค่ฉบับเดียวต่อคำสั่งซื้อ คือ 1010 และ 1011

ถ้าจ่ายด้วยบัตร checkout ซ้ำยังได้สองการชำระเงิน คือ payment intent ของ Stripe สองอัน ปกติลูกค้าจ่ายแค่อันเดียว และมีแต่อันที่จ่ายแล้วที่กลายเป็นคำสั่งซื้อ ถ้าจ่ายจริงทั้งสองอัน 1.61.4 ยังสร้างคำสั่งซื้อให้ทั้งคู่ เพราะเงินถูกตัดไปสองครั้งแล้ว คำสั่งซื้อของแต่ละการชำระเงินคือสิ่งที่ทำให้พนักงานเห็นและคืนเงินได้หนึ่งรายการ กรณีนี้ผมไม่ได้รันบน 1.61.4 แต่มีเทสต์ของ plugin ครอบคลุมไว้

ที่หน้าเว็บ ยังควรปิดปุ่มจ่ายเงินระหว่างที่ checkout ทำงาน client มีค่า `busy` ไว้สำหรับเรื่องนี้ (`useCart().busy` ใน React) ผูกไว้กับปุ่มแล้ว ดับเบิลคลิกจะไม่เริ่มการจ่ายด้วยบัตรครั้งที่สองเลย

## 9. บัญชีลูกค้า

plugin ตั้งค่า [สมาชิกของเว็บ](https://easycms.dev/guide/members) ด้วย role `customer` ให้ด้วย ผู้เข้าชมสมัครสมาชิกบนเว็บได้ และเข้าแอดมินไม่ได้เลย

แขกคนใหม่ใส่เสื้อไซซ์ M ลงตะกร้า แล้วสมัครสมาชิก:

```
$ curl -s localhost:4101/api/cms/auth/signup        # token ของฟอร์ม ตอนแสดงฟอร์ม
$ curl -s -X POST localhost:4101/api/cms/auth/signup -d '{"email":"somchai@example.test",
    "password":"…","name":"Somchai","token":"…","website":""}'
{"verify":true,"message":"Check your email for a link to confirm it."} 202
```

ใน log มีอีเมลพร้อมลิงก์ยืนยัน ส่ง token จากลิงก์ไปที่ `POST /api/cms/auth/verify-email` ก็ยืนยันอีเมลและล็อกอินให้เลย:

```
{"user":{"email":"somchai@example.test","role":"customer","member":true}}
```

จากนั้นหน้าเว็บส่งตะกร้าแขกไปที่ `/shop/cart/merge` ตะกร้ากลายเป็นของลูกค้า และ secret เดิมใช้ไม่ได้อีก:

```
$ curl -b session … /shop/cart/merge -d '{"cart":{"id":9,"secret":"…"}}'
{"id":9,"count":1,"total":94000,"lines":["Linen shirt (M)"]}
$ curl … /shop/cart -d '{"cart":{"id":9,"secret":"…"}}'
{"cart":null}
```

ลูกค้าที่ล็อกอินแล้ว checkout ได้โดยไม่ต้องส่งอีเมลหรือ secret และเห็นคำสั่งซื้อของตัวเอง:

```
$ curl -b session … /shop/checkout -d '{"method":"bank-transfer","shippingAddress":{…}}'
{"transaction":9,…,"order":{"id":9,"orderNumber":"1009","status":"pending"}}
$ curl -b session localhost:4101/api/cms/orders
{"totalDocs":1,"docs":[{"orderNumber":"1009","status":"pending","total":94000}]}
$ curl -b session localhost:4101/api/cms/shop/overview
{"errors":[{"message":"You are not allowed to do this","code":"FORBIDDEN"}]} 403
```

สังเกตว่าในรายการไม่มี 1001 ซึ่งสมชายสั่งไว้ตอนเป็นแขกด้วยอีเมลเดียวกัน ก่อนจะมีบัญชี คำสั่งซื้อของแขกไม่ได้ย้ายเข้าบัญชีทีหลัง ย้ายแค่ตะกร้าที่ยังเปิดอยู่

## 10. ภาพรวมในแอดมิน

แดชบอร์ดได้แผง **ร้านค้า** เพิ่ม:

![แผงร้านค้าในแดชบอร์ด: วันนี้ ฿4,410.00 · US$40.00, 4 คำสั่งซื้อ; 30 วันล่าสุด เท่ากัน; รอชำระเงิน 4; รอจัดส่ง 4 ด้านบนมี แก้ไขล่าสุด แสดงตะกร้า การชำระเงิน และคำสั่งซื้อ 1009 การ์ดระบบแสดง Easy CMS 1.61.3, SQLite, อีเมล Console (สำหรับพัฒนา) และ plugin @easy-cms/plugin-ecommerce 1.61.3](/images/blog/shop-in-your-site/dash.th.png)

ยอดขายรวมแยกตามสกุลเงิน ไม่เอาบาทกับดอลลาร์มาบวกกัน ใน command palette ยังมี **คำสั่งซื้อที่รอจัดส่ง** และ **คำสั่งซื้อที่รอชำระเงิน** ให้ด้วย

## Stripe และพร้อมเพย์ (ไม่ได้รัน)

ส่วนนี้ผมไม่ได้รัน เพราะไม่มี test key และไม่ได้สร้างบัญชีรับชำระเงิน เนื้อหามาจากคู่มือและโค้ด

`stripeAdapter` จาก `@easy-cms/plugin-ecommerce/stripe` ต้องใช้ package `stripe` เวอร์ชัน 17 ถึง 23 ป้ายตั้งต้นคือ "บัตร หรือ พร้อมเพย์" พร้อมเพย์มาผ่าน Payment Element ของ Stripe ในฐานะวิธีชำระเงินหนึ่งของ Stripe

1. checkout สร้าง PaymentIntent ของ Stripe ให้การชำระเงินนั้น โดยใช้ idempotency key `easy-cms-transaction-<id>` การเรียก Stripe ซ้ำจึงไม่สร้าง intent ที่สองให้การชำระเงินเดิม
2. หน้าเว็บได้ `clientSecret` และ `publishableKey` แล้วแสดง Payment Element ของ Stripe.js
3. หลังจ่าย หน้าเว็บเรียก `confirm(transaction)` ร้านค้าถาม Stripe ถึง intent นั้น และจะสร้างคำสั่งซื้อก็ต่อเมื่อ Stripe ตอบว่า `succeeded` **และ** ยอดเงินกับสกุลเงินตรงกับคำสั่งซื้อ ทางเดียวกับหัวข้อ 7
4. ถ้าตั้ง `webhookSecret` และชี้ webhook ไปที่ `/api/cms/shop/payments/stripe/webhook` (`payment_intent.succeeded`, `payment_intent.payment_failed`) คำสั่งซื้อจะเกิดแม้ลูกค้าปิดแท็บไปแล้ว ถ้าไม่มี webhook job ตามรอบจะถาม Stripe เรื่องการชำระเงินที่ค้างอยู่หลังผ่านไปไม่กี่นาที

**Omise** (ไม่ได้รันเช่นกัน): คู่มือระบุว่ายังไม่มี Omise ให้ในตัว คุณเขียน adapter เองได้ด้วย `definePaymentAdapter` แบบเดียวกับตัวแทนของผม `initiate` สร้าง charge, `confirm` ถาม Omise ว่าจ่ายแล้วหรือยัง และ `endpoints` รับ webhook ของมันได้ที่ `/api/cms/shop/payments/omise/` กฎของคู่มือสำหรับ adapter ทุกตัวคือ อย่าเชื่อหน้าเว็บ `confirm` ต้องถามผู้ให้บริการเสมอ และถ้าตั้ง `expiresIn` QR พร้อมเพย์ที่หมดอายุจะถูกปล่อยเป็น "expired" แต่ถ้าสุดท้ายจ่ายเข้ามาทีหลัง ก็ยังได้คำสั่งซื้อ

## สิ่งที่บทความนี้ไม่ครอบคลุม

- **หน้าเว็บ** ผมใช้ curl กับสคริปต์สั้น ๆ สองตัว plugin มี client (`/client`) hook ของ React (`/react`) และ composable ของ Vue (`/vue`) ไว้สำหรับหน้าเว็บจริง: `useCart`, `usePayments`, `useCustomer`, `useOrders` และใน repository มีตัวอย่าง Next.js ที่ `examples/shop` ผมไม่ได้รัน
- **สต็อกระหว่างจ่ายด้วยบัตร** สต็อกถูกตัดตอนสร้างคำสั่งซื้อ ไม่ใช่ตอน checkout ถ้าชิ้นสุดท้ายหมดไประหว่างลูกค้ากำลังจ่าย คำสั่งซื้อยังถูกสร้างและติดธง **สต็อกไม่พอ** ให้พนักงานจัดการ การจองสต็อกยังอยู่ในรายการ "ยังไม่มี" ของคู่มือ
- **จำนวนสต็อกเป็นข้อมูลสาธารณะ** `GET /api/cms/products` แสดง `"inventory": 10` ให้ทุกคนเห็น ดีสำหรับป้าย "เหลือ 2 ชิ้น" แต่ไม่ดีถ้าตัวเลขนี้เป็นความลับ
- **ตะกร้าว่าง** ถ้าการใส่ของครั้งแรกของแขกล้ม (เช่นของหมด) จะยังมีตะกร้าว่างถูกสร้างไว้โดยที่หน้าเว็บไม่รู้ job รายวันจะลบตะกร้าแขกที่เกิน 30 วัน
- **คืนเงิน ภาษี คูปอง หลายร้าน** การคืนเงินเรียกผู้ให้บริการ (Stripe คืนเงินให้ ส่วนโอนเงินแค่บันทึกสถานะ) VAT และคูปองต้องทำใน `totals` เอง plugin multi-tenant ทำให้แต่ละ tenant เป็นร้านของตัวเอง ทั้งหมดนี้ไม่ได้รัน
- **ป้าย experimental** option, endpoint และรูปแบบข้อมูลอาจเปลี่ยนใน minor release

## สรุปทั้งหมด

1. `npm install @easy-cms/plugin-ecommerce` เพิ่ม `ecommercePlugin()` พร้อมสกุลเงินและวิธีชำระเงิน แล้ว `migrate:create` และ `migrate`
2. สินค้ามีราคาต่อสกุลเงินเป็นหน่วยที่เล็กที่สุด สินค้าย่อยตั้งราคาทับได้ สินค้าที่ไม่มีราคาในสกุลของตะกร้าใส่ตะกร้านั้นไม่ได้
3. ตะกร้าแขกคือ id กับ secret ใน browser ฐานข้อมูลเก็บแค่ hash พอลงชื่อเข้าใช้ ตะกร้าจะรวมเข้าบัญชี
4. โอนเงิน: คำสั่งซื้อเกิดตอน checkout ตัดสต็อกทันที และถูกยกเลิกหลัง 3 วัน ถ้าพนักงานไม่กด **ได้รับเงินแล้ว**
5. การจ่ายด้วยบัตรกลายเป็นคำสั่งซื้อครั้งเดียวเท่านั้น ไม่ว่าจะมีการยืนยัน webhook หรือ job บอกว่า "จ่ายแล้ว" กี่ครั้ง ตัวแรกอ้างสิทธิ์แถวการชำระเงิน ที่เหลือได้คำสั่งซื้อเดิม
6. ตั้งแต่ 1.61.4 ตะกร้าหนึ่งได้คำสั่งซื้อเดียว checkout เดิมที่ส่งสองครั้งยังได้สองการชำระเงินได้ โอนเงินที่เกินจะเป็น failed และได้คำสั่งซื้อของตะกร้านั้น บน 1.61.3 ได้สองคำสั่งซื้อ จึงควรอัปเกรด และปิดปุ่มจ่ายระหว่าง checkout ทำงาน
7. ยังเป็น experimental ล็อกเวอร์ชันไว้ และอ่าน changelog ก่อนอัปเกรด
