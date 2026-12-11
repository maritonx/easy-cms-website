---
title: "When the CMS can't do it: six escape hatches in a repair shop, and how to leave"
slug: escape-hatches
language: en
category: Guide
publishedAt: 2026-12-29
coverText: "6 escape hatches"
excerpt: "What happens when Easy CMS can't do what you need? I built a small repair shop, hit six limits, and used one escape hatch for each: a hook, an access rule, two endpoints of my own, raw SQL and an admin page. Then what you can't escape, and how to get your data out."
---
Every CMS has a point where it can't do what you need. The question is what happens then. You can file an issue and wait, bend the content model until it hurts, or write the part yourself.

Easy CMS bets on the last one. The guide has a page called [Escape hatches](https://easycms.dev/guide/escape-hatches): every place where your own TypeScript takes over, in the same project, with the same users, roles and data. I wanted to know how that feels in practice. So I built a small, realistic site, hit real limits, and used one hatch for each.

The site is a phone and laptop repair shop. It has tickets, two technicians and an owner. I ran it all on Easy CMS 1.61.6 with SQLite on my laptop. The outputs below come from that run, including the parts that went wrong. After 1.62.0 and 1.63.0 came out, I upgraded the same shop to 1.63.0 and looked at its screens again: the hook, the access rule and the admin page behave the same. Then 1.64.1 changed three things this article shows: a clash on a unique field is now a `400` instead of a `500`, a failed query's error now says why, and starting the development server no longer blocks `migrate`. I rebuilt the shop on 1.64.1 and reran those parts. Where the answer changed, you'll see both.

## 1. The shop

```bash
npm create easy-cms@latest repair-shop -- --db sqlite --yes
cd repair-shop
npx easy-cms admin:create --email admin@example.test --name Admin
```

One collection, `tickets`: the device, the customer and their phone, a technician (a relationship to `users`), a status, the parts used (an array of name and cost), labour, and a total. Two roles: `auth: { roles: ['admin', 'tech'] }`.

The first thing I wanted wasn't a hatch at all. The total is parts plus labour, and the config can do that by itself with a [computed field](/blog/computed-fields):

```ts
{
  name: 'total',
  type: 'number',
  computed: {
    mode: 'stored',
    deps: ['parts', 'labour'],
    compute: ({ data }) =>
      (data.parts ?? []).reduce((sum, row) => sum + num(row.cost), 0) + num(data.labour),
  },
},
```

That's the first lesson: check the config before you reach for code. Everything below is something the config couldn't say.

## 2. Hatch 1: a hook that numbers tickets

Customers quote a ticket number at the counter: `R-2612-0007`, the year and month, then a count within the month. No field type does that, because the next number depends on the other documents. That's a `beforeChange` hook.

My first version read the highest number so far with `cms.sql` and added one. I made the field `unique: true` and closed it to input with field access, so nobody types a number:

```ts
{ name: 'number', type: 'text', unique: true,
  access: { create: () => false, update: () => false }, admin: { position: 'sidebar' } },
```

It worked over REST. A number sent by a client was dropped: I sent `R-2612-0001` and got `R-2612-0007`. Five tickets created at once over REST got five different numbers. On 1.64.1 so did 10, 20 and 50 at once: the requests never overlapped enough to clash.

Then I created ten at once through the Local API, in one process. On 1.61.6:

```
ok     R-2612-0013
failed Error  SQLITE_CONSTRAINT: UNIQUE constraint failed: ecms_tickets.number
failed Error  SQLITE_CONSTRAINT: UNIQUE constraint failed: ecms_tickets.number
… (9 failed in all)
```

On 1.64.1, the same test in the rebuilt shop:

```
ok     R-2612-0012
failed ValidationError 400 Invalid data for "tickets": number: must be unique
failed ValidationError 400 Invalid data for "tickets": number: must be unique
… (9 failed in all, each with errors [{"field":"number","message":"must be unique","rule":"unique"}])
```

The error changed. The race didn't. All ten read the same "highest number" before any of them saved. This is in the guide, if you look for it: hooks run outside the database transaction. In the code, a create goes through field access, `beforeValidate`, computed fields, validation, then `beforeChange`, then the insert. Each step is awaited, so other saves can run in between. The `unique` check runs during validation, before my hook set the number. So the only thing that caught the clash was the database's unique index.

On 1.61.6 the index's error came through as a plain `Error`. Since 1.64.1, Easy CMS turns it into the same `ValidationError` the check before the write gives: `400`, on the field, with `rule: 'unique'`. To see it over REST, I had to make the requests overlap. I added a 50 ms pause after the hook's read, for this test only, and sent five at once. On 1.64.1:

```
201 R-2612-0114
400 {"errors":[{"message":"must be unique","field":"number","code":"VALIDATION_ERROR","rule":"unique"}]}
… (4 × 400)
```

The same test on 1.61.6 gave four `500`s. In development the body was the failed insert and its values, without the reason:

```
500 {"errors":[{"message":"Failed query: insert into \"ecms_tickets\" (…) values (…) returning \"id\"\nparams: …,R-2612-0007,REST slow 2,,,,received,,0","code":"INTERNAL_SERVER_ERROR"}]}
```

A `400` on the field is a better answer than a `500`. It's still a refused save, though. It also points at `number`, a field nobody can type in. The customer at the counter still has no ticket.

The fix is to take the number in one statement that can't be shared. That needs a table of my own. The escape hatches page says how: write it in an empty migration, and leave out the `ecms_` prefix, because Easy CMS never touches tables without it.

```bash
npx easy-cms migrate:create init
npx easy-cms migrate:create ticket-counter --empty
```

```sql
-- Our own table: Easy CMS never touches tables without its prefix.
CREATE TABLE ticket_counters (month text PRIMARY KEY, last integer NOT NULL)
```

`easy-cms migrate` refused my development database:

```
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

1.64.1 says the same, word for word: that database was made by schema push, and it still can't take migrations. Fair enough. Once you have tables of your own, the development database has to come from migrations too. I started a fresh one (`Applied 2 migration(s).`).

That database was easy to break on 1.61.6. Starting the development server on it recorded a schema push, even with nothing to push. From then on `migrate` refused it with the message above. On 1.64.1 a development start leaves it alone when the config matches the migrations: afterwards `easy-cms migrate` said `No pending migrations.` When the config doesn't match, it still pushes, but it warns first. I added a `notes` field to try it:

```
[easy-cms] Schema push on a database set up by migrations (1 statements): `easy-cms migrate` refuses it from now on. Run with NODE_ENV=production to use migrations here, or migrate:create for these changes.
```

So after you change the config, run `migrate:create` and `migrate` before you start the server. Done in that order, the development start found nothing to push, and `migrate` kept working. Then I changed the hook:

```ts
async ({ data, operation, cms }) => {
  if (operation !== 'create') return data
  const now = new Date()
  const month = `${String(now.getFullYear()).slice(2)}${String(now.getMonth() + 1).padStart(2, '0')}`
  // One statement takes the next number, so two saves at once can't get the same one.
  const [row] = await cms.sql<{ last: number }>`
    insert into ticket_counters (month, last) values (${month}, 1)
    on conflict (month) do update set last = ticket_counters.last + 1
    returning last`
  return { ...data, number: `R-${month}-${String(row.last).padStart(4, '0')}` }
},
```

The same ten-at-once test gave `R-2612-0001` to `R-2612-0010`, all saved.

One more hook went in the same list: a ticket can't be marked **collected** before it has a price. That's a rule across two fields, and the config's validation works one field at a time:

```ts
({ data, previousDoc }) => {
  const status = data.status ?? previousDoc?.status
  const total = data.total ?? previousDoc?.total
  if (status === 'collected' && !total)
    throw new ValidationError('tickets', [{ field: 'status', message: 'Add the parts or labour before it is collected' }])
  return data
},
```

On an update, `data` is already the whole document as it will be saved, so `previousDoc` is only a fallback here. (The hooks guide said `data` held only the changes until 1.62.0. That was the docs: 1.61.6 already passed the whole document, I checked.) The computed `total` is already in `data` when `beforeChange` runs. I checked: a new ticket with labour 250 and status collected was saved.

The order of the hooks matters. With the numbering hook first, a refused save had already taken a number: the next ticket was `0009`, and `0008` was gone. With the rule first, a refused save took none. A save that fails later, in the database, still leaves a gap. If your accountant needs numbers without gaps, a counter outside the transaction can't promise that.

The admin shows the hook's error beside the field, like its own:

![The edit page of ticket R-2612-0006, a Lenovo ThinkPad for Dao with no parts and no labour. Status has been set to "collected" and saved. A toast says "Please fix the highlighted fields." A red box at the top says "Fix 1 field(s) before saving:" and links Status to "Add the parts or labour before it is collected", and the same message is in red under the Status field. On the right, under Details, the Number field shows R-2612-0006, greyed out.](/images/blog/escape-hatches/edit-error.png)

In the Thai admin, everything around it was Thai, and my message stayed in English. An error carries one `message` string. Only the built-in checks carry a rule the admin can translate. Since 1.64.1 `unique` is one of them, whether the check before the write or the database caught it, and the Thai admin says มีรายการอื่นใช้ค่านี้แล้ว (from its translations: no screen here shows a unique error). If your editors read Thai, write your own messages in Thai.

## 3. Hatch 2: an access rule with a `where`

Technicians should see only their own tickets. A `true` or `false` can't say that. An access function that returns a `where` can:

```ts
const ownTickets = ({ user }) =>
  !user ? false : user.role === 'admin' ? true : { technician: { equals: user.id } }

access: { read: ownTickets, update: ownTickets, create: isStaff, delete: isAdmin },
```

Signed in as Nok, over REST:

```
GET /tickets as Nok: 200 totalDocs 4 R-2612-0010 (tech 2), R-2612-0005 (tech 2), R-2612-0003 (tech 2), R-2612-0001 (tech 2)
GET /tickets/2 (Ploy's) as Nok: 404 {"errors":[{"message":"No document with id \"2\" in \"tickets\"","code":"NOT_FOUND"}]}
PATCH /tickets/2 as Nok: 404
GET /tickets?where[technician][equals]=3 as Nok: 200 totalDocs 0
```

A ticket he can't read answers `404`, the same as one that doesn't exist. And the admin is just another client of the same API, so his list has his tickets and nothing else (the screenshot is from a little later, after one more ticket of his):

![The Tickets list in the admin, signed in as Nok (NO in the corner). "5 items": R-2612-0012, 0005, 0003, 0010 and 0001, all with technician nok@example.test, statuses repairing and collected, and totals. The menu has only Tickets, 5. There is no Workshop report.](/images/blog/escape-hatches/nok-list.png)

Then I found a hole. Nok may update his own tickets, so he can change the technician on one:

```
PATCH /tickets/5 {technician: 3} as Nok: 200 3
GET /tickets/5 as Nok afterwards: 404
```

A `where` on `update` checks the document as it is, not as it will be. He handed his ticket to Ploy, and it vanished from his list. The fix is field access on `technician`: anyone on the team sets it on a new ticket, only an admin changes it later.

```ts
access: { create: () => true, update: ({ user }) => user?.role === 'admin' },
```

The same request then answered `200` with the technician still `2`. A field you may not update is ignored, not refused.

The other half of this hatch is a trap. The Local API trusts your code, so access rules apply only when you ask for them:

```ts
await cms.count('tickets')                                      // 8
await cms.count('tickets', { user: nok, overrideAccess: false }) // 4
```

Every hatch below gets `cms`. Each time, you decide whether it acts for the system or for the person asking.

## 4. Hatch 3: a public page from the site's root

Customers want to check whether their phone is ready, without an account. Tickets aren't public, and shouldn't be: they hold names and phone numbers. So I wrote one endpoint that reads one ticket on purpose and shows four fields. `root: true` serves it from the site's root instead of under `/api/cms`:

```ts
{
  path: '/status/:number',
  method: 'get',
  root: true,
  handler: async ({ params, url, cms }) => {
    const phone = url.searchParams.get('phone') ?? ''
    const { docs } = await cms.find('tickets', { where: { number: { equals: params.number } }, limit: 1, depth: 0 })
    const ticket = docs[0]
    // The last four digits of the phone number, so ticket numbers can't be walked through.
    if (!ticket || phone.length < 4 || !String(ticket.phone).endsWith(phone))
      return Response.json({ error: 'No ticket with that number and phone' }, { status: 404 })
    return { number: ticket.number, device: ticket.device, status: ticket.status, total: ticket.total }
  },
},
```

```
$ curl -i "http://localhost:4127/status/R-2612-0001?phone=5671"
HTTP/1.1 200 OK
cache-control: no-store
content-type: application/json; charset=utf-8
…
{"number":"R-2612-0001","device":"iPhone 13, cracked screen","status":"collected","total":3700}
```

A wrong phone and a missing phone both got `404` with the same message. `POST` got `405` with `allow: GET`. `GET /api/cms/tickets` as a visitor still got `401`.

This is "going around access rules" from the guide, and it's visible in the code: `cms.find` without a user. That's the point. But four digits aren't much. I sent 320 guesses from one address:

```
 293 404
  27 429
HTTP/1.1 429 Too Many Requests
retry-after: 37
```

Root endpoints count against the same rate limit as the API: 300 requests a minute per IP by default. That slows guessing down. It doesn't stop it: 10,000 four-digit endings take about half an hour from one address. For real customer data I'd send a long random token in the SMS instead.

Root endpoints are served by the standalone server (`easy-cms serve`) only. In a Nuxt or Next.js app, the app owns its root, and you write this as one of your own routes, calling the same Local API.

## 5. Hatches 4 and 5: a report endpoint, with SQL inside

The owner wants a monthly view: tickets per technician, how many are still open, revenue from collected tickets, and which parts get used most.

The Local API has `cms.aggregate`, in the reference but not yet in the guide. It sums or averages one number field:

```ts
for (const tech of techs) {
  const revenue = await cms.aggregate('tickets', {
    sum: 'total',
    where: { technician: { equals: tech.id }, status: { equals: 'collected' } },
  })
}
// Ploy 3890, Nok 6390

await cms.aggregate('tickets', { sum: 'parts.cost' })
// QueryError "parts.cost" of "tickets" is not a top-level number field
```

That's one query per technician, and nothing inside array rows. No grouping, no join to the users' names. This is the case the guide gives `` cms.sql`…` `` for. I put it in an endpoint of my own, with `access` checked before the handler runs:

```ts
{
  path: '/workshop/report',
  method: 'get',
  access: ({ user }) => user?.role === 'admin',
  handler: async ({ cms }) => {
    const since = new Date(Date.now() - 30 * 86400_000).toISOString()
    const technicians = await cms.sql`
      select u.name as technician,
             count(*) as tickets,
             sum(case when t.status in ('received', 'repairing') then 1 else 0 end) as open,
             sum(case when t.status = 'collected' then t.total end) as revenue
      from ecms_tickets t
      left join ecms_users u on u.id = t.technician
      where t.created_at >= ${since}
      group by u.name
      order by revenue desc`
    const parts = await cms.sql`
      select p.name as part, count(*) as used, sum(p.cost) as cost
      from ecms_tickets_parts p
      group by p.name
      order by used desc
      limit 5`
    return { since, technicians, parts }
  },
},
```

The first call failed. On 1.61.6 the answer was the SQL and its parameters, and nothing about why:

```
500 {"errors":[{"message":"Failed query: \n          select p.name as part, count(*) as used, sum(p.cost) as cost\n          from ecms_tickets_parts p\n …\nparams: ","code":"INTERNAL_SERVER_ERROR"}]}
```

On 1.64.1 the same call ends with the database's reason, after an arrow:

```
500 {"errors":[{"message":"Failed query: \n          select p.name as part, count(*) as used, sum(p.cost) as cost\n          from ecms_tickets_parts p\n …\nparams:  → SQLITE_ERROR: no such table: ecms_tickets_parts","code":"INTERNAL_SERVER_ERROR"}]}
```

The server's log line has the same reason: `REST request failed: Failed query: … → SQLITE_ERROR: no such table: ecms_tickets_parts`. On 1.61.6 the log stopped at `params:` too.

The guide says tables are named with the prefix and the collection, and columns are field names in snake_case. It doesn't say where array rows go. I asked SQLite:

```
$ sqlite3 cms.db ".schema ecms_tickets__parts"
CREATE TABLE `ecms_tickets__parts` (
	`id` text PRIMARY KEY NOT NULL,
	`_parent_id` integer NOT NULL,
	`_order` integer NOT NULL,
	`name` text,
	`cost` real
);
```

Two underscores, and a `_parent_id` back to the ticket. Note that in development the failed SQL, and on 1.64.1 the database's reason, came back to the client in full. In production a `500` still only says "Internal Server Error": I checked on 1.64.1 with `NODE_ENV=production`. The reason is in the server's log, where only you see it. With the table fixed, and the parts joined to tickets for the same 30 days:

```json
{
  "since": "2026-11-10T02:45:12.264Z",
  "technicians": [
    { "technician": "Nok", "tickets": 5, "open": 1, "revenue": 6390 },
    { "technician": "Ploy", "tickets": 5, "open": 3, "revenue": 3890 },
    { "technician": null, "tickets": 1, "open": 1, "revenue": null }
  ],
  "parts": [
    { "part": "Battery iPhone 11", "used": 3, "cost": 2670 },
    { "part": "iPhone 13 screen", "used": 2, "cost": 6400 },
    …
  ]
}
```

As Nok, the same endpoint answered `403`. That `access` line is doing all the work. `cms.sql` goes around access rules, hooks, validation and versions, so the query would hand Ploy's revenue to anyone. Endpoint `access` has to return `true`: it can't return a `where` the way collection rules can.

What going to SQL costs:

- **You're writing against internals.** `ecms_tickets__parts` and `_parent_id` aren't in the guide. Easy CMS's versioning promise covers the Local API, REST and the config, and lists `cms.db` and `@easy-cms/drizzle` as not covered. It doesn't name table layout either way. After an upgrade, `easy-cms migrate:create upgrade` shows you what changed in the schema. Nothing checks your SQL strings, so keep a test that runs each one.
- **It's your database's dialect.** `order by revenue desc` put the `null` row last on SQLite. Postgres puts nulls first in a descending sort. If you might move to Postgres, test there too (not run here).
- **The types are a promise you make.** `cms.sql<{ revenue: number }>` is a cast, not a check.

## 6. Hatch 6: an admin page of my own

The report should live in the admin, not in a JSON response. `admin.pages` adds a page at `/admin/p/<path>`, drawn by a Web Component:

```ts
admin: {
  modules: ['./admin/workshop.js'],
  pages: [
    {
      path: 'workshop-report',
      label: { en: 'Workshop report', th: 'รายงานร้านซ่อม' },
      icon: 'chart-column',
      component: 'shop-workshop-report',
      access: ({ user }) => user.role === 'admin',
    },
  ],
},
```

`admin/workshop.js` is 86 lines of plain JavaScript and no framework. The admin draws the header, and the element draws the rest. It gets `api()`, which calls the REST API as whoever is signed in, and `uiLocale`, so it can choose its own words:

```js
set api(fn) {
  if (this.#loaded) return
  this.#loaded = true
  fn('GET', '/workshop/report').then((data) => {
    this.#data = data
    this.render()
  })
}
```

It uses the admin's CSS variables (`--surface`, `--border`, `--text-muted`), so it matches without importing anything:

![The admin's Workshop report page, signed in as the admin, under Content in the menu beside Tickets (11). "Tickets opened in the last 30 days, by technician. Revenue counts collected tickets." A table: Nok, 5 tickets, 1 still open, ฿6,390; Ploy, 5, 3, ฿3,890; Not assigned, 1, 1, no revenue. Below, "Parts used most": Battery iPhone 11 used 3 times, ฿2,670; iPhone 13 screen 2, ฿6,400; iPhone 11 screen 1, ฿2,100; USB-C board 1, ฿1,800; Joy-Con stick 1, ฿350.](/images/blog/escape-hatches/report.png)

The Thai admin shows my Thai label in the menu and the header, and the component switched its own words:

![The same page in the Thai admin: the menu says เนื้อหา with Tickets and รายงานร้านซ่อม, the title is รายงานร้านซ่อม, and the table headings read ช่าง, งานซ่อม, ยังไม่เสร็จ, รายได้, with ยังไม่มอบหมาย for the unassigned ticket, then อะไหล่ที่ใช้บ่อย with อะไหล่, ใช้ไป, ต้นทุน.](/images/blog/escape-hatches/report.th.png)

Nok's menu, in the screenshot in section 3, has no Workshop report. The page's `access` is checked on the server, and it only hides the page. The guide says to check again in the endpoint that gives it data, and the `403` above is that check.

Here is where each of the six plugs in:

![Three columns. Left: a request (who asks, then the rate limit), then my endpoint /workshop/report (4) with access checked first, true or false and never a where, and cms.sql inside (5); the root endpoint /status/:number (3), outside /api/cms, standalone only, reading tickets as the system; or the built-in POST /tickets. Middle, a save: collection access (2) returning { technician: { equals: user.id } }; field access dropping number and a tech's technician; beforeValidate, the computed total, validation and the unique check; beforeChange (1) with the collected-needs-a-price rule and the number from my counter table; then the insert, afterChange, webhooks and realtime. Right: the database with ecms_tickets, ecms_tickets__parts and my ticket_counters; a red box saying cms.sql goes around access rules, hooks, validation, versions and webhooks, and table names are Easy CMS's internals; and the admin page (6), a Web Component whose api() calls endpoint 4 as the signed-in admin. A note: the Local API from your own code skips collection and field access unless you pass { user, overrideAccess: false }; hooks and validation still run.](/images/blog/escape-hatches/diagram-1.png)

## 7. What you can't escape

Hatches let you add code next to Easy CMS. They don't let you change Easy CMS itself. These are the limits I hit or checked in the code:

- **The order of a save.** Your code runs at fixed points. A `beforeChange` hook can't join the insert's transaction, so "read, then write" in a hook can always race. Since 1.64.1 the loser of a race on a `unique` field gets a `400` on that field instead of a `500`, but its save is still refused. Use one SQL statement, as in section 2. Or, from your own code, wrap the whole save in `cms.transaction()`, which saves from the admin and REST don't get.
- **The table layout.** Easy CMS creates and changes every `ecms_` table from your config. You can read them and add your own tables beside them. You can't choose how an array is stored.
- **The query language.** `where` can't look inside a related document (`technician.name`). `aggregate` is a sum or an average of one top-level number. Anything more is SQL, with the costs above.
- **Error messages.** A hook's error is one string, in one language.
- **The admin's own screens.** You can add pages, panels, field inputs, list layouts and a whole edit form of your own (`admin.edit.component`, new in 1.61). You can't patch the built-in list, the settings or the login page. Past that point the guide's last hatch is `admin: { enabled: false }` and an admin you build yourself, on the same REST API.
- **The database.** SQLite and Postgres are the adapters there are. The `Database` interface an adapter implements has about 25 members, migrations included. It's an interface, but in practice it's not a hatch. Storage is different: a `StorageAdapter` is `put`, `get` and `delete` (plus optional extras), and writing your own is a reasonable afternoon (not run).

## 8. How to leave

The other way out is leaving entirely. What can you take with you?

**Each collection as CSV**, from the list's **Export CSV** button or over REST:

```
GET /api/cms/tickets/export.csv?columns=all&headers=names
200 text/csv; charset=utf-8 attachment; filename="tickets-2026-12-10.csv"
id,number,device,customer,phone,technician,status,parts,labour,total,createdAt,updatedAt
1,R-2612-0001,"iPhone 13, cracked screen",Somchai,081-234-5671,nok@example.test,collected,"[{""id"":""cab8…"",""name"":""iPhone 13 screen"",""cost"":3200}]",500,3700,…
```

That's good for a spreadsheet, but lossy for a move: the relationship comes out as the user's title (the email), not the id. Arrays come out as JSON in a cell.

**The whole database**, as one SQLite file, while the server runs:

```
$ npx easy-cms backup ../leave/repair-shop.db
Backed up the database to …/leave/repair-shop.db
```

It's a plain SQLite file. No Easy CMS is needed to read it:

```
$ sqlite3 -header -column repair-shop.db "select t.number, t.device, u.email as technician, t.status, p.name as part, p.cost
    from ecms_tickets t left join ecms_users u on u.id = t.technician
    left join ecms_tickets__parts p on p._parent_id = t.id order by t.number, p._order limit 6"
number       device                      technician         status     part               cost
-----------  --------------------------  -----------------  ---------  -----------------  ------
R-2612-0001  iPhone 13, cracked screen   nok@example.test   collected  iPhone 13 screen   3200.0
R-2612-0002  MacBook Air 2020, no power  ploy@example.test  collected  USB-C board        1800.0
R-2612-0003  Samsung A54, battery        nok@example.test   collected  Battery A54        950.0
R-2612-0004  iPad 9, charging port       ploy@example.test  repairing
R-2612-0005  iPhone 11, battery          nok@example.test   collected  Battery iPhone 11  890.0
R-2612-0006  Lenovo ThinkPad, keyboard                      received
```

My `ticket_counters` table was in it too, because SQLite copies the whole file. On Postgres it's different (not run): a backup is your data copied into a new SQLite file, table by table, and the code copies only Easy CMS's own tables. Tables of your own need `pg_dump`. The file also holds password hashes, so keep it as safe as the database.

To move between SQLite and Postgres without leaving, there's `easy-cms copy`, which also copies only Easy CMS's tables. Uploaded files are never in a backup. They're plain files in `uploads/` or your bucket. Either way, your data is in ordinary tables with readable names, in a database you run.

## What this doesn't cover

- **Custom field types** (`defineFieldType()`) and **field components** (`admin.component`, `admin.after`): an input of your own for one field. [Screens of your own](/blog/admin-screens-of-your-own) has a filter, a list layout, a button and an edit form.
- **Jobs, events, actions and CLI commands:** the rest of the guide's server table. They all get the same `cms`, with the same `overrideAccess` question.
- **Hooks with `outbox: true`**, which run after the response and are retried. [Webhooks that survive restarts](/blog/webhooks-that-survive-restarts) covers it.
- **A plugin.** Everything here could be wrapped in `(config) => config` to use in a second shop. I kept it in one config file.

## The whole thing

1. Check the config first. A total is a computed field, not a hook.
2. **Hook:** `beforeChange` for values that depend on other documents. Hooks run outside the insert's transaction, so take shared numbers in one SQL statement, from a table of your own made with `migrate:create --empty`. A `unique` field catches a clash, as a `400` since 1.64.1, but it can't prevent one. Put rules that refuse a save before hooks that use something up.
3. **Access with `where`:** one function gives each technician their own tickets everywhere: REST, the admin, filters. A `where` checks the document as it is, so close fields like `technician` with field access.
4. **Root endpoint:** a public page that reads private data on purpose. Show only what it needs to. The rate limit slows guessing but doesn't stop it.
5. **Endpoint + `cms.sql`:** for grouping and joins the Local API can't do. Check `access` yourself, because SQL skips every rule. Array rows live in `<prefix><collection>__<field>`, which the guide doesn't say. Test your SQL on each upgrade and on each database you use.
6. **Admin page:** a plain Web Component with `api()`, `uiLocale` and the admin's CSS variables. Its `access` only hides it.
7. **Leaving:** CSV per collection for people, `easy-cms backup` for everything, as a SQLite file any tool can open. Uploads and, on Postgres, your own tables need their own backups.
