---
title: "Encrypted database backups to an S3 bucket, and restoring one by hand, step by step"
slug: encrypted-backups-s3
language: en
category: Guide
publishedAt: 2027-01-07
coverText: "AES-256-GCM → S3"
excerpt: "Daily backups of an Easy CMS site, encrypted before they leave the server and kept in two places. Then the part people skip, a restore from the bucket, including decrypting the file with twelve lines of Node in case the CMS isn't there to do it."
---
A backup you have never restored is a hope, not a backup. This tutorial sets up daily backups for an Easy CMS site, encrypted before they leave the server and kept in two places. Then it restores one from the bucket, by hand, the way you would on a bad day.

I ran every step on Easy CMS 1.61.3 on my laptop, with a local S3-compatible server in Docker standing in for Cloudflare R2 or AWS S3. The outputs below are from that run. When I first tried this on 1.61.2, two things went wrong after the restore. 1.61.3 fixes both; section 11 shows what changed.

You need Node 20 or newer, Docker for the local bucket, and about twenty minutes.

## 1. A site and the backups plugin

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npm install @easy-cms/plugin-backups
```

Backups to the server's own disk are part of the core. The plugin adds places to send them: Google Drive, and any S3-compatible storage (Cloudflare R2, Backblaze B2, AWS S3, Wasabi).

## 2. An encryption key, kept somewhere else

A backup is the whole database: content, users' emails, password hashes, API key hashes. In a bucket it should be unreadable without a key you keep apart from it.

```bash
openssl rand -hex 32
```

Put the result in `.env` on the server:

```
EASY_CMS_BACKUP_KEY=<the 64 characters>
```

Then save a copy in your password manager, now. Without the key, the backups can't be restored, by you or anyone else. That's the point, and also the risk.

It's a different key from `EASY_CMS_SECRET`. That one signs sessions and you may rotate it. This one has to stay the same for as long as you keep old backups.

## 3. The config

```ts
import { backupsPlugin } from '@easy-cms/plugin-backups'

export default defineConfig({
  // …
  backups: {
    frequency: 'daily',
    at: '03:00',
    keep: 7,
    encryptionKey: process.env.EASY_CMS_BACKUP_KEY,
  },
  plugins: [backupsPlugin()],
})
```

A key shorter than 32 characters stops the CMS at boot. A missing one doesn't: `encryptionKey: undefined` means "don't encrypt". If the variable isn't set on the server, backups are made in the clear. The Backups page then shows a warning while they leave the server. Check that page after your first deploy.

## 4. A bucket to send them to

For this tutorial I used RustFS, an S3-compatible server, in Docker:

```bash
docker run -d --name rustfs-backup -p 9000:9000 \
  -e RUSTFS_ACCESS_KEY=backup-demo \
  -e RUSTFS_SECRET_KEY=<a long random string> \
  rustfs/rustfs:1.0.0
```

and made a bucket called `my-site-backups` with a signed `PUT`. For a real site, use a **private** bucket at R2, B2, S3 or Wasabi, with a key that can only read, write and delete in that bucket. The [guide's table](https://easycms.dev/guide/backups#s3-compatible) lists the endpoint and region for each.

## 5. Connect the bucket in the admin

Start the site (`npm run dev`), sign in, and go to **Settings → Integrations**. Under **Backups**, choose **S3-compatible storage → Connect**. The first time, the admin shows what the connection sends and where; accept it to go on.

What I filled in:

| Field | Value |
|---|---|
| Name | Local bucket |
| Endpoint | `http://localhost:9000` (empty for AWS S3) |
| Bucket | `my-site-backups` |
| Access key ID / Secret access key | the keys from step 4 |
| Folder in the bucket | empty here; `backups/` if the bucket holds anything else |

Saving writes a small file to the bucket and deletes it again, to check the keys. A wrong key or bucket name fails here, not at 3 a.m.

## 6. Where, and how many to keep

**Settings → Backups → Edit.** The connected bucket now appears under **Where, and how many to keep**, next to **This server**:

![The Backup settings panel: When is Every day at 03:00. Under "Where, and how many to keep", This server is ticked with 7 files, and "S3-compatible storage · Local bucket" is ticked with 30 files. Behind it, the Backups page warns that backups are only on this server's disk, and lists one scheduled backup from 8 Dec 2026, 11:14.](/images/blog/encrypted-backups-s3/settings.png)

I kept 7 on the server and 30 in the bucket. Disk on the server is the expensive, fragile copy; bucket storage is cheap and survives the server.

There's already a backup in the list behind the panel. I started the site at 11:13, long after 03:00, so that day's backup was due; the scheduler made it a minute later. It's on the server only, because the bucket wasn't ticked yet. Until it is, the page warns that backups are only on this server's disk.

The config's `frequency`, `at` and `keep` are only defaults here: an admin can change them, and **Use the code's** puts them back. With `locked: true` in the config, they can't be changed in the admin.

## 7. Back up now

Scheduled backups run with the site's scheduled jobs: every minute on a long-running server like `easy-cms serve`, or from your cron calling `<api>/jobs/run` on a serverless host. To make one now, click **Back up now**:

![Settings → Backups. The schedule reads Every day at 03:00, This server · 7, S3-compatible storage · Local bucket · 30. The list has a backup from 8 Dec 2026, 11:16, Done, by admin@example.test, 8.0 KB, easy-cms-2026-12-08-1116.db.gz.enc, with "This server: kept" and "S3-compatible storage · Local bucket: kept", and a Download button. Below it, the scheduled one from 11:14, 7.5 KB, kept on this server.](/images/blog/encrypted-backups-s3/list.png)

Done, 8.0 KB, kept in both places. The copy in the bucket was byte for byte the same as the one on the server:

```
$ ls backups/
easy-cms-2026-12-08-1114.db.gz.enc
easy-cms-2026-12-08-1116.db.gz.enc
$ # in the bucket:
    8183 easy-cms-2026-12-08-1116.db.gz.enc
```

If the bucket is down, the CMS tries again after 1, 5 and 30 minutes from the file on the server, then marks the copy as failed. The [notify plugin](https://easycms.dev/guide/notifications) can tell you when that happens.

## 8. What's in the file

```
$ xxd -l 32 easy-cms-2026-12-08-1116.db.gz.enc
00000000: 4543 4d53 4241 4b31 f85c 0651 62d0 d713  ECMSBAK1.\.Qb...
00000010: 6af2 dfa5 2c9e 930a 7c77 aabf e996 2ad7  j...,...|w....*.
```

The layout:

| Bytes | What |
|---|---|
| 8 | `ECMSBAK1`, so you can tell what it is |
| 12 | a random IV, new for every file |
| the rest, minus 16 | the gzipped SQLite file, encrypted with AES-256-GCM |
| last 16 | the GCM tag, which proves nothing was changed |

The AES key is the SHA-256 of your `EASY_CMS_BACKUP_KEY`. Nothing else is in the file: no key hint, no site name beyond the filename.

## 9. Restore, the normal way

Restoring happens on the server, not in the admin. Copy the file down from the bucket, then decrypt it with the CLI, which reads the key from the site's config and `.env`:

```
$ npx easy-cms backup:decrypt easy-cms-2026-12-08-1116.db.gz.enc
Decrypted …/easy-cms-2026-12-08-1116.db.gz.enc to …/easy-cms-2026-12-08-1116.db.gz
```

It refuses to overwrite a file:

```
$ npx easy-cms backup:decrypt easy-cms-2026-12-08-1116.db.gz.enc
…/easy-cms-2026-12-08-1116.db.gz already exists; choose another name with --out.
```

With the wrong key:

```
The backup could not be decrypted: wrong key, or a changed file
```

Then unpack it and look inside before you trust it:

```
$ gunzip -k easy-cms-2026-12-08-1116.db.gz
$ file easy-cms-2026-12-08-1116.db
easy-cms-2026-12-08-1116.db: SQLite 3.x database, …
$ sqlite3 easy-cms-2026-12-08-1116.db "select id, title from ecms_posts"
1|Opening hours
2|Price list
3|Refund policy
```

To test the whole thing, I deleted "Refund policy" in the admin, then:

1. stopped the server,
2. copied the unpacked file over `cms.db`,
3. deleted `cms.db-wal` and `cms.db-shm`,
4. started the server.

All three posts were back.

Delete the `-wal` and `-shm` files. They belong to the old database, and SQLite would try to apply them to the new one.

For Postgres, the backup is still a SQLite file. You copy it into an empty database with `easy-cms copy`; the guide has the steps.

## 10. Restore without Easy CMS

Suppose it's two years from now, the site is gone, and you have a bucket of `.enc` files and the key in your password manager. You don't need Easy CMS to read them. Node can:

```js
// decrypt.mjs: node decrypt.mjs <file.db.gz.enc> > out.db.gz
import { readFileSync } from 'node:fs'
import { createHash, createDecipheriv } from 'node:crypto'

const file = readFileSync(process.argv[2])
if (file.subarray(0, 8).toString() !== 'ECMSBAK1') throw new Error('not an Easy CMS backup')
const key = createHash('sha256').update(process.env.EASY_CMS_BACKUP_KEY).digest()
const iv = file.subarray(8, 20)
const tag = file.subarray(file.length - 16)
const decipher = createDecipheriv('aes-256-gcm', key, iv)
decipher.setAuthTag(tag)
process.stdout.write(Buffer.concat([decipher.update(file.subarray(20, file.length - 16)), decipher.final()]))
```

```bash
EASY_CMS_BACKUP_KEY=… node decrypt.mjs easy-cms-2026-12-08-1116.db.gz.enc > by-hand.db.gz
```

The result was the same `.db.gz` that `backup:decrypt` wrote. Keep these lines next to the key: they're the whole format.

I also flipped one byte in the middle of the file. Node refused it with `Unsupported state or unable to authenticate data`, and the CLI gave the same "wrong key, or a changed file" message. GCM checks the whole file before it hands anything back, so you can't restore a damaged backup without noticing.

## 11. After the restore

A backup copies the database while that backup is still being made, so the copy holds that backup's own row too. On 1.61.3 the copy holds that row as done:

```
$ sqlite3 easy-cms-2026-12-08-1116.db \
    "select id, state, trigger, filename, size from ecms_database_backups"
1|done|scheduled|easy-cms-2026-12-08-1114.db.gz.enc|7671.0
2|done|manual|easy-cms-2026-12-08-1116.db.gz.enc|
```

The size is empty because it isn't known until the copy has been compressed. After the restore, the Backups page looked like this:

![Settings → Backups after the restore. The backup from 8 Dec 2026, 11:16 is Done, by admin@example.test, with no size, easy-cms-2026-12-08-1116.db.gz.enc, kept on this server and in the Local bucket. Below it, the scheduled backup from 11:14, 7.5 KB.](/images/blog/encrypted-backups-s3/after-restore.png)

**Back up now** worked straight away:

```
POST /admin/backups → 202 {"id":3,"state":"pending",…}
Backup easy-cms-2026-12-08-1117.db.gz.enc written (8826 bytes)
```

The list shows the backups the database knew about when the copy was made. Anything newer drops off the list, but its files are still on the server and in the bucket.

On 1.61.2, this went differently in two ways:

- **The restored backup said it was still running.** The copy held its own row as `running`, so after a restore the page said **Backing up…** and **Back up now** answered `409 A backup is already running`. The row stayed that way until a jobs run marked it failed, 30 minutes or more later.
- **With backups as the only scheduled thing in the config, nothing ran on a schedule.** `easy-cms serve` started its jobs scheduler only for scheduled publishing, webhooks, email, `jobs`, the outbox or realtime. My config had none of those, so "Every day at 03:00" never happened, and the stuck row was never cleared. Running `npx easy-cms jobs:run` by hand did both.

1.61.3 starts the scheduler whenever the database can make backups. That covers SQLite, and Postgres with `backups.sqlite`. My site, with only `backups` in the config, made its scheduled backup a minute after it started (step 6). If you're still on 1.61.2, upgrade. Until you can, run the jobs from the server's cron:

```
*/5 * * * * cd /srv/my-site && npx easy-cms jobs:run
```

The guide says the dashboard warns admins when no scheduled backup has finished in two periods. I didn't wait two days to see it.

![Left, back up: daily at 03:00 or Back up now; a SQLite copy, gzipped, then ECMSBAK1, a 12-byte IV, AES-256-GCM and a 16-byte tag, with key = sha256(EASY_CMS_BACKUP_KEY); kept 7 on this server and 30 in the S3 bucket, retried after 1, 5 and 30 minutes. Right, restore: the .enc from the bucket, backup:decrypt or decrypt.mjs, gunzip and look inside with sqlite3, then stop, replace cms.db, delete -wal and -shm, start. The backup’s own row comes back Done, without its size, and Back up now works at once. Easy CMS 1.61.3: serve starts the jobs scheduler whenever the database can make backups.](/images/blog/encrypted-backups-s3/diagram-1.png)

## Google Drive instead (not run)

I didn't run this part; it's from the guide. Drive works through a Google Cloud app of your own, and asks only for `drive.file`, so it sees only the files it made.

1. In the Google Cloud console, make a project and enable the **Google Drive API**.
2. Under **Google Auth Platform**, set the audience to **External**, then **Publish app**. An app left in *Testing* signs out after 7 days, and your backups stop.
3. **Clients → Create client → Web application**, with the redirect URI shown in **Settings → Integrations → Google Drive → App keys**.
4. Paste the client ID and secret under **App keys**, and **Connect**.

Backups go to a folder called **Easy CMS backups – your site**.

## What this doesn't cover

- **Uploaded files.** A backup is the database only. Back up the uploads folder or bucket separately; turning on versioning for an S3 bucket is the easy way.
- **Downloads from the admin are decrypted.** That's convenient, and it means a downloaded file on someone's laptop is the whole database in the clear.
- **The key.** Lose it and the backups are noise. Leak it with the bucket and the encryption did nothing.
- **Serverless hosts.** `backups/` on the function's disk disappears with every deploy. Send backups to a destination or set `backups.storage` to a private bucket.

## The whole thing

1. Use 1.61.3 or later. `npm install @easy-cms/plugin-backups`, and add `backups` and `backupsPlugin()` to the config.
2. `openssl rand -hex 32` into `EASY_CMS_BACKUP_KEY`, with a copy in your password manager.
3. Connect a private bucket under Settings → Integrations → Backups.
4. Tick it under Settings → Backups → Edit, with its own number to keep.
5. **Back up now**, and check it's kept in both places.
6. Restore one: `backup:decrypt`, `gunzip`, look inside, stop, replace `cms.db`, delete `-wal` and `-shm`, start.
7. Keep `decrypt.mjs` next to the key.
8. After a restore, the backup you restored shows as done without its size, and newer ones are no longer listed; their files are still where they were kept.
