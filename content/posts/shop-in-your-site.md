---
title: "A shop inside your own site: variants, two currencies, a guest cart, and one order per payment"
slug: shop-in-your-site
language: en
category: Guide
publishedAt: 2027-01-12
coverText: "฿ · $ · exactly once"
excerpt: "The Easy CMS ecommerce plugin, run for real. Products with sizes and prices in baht and dollars, a cart a guest keeps without an account, checkout by bank transfer, an admin marking it paid, and five confirmations of one payment that make one order."
---
Easy CMS has a shop plugin. You install it into a site you already have, and the CMS becomes the shop's back office: products, carts, payments, orders and customers, with endpoints your pages call. This tutorial builds a small shop with it and runs it for real: a shirt in two sizes priced in baht and dollars, a cart a guest keeps without an account, a bank transfer checkout, and an admin marking the order paid.

The middle of the article is about one claim from the guide: an order is made **exactly once**, however often a payment is confirmed. I tested it, and it holds. I also found a case it didn't cover on 1.61.3: the same checkout sent twice made two orders. 1.61.4 fixes it. Both runs are shown, with the outputs.

First, the plugin's own label. The guide marks `@easy-cms/plugin-ecommerce` **experimental**. It has the same version number as the rest of Easy CMS, but its options, endpoints and data may still change in a minor release, even after 1.0. It is not covered by the stability promise. Read the changelog before every upgrade, and don't build a business on it without your own tests.

I ran every step on Easy CMS 1.61.3, with SQLite, on my laptop. No payment account was used. Stripe and PromptPay are described from the guide and the code at the end, marked "(not run)". After 1.61.4 came out, I upgraded the same site and ran section 8 again. Nothing else in the article works differently on 1.61.4.

## 1. A site and the plugin

```bash
npm create easy-cms@latest my-shop -- --db sqlite --yes
cd my-shop
npm install @easy-cms/plugin-ecommerce
```

The plugin adds eight collections, so the database needs a migration:

```
$ npx easy-cms migrate:create shop
Created …/easy-cms/migrations/20261208051640_shop.sql (107 statements).
$ npx easy-cms migrate
Applied 20261208051640_shop
```

## 2. The config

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
  // … secret, db, admin as created
  email: consoleEmail(), // order emails go to the server's log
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

What each part does:

- **`currencies`**: each currency adds a price field, `priceInTHB` and `priceInUSD`. There are no exchange rates. You set each price yourself, in the currency's smallest unit: `89000` is ฿890.00, `2500` is $25.00.
- **`manualAdapter`** is the bank transfer. The order is made at checkout, waiting for payment, and staff mark it paid when the money arrives. The bank account is the guide's example.
- **`testCard`** is mine. It stands in for a card provider, so I could test how a confirmed payment becomes an order without a real payment account. Its `confirm` always says the money is in. A real adapter must ask the provider. It is left out when `NODE_ENV` is `production`.
- **`totals`** adds shipping: ฿50 or $3. It runs for the cart and again at checkout.
- **`consoleEmail()`** prints emails in the server log, so you can read the order emails without sending any.

Then `npm run dev`, and create an admin with `npx easy-cms admin:create`.

## 3. A catalog with variants and two prices

The admin now has a **Shop** menu, split into Catalog, Sales and Customers. I made the catalog with a short script that signs in as the admin and posts to the REST API. You can do the same in the admin. I added:

- an option type **Size** with two options, **M** and **L**,
- **Linen shirt**: ฿890 / $25, with Size; variant M, 5 in stock; variant L at its own price, ฿950 / $27, 2 in stock,
- **Canvas tote**: ฿350 / $10, 10 in stock,
- **Thai tea, 250 g**: ฿180, no dollar price.

The product holds the default price in each currency:

![The Linen shirt product in the admin, on its Price & stock tab. Price (THB) ฿890.00, Price (USD) $25.00, SKU LS, In stock empty (empty: not counted). The product is Published. The Shop menu on the left lists Products, Option types, Options and Variants under Catalog; Carts, Orders and Payments under Sales; Addresses under Customers.](/images/blog/shop-in-your-site/shirt-prices.png)

A variant can have its own price in either currency, or leave it empty to use the product's. Its name is made from its options:

![The variant L of Linen shirt. Options: L. Name: L (set from the options). Price THB (empty: the product’s) ฿950.00, Price USD (empty: the product’s) $27.00, SKU LS-L, In stock (empty: not counted) 1.](/images/blog/shop-in-your-site/variant.png)

(The screenshot shows 1 in stock because it was taken after the first order.)

Only published products are for sale. Products are readable by anyone at `GET /api/cms/products`, so a product page reads them like any other content.

## 4. A guest's cart

A guest adds the L shirt, asking for dollars. No account, no cookie:

```
$ curl -s localhost:4101/api/cms/shop/cart/add -H 'content-type: application/json' \
    -d '{"product":1,"variant":2,"currency":"USD"}'
{"secret":"o8IysZrU…","cart":{"id":1,"currency":"USD","count":1,"subtotal":2700,
 "adjustments":[{"label":"Shipping","amount":300}],"total":3000}}
```

The answer has the cart and a `secret`. The page keeps both: the client stores them in `localStorage`, and every later call sends `{ "cart": { "id": 1, "secret": "…" } }`. The variant's own dollar price was used, $27, and shipping was added.

The checks happen as things go into the cart:

```
# the tea has no dollar price
{"errors":[{"message":"has no price in USD","field":"product","code":"VALIDATION_ERROR"}]} 400
# two more L, with 2 in stock and 1 in the cart
{"errors":[{"message":"only 2 left","field":"quantity","code":"VALIDATION_ERROR"}]} 400
# the shirt without a size
{"errors":[{"message":"choose one of the product’s options","field":"variant","code":"VALIDATION_ERROR"}]} 400
```

With the tote added:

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

Prices aren't stored in the cart. Each time the cart is shown, they are read from the products, so a price change shows up at once.

With a wrong secret, the cart doesn't exist:

```
$ curl … /shop/cart -d '{"cart":{"id":1,"secret":"guess"}}'
{"cart":null} 200
```

The database keeps only a hash of the secret:

```
$ sqlite3 cms.db "select id, customer, currency, secret from ecms_carts"
1||USD|22176ee0ab4e02e8…
$ printf '%s' "$SECRET" | shasum -a 256
22176ee0ab4e02e8…
```

Someone who reads the database can't use it to take over a guest's cart.

## 5. Checkout by bank transfer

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

Order 1001 exists now, waiting for the money. The page shows `payment.instructions`. The server log has two emails, one to the customer and one to `shop@example.test`:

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

What's in the database:

```
order_number|status |currency|subtotal|total |payment_method|expires_at
1001        |pending|USD     |3700.0  |4000.0|bank-transfer |2026-12-11T05:23:36.896Z

title          |sku   |unit_price|quantity
Linen shirt (L)|LS-L  |2700.0    |1.0
Canvas tote    |TOTE  |1000.0    |1.0
```

Three things to notice:

- **Stock is taken now**, not when the money arrives: L went from 2 to 1, the tote from 10 to 9.
- **The order expires in 3 days.** If it is still unpaid then, the scheduled jobs cancel it and put the stock back. `manualAdapter({ expiresIn })` changes the time, in seconds, or `false` waits for staff (cash on delivery).
- **The lines are copied** with their title, SKU and price. Renaming or deleting the product later doesn't change the order.

The cart is now marked as purchased. Sending the same checkout again finds no cart:

```
{"errors":[{"message":"No document with id \"1\" in \"carts\"","code":"NOT_FOUND"}]} 404
```

## 6. Marking it paid

When the transfer arrives, staff open the order under **Shop → Orders**:

![Order 1001 in the admin: Email somchai@example.test, Currency USD, the first item Linen shirt, variant L, Item as bought "Linen shirt (L)", SKU LS-L, price 27.00. The status panel on the right says Awaiting payment, $40.00, with two buttons, Payment received and Cancel order.](/images/blog/shop-in-your-site/order-pending.png)

**Payment received** asks "Mark this order as paid? The customer gets an email." After OK:

![The same order after Payment received: the status panel says Paid, $40.00, and the buttons are now Mark as sent and Refund. The Status field in Details reads Paid and can't be edited.](/images/blog/shop-in-your-site/order-paid.png)

The customer got `Subject: Payment received: 1001`. The button is a call to `POST /api/cms/shop/orders/:id/paid`, for staff only. Each move only works from the right status. Pressing it twice, from a second tab for example, is refused:

```
$ curl -X POST … /api/cms/shop/orders/1/paid
{"errors":[{"message":"can’t be changed to paid from paid","field":"status",
 "code":"VALIDATION_ERROR"}]} 400
```

## 7. Exactly once: one payment, five confirmations

With a card, the order isn't made at checkout. The customer pays on the page. Then three different callers may say "this payment went through":

- the page, calling `confirm`,
- the provider's webhook,
- the scheduled jobs, which ask the provider about payments still pending after a few minutes.

They can arrive at the same moment, and a retry can repeat any of them. The guide says the order is still made exactly once. To test it, I used the stand-in card: one checkout, then five confirmations of the same payment at once.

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

And the server log:

```
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
test-card: asked about payment 4
```

The provider was asked five times, and said "paid" five times. There is one order, 1004, and the tote's stock went from 9 to 7, taken once for the two totes.

The 300 ms delay in the stand-in matters for the test. My first run had no delay, and the log showed the provider asked only once: each request finished before the next one started, so the other four found the order already made. That proves nothing about a race. With the delay, as slow as a real provider's answer, the five overlap.

How it works, in `finalize` in the plugin's `shop.ts`: each caller that hears "paid" tries to claim the payment row with one conditional update:

```
update payment set status = 'processing'
 where id = 4 and status in ('pending', 'failed') and order is empty
```

Only one update can match. That caller makes the order. The others find no row to claim, check every 100 ms for the order, and return it. If making the order fails, the payment goes back to `pending` for the next try. If the process dies in the middle, a job puts payments stuck in `processing` for 10 minutes back to `pending`.

Two more guards are in the same place. Taking stock is a single increment that never goes below 0, so two buyers can't both take the last one. And `confirm` only answers whoever started the payment: the signed-in customer, or the guest who has the cart's secret. Without the secret:

```
$ curl … /shop/confirm -d '{"transaction":1}'
{"errors":[{"message":"No document with id \"1\" in \"transactions\"","code":"NOT_FOUND"}]} 404
```

![From a cart to an order. Cart in ecms_carts: lines with product, variant and quantity, one currency per cart, prices read live; the browser keeps id and secret, the database sha256(secret); signing in joins the guest cart to the account. Payment in ecms_transactions: POST /shop/checkout checks prices, stock and still for sale and runs totals; the row is pending with a checkout snapshot of lines, totals and address; bank transfer makes the order now, a card is confirmed from the page, a webhook or the jobs. Exactly once: update payment set status = processing where status in (pending, failed) and order is empty; one caller wins, the others wait for its order. Order in ecms_orders: claims the cart (purchased only if it isn't yet), lines as bought, a number from a counter, stock taken never below 0. One per cart, from 1.61.4: the same cart checked out twice can make two payments, but one order; the extra bank transfer is marked failed and gets the cart's order.](/images/blog/shop-in-your-site/diagram-1.png)

## 8. The same checkout twice

Exactly once is per **payment**. Checkout makes a new payment row each time it is called. So what if the same checkout is sent twice, by a double click, a phone that retries on a bad connection, or two tabs?

### On 1.61.3: two orders from one cart

I sent the same bank transfer checkout for one cart several times at once:

```
$ node double.mjs bank-transfer 2
200 {"transaction":5,"order":{"id":5,"orderNumber":"1005","status":"pending"}}
404 "No document with id \"6\" in \"carts\""
$ node double.mjs bank-transfer 5
200 {"transaction":6,"order":{"id":6,"orderNumber":"1006","status":"pending"}}
404 "No document with id \"7\" in \"carts\""   (four times)
```

One order each time. But that was luck of timing: on my laptop a checkout takes a few milliseconds, and the first one finished and marked the cart purchased before the second one looked. Real shops often have a slower `totals`, one that asks a carrier for a shipping rate, say. I made mine wait 300 ms and sent the same checkout twice again:

```
$ node double.mjs bank-transfer 2
200 {"transaction":7,"order":{"id":7,"orderNumber":"1007","status":"pending"}}
200 {"transaction":8,"order":{"id":8,"orderNumber":"1008","status":"pending"}}
```

Two orders from one cart, cart 8, and the tote's stock taken twice. The customer got two "Your order" emails with the same bank details. Cancelling the extra one in the admin put the stock back (from 3 to 4), and its payment was marked failed with "cancelled".

![The Orders list in the admin: 1009 Awaiting payment (somchai@example.test, THB 940.00); 1008 Cancelled and 1007 Awaiting payment, both double@example.test, THB 400.00, made from the same cart; 1006 and 1005 Awaiting payment; 1004, 1003 and 1002 Paid (malee@example.test); 1001 Paid, $40.00. Filters for Status and Currency above the table.](/images/blog/shop-in-your-site/orders.png)

### On 1.61.4: one order per cart

1.61.4 fixes it in the plugin. Making an order now claims the cart first, with one conditional update, the same way an order already claims its payment: the cart is marked purchased only if it isn't yet. A payment that loses that race makes no order.

I upgraded the same site, kept the 300 ms `totals`, and sent the same checkouts again:

```
$ npm install @easy-cms/core@1.61.4 @easy-cms/db-sqlite@1.61.4 \
    @easy-cms/plugin-ecommerce@1.61.4 easy-cms@1.61.4
$ node double.mjs bank-transfer 2
200 {"transaction":10,"order":{"id":10,"orderNumber":"1010","status":"pending"}}
200 {"transaction":11,"order":{"id":10,"orderNumber":"1010","status":"pending"}}
$ node double.mjs bank-transfer 5
200 {"transaction":12,"order":{"id":11,"orderNumber":"1011","status":"pending"}}
200 {"transaction":13,"order":{"id":11,"orderNumber":"1011","status":"pending"}}
…                                     (three more, all order 1011)
```

Every request still gets a 200, and every answer has the same order. The page that shows the last answer shows the right order number. Each checkout still made its own payment row. The ones that lost are marked failed, with a reason:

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

The tote went from 4 to 2, one for each order, and the log has one "Your order" email per order: 1010 and 1011.

With a card, a double checkout still makes two payments, so two Stripe payment intents. The customer normally pays only one, and only a paid one becomes an order. If both are actually paid, 1.61.4 still makes an order for each. The money was taken twice, and an order for each payment is how staff find it and refund one. I didn't run that case on 1.61.4; the plugin's tests cover it.

On the page, still disable the pay button while a checkout is running. The client's `busy` flag is there for that (`useCart().busy` in React). Tied to the button, it keeps a double click from starting a second card payment at all.

## 9. Customer accounts

The plugin also sets up [site members](https://easycms.dev/guide/members) with the role `customer`: visitors can sign up on the site, and they never get into the admin.

A new guest put the M shirt in a cart, then signed up:

```
$ curl -s localhost:4101/api/cms/auth/signup        # the form's token, when it is shown
$ curl -s -X POST localhost:4101/api/cms/auth/signup -d '{"email":"somchai@example.test",
    "password":"…","name":"Somchai","token":"…","website":""}'
{"verify":true,"message":"Check your email for a link to confirm it."} 202
```

The log had the email with a link to confirm it. Sending its token to `POST /api/cms/auth/verify-email` confirmed the email and signed in:

```
{"user":{"email":"somchai@example.test","role":"customer","member":true}}
```

Then the page sends the guest cart to `/shop/cart/merge`. It became the customer's, and the old secret stopped working:

```
$ curl -b session … /shop/cart/merge -d '{"cart":{"id":9,"secret":"…"}}'
{"id":9,"count":1,"total":94000,"lines":["Linen shirt (M)"]}
$ curl … /shop/cart -d '{"cart":{"id":9,"secret":"…"}}'
{"cart":null}
```

A signed-in customer checks out without an email or a cart secret, and sees their own orders:

```
$ curl -b session … /shop/checkout -d '{"method":"bank-transfer","shippingAddress":{…}}'
{"transaction":9,…,"order":{"id":9,"orderNumber":"1009","status":"pending"}}
$ curl -b session localhost:4101/api/cms/orders
{"totalDocs":1,"docs":[{"orderNumber":"1009","status":"pending","total":94000}]}
$ curl -b session localhost:4101/api/cms/shop/overview
{"errors":[{"message":"You are not allowed to do this","code":"FORBIDDEN"}]} 403
```

Note what isn't in that list: order 1001. Somchai placed it as a guest with the same email, before he had an account. Guest orders don't join the account later. Only the open cart does.

## 10. The admin's overview

The dashboard gets a Shop panel:

![The admin dashboard's Shop panel: Today THB 4,410.00 · $40.00, 4 orders; Last 30 days the same; Awaiting payment 4; To send 4. Above it, Recently edited lists carts, a payment and order 1009, and the System card shows Easy CMS 1.61.3, SQLite, email Console (development), and the plugin @easy-cms/plugin-ecommerce 1.61.3.](/images/blog/shop-in-your-site/dash.png)

Sales are summed per currency. Baht and dollars are never added together. The command palette also has **Orders to send** and **Orders awaiting payment**.

## Stripe and PromptPay (not run)

I didn't run these: there are no test keys here, and I didn't create a payment account. This is from the guide and the code.

`stripeAdapter` from `@easy-cms/plugin-ecommerce/stripe` needs the `stripe` package, version 17 to 23. Its default label is "Card or PromptPay": PromptPay comes through Stripe's Payment Element, as one of Stripe's payment methods.

1. Checkout creates a Stripe PaymentIntent for the payment, with the idempotency key `easy-cms-transaction-<id>`, so a retried call to Stripe never makes a second intent for the same payment.
2. The page gets `clientSecret` and `publishableKey`, and shows Stripe.js's Payment Element.
3. After paying, the page calls `confirm(transaction)`. The shop asks Stripe for the intent, and only if Stripe says `succeeded` **and** the amount and currency match the order does it make the order. That's the same exactly-once path as section 7.
4. With `webhookSecret` and a webhook at `/api/cms/shop/payments/stripe/webhook` (`payment_intent.succeeded`, `payment_intent.payment_failed`), orders are made even when the customer closes the tab. Without a webhook, the scheduled jobs ask Stripe about pending payments after a few minutes.

**Omise** (also not run): the guide's list of "not yet" says Omise isn't built in. You can write an adapter for it with `definePaymentAdapter`, as I did for the stand-in: `initiate` creates the charge, `confirm` asks Omise whether it was paid, and `endpoints` can serve its webhook under `/api/cms/shop/payments/omise/`. The guide's rule for every adapter: never trust the page; `confirm` must ask the provider. With `expiresIn`, a PromptPay QR code that expires is given up as "expired"; if it's paid later after all, it still gets its order.

## What this doesn't cover

- **Pages.** I used curl and two short scripts. The plugin ships a client (`/client`), React hooks (`/react`) and Vue composables (`/vue`) for real pages: `useCart`, `usePayments`, `useCustomer`, `useOrders`. The repository has a Next.js example in `examples/shop`. I didn't run them.
- **Stock while paying by card.** Stock is taken when the order is made, not at checkout. If the last one goes while a customer pays, the order is still made and marked **Not enough stock** for staff to sort out. The guide lists reserving stock as "not yet".
- **Stock counts are public.** `GET /api/cms/products` shows `"inventory": 10` to anyone. Fine for "only 2 left", less so if your numbers are private.
- **Empty carts.** A guest's first add that fails (out of stock, say) still creates an empty cart that the page never hears about. The daily job deletes guest carts after 30 days.
- **Refunds, tax, coupons, several shops.** Refund calls the provider (Stripe refunds the money; a bank transfer is marked only). VAT and coupons are up to your `totals`. The multi-tenant plugin makes one shop per tenant. None of these were run.
- **The experimental label.** Options, endpoints and the shape of the data may change in a minor release.

## The whole thing

1. `npm install @easy-cms/plugin-ecommerce`, add `ecommercePlugin()` with your currencies and payment methods, then `migrate:create` and `migrate`.
2. Products have a price per currency in the smallest unit; variants can override it. A product without a price in a cart's currency can't go in that cart.
3. A guest's cart is an id and a secret in the browser; the database keeps a hash. Signing in joins it to the account.
4. Bank transfer: the order is made at checkout, stock is taken, and it is cancelled after 3 days unless staff press **Payment received**.
5. Card payments become an order exactly once, however many confirmations, webhooks and job runs say "paid": the first claims the payment row, the rest get the same order.
6. From 1.61.4, a cart makes one order. The same checkout sent twice can still make two payments: the extra bank transfer is marked failed and answers with the cart's order. On 1.61.3 it made two orders, so upgrade. Disable the pay button while a checkout runs.
7. It's experimental. Pin the version and read the changelog before upgrading.
