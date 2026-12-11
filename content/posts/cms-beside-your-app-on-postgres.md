---
title: "Easy CMS beside your app on Postgres: a schema and role of its own, and what it still shares"
slug: cms-beside-your-app-on-postgres
language: en
category: Guide
publishedAt: 2026-12-24
coverText: "schema + role"
excerpt: "My app already had customers and orders in Postgres. I put Easy CMS next to them at each level of isolation the guide describes, gave it a schema and role of its own, and watched the CMS role fail to read a customer. Then a database of its own, and what none of it isolates."
---
Most teams that add a CMS already have a database. Ours had `customers` and `orders` in Postgres, and the first question from whoever looks after that database is fair: can the CMS read them?

Easy CMS's guide answers with four levels of isolation, from sharing your app's database to a server of its own. You pick one with the database setup and a connection string; no code changes. I wanted to see each level do what it says, and see what it doesn't do, with real permission errors instead of promises.

There's no Postgres, Docker or Homebrew on my laptop, so I used the `embedded-postgres` npm package: real Postgres binaries, version 18.7, started on port 54327 with the data in a scratch folder. Everything below first ran on Easy CMS 1.61.6 with Node 24. On the way I found three things worth fixing: a development command that blocked the next migration, a log line that left out Postgres's reason, and the guide's advice to grant the app every CMS table. 1.64.1 fixes all three, and its guide now also says what I ran into at L2. So I ran steps 7, 8, 10 and 11 again on 1.64.1, and the text says which run each output is from. 1.62.0 to 1.64.0 don't touch the Postgres adapter, migrations or how the CMS connects, and 1.64.1 doesn't change the other steps, so they are from 1.61.6. You need about an hour.

## The four levels

| Level | Where the CMS tables live | How |
|---|---|---|
| **L0** shared | Your app's database and schema, apart by `tablePrefix` (`ecms_`) | The default |
| **L1** own schema | Your app's database, a schema and a role of its own | The role's `search_path` |
| **L2** own database | Another database on the same server | Its own `url` |
| **L3** own server | Another Postgres server | Its own `url` |

## 1. A Postgres and an app

```bash
npm install embedded-postgres@18.7.0-beta.19 postgres
B=node_modules/@embedded-postgres/darwin-arm64/native/bin
$B/initdb -D ./pgdata -U postgres --pwfile=.pg-super-pw --auth=scram-sha-256 --encoding=UTF8 --locale=en_US.UTF-8
$B/pg_ctl -D ./pgdata -l pg.log -o "-p 54327 -c listen_addresses=127.0.0.1" start
```

```
2026-12-10 09:39:21.348 +07 [13680] LOG:  starting PostgreSQL 18.7 on aarch64-apple-darwin24.6.0, …
2026-12-10 09:39:21.348 +07 [13680] LOG:  listening on IPv4 address "127.0.0.1", port 54327
```

The package ships `initdb`, `pg_ctl` and `postgres`, but no `psql`. So I wrote `sql.mjs`, 30 lines with postgres.js: `node sql.mjs <role> <database> "<sql>"` prints rows like psql does, or the error with its SQLSTATE. Every table and error below is its output.

Then the app: a role `app` that owns a database `app`, and two tables of business data in `public`:

```sql
CREATE ROLE app LOGIN PASSWORD '…';
CREATE DATABASE app OWNER app;
-- as app:
CREATE TABLE customers (id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, phone text);
CREATE TABLE orders (id serial PRIMARY KEY, customer_id int NOT NULL REFERENCES customers,
                     total numeric(10,2) NOT NULL, placed_at timestamptz NOT NULL DEFAULT now());
```

Three customers, four orders. Before going further I took a checksum of both, to compare later:

```
$ node sql.mjs app app "select 'customers' as table, count(*) as rows, md5(string_agg(x::text, ',' order by x.id)) as checksum from customers x union all …"
 table     | rows | checksum
-----------+------+----------------------------------
 customers | 3    | 4af3b056e8d50024161ea8759985cb63
 orders    | 4    | d04a8c37c77b338211a09839eed1e66f
(2 rows)
```

## 2. The CMS, on Postgres

```bash
npm create easy-cms@latest site -- --db sqlite --yes
cd site
npm install @easy-cms/db-postgres
```

In `easy-cms.config.ts`, swap the SQLite adapter for Postgres:

```ts
import { postgres } from '@easy-cms/db-postgres'

export default defineConfig({
  // …
  db: postgres({ url: process.env.DATABASE_URL }),
})
```

I ran it the production way: a migration file, `easy-cms migrate`, then `easy-cms serve` with `NODE_ENV=production`. That way every table the CMS makes comes from a file you can read first.

```
$ npx easy-cms migrate:create init
Created …/easy-cms/migrations/20261210024054_init.sql (42 statements).
```

The file creates tables by bare name, `CREATE TABLE "ecms_users" (…)`, with no schema in front. Where they land is up to the connection. That's what the levels play with.

## 3. L0: share the database

L0 is the default: the CMS logs in as your app and makes its tables next to yours. To keep my `app` database clean for L1, I ran L0 in a copy, `CREATE DATABASE app_l0 TEMPLATE app OWNER app`:

```
$ DATABASE_URL=postgres://app:…@127.0.0.1:54327/app_l0 npx easy-cms migrate
Applied 20261210024054_init
Applied 1 migration(s).
```

```
 table_schema | table_name            | tableowner
--------------+-----------------------+------------
 public       | customers             | app
 public       | ecms_admin_settings   | app
 …
 public       | ecms_users            | app
 public       | orders                | app
(14 rows)
```

Twelve `ecms_` tables in `public`, owned by `app`. The guide says Easy CMS creates and changes only tables with its prefix (`tablePrefix`, `ecms_` by default), and the migration file agrees. But that's a promise from the code, not from Postgres. The CMS is logged in as `app`, and `app` can read every customer, change every order and drop both tables. If someone finds a way to make the CMS run SQL it shouldn't, that SQL runs with your app's rights.

The guide's advice is L0 for a site whose CMS and app are run by the same people. For anything else, keep reading.

## 4. L1: a schema and a role of its own

First, the mistake the guide warns about. I created the role and a schema it owns, but not the role's `search_path`:

```sql
CREATE ROLE cms LOGIN PASSWORD '…';
CREATE SCHEMA easy_cms AUTHORIZATION cms;
```

```
$ DATABASE_URL=postgres://cms:…@127.0.0.1:54327/app npx easy-cms migrate
permission denied for schema public
```

Exit code 1. Without its own `search_path`, the role's default schema is `public`, and since Postgres 15 only the database's owner can create tables there. Good: the mistake shows on the first run, not in production months later.

The missing line, run as the superuser:

```sql
ALTER ROLE cms SET search_path = easy_cms;
```

The setting belongs to the role, not the connection, so every session of `cms` gets it, including through poolers like PgBouncer that refuse startup parameters (the guide says CI runs its integration suites this way). Then the same command again:

```
$ DATABASE_URL=postgres://cms:…@127.0.0.1:54327/app npx easy-cms migrate
Applied 20261210024054_init
Applied 1 migration(s).
```

```
$ node sql.mjs postgres app "select schemaname as schema, tablename as table, tableowner as owner from pg_tables where schemaname in ('public','easy_cms') order by 1,2"
 schema   | table                 | owner
----------+-----------------------+-------
 easy_cms | ecms_admin_settings   | cms
 easy_cms | ecms_bulk_operations  | cms
 easy_cms | ecms_database_backups | cms
 easy_cms | ecms_globals          | cms
 easy_cms | ecms_login_attempts   | cms
 easy_cms | ecms_media            | cms
 easy_cms | ecms_migrations       | cms
 easy_cms | ecms_posts            | cms
 easy_cms | ecms_rate_limits      | cms
 easy_cms | ecms_saved_views      | cms
 easy_cms | ecms_sessions         | cms
 easy_cms | ecms_users            | cms
 public   | customers             | app
 public   | orders                | app
(14 rows)
```

Every CMS table is in `easy_cms`, owned by `cms`. The app's two tables are where they were, owned by `app`.

## 5. What the CMS role can't do

Now the part the person who looks after the database cares about. Logged in as `cms`:

```
$ node sql.mjs cms app "select * from customers"
ERROR:  relation "customers" does not exist  (SQLSTATE 42P01)
$ node sql.mjs cms app "select * from public.customers"
ERROR:  permission denied for table customers  (SQLSTATE 42501)
$ node sql.mjs cms app "select count(*) from public.orders"
ERROR:  permission denied for table orders  (SQLSTATE 42501)
$ node sql.mjs cms app "update public.orders set total = 0"
ERROR:  permission denied for table orders  (SQLSTATE 42501)
$ node sql.mjs cms app "drop table public.customers"
ERROR:  must be owner of table customers  (SQLSTATE 42501)
$ node sql.mjs cms app "create table public.notes (id int)"
ERROR:  permission denied for schema public  (SQLSTATE 42501)
```

The first error is the `search_path`: `customers` isn't in `easy_cms`, so to `cms` the name means nothing. The rest are Postgres itself saying no. This holds whatever the CMS does: a bug, a bad plugin, a hook that builds SQL from user input. The worst it can reach is its own schema.

It isn't invisible, though. Two things the role can still do:

```
$ node sql.mjs cms app "select table_name from information_schema.tables where table_schema = 'public'"
 table_name
------------
(0 rows)
$ node sql.mjs cms app "select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'"
 relname
-----------
 customers
 orders
(2 rows)
$ node sql.mjs cms app "select has_database_privilege('cms','app_l0','CONNECT')"
 has_database_privilege
------------------------
 true
(1 row)
```

`information_schema` hides tables you have no rights on, but the system catalog doesn't: the role can list your table names, and their columns in `pg_attribute` (`id`, `name`, `email`, `phone` for `customers`), just not the rows. And by default every role may connect to every database on the server. Neither leaks data, but if table names are sensitive in your company, know that. Step 10 removes the second one.

## 6. The app's tables, untouched

Did the migration go near `customers`? Two checks. The checksums, after:

```
 table     | rows | checksum
-----------+------+----------------------------------
 customers | 3    | 4af3b056e8d50024161ea8759985cb63
 orders    | 4    | d04a8c37c77b338211a09839eed1e66f
(2 rows)
```

Same as before. And before migrating I had told Postgres to log every statement from `cms` (`ALTER ROLE cms SET log_statement = 'all'`, as the superuser). The migration sent 48 statements: a few reads, a `begin`, 12 `CREATE TABLE`s, their indexes, one `CREATE STATISTICS`, the insert into `ecms_migrations` and a `commit`. None of them mentioned `customers` or `orders`.

At L0 that's true because of how Easy CMS is written. At L1 it would be true even if it weren't: `cms` doesn't own those tables, so no migration it runs can alter or drop them.

## 7. The admin, as the restricted role

```bash
DATABASE_URL=postgres://cms:…@127.0.0.1:54327/app NODE_ENV=production npx easy-cms serve --port 4125
```

I created an admin with `easy-cms admin:create`, three posts through the API, and signed in:

![The Easy CMS admin dashboard, in English, running on Postgres as the restricted cms role. Good morning, Admin. A Needs attention box says email is not set up and serverURL is not set. Posts 3, Media 0. Drafts to review lists Price list. Recently edited lists Price list as Draft, Delivery areas and Opening hours as Published. The System card shows Version 1.61.6 (Easy CMS), Database PostgreSQL, Files This server's disk, Email Not set up.](/images/blog/cms-beside-your-app-on-postgres/dashboard.png)

Nothing in the admin knows or cares about the schema. The **System** card says PostgreSQL, and everything works, because the CMS never needed more than its own tables.

**One surprise on the way, fixed in 1.64.1.** I created that admin without `NODE_ENV=production`. In development, starting the CMS brings the database in line with the config ("schema push"). On 1.61.6 the schema already matched, so the push changed nothing (I checked the statement log: no DDL), but it still wrote a row named `dev` into `ecms_migrations`. The server started fine. The next migration didn't:

```
$ npx easy-cms migrate
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

It wasn't set up by a push; it was set up by migrations, and touched once by a command run in development mode. Because that push had changed nothing, deleting the row was safe (`delete from ecms_migrations where name = 'dev'`, as `cms`), and the migration then applied.

From 1.64.1, a development start on a database set up by migrations writes nothing when there's nothing to push. I ran the same thing on 1.64.1, in a fresh run (so the file names are new): `admin:create` without `NODE_ENV=production` on the migrated L1 database.

```
$ EASY_CMS_ADMIN_PASSWORD=… npx easy-cms admin:create --email admin@example.com --name Admin
Created admin admin@example.com. Log in at /admin
$ node sql.mjs cms app "select name from ecms_migrations order by id"
 name
---------------------
 20261211062438_init
(1 row)
```

No `dev` row, and again no schema change in the statement log. Then I added a `pages` collection, ran `migrate:create pages`, and the next migration applied:

```
$ npx easy-cms migrate
Applied 20261211062522_pages
Applied 1 migration(s).
```

When there is something to push, because the config changed and nobody made a migration for it, a development start on 1.64.1 still pushes it and still writes the `dev` row, but now it says so first. I tried that on the L2 database from step 10, with a collection added to the config and no migration:

```
$ EASY_CMS_ADMIN_PASSWORD=… npx easy-cms admin:create --email admin@example.com --name Admin
warning: Schema push on a database set up by migrations (2 statements): `easy-cms migrate` refuses it from now on. Run with NODE_ENV=production to use migrations here, or migrate:create for these changes.
Schema pushed (2 statements).
Created admin admin@example.com. Log in at /admin
```

The next `migrate` refused it, with the same message as above. So the advice stays: run every `easy-cms` command against a migrated database with `NODE_ENV=production`. With it, `admin:create` doesn't push at all; on 1.61.6, too, it added no row.

## 8. Letting the app read CMS content

The app may want posts without going through the API. Easy CMS never joins its tables with yours, but your app can read them if `cms` lets it.

On 1.61.6 the guide's grants were these, and I ran them as `cms` (it owns the schema):

```sql
GRANT USAGE ON SCHEMA easy_cms TO app;
GRANT SELECT ON ALL TABLES IN SCHEMA easy_cms TO app;
ALTER DEFAULT PRIVILEGES FOR ROLE cms IN SCHEMA easy_cms GRANT SELECT ON TABLES TO app;
```

`app` could then read `ecms_posts` and not delete from it, and the third line gave `ecms_pages`, from a later migration, `SELECT` for `app` without another grant. But "all tables" meant all of them, including `ecms_users` with its `password_hash` column, and `ecms_sessions`. I had to take those back with `REVOKE SELECT ON ecms_users, ecms_sessions, ecms_login_attempts FROM app`.

From 1.64.1 the guide says otherwise. Read CMS content through the Local API or REST, which apply access rules, hide drafts and fill in translations. If the app must use SQL, grant it the content tables it reads, by name, and never `ALL TABLES IN SCHEMA` or `ALTER DEFAULT PRIVILEGES`: those cover `ecms_users` (password hashes), `ecms_sessions`, the API keys' table, and every table a later migration adds. I ran the new grants on 1.64.1, as `cms` (the guide's example also names `ecms_categories`; my config has no categories):

```sql
GRANT USAGE ON SCHEMA easy_cms TO app;
GRANT SELECT ON easy_cms.ecms_posts TO app;
```

Before them, `app` got `permission denied for schema easy_cms`. After:

```
$ node sql.mjs app app "select id, title, status from easy_cms.ecms_posts order by id"
 id | title          | status
----+----------------+-----------
 1  | Opening hours  | published
 2  | Delivery areas | published
 3  | Price list     | draft
(3 rows)
$ node sql.mjs app app "delete from easy_cms.ecms_posts"
ERROR:  permission denied for table ecms_posts  (SQLSTATE 42501)
$ node sql.mjs app app "select email, password_hash from easy_cms.ecms_users"
ERROR:  permission denied for table ecms_users  (SQLSTATE 42501)
$ node sql.mjs app app "select count(*) from easy_cms.ecms_pages"
ERROR:  permission denied for table ecms_pages  (SQLSTATE 42501)
```

Read only, posts only. The users table is closed without a `REVOKE`, and so is `ecms_pages`, which the `pages` migration added after the grant. That means one more grant when you add a collection the app reads, and that's the point: a new table stays closed until you decide otherwise.

One thing no grant fixes: raw rows include drafts. `Price list` is there, which the API wouldn't show a visitor. Access rules live in Easy CMS, not in Postgres, so the API (`/api/cms/posts`) or the Local API is the safer road.

## 9. Moving an existing L0 install to L1

The copy in `app_l0` was a working L0 install. The guide has a script to move one: create the role and schema as above, then move the tables, as the superuser:

```sql
DO $$
DECLARE t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename LIKE 'ecms\_%'
  LOOP
    EXECUTE format('ALTER TABLE public.%I SET SCHEMA easy_cms', t);
    EXECUTE format('ALTER TABLE easy_cms.%I OWNER TO cms', t);
  END LOOP;
END $$;
```

```
 schemaname | tableowner | count
------------+------------+-------
 easy_cms   | cms        | 12
 public     | app        | 2
(2 rows)
```

Their sequences moved with them (`easy_cms.ecms_admin_settings_id_seq`, owned by `cms`). Pointed at `cms`, the CMS found its history in the new schema:

```
$ npx easy-cms migrate:status
✓ applied  20261210024054_init
• pending  20261210024304_pages
$ npx easy-cms migrate
Applied 20261210024304_pages
Applied 1 migration(s).
```

Nothing was applied twice. Back up and stop the app first, as the guide says. And if your app read `ecms_` tables directly, it can't anymore until you add the grants from step 8.

## 10. L2: a database of its own

On 1.61.6 the guide said only: `CREATE DATABASE cms OWNER cms`, and a new `url`. I reused the `cms` role from L1:

```
$ DATABASE_URL=postgres://cms:…@127.0.0.1:54327/cms npx easy-cms migrate
no schema has been selected to create in
```

The role's `search_path = easy_cms` follows it into every database, and the new one has no `easy_cms` schema. Either give L2 a role of its own, or set the path for this database only:

```sql
ALTER ROLE cms IN DATABASE cms SET search_path = public;
```

```
Applied 20261210024054_init
Applied 20261210024304_pages
Applied 2 migration(s).
```

Now the app's data is in another database, and Postgres doesn't do queries across databases at all:

```
$ node sql.mjs cms cms "select * from app.public.customers"
ERROR:  cross-database references are not implemented: "app.public.customers"  (SQLSTATE 0A000)
```

But `cms` could still log in to `app` itself, as it could at L1. Remove the default right to connect:

```sql
REVOKE CONNECT ON DATABASE app FROM PUBLIC;
```

```
$ node sql.mjs cms app "select 1"
ERROR:  permission denied for database "app"  (SQLSTATE 42501)
```

Now the CMS role can't even see the names of your tables. The app reads CMS content through the API, since no SQL reaches across.

On 1.61.6 I also ran `GRANT CONNECT ON DATABASE app TO app`. It isn't needed: `app` owns the database and keeps its own right to connect (`app=CTc/app` in `pg_database.datacl`). On the 1.64.1 run I left it out, and `app` still connected. Grant `CONNECT` only to other roles that need it.

From 1.64.1 the guide says all of this: a reused role's `search_path` follows it, the same `ALTER ROLE cms IN DATABASE cms SET search_path = public`, and `REVOKE CONNECT ON DATABASE app FROM PUBLIC`. I ran L2 again on 1.64.1 and got the same messages: "no schema has been selected to create in" before the `ALTER ROLE`, the cross-database error, and "permission denied for database "app"".

## 11. What isolation doesn't give you

All of that is about who can read what. The guide is plain about the rest: levels L0 to L2 share the server's CPU, memory, disk and locks. A heavy import or a backup on the CMS side slows the app too, and the other way round. Easy CMS opens a pool of its own (`max`, 10 by default) and never shares the app's, but a separate pool isolates only connections, and both draw on one server.

I didn't measure CPU or disk. I did try the simplest shared thing, the server's connection slots. With the CMS on its own database (L2), a script of mine, `flood.mjs`, had the app open connections until Postgres refused, held them, and sent 20 requests to the CMS at once:

![Four levels side by side. L0 shared: database app, schema public, role app, apart by the ecms_ prefix only; the CMS can read customers and its role can change orders. L1 own schema: database app, schema easy_cms, role cms with search_path easy_cms; it can't read customers or change orders, but can still list their names. L2 own database: database cms on the same server; no SQL reaches across databases, but revoke CONNECT on app too. L3 own server: its own CPU, memory, disk, locks and max_connections, not run here. Below, a red box: L0 to L2 still share one server; in my run the app took every free connection slot and 18 of 20 CMS requests failed, at L2, in another database.](/images/blog/cms-beside-your-app-on-postgres/diagram-1.png)

```
$ node flood.mjs
app holds 96 connections; the next one: remaining connection slots are reserved for roles with the SUPERUSER attribute
20 CMS requests at once: {"200":2,"500":18}
```

`max_connections` was 100: three kept for superusers, one already open in the CMS's pool, 96 for the app. The CMS's one open connection served two requests. The 18 that needed a new connection failed with a 500. A second run gave 3 and 17. On 1.64.1, with a freshly started CMS each time, I got exactly the same: 96, then 2 and 18, then 3 and 17.

On 1.61.6, what the CMS logged didn't help:

```
REST request failed: Failed query: select "id", "created_at", "updated_at", "status", "title", "slug", "cover", "body" from "ecms_posts" where … limit $3
params: published,published,1
```

The SQL, the parameters, and not the reason. Postgres's "remaining connection slots are reserved" was nowhere in the log, so on a real night you'd go looking at the query first.

1.64.1 fixes that: the line now ends with the database's reason. From the 1.64.1 run:

```
REST request failed: Failed query: select "id", "created_at", "updated_at", "status", "title", "slug", "cover", "body" from "ecms_posts" where … limit $3
params: published,published,10 → remaining connection slots are reserved for roles with the SUPERUSER attribute
```

Not all 18 lines gave that reason. 7 did; the other 11 ended in `→ sorry, too many clients already`. That's Postgres refusing a connection before it even checks the reserved slots, which happens when many connections start at once and the few free slots are briefly taken by other attempts being turned away. Either way, the log now points at connections, not at the query. The response is unchanged in production, `Internal Server Error`; without `NODE_ENV=production` the 500's message is the same text as the log line.

One line still has no reason. In one of the runs the rate limiter logged `warning: rateLimit: counts not saved: Error: Failed query: select count(*) from "ecms_rate_limits" …` with its parameters, and nothing after them.

The fix is in Postgres, not in Easy CMS: a ceiling per role.

```sql
ALTER ROLE app CONNECTION LIMIT 60;
```

```
app holds 60 connections; the next one: too many connections for role "app"
20 CMS requests at once: {"200":20}
```

All 20 answered, and the CMS's pool grew to its `max` of 10. 1.64.1 gave the same lines and the same 10 connections. Give the CMS role a limit too, so it can't starve the app.

## 12. Pools: `max`, `writeConnections`, and 1.61.6

Every instance opens up to `max` connections (10 by default), so the total is instances × `max`. The guide's rule: keep it under 10 to 20 percent of `max_connections`, leaving room for the app, migrations and admin tools. On my server that's 10 to 20 connections, one instance.

Inside its pool, the CMS has one more thing to protect: saves. When slow reads hold every connection, a save waits for one. `writeConnections` keeps a few for creates, updates and deletes, on top of `max`:

```ts
db: postgres({ url: process.env.DATABASE_URL, max: 10, writeConnections: 2 })
```

1.61.6 fixed two things here. I tested both, with 1.61.6 and with 1.61.5 installed next to it. The CMS ran with `max: 1` so one slow read fills the pool. A script, `blocked.mjs`, locked `ecms_posts` for 5 seconds as the superuser, standing in for a slow query, sent `GET /api/cms/posts` (which waited on the lock), read `pg_stat_activity`, and 0.3 seconds later saved the `site` global with `PATCH`.

1.61.6 with `writeConnections: 1`:

```
0.01s lock taken on easy_cms.ecms_posts
0.33s pg_stat_activity (cms):
    cms easy-cms        active  Lock
    cms easy-cms-write  idle    Client
0.35s PATCH /globals/site 200
5.01s lock released
5.01s GET /posts 200
```

1.61.5, same setup:

```
0.01s lock taken on easy_cms.ecms_posts
0.33s pg_stat_activity (cms):
    cms easy-cms        active  Lock
    cms easy-cms        idle    Client
5.01s lock released
5.01s GET /posts 200
5.02s PATCH /globals/site 200
```

![Bars for the time until a save answered while a slow read held the only read connection. 1.61.6 with writeConnections 0: 5.03 s. 1.61.5 with writeConnections 1: 5.02 s. 1.61.6 with writeConnections 1: 0.35 s. Below, two notes. 1.61.5: the save itself had a connection, but looking up its session ran on the read pool first, behind the blocked read, and both pools were named easy-cms. 1.61.6: a request that may write, anything but GET or HEAD, looks up its session on the write connections too, and pg_stat_activity shows them as easy-cms-write.](/images/blog/cms-beside-your-app-on-postgres/diagram-2.png)

In 1.61.5 the save had a connection of its own, but before saving, the REST handler looked up who sent the request, and that lookup used the read pool. So the save still queued behind the slow read, and `writeConnections` bought nothing over not having it (5.03 s on 1.61.6 with `writeConnections: 0`). In 1.61.6 a request other than `GET` or `HEAD` does that lookup on the write connections too.

The second fix is the name. The write connections now show up as `easy-cms-write` (your `applicationName` plus `-write`) in `pg_stat_activity`, where 1.61.5 called both pools `easy-cms`. If you have a dashboard or alert filtered on `application_name = 'easy-cms'`, it now counts the read pool only.

The same release added a test that a query takes the first connection to come free, not one stuck behind a blocked query. That's postgres.js's behavior today; the test keeps it so.

Two things the pools don't do. Easy CMS doesn't support read replicas: the guide's production page lists them as not supported, so `max` and `writeConnections` both point at the primary. And it never shares a pool, or a transaction, with your app; that's not supported either.

## 13. L3: a server of its own (not run)

I didn't start a second server; this whole run used one Postgres on one port. From the guide, nothing changes but the `url`. What L3 adds is everything step 11 showed L0 to L2 sharing: CPU, memory, disk, locks and its own `max_connections`. It's the level for "the CMS must not affect the app's performance". It also means a second server to patch, back up and watch, and the app reaching CMS content only over HTTP.

## What this doesn't cover

- **A role that can only read and write data.** `cms` owns its schema, so it runs its own migrations and could drop its own tables. The guide lists a role with data rights only, and a `schema` option for `postgres()` that doesn't need `search_path`, as planned.
- **Trigram search.** With `index: 'trigram'` the L1 role can't create `pg_trgm` and finds it only in its own schema. The guide's fix is `CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA easy_cms;` once, as the owner (not run).
- **PgBouncer.** I connected directly. Behind a pooler, set settings such as `statement_timeout` on the role, as with `search_path` (from the guide, not run).
- **CPU and disk.** I showed connections being shared, not CPU or I/O. The guide says they are; a load test would show how much.
- **PGlite.** Roles and schemas need a real server. `postgres({ pglite: … })` is for development and tests, and `writeConnections` doesn't apply to it.

## The whole thing

1. L0 is the default: CMS tables in your schema, apart by the `ecms_` prefix. The CMS runs with your app's rights.
2. L1 takes three lines as a superuser: `CREATE ROLE cms`, `CREATE SCHEMA easy_cms AUTHORIZATION cms`, `ALTER ROLE cms SET search_path = easy_cms`. Forget the last one and `migrate` stops at "permission denied for schema public".
3. As `cms`, `customers` gave "permission denied for table customers". The migration's 48 statements never named the app's tables, and their checksums didn't change. The role can still list table names.
4. Run every `easy-cms` command on a migrated database with `NODE_ENV=production`. On 1.61.6 a development push that changed nothing still left a `dev` row that blocked the next migration; 1.64.1 writes nothing then, and warns before a push that would.
5. Let the app read CMS content through the API. If it must use SQL, grant the content tables by name, as the 1.64.1 guide says, never `ALL TABLES` or default privileges, and remember raw rows include drafts.
6. L2 is a new database and `url`. Watch the role's `search_path` follow it, and `REVOKE CONNECT ON DATABASE app FROM PUBLIC`.
7. L0 to L2 share one server. The app filling the connection slots broke 18 of 20 CMS requests; `CONNECTION LIMIT` per role fixed it. From 1.64.1 the CMS log says why a query failed.
8. On 1.61.6, `writeConnections` keeps saves quick behind slow reads (0.35 s instead of 5 s), and shows up as `easy-cms-write`. No read replicas; L3 for performance.
