---
title: "A booking system for a salon from an empty config: services, staff and bookings that can't overlap"
slug: booking-system
language: en
category: Guide
publishedAt: 2027-01-05
coverText: "no double booking"
excerpt: "The back office of a salon or clinic built step by step in one Easy CMS config, then made to refuse double bookings. A hook gives the front desk a clear message, a SQLite trigger holds when twenty requests arrive at once, and I list what a real clinic still needs."
---
A salon or a small clinic needs a few things from its back office. A list of services with their length and price. The staff, and what each of them does. Bookings that customers make from the website, which the front desk confirms. And one rule that matters more than all the rest: **one person can't be in two chairs at once.**

Easy CMS has a guide, [Build a booking system](https://easycms.dev/guide/build-a-booking-system), that builds this back office from an empty config in seven steps. I followed it on Easy CMS 1.61.3 (the calendar screenshots are from 1.61.4, see section 5), then tried to book the same stylist twice. It let me. This post is the guide's path, the check I added, what happened when twenty requests arrived at the same moment, and what a real clinic would still want.

Everything below I ran on 8 December 2026 on my laptop. The outputs are copied from that run.

## 1. An empty project and three collections

```bash
npm create easy-cms@latest salon -- --db sqlite --yes
cd salon
```

That gives a standalone server on a SQLite file, with an example `posts` collection. I replaced the whole config with the guide's first step: services with a length in minutes, staff who do some of those services, and bookings.

```ts
collections: [
  {
    slug: 'services',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'minutes', type: 'number', required: true, min: 15 },
      { name: 'price', type: 'number', min: 0 },
    ],
  },
  {
    slug: 'staff',
    useAsTitle: 'name',
    fields: [
      { name: 'name', type: 'text', required: true },
      { name: 'services', type: 'relationship', to: 'services', hasMany: true },
    ],
  },
  {
    slug: 'bookings',
    useAsTitle: 'customer',
    fields: [
      { name: 'customer', type: 'text', required: true },
      { name: 'phone', type: 'text', required: true },
      { name: 'service', type: 'relationship', to: 'services', required: true },
      { name: 'staff', type: 'relationship', to: 'staff' },
      { name: 'startsAt', type: 'date', required: true },
      {
        name: 'status',
        type: 'select',
        options: ['requested', 'confirmed', 'done', 'cancelled'],
        defaultValue: 'requested',
      },
      { name: 'notes', type: 'textarea' },
    ],
  },
],
```

`npm run dev -- --port 4102` pushed the schema (42 statements), and I created an admin with `npx easy-cms admin:create`. At this point everything needs a sign-in, so a booking from the website is refused:

```
POST /api/cms/bookings → 401 {"errors":[{"message":"You must be logged in","code":"UNAUTHORIZED"}]}
```

## 2. Anyone may book; only staff see the bookings

Step 2 opens three doors. Anyone may read services and staff, so the site's form can list them. Anyone may create a booking. Only signed-in staff may read bookings:

```ts
{ slug: 'services', access: { read: () => true }, /* … */ },
{ slug: 'staff', access: { read: () => true }, /* … */ },
{
  slug: 'bookings',
  access: { create: () => true, read: ({ user }) => !!user },
  // …
},
```

Without signing in, `POST /api/cms/bookings` now answers 201, and `GET /api/cms/bookings` still answers 401. The guide says a new booking starts as `requested`. It does, unless the request says otherwise. I sent one with `"status": "confirmed"` and no session, and it was saved as confirmed. A public form shouldn't be able to confirm itself, so I gave the field its own access rule:

```ts
{
  name: 'status',
  type: 'select',
  options: ['requested', 'confirmed', 'done', 'cancelled'],
  defaultValue: 'requested',
  // The public form can't book itself in as confirmed.
  access: { create: ({ user }) => !!user },
},
```

A field the caller may not set is dropped from the input, so the same request now gives a `requested` booking. Staff can still change it after that, since `update` isn't restricted.

## 3. The admin a salon can use

Steps 3 to 7 of the guide don't change the data. They turn a generic admin into the salon's:

- `timeZone: 'Asia/Bangkok'` and `admin.calendar` on bookings: a **Calendar** beside the list, in the salon's time whatever the browser's zone.
- A brand (Lotus Salon), and a menu by work: **Bookings**, then **Services & staff**, with Thai labels.
- A `reception` role, and a saved view, **To confirm**: requests from today on, earliest first.
- A dashboard: **To confirm**, **Coming up**, **Done this month** (owner only) and **Queue from today**.
- `admin.home`: reception lands on today's calendar after signing in.

I pasted in the guide's whole config at this point, and the dev server reloaded it on save. With a few services, two staff and ten bookings, the owner's dashboard looked like this:

![The Lotus Salon dashboard for the admin. Stat cards: To confirm 5, Coming up 9, Done this month 1. Below, "Queue from today" lists bookings with their time, service, staff and status: Pim Arun, 8 Dec 2026, 10:00, Haircut, Sam Rivera, confirmed; Ann Lee, 13:00, Colour, Maya Chen, requested; Tom Baker, 15:30, Head massage, Sam Rivera, requested; and five more. A yellow "Needs attention" box says email is not set up.](/images/blog/booking-system/dashboard.png)

The numbers are counted by the database with the `where` from the config, and `$today` is midnight in `timeZone`, so "today" is the salon's today. The yellow box is the admin noticing that this site can't send email yet; it goes away once a provider is set up.

Signed in as `reception@example.test`, I landed on `/admin/collections/bookings?calendar=day&date=2026-12-08`, today's day view. That works. The day grid starts at 00:00, though, so the first screen of a salon's day is ten empty hours; the bookings are below.

The [CRM tutorial](/blog/crm-from-one-file) covers boards, views and per-role dashboards in more depth, so I'll stop there. The interesting part of a booking system is the rule.

## 4. Booking the same stylist twice

With the guide's whole config in place, I booked Sam for a haircut at 10:00, then booked Sam again at 10:00 for someone else, both without signing in:

```
POST /api/cms/bookings  {"customer":"Pim Arun", "service":2, "staff":2, "startsAt":"2026-12-09T10:00:00+07:00"}  → 201
POST /api/cms/bookings  {"customer":"Tom Baker", "service":2, "staff":2, "startsAt":"2026-12-09T10:00:00+07:00", "status":"confirmed"}  → 201
```

Both saved, and the second one confirmed itself: I hadn't added the `status` rule yet. Nothing in the guide or the template stops this, and nothing in Easy CMS could: it doesn't know what a booking is. `unique` on a field wouldn't help either. Two bookings at 10:00 and 10:30 don't share a value, they share time.

So the rule has to be written. It needs two things the guide's config doesn't have: when a booking ends, and a place to check.

## 5. When a booking ends, and the check

A booking ends when its service does: a 45-minute haircut at 10:00 ends at 10:45. I added an `endsAt` field that nobody types in:

```ts
// Set by the hook below; shown, never typed in.
{ name: 'endsAt', type: 'date', access: { update: () => false } },
```

`update: () => false` makes it read-only in the admin and ignored in requests. The calendar takes it too, `calendar: { start: 'startsAt', end: 'endsAt', color: 'status' }`, so a two-hour colour is drawn two hours long.

Then a `beforeChange` hook on bookings. It runs after the fields are validated and before the save, for every way in: the site's REST call, the admin's form, a drag in the calendar, your own server code.

```ts
import { type BeforeChangeHook, defineConfig, ValidationError } from '@easy-cms/core'

const idOf = (v: unknown) => (v && typeof v === 'object' ? (v as { id: number }).id : (v as number))
const timeZone = 'Asia/Bangkok'
const hhmm = (iso: unknown) =>
  new Date(String(iso)).toLocaleTimeString('en-GB', { timeZone, hour: '2-digit', minute: '2-digit' })

// One booking per staff member at a time. Works out when the booking ends from the service's
// length, and refuses it if it overlaps another of theirs that isn't cancelled.
const noOverlap: BeforeChangeHook = async ({ data, previousDoc, cms }) => {
  const booking = { ...previousDoc, ...data }
  const service = await cms.findById('services', idOf(booking.service), { depth: 0 })
  const start = new Date(String(booking.startsAt))
  const end = new Date(start.getTime() + Number(service?.minutes) * 60_000)
  if (booking.staff && booking.status !== 'cancelled') {
    const { docs } = await cms.find('bookings', {
      where: {
        staff: { equals: idOf(booking.staff) },
        status: { not_equals: 'cancelled' },
        startsAt: { lt: end.toISOString() },
        endsAt: { gt: start.toISOString() },
        ...(previousDoc ? { id: { not_equals: previousDoc.id } } : {}),
      },
      limit: 1,
    })
    const other = docs[0]
    if (other) {
      const who = (other.staff as { name: string }).name
      throw new ValidationError('bookings', [
        { field: 'startsAt', message: `${who} is booked from ${hhmm(other.startsAt)} to ${hhmm(other.endsAt)}` },
      ])
    }
  }
  return { ...data, endsAt: end.toISOString() }
}
```

and on the collection, `hooks: { beforeChange: [noOverlap] }`, with `timeZone` passed to `defineConfig` so the config and the message use the same zone.

Two bookings overlap when each starts before the other ends. That's the whole `where`: same staff member, not cancelled, `startsAt < end` and `endsAt > start`. A booking that ends at 10:45 doesn't clash with one that starts at 10:45, because the comparisons are strict. On an update, the hook leaves out the booking itself, and reads the fields that didn't change from `previousDoc`.

The same requests as before, Sam with a haircut from 10:00:

```
Tom, head massage, Sam, 10:30 → 400 {"errors":[{"message":"Sam Rivera is booked from 10:00 to 10:45","field":"startsAt","code":"VALIDATION_ERROR"}]}
Tom, head massage, Sam, 10:45 → 201
```

The message names the field, so the admin puts it under **Starts at**. I opened a booking, moved it to 16:15, into Sam's 16:00 haircut, and pressed **Save**:

![The edit page of Jin Park's booking. A red box at the top says "Fix 1 field(s) before saving: Starts at: Sam Rivera is booked from 16:00 to 16:45". The Starts at input, 09/12/2026 16:15, has a red border and the same message below it. Ends at shows 17:30, greyed out. A message at the top reads "Please fix the highlighted fields."](/images/blog/booking-system/overlap-error.png)

Then I checked the cases around it, over REST as the admin:

```
PATCH /bookings/11  {"startsAt": "…16:15+07:00"}   → 400 Sam Rivera is booked from 16:00 to 16:45
PATCH /bookings/10  {"status": "cancelled"}         → 200   (the 16:00 haircut)
PATCH /bookings/11  {"startsAt": "…16:15+07:00"}   → 200   (the slot is free now)
PATCH /bookings/10  {"status": "confirmed"}         → 400 Sam Rivera is booked from 16:15 to 17:00
PATCH /bookings/11  {"endsAt": "…"}                 → 200, endsAt unchanged
```

A cancelled booking frees its time, and bringing it back checks again. The last one is the error a front desk will meet when a customer who cancelled calls back. The message sits under **Starts at**, not **Status**, which is a little odd but says what's wrong.

The calendar shows the week with real lengths now. Two of Sam's bookings on the 9th sit end to end, 16:00 to 16:45 and 16:45 to 17:30:

![The Bookings calendar in week view, 7 to 13 December 2026, from 07:00. Each booking is a block as long as its service: Mali Srisuk 11:00–13:00 and Ann Lee 13:00–15:00 for colour, Pim Arun and Nok Suda 10:00–10:45 for haircuts. On Wednesday, Fah Chai 16:00–16:45 is followed by Jin Park 16:45–17:30. Colours follow the status: green confirmed, blue requested, orange done, pink cancelled.](/images/blog/booking-system/week.png)

And the agenda, with the day card beside it:

![The Bookings calendar in agenda view for the same week, time zone Indochina Time (GMT+7), with each booking's start and end: Monday 11:00–11:30 Lukas Weber; Tuesday 10:00–10:45 Pim Arun, 13:00–15:00 Ann Lee, 15:30–16:00 Tom Baker; Wednesday 10:00–10:45 Nok Suda, 11:00–13:00 Mali Srisuk, 16:00–16:45 Fah Chai, 16:45–17:30 Jin Park. The day card for Wednesday 9 December lists the same four with their times, and a "New on this day" button.](/images/blog/booking-system/calendar.png)

This screenshot is from 1.61.4. On 1.61.3 the day card showed a grey "Draft" badge under each of those four, though bookings have no drafts. The calendar took the collection's own `status` field for the drafts status. 1.61.4 fixes it; more at the end.

## 6. Two at the same moment

A check that reads, then writes, has a gap: two requests can both read "free", then both write. Two customers on the website picking the same last slot of a Saturday is exactly that. So I tested it: twenty anonymous requests for Sam at 13:00, sent at once with `Promise.all`.

```
2026-12-14: 1 × 201, 19 × 400
2026-12-15: 1 × 201, 19 × 400
2026-12-16: 1 × 201, 19 × 400
```

Every run, one booking and nineteen clear refusals. That looks like a guarantee. It isn't, and it took reading the code to see why.

The guide says it plainly: hooks run outside the database transaction. Between my hook's `find` and the insert, nothing is locked. What saved me is the SQLite driver. `@libsql/client` on a local file runs each statement synchronously behind an `async` function, so a request that does no real I/O between the check and the insert runs to its end before Node starts the next one. The requests were never interleaved.

Anything that does real waiting changes that: a Postgres database over the network, an HTTP call in a hook, a second server process on the same file. To stand in for that, I added one line to the hook, a 50 ms wait after the `find`:

```ts
await new Promise((r) => setTimeout(r, 50)) // a round trip, as to a database server
```

```
2026-12-21: 20 × 201, 0 × 400
2026-12-22: 20 × 201, 0 × 400
```

Twenty bookings for one stylist at one time. The hook is the right place for the message, and not enough as the guarantee.

A state machine, like the CRM's pipeline, wouldn't help here either. It guards one document's moves with a compare-and-set on that document's row. An overlap is between two different rows, and the new one doesn't exist yet.

![Left, the data: services with minutes, staff, and bookings with startsAt, endsAt and status. Middle, every way in (the site's form over REST, the admin form, a calendar drag, the Local API) goes through validation, then the beforeChange hook noOverlap, which sets endsAt from the service's minutes and looks for the same staff, not cancelled, with startsAt before the end and endsAt after the start; if it finds one, 400 VALIDATION_ERROR "Sam Rivera is booked from 16:00 to 16:45" under Starts at. Right, the hook runs outside the transaction, so two requests can both find nothing: with a 50 ms wait, 20 of 20 got in. A SQLite trigger on INSERT and UPDATE raises an error if the row overlaps; with it, the same race gives 1 × 201 and 19 × 500. On Postgres, an exclusion constraint does the same.](/images/blog/booking-system/diagram-1.png)

## 7. A guarantee in the database

The place where "check, then write" can't be split is inside the write itself. In SQLite that's a trigger: it runs as part of the `INSERT`, while the database holds its one write lock, so no other write can come between the check and the row. Easy CMS lets you add your own SQL as a migration:

```bash
npx easy-cms migrate:create init                    # the schema, if you haven't yet
npx easy-cms migrate:create no-double-booking --empty
```

The second command writes an empty `…_no_double_booking.sql`. I filled it in:

```sql
CREATE TRIGGER bookings_no_overlap_insert
BEFORE INSERT ON ecms_bookings
WHEN NEW.staff IS NOT NULL AND NEW.status IS NOT 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'bookings: overlaps another booking of this staff member')
  WHERE EXISTS (
    SELECT 1 FROM ecms_bookings b
    WHERE b.staff = NEW.staff AND b.status IS NOT 'cancelled'
      AND b.starts_at < NEW.ends_at AND b.ends_at > NEW.starts_at
  );
END;
--> statement-breakpoint
CREATE TRIGGER bookings_no_overlap_update
BEFORE UPDATE OF staff, starts_at, ends_at, status ON ecms_bookings
WHEN NEW.staff IS NOT NULL AND NEW.status IS NOT 'cancelled'
BEGIN
  SELECT RAISE(ABORT, 'bookings: overlaps another booking of this staff member')
  WHERE EXISTS (
    SELECT 1 FROM ecms_bookings b
    WHERE b.staff = NEW.staff AND b.id <> NEW.id AND b.status IS NOT 'cancelled'
      AND b.starts_at < NEW.ends_at AND b.ends_at > NEW.starts_at
  );
END;
```

Dates are stored as ISO strings in UTC, all in the same format, so comparing them as text compares them as times. On a fresh database, `npx easy-cms migrate` printed `Applied 2 migration(s).`, and an overlapping insert straight into SQLite was refused:

```
Error: stepping, bookings: overlaps another booking of this staff member (19)
```

In development the schema is pushed rather than migrated, so on my dev database I ran the same SQL once with `sqlite3`. Two later schema pushes, adding and removing a field on bookings, left the triggers in place.

The same race, with the 50 ms wait still in the hook:

```
2026-12-23: 1 × 201, 0 × 400, other: 500 × 19
2026-12-24: 1 × 201, 0 × 400, other: 500 × 19
```

One booking, always. The other nineteen get a 500, because Easy CMS doesn't know what the trigger's error means. I ran the server with `NODE_ENV=production` to see what a customer's browser would get:

```json
{"errors":[{"message":"Internal Server Error","code":"INTERNAL_SERVER_ERROR"}]}
```

That's the trade. The hook answers nearly every clash with a sentence the front desk can read. The trigger catches the rare one that slips past, with a generic error the booking form should turn into "That time was just taken, please pick another." Without the delay, on one SQLite server, I never saw the 500 at all.

Two cautions. The server log for those 500s shows the failed `insert` with its values, including the customer's name and phone, and not the trigger's message. And Easy CMS only manages its own tables' columns; if a future config change made it rebuild `ecms_bookings`, check the triggers are still there (`select name from sqlite_master where type = 'trigger'`).

On Postgres, the same guarantee is an exclusion constraint, `EXCLUDE USING gist (staff WITH =, tstzrange(starts_at, ends_at) WITH &&)` with the `btree_gist` extension, written the same way in a `--empty` migration. I didn't run that here.

## The shortcut: the template

The guide's whole config is also a template, and it's the same file byte for byte:

```bash
npm create easy-cms@latest my-salon -- --template booking --yes
cd my-salon && npm run seed
```

That took 46 seconds here, most of it `npm install`. The seed pushed the schema, added three services, two staff and five bookings near today ("Added 10 sample documents."), and a user per role, `admin@example.com` and `reception@example.com`. It's the quickest way to see the admin. But it's the guide's config, so it has the same gaps: no `endsAt`, no overlap check, and a public form that can confirm its own booking. Sections 2, 5 and 7 apply to it unchanged.

## What a real clinic still needs

The guide is honest about being a back office in 30 minutes. Here's what I'd add before a clinic relied on it, most of it things I tried:

- **Opening hours and shifts.** Sam accepted a haircut at 03:00. There's no notion of when the salon is open, who works on which day, or holidays. The same hook is the place: a `hours` global or a `shifts` collection, and one more `find`.
- **Staff who do the service.** Each staff member lists their services, but nothing uses that list. Maya was booked for a head massage, which she doesn't do. One more check in the hook.
- **Bookings without a staff member.** `staff` is optional, so "anyone free" bookings skip the check entirely. I booked one at the same time as Pim. Either make it required, or assign someone when confirming.
- **Time zones on the way in.** `timeZone` makes the admin, the calendar and `$today` right. It doesn't decide how the API reads a date without an offset. On my laptop (+07), `"2026-12-15T10:00"` was saved as 10:00 in Bangkok. With the server started as `TZ=UTC`, the same string became 10:00 UTC, which is 17:00 at the salon. Have the form send an offset (`+07:00`) or UTC, always.
- **Buffer time.** A colour that ends at 13:00 and a haircut at 13:00 with the same stylist are allowed. Real salons want 10 or 15 minutes to clean up; add it to `end` in the hook and the trigger.
- **Reminders and confirmations.** The guide points to an `afterChange` hook or a task for an SMS when a booking is confirmed, and a workflow that sleeps until the day before for a reminder. I didn't run either.
- **Customers.** A customer is a name and a phone on each booking, with no history, no no-show count, no consent. For a clinic in Thailand that's personal data under the PDPA; a `customers` collection with field-level access, and a retention rule, would be the start.
- **The public form itself.** Anonymous `create` invites bots. The default project's config has `rateLimit: {}` (300 requests a minute per IP); the guide's config, written from empty, has none. Put it back, and add a bot check to the form.

## What's rough

- **"Draft" on every booking in the calendar, on 1.61.3.** The day card beside the calendar showed a grey **Draft** (in Thai, **ฉบับร่าง**) under each booking. Bookings have no drafts. The calendar took any string `status` as the drafts status, and this collection's select field happens to be called `status`. 1.61.4 fixes it: the calendar keeps a status only for collections with drafts. On 1.61.3, renaming the field to `state` avoids it.
- **The overlap message stays in English in the Thai admin.** A `ValidationError` carries a plain string and hooks don't get the user's language, so the Thai front desk reads "Sam Rivera is booked from 16:00 to 16:45" under a Thai **แก้ 1 ช่องก่อนบันทึก** box.
- **The fields' labels are English in the Thai admin** too, because the guide gives the menu groups Thai labels but not the collections or fields. `label: { en: 'Starts at', th: 'เวลาเริ่ม' }` on each fixes it, and buttons like **เพิ่มBooking** would then read **เพิ่มการจอง**.

![The Bookings agenda in the Thai admin: เขตเวลา: เวลาอินโดจีน (GMT+7), the week 6–12 ธ.ค. 2569 with the same bookings and end times. The day card for วันพุธที่ 9 ธันวาคม lists each booking with its times and no badge (1.61.4). The toolbar reads ทั้งหมด, รอยืนยัน, ค้นหาจากCustomer, ตัวกรอง, Status: ทั้งหมด, รายการ and ปฏิทิน, and the button เพิ่มBooking.](/images/blog/booking-system/calendar.th.png)

## The whole thing

1. `npm create easy-cms@latest salon -- --db sqlite --yes`, then the guide's seven steps, or `--template booking` for all seven at once.
2. Give `status` an access rule, `create: ({ user }) => !!user`, so the public form can't confirm itself.
3. Add `endsAt`, read-only, and `end: 'endsAt'` on the calendar.
4. Add the `noOverlap` hook: it sets `endsAt` from the service's minutes and refuses an overlap with a message under **Starts at**.
5. Add the triggers in a `migrate:create … --empty` migration, so the database refuses what the hook can't see in time.
6. Make the booking form send dates with an offset, and turn a 500 into "that time was just taken".
7. Then the clinic's own rules: opening hours, who does what, buffers, reminders.

The hook took twenty-odd lines. Finding out it wasn't enough took twenty requests and one `setTimeout`. If you build a booking system on Easy CMS, run that test against yours before your customers do.
