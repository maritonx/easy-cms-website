---
title: "An audit log you can't quietly edit: signed rows, a gap check, and why we didn't build a hash chain"
slug: signed-audit-log
language: en
category: Engineering
publishedAt: 2027-01-19
coverText: "HMAC-SHA256"
excerpt: "How Easy CMS signs every audit entry with HMAC-SHA256, counts missing ids, and checks both every day. Why we chose that over a hash chain, what it catches when someone edits the database by hand, two holes I found while writing this, and how we closed them without a chain."
---
An audit log has one job that's harder than it sounds: when something went wrong, it has to still say what happened, even if the person who did it had access to the database.

Easy CMS has had an audit log since 0.36. Every content change, sign-in, role change and backup download gets a row: who, what, when, from which IP, and a field-level diff. That part is ordinary. This article is about the part that isn't: each row carries a signature, a daily job checks every signature and counts missing ids, and the design deliberately isn't a hash chain.

I'll show the code, then what I got when I edited the database by hand to try to hide things. On 1.61.0, two of my attempts weren't caught. Both are caught in 1.61.2, and I'll show how, and the one case that still isn't.

## Turning it on

```ts
// easy-cms.config.ts
audit: true, // or { keepDays: 365, values: true, failedLogins: 20 }
```

That adds an `audit-logs` table. It has no create, update or delete over the REST API, so `DELETE /api/cms/audit-logs/3` returns 404 even for an admin. Entries go away only one way: a daily job deletes those older than `keepDays`, oldest first.

That covers anyone going through Easy CMS. Now let's assume someone has the database itself: a leaked backup that gets restored, a DBA account, a hosting panel with phpMyAdmin-style access.

## What gets signed

Each row is signed with HMAC-SHA256 when it's written. The key is your `EASY_CMS_SECRET`, which lives in the server's environment, not in the database.

```ts
const SIGNED = [
  'action', 'target', 'doc', 'title',
  'actorId', 'actorEmail', 'via', 'ip', 'userAgent',
  'changes', 'detail', 'createdAt',
] as const

/** With `id`, the entry's id is signed too; without, as older versions did. */
private sign(row: Record<string, unknown>, secret = this.cms.config.secret, id?: ID): string {
  // The scope is signed only when there is one, so entries from before scopes stay valid.
  const values: unknown[] = SIGNED.map((key) => row[key] ?? null)
  if (typeof row.scope === 'string' && row.scope) values.push(row.scope)
  const payload = stable(values)
  return hmac(
    secret,
    id === undefined ? `audit:${payload}` : `audit:${String(id)}:${payload}`,
    'base64url',
  )
}
```

Three details matter.

**`stable()` sorts object keys.** `changes` and `detail` are JSON. Postgres stores them as `jsonb`, which reorders keys, so `JSON.stringify` of the same row would give a different string after a round trip. `stable()` writes JSON with sorted keys and drops `undefined`, so the signature survives any database.

**The `audit:` prefix** keeps this signature from being mistaken for anything else signed with the same secret, like a session or a password link.

**The `id` is signed, but only since 1.61.2.** The database assigns the id during the insert, after the signature is made. Up to 1.61.1 that meant the id wasn't signed at all. Hold on to that; it comes back later. (`updatedAt` isn't signed either; it means nothing for a row that never changes.)

Since 1.61.2, writing an entry takes two writes, and it's fail-open:

```ts
// Signed without its id first (the database assigns it), then with it: an entry copied
// over another doesn't check out. If the second write fails, the first still does.
row.signature = this.sign(row)
row.updatedAt = row.createdAt
written = (await this.cms.db.create({ collection: AUDIT_LOGS, data: row })).id
await this.cms.db.update({
  collection: AUDIT_LOGS,
  id: written,
  data: { ...row, signature: this.sign(row, this.cms.config.secret, written) },
})
// …
} catch (error) {
  this.failures++
  this.cms.logger.error(`Audit log: could not write "${entry.action}": …`)
}
```

If the insert fails, the edit that caused it still succeeds. A broken audit table shouldn't stop a newsroom from publishing. The failure is counted, logged, and shown on the admin dashboard. That's a trade-off and we chose it on purpose: a log that can block every edit becomes the thing people turn off.

## The check

```ts
async verify(): Promise<AuditVerification> {
  const invalid: ID[] = []
  let checked = 0
  let gaps = 0
  let previous: number | undefined
  for (let page = 1; ; page++) {
    const result = await this.cms.db.find({
      collection: AUDIT_LOGS, sort: ['id'], limit: 500, page,
    })
    for (const row of result.docs) {
      checked++
      if (!this.signer(row)) invalid.push(row.id)
      const id = Number(row.id)
      if (previous !== undefined && Number.isInteger(id) && id > previous + 1)
        gaps += id - previous - 1
      previous = id
    }
    if (page >= result.totalPages) break
  }
  // …records its own "audit.verify" entry and logs
  // "Audit log checked: N entries, last #X; I changed, G missing"
}
```

It walks the table in id order, 500 rows at a time. For each row it recomputes the signature with the current secret and any `previousSecrets` (so rotating the secret doesn't flag the whole history; `easy-cms audit:resign` re-signs old rows with the new one), with the row's id and, for rows written before 1.61.2, without it. And it counts holes in the id sequence. The ids are `INTEGER PRIMARY KEY AUTOINCREMENT` on SQLite and `serial` on Postgres, so they're never reused by the database itself.

It runs once a day from the scheduled jobs, after the retention delete, and from the **Check integrity** button in Settings → Audit log. Only admins of the whole site can run it. Retention deletes the oldest rows, which never creates a hole *between* two rows, so it doesn't trip the gap count.

Two small things make the check harder to fool:

1. **The check writes an entry itself.** If someone deletes the newest rows, there's nothing after them yet, so there's no hole. The check's own entry lands after the hole, and the next check sees it. Since 1.61.2 it doesn't have to wait that long; more on that below.
2. **The check writes a line to the server's log** with the last id it saw. The server's log usually lives somewhere else (journald, a log service), so it's a second record of how long the table was.

## What I got when I tried

I set up a small project on Easy CMS 1.61.0 with SQLite and `easy-cms serve`, created three posts through the API, and then went into `cms.db` with the `sqlite3` command-line tool. After 1.61.2 came out I did it all again on a fresh database for each attempt; the numbers below are from 1.61.2 unless I say otherwise.

Change who did something, and delete a row in the middle:

```sql
UPDATE ecms_audit_logs SET actor_email = 'someone@else.test' WHERE id = 3;
DELETE FROM ecms_audit_logs WHERE id = 5;
```

```json
{ "checked": 6, "invalid": [3], "gaps": 1 }
```

Both caught, with the row id of the edit, on 1.61.0 and on 1.61.2. The dashboard shows a warning too.

![Settings → Audit log on 1.61.2 after Check integrity: a red notice says "Entries changed in the database: 2. Missing: 1. Checked: 6." The list below shows two "Created Posts #1" rows, one by someone@else.test.](/images/blog/signed-audit-log/check.png)

That screenshot combines all three edits: row 3 copied over row 4, row 3's author changed, row 5 deleted. On 1.61.0 the same notice said one entry was changed. The copy is the second one, and the next section is about it.

The project's integration tests do the same thing, and CI runs them on SQLite and on Postgres: edit a row's `actorEmail`, delete another, expect `invalid` to name the first and `gaps` to be 1. Other tests delete the newest entries, copy a row over another and wind the counter back, on SQLite, on PGlite (Postgres) and in memory. Those tests are why I trust the table below for Postgres too, though I only edited SQLite by hand.

| Someone with database access… | 1.61.0 / 1.61.1 | 1.61.2 |
| --- | --- | --- |
| changes a signed field (who, what, when, the diff) | Yes, by row id | Yes, by row id |
| deletes a row between others | Yes, counted as missing | Yes, counted as missing |
| deletes the newest rows | By the check after next at the latest, if they leave the id counter alone | By the next check, if a server that saw them is still running |
| inserts a row of their own | Yes, it has no valid signature | Yes |
| copies a valid row over another row | **No** | Yes, by row id |
| deletes the newest rows and winds the id counter back | **No** | Yes, if a server that saw those ids is still running |
| has your `EASY_CMS_SECRET` too | No | No |
| empties or drops the table | Not by the check; the server's log still has the last id | Same |

The last two were known and are in the docs. The two in bold weren't. I found them while writing this, and they're fixed in 1.61.2 ([easy-cms#568](https://github.com/maritonx/easy-cms/pull/568)).

## Two things it didn't catch, until 1.61.2

**Copying a row.** Up to 1.61.1 the `id` wasn't signed. A row's signature proved its *content* was written by Easy CMS, not *where* it sat. So:

```sql
UPDATE ecms_audit_logs
SET (created_at, updated_at, action, target, doc, title, actor_id, actor_email,
     via, ip, user_agent, changes, detail, signature, scope) =
    (SELECT created_at, updated_at, action, target, doc, title, actor_id, actor_email,
            via, ip, user_agent, changes, detail, signature, scope
     FROM ecms_audit_logs WHERE id = 3)
WHERE id = 4;
```

On 1.61.0:

```json
{ "checked": 7, "invalid": [], "gaps": 0 }
```

Row 4 was "created post #2". Now it was a second copy of "created post #1", and the check was clean. One event was gone without a trace except a duplicate that nothing looked for.

On 1.61.2, the same `UPDATE`:

```json
{ "checked": 7, "invalid": [4], "gaps": 0 }
```

The copied signature is for id 3, so at id 4 it doesn't check out. That's the second write in `record()` above: the insert can't sign an id it doesn't know yet, so the row is updated with a signature that includes it. It costs one more write per entry. If that second write fails, the row keeps its first signature, which still checks out.

Rows written before 1.61.2 have only the first kind. The check accepts them, and signs each one that checks out with its id, so after one check the old history is protected the same way. Until then, an old row is rejected if its signature also appears on an earlier row (a copy), if its `createdAt` is more than 5 minutes older than a check before it (put back from an old copy of the database), or if a check already passed its id.

**Winding the counter back.** The "next check catches it" argument depends on ids never being reused. The database guarantees that, but someone with write access can change the counter:

```sql
DELETE FROM ecms_audit_logs WHERE id > 8;
UPDATE sqlite_sequence SET seq = 8 WHERE name = 'ecms_audit_logs';
```

On 1.61.0 the next entries got ids 9, 10, 11 again, and two checks in a row reported 0 missing. Nothing in the table contradicts that, because the attacker can delete the check's own entries too.

So 1.61.2 keeps something outside the table: each server remembers, in memory, the ids of the last 10,000 entries it wrote or checked. On 1.61.2, the same two statements, then one more sign-in:

```text
Audit log: entry #9 was written before. The newest 2 entries were deleted and the id counter set back.
```

That's a server error, and the server also records an `audit.rewound` entry with `{ id: 9, missing: 2 }`. Every check from then on counts those 2 as missing:

```json
{ "checked": 14, "invalid": [], "gaps": 2 }
```

The same memory catches the newest rows deleted without touching the counter: the check knows ids it no longer finds, so it reports them at once instead of one check later. In my run, deleting the two newest rows gave `gaps: 2` on the very next check.

An id is remembered only after its transaction commits. SQLite gives the id of a rolled-back insert to the next one, and that's not tampering; there's a test for it.

**What's still not caught.** The memory is gone when the server restarts. I stopped the server, deleted the newest rows, wound the counter back and started it again: two checks in a row reported 0 missing, also when a check had run before the delete. What's left is the server's log, which has the last id of every check and when it ran. The guide says to compare with it; nothing does that for you. Restoring a backup while the servers run looks like a rewind too, so the guide says to restart them after a restore.

## Why not a hash chain

Everyone who reviews an audit log asks this. In a hash chain each row includes the hash of the row before it, so changing, deleting, copying or reordering any row breaks every hash after it. It would have caught both of my tricks above, without a fix.

We wrote down why we didn't, in ADR-0039: *the chain breaks when several servers write at the same time.* To append a row you have to read the last row's hash, then insert. Two servers doing that at once both read row 41's hash, and rows 42 and 43 both point at 41. Now the chain has a fork, and the check can't tell a race from tampering. To avoid that, every audit write needs a lock: a transaction with `SELECT … FOR UPDATE` on Postgres, or a single writer. Easy CMS runs on SQLite and Postgres through one adapter interface, with no transaction that spans tables, and the audit insert happens after the content write on whichever server handled the request. A lock there would make every audited write wait for every other one, across all servers.

![Two columns. Left, what we built: servers A and B each insert #42 and #43 and sign them with their ids, with no read and no lock; in 1.61.2 it catches edited rows, rows deleted between others and a row copied over another, and misses an id counter wound back while no server that saw those ids is running. Right, a hash chain: both servers read the hash of #41, so #42 and #43 both point at #41, a fork the check can't tell from tampering, unless every audited write takes a lock.](/images/blog/signed-audit-log/diagram-1.png)

Per-row signatures have none of that. Rows are independent. No read before write, no lock, no ordering between servers. The 1.61.2 fixes keep it that way: the second write touches only the row just inserted, and each server's memory of ids is its own.

A chain also doesn't help against the last row in the table, the cheapest thing to delete. And a plain hash chain (no key) can be recomputed by anyone with database access, so it would need the secret anyway, with the same limit.

What we gave up is protection of *position*: order, and which row sits where. Up to 1.61.1 the gap check covered most of that, and the two cases above were exactly the parts it didn't. Signing the id gives back *where*. The rewind check gives back most of the rest, as long as a server is running. Knowing that, I'd still pick signatures.

## Other limits worth knowing

- **Someone with the secret can do anything.** They can rewrite rows and re-sign them. The same secret also signs session cookies, password links and preview tokens, so a leaked secret is a much bigger problem than the audit log. Protect it like that.
- **1.61.2 is one-way.** Entries it writes are signed with their id. Go back to 1.61.1 and every one of them reads as changed, because 1.61.1 only knows the signature without the id.
- **The check now writes.** It signs old entries with their ids, so a check is no longer read-only.
- **Postgres can leave a gap without anyone tampering.** An insert that fails or is rolled back still uses up a `serial` value. The check reports it as missing, and the admin's message says "A failed write can also leave a gap" for that reason.
- **The signature compare is `===`**, not a constant-time compare. That would matter if an attacker could submit signatures and time the answers. Here the check compares values already in the database with ones it computes, and only admins can run it, so I don't think it's exploitable. It's still the kind of line that's worth a comment in the code.
- **No reads are logged.** Who *looked at* a record isn't in the audit log.
- **Nothing leaves the server in real time.** For a copy nobody on this server can change, the guide's advice is to send events somewhere else as well, for example with webhooks.

## The whole thing

Signing each row and counting gaps was about 60 lines of code. A daily job and a button run it, and it reliably catches the edits people actually make by hand: change a name, delete an embarrassing row. Writing this article turned up two holes: a copied row and a rewound counter. A hash chain would have caught both, but every server would have to wait for every other one to write. 1.61.2 closes them with a second write per entry and a list of recent ids in each server's memory. It still doesn't stop someone who has the secret, or a rewind made while every server is down.

The [audit log guide](/docs/audit-log) has the full list of what's recorded. If you've designed an audit log that runs on several servers, I'd like to know how you handled ordering.
