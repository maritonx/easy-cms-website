---
title: "Easy CMS อยู่ข้างแอปของคุณบน Postgres: schema และ role ของตัวเอง กับสิ่งที่ยังใช้ร่วมกันอยู่"
slug: cms-beside-your-app-on-postgres-th
language: th
category: Guide
publishedAt: 2026-12-24
coverText: "schema + role"
excerpt: "แอปของผมมี customers และ orders อยู่ใน Postgres แล้ว ผมวาง Easy CMS ไว้ข้าง ๆ ตามระดับการแยกแต่ละระดับที่คู่มือบอก ตั้ง schema และ role ของตัวเองแบบจริง ๆ แล้วดู role ของ CMS อ่านข้อมูลลูกค้าไม่ได้ จากนั้นลองฐานข้อมูลของตัวเอง และดูว่าทั้งหมดนี้ไม่ได้แยกอะไรบ้าง"
---
ทีมส่วนใหญ่ที่จะเพิ่ม CMS มีฐานข้อมูลอยู่แล้ว ของเรามี `customers` และ `orders` อยู่ใน Postgres และคำถามแรกจากคนที่ดูแลฐานข้อมูลก็ชอบธรรมดี: CMS อ่านตารางพวกนี้ได้ไหม

คู่มือของ Easy CMS ตอบด้วยการแยกสี่ระดับ ตั้งแต่ใช้ฐานข้อมูลเดียวกับแอป ไปจนถึงมี server ของตัวเอง เลือกระดับได้ด้วยการตั้งฐานข้อมูลกับ connection string อย่างเดียว ไม่ต้องแก้โค้ด ผมอยากเห็นแต่ละระดับทำได้ตามที่บอก และเห็นว่ามันไม่ได้ทำอะไร ด้วย error เรื่องสิทธิ์ของจริง ไม่ใช่แค่คำสัญญา

เครื่องผมไม่มี Postgres, Docker หรือ Homebrew เลยใช้แพ็กเกจ npm ชื่อ `embedded-postgres` ซึ่งเป็น binary ของ Postgres ตัวจริง รุ่น 18.7 เปิดที่พอร์ต 54327 เก็บข้อมูลไว้ในโฟลเดอร์ชั่วคราว ทุกอย่างข้างล่างรันครั้งแรกบน Easy CMS 1.61.6 กับ Node 24 ระหว่างทางผมเจอสามเรื่องที่ควรแก้ คือคำสั่งในโหมด development ที่ทำให้ migration ครั้งถัดไปไม่ผ่าน, log ที่ไม่บอกเหตุผลจาก Postgres และคำแนะนำในคู่มือที่ให้ grant ทุกตารางของ CMS ให้แอป 1.64.1 แก้ครบทั้งสามเรื่อง และคู่มือของรุ่นนี้ยังเขียนถึงสิ่งที่ผมเจอตอน L2 ไว้ด้วย ผมเลยรันข้อ 7, 8, 10 และ 11 ซ้ำบน 1.64.1 และในเนื้อหาบอกไว้ว่าผลแต่ละชุดมาจากการรันครั้งไหน ส่วน 1.62.0 ถึง 1.64.0 ไม่ได้แตะ adapter ของ Postgres, migration หรือวิธีที่ CMS ต่อฐานข้อมูล และ 1.64.1 ไม่ได้เปลี่ยนข้ออื่น ข้ออื่นจึงเป็นผลจาก 1.61.6 ใช้เวลาราวหนึ่งชั่วโมง

## สี่ระดับ

| ระดับ | ตารางของ CMS อยู่ที่ไหน | ทำอย่างไร |
|---|---|---|
| **L0** ใช้ร่วม | ฐานข้อมูลและ schema เดียวกับแอป แยกด้วย `tablePrefix` (`ecms_`) | ค่าเริ่มต้น |
| **L1** schema ของตัวเอง | ฐานข้อมูลของแอป แต่มี schema และ role ของตัวเอง | `search_path` ของ role |
| **L2** ฐานข้อมูลของตัวเอง | อีกฐานข้อมูลบน server เดิม | `url` ของตัวเอง |
| **L3** server ของตัวเอง | Postgres อีกเครื่อง | `url` ของตัวเอง |

## 1. Postgres หนึ่งตัวกับแอปหนึ่งตัว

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

แพ็กเกจนี้มี `initdb`, `pg_ctl` และ `postgres` แต่ไม่มี `psql` ผมเลยเขียน `sql.mjs` ราว 30 บรรทัดด้วย postgres.js ใช้แบบ `node sql.mjs <role> <database> "<sql>"` มันพิมพ์แถวออกมาแบบ psql หรือพิมพ์ error พร้อม SQLSTATE ตารางและ error ทุกตัวข้างล่างมาจากมัน

จากนั้นก็แอป: role `app` ที่เป็นเจ้าของฐานข้อมูล `app` กับตารางข้อมูลธุรกิจสองตารางใน `public`:

```sql
CREATE ROLE app LOGIN PASSWORD '…';
CREATE DATABASE app OWNER app;
-- as app:
CREATE TABLE customers (id serial PRIMARY KEY, name text NOT NULL, email text NOT NULL UNIQUE, phone text);
CREATE TABLE orders (id serial PRIMARY KEY, customer_id int NOT NULL REFERENCES customers,
                     total numeric(10,2) NOT NULL, placed_at timestamptz NOT NULL DEFAULT now());
```

ลูกค้าสามคน ออเดอร์สี่รายการ ก่อนไปต่อผมเก็บ checksum ของทั้งสองตารางไว้เทียบทีหลัง:

```
$ node sql.mjs app app "select 'customers' as table, count(*) as rows, md5(string_agg(x::text, ',' order by x.id)) as checksum from customers x union all …"
 table     | rows | checksum
-----------+------+----------------------------------
 customers | 3    | 4af3b056e8d50024161ea8759985cb63
 orders    | 4    | d04a8c37c77b338211a09839eed1e66f
(2 rows)
```

## 2. CMS บน Postgres

```bash
npm create easy-cms@latest site -- --db sqlite --yes
cd site
npm install @easy-cms/db-postgres
```

ใน `easy-cms.config.ts` เปลี่ยน adapter จาก SQLite เป็น Postgres:

```ts
import { postgres } from '@easy-cms/db-postgres'

export default defineConfig({
  // …
  db: postgres({ url: process.env.DATABASE_URL }),
})
```

ผมรันแบบ production ตลอด คือสร้างไฟล์ migration, `easy-cms migrate` แล้วจึง `easy-cms serve` ด้วย `NODE_ENV=production` ตารางทุกตัวที่ CMS สร้างจึงมาจากไฟล์ที่อ่านก่อนได้

```
$ npx easy-cms migrate:create init
Created …/easy-cms/migrations/20261210024054_init.sql (42 statements).
```

ในไฟล์สร้างตารางด้วยชื่อเปล่า ๆ เช่น `CREATE TABLE "ecms_users" (…)` ไม่มีชื่อ schema นำหน้า ตารางจะไปอยู่ที่ไหนขึ้นกับ connection และนั่นคือสิ่งที่แต่ละระดับเล่นด้วย

## 3. L0: ใช้ฐานข้อมูลร่วมกัน

L0 คือค่าเริ่มต้น CMS เข้าระบบด้วย role ของแอปแล้วสร้างตารางไว้ข้างตารางของคุณ ผมอยากเก็บฐานข้อมูล `app` ไว้สะอาด ๆ สำหรับ L1 เลยลอง L0 ในฐานข้อมูลที่ก๊อปมา `CREATE DATABASE app_l0 TEMPLATE app OWNER app`:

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

ตาราง `ecms_` สิบสองตัวอยู่ใน `public` และ `app` เป็นเจ้าของ คู่มือบอกว่า Easy CMS สร้างและแก้เฉพาะตารางที่มี prefix ของมัน (`tablePrefix` ค่าเริ่มต้น `ecms_`) และไฟล์ migration ก็ตรงตามนั้น แต่นั่นเป็นคำสัญญาของโค้ด ไม่ใช่ของ Postgres CMS เข้าระบบเป็น `app` และ `app` อ่านลูกค้าได้ทุกคน แก้ออเดอร์ได้ทุกรายการ ลบทั้งสองตารางก็ได้ ถ้ามีใครหาทางทำให้ CMS รัน SQL ที่ไม่ควรรันได้ SQL นั้นก็รันด้วยสิทธิ์ของแอป

คู่มือแนะนำ L0 สำหรับเว็บที่คนดูแล CMS กับแอปเป็นทีมเดียวกัน ถ้าไม่ใช่ อ่านต่อ

## 4. L1: schema และ role ของตัวเอง

ก่อนอื่นลองพลาดแบบที่คู่มือเตือนไว้ ผมสร้าง role และ schema ที่ role นั้นเป็นเจ้าของ แต่ไม่ได้ตั้ง `search_path` ของ role:

```sql
CREATE ROLE cms LOGIN PASSWORD '…';
CREATE SCHEMA easy_cms AUTHORIZATION cms;
```

```
$ DATABASE_URL=postgres://cms:…@127.0.0.1:54327/app npx easy-cms migrate
permission denied for schema public
```

exit code 1 ถ้าไม่มี `search_path` ของตัวเอง schema เริ่มต้นของ role คือ `public` และตั้งแต่ Postgres 15 มีแค่เจ้าของฐานข้อมูลที่สร้างตารางในนั้นได้ ดีแล้ว เพราะพลาดตรงนี้จะเห็นตั้งแต่รันครั้งแรก ไม่ใช่อีกหลายเดือนต่อมาบน production

บรรทัดที่ขาดไป รันด้วย superuser:

```sql
ALTER ROLE cms SET search_path = easy_cms;
```

ค่านี้ผูกกับ role ไม่ใช่กับ connection ทุก session ของ `cms` จึงได้ค่านี้ รวมถึงตอนผ่าน pooler อย่าง PgBouncer ที่ไม่รับ startup parameter (คู่มือบอกว่า CI รันชุดทดสอบ integration แบบนี้) แล้วรันคำสั่งเดิมอีกครั้ง:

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

ตารางของ CMS ทั้งหมดอยู่ใน `easy_cms` และ `cms` เป็นเจ้าของ ส่วนสองตารางของแอปอยู่ที่เดิม `app` เป็นเจ้าของเหมือนเดิม

## 5. สิ่งที่ role ของ CMS ทำไม่ได้

มาถึงส่วนที่คนดูแลฐานข้อมูลสนใจ เข้าระบบเป็น `cms`:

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

error ตัวแรกมาจาก `search_path`: `customers` ไม่ได้อยู่ใน `easy_cms` ชื่อนี้จึงไม่มีความหมายสำหรับ `cms` ที่เหลือคือ Postgres เองที่บอกว่าไม่ได้ ข้อนี้จริงไม่ว่า CMS จะทำอะไร จะเป็น bug, plugin ที่แย่ หรือ hook ที่ประกอบ SQL จากข้อมูลผู้ใช้ สิ่งที่แย่ที่สุดที่มันเอื้อมถึงคือ schema ของตัวเอง

แต่ก็ไม่ได้มองไม่เห็นเลย มีสองอย่างที่ role นี้ยังทำได้:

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

`information_schema` ซ่อนตารางที่เราไม่มีสิทธิ์ แต่ system catalog ไม่ซ่อน role นี้ยังเห็นชื่อตารางของคุณ และเห็นคอลัมน์ใน `pg_attribute` ด้วย (`id`, `name`, `email`, `phone` ของ `customers`) แค่อ่านแถวไม่ได้ และโดยค่าเริ่มต้นทุก role เข้าได้ทุกฐานข้อมูลบน server ทั้งสองอย่างไม่ได้ทำให้ข้อมูลรั่ว แต่ถ้าชื่อตารางเป็นเรื่องอ่อนไหวในบริษัทคุณ ก็ควรรู้ไว้ ข้อ 10 จะปิดอย่างที่สอง

## 6. ตารางของแอปไม่ถูกแตะ

migration เข้าใกล้ `customers` บ้างไหม ผมตรวจสองทาง checksum หลัง migrate:

```
 table     | rows | checksum
-----------+------+----------------------------------
 customers | 3    | 4af3b056e8d50024161ea8759985cb63
 orders    | 4    | d04a8c37c77b338211a09839eed1e66f
(2 rows)
```

เหมือนเดิม และก่อน migrate ผมสั่งให้ Postgres บันทึกทุก statement ของ `cms` ไว้ (`ALTER ROLE cms SET log_statement = 'all'` ด้วย superuser) migration ส่งไป 48 statement: การอ่านนิดหน่อย `begin` `CREATE TABLE` 12 ตัว index ของมัน `CREATE STATISTICS` หนึ่งตัว การ insert ลง `ecms_migrations` และ `commit` ไม่มีตัวไหนพูดถึง `customers` หรือ `orders` เลย

ที่ L0 ข้อนี้จริงเพราะ Easy CMS เขียนมาแบบนั้น ที่ L1 ต่อให้ไม่ได้เขียนแบบนั้นก็ยังจริง เพราะ `cms` ไม่ได้เป็นเจ้าของตารางเหล่านั้น migration ที่มันรันจึงแก้หรือลบตารางพวกนั้นไม่ได้

## 7. หน้าแอดมิน ใน role ที่ถูกจำกัด

```bash
DATABASE_URL=postgres://cms:…@127.0.0.1:54327/app NODE_ENV=production npx easy-cms serve --port 4125
```

ผมสร้างแอดมินด้วย `easy-cms admin:create` สร้างโพสต์สามโพสต์ผ่าน API แล้วเข้าสู่ระบบ:

![แดชบอร์ดของ Easy CMS ภาษาไทย รันบน Postgres ด้วย role cms ที่ถูกจำกัดสิทธิ์ หัวข้อ สวัสดีตอนเช้า, Admin กล่อง ต้องดูแล บอกว่ายังไม่ได้ตั้งค่าอีเมลและยังไม่ได้ตั้ง serverURL การ์ด Posts 3 คลังสื่อ 0 ฉบับร่างรอตรวจมี Price list แก้ไขล่าสุดมี Price list เป็นฉบับร่าง Delivery areas และ Opening hours เผยแพร่แล้ว การ์ด ระบบ แสดงเวอร์ชัน 1.61.6 (Easy CMS) ฐานข้อมูล PostgreSQL ไฟล์ ดิสก์ของ server นี้ อีเมล ยังไม่ได้ตั้งค่า](/images/blog/cms-beside-your-app-on-postgres/dashboard.th.png)

หน้าแอดมินไม่รู้และไม่สนเรื่อง schema การ์ด **ระบบ** บอกแค่ฐานข้อมูล PostgreSQL และทุกอย่างใช้ได้ เพราะ CMS ไม่เคยต้องการอะไรมากกว่าตารางของตัวเอง

**เจอเรื่องไม่คาดคิดระหว่างทาง ซึ่ง 1.64.1 แก้แล้ว** ผมสร้างแอดมินคนนั้นโดยไม่ได้ใส่ `NODE_ENV=production` ในโหมด development การเปิด CMS จะปรับฐานข้อมูลให้ตรงกับ config ("schema push") บน 1.61.6 schema ตรงกันอยู่แล้วจึงไม่มีอะไรเปลี่ยน (ผมดูใน log ของ statement แล้ว ไม่มี DDL) แต่มันยังเขียนแถวชื่อ `dev` ลงใน `ecms_migrations` server เปิดได้ตามปกติ แต่ migration ครั้งถัดไปไม่ผ่าน:

```
$ npx easy-cms migrate
This database was set up by development schema push, so migrations cannot be applied to it.
    → run migrations against a fresh database, or reset the development database
```

ฐานข้อมูลนี้ไม่ได้ตั้งขึ้นจาก push แต่ตั้งจาก migration และโดนคำสั่งที่รันในโหมด development แตะไปครั้งเดียว เพราะ push ครั้งนั้นไม่ได้เปลี่ยนอะไร การลบแถวนั้นจึงปลอดภัย (`delete from ecms_migrations where name = 'dev'` ด้วย `cms`) แล้ว migration ก็ผ่าน

ตั้งแต่ 1.64.1 การเปิดในโหมด development บนฐานข้อมูลที่ตั้งด้วย migration จะไม่เขียนอะไรเลยถ้าไม่มีอะไรให้ push ผมลองแบบเดิมบน 1.64.1 ในการรันรอบใหม่ (ชื่อไฟล์จึงไม่เหมือนข้างบน) คือ `admin:create` โดยไม่ใส่ `NODE_ENV=production` บนฐานข้อมูล L1 ที่ migrate แล้ว:

```
$ EASY_CMS_ADMIN_PASSWORD=… npx easy-cms admin:create --email admin@example.com --name Admin
Created admin admin@example.com. Log in at /admin
$ node sql.mjs cms app "select name from ecms_migrations order by id"
 name
---------------------
 20261211062438_init
(1 row)
```

ไม่มีแถว `dev` และใน log ของ statement ก็ไม่มีการเปลี่ยน schema เหมือนเดิม จากนั้นผมเพิ่ม collection `pages` รัน `migrate:create pages` แล้ว migration ครั้งถัดไปก็ผ่าน:

```
$ npx easy-cms migrate
Applied 20261211062522_pages
Applied 1 migration(s).
```

ถ้ามีอะไรให้ push คือ config เปลี่ยนแต่ยังไม่มีใครสร้าง migration ให้ การเปิดในโหมด development บน 1.64.1 ยัง push และยังเขียนแถว `dev` อยู่ แต่ตอนนี้จะเตือนก่อน ผมลองกับฐานข้อมูล L2 จากข้อ 10 โดยเพิ่ม collection ใน config และไม่สร้าง migration:

```
$ EASY_CMS_ADMIN_PASSWORD=… npx easy-cms admin:create --email admin@example.com --name Admin
warning: Schema push on a database set up by migrations (2 statements): `easy-cms migrate` refuses it from now on. Run with NODE_ENV=production to use migrations here, or migrate:create for these changes.
Schema pushed (2 statements).
Created admin admin@example.com. Log in at /admin
```

`migrate` ครั้งถัดไปไม่ผ่าน ด้วยข้อความเดียวกับข้างบน คำแนะนำจึงยังเหมือนเดิม: ทุกคำสั่ง `easy-cms` ที่รันกับฐานข้อมูลที่ใช้ migration ให้ใส่ `NODE_ENV=production` เมื่อใส่แล้ว `admin:create` ไม่ push เลย และบน 1.61.6 ก็ไม่เพิ่มแถวนั้นเช่นกัน

## 8. ให้แอปอ่านเนื้อหาของ CMS

แอปอาจอยากได้โพสต์โดยไม่ผ่าน API Easy CMS ไม่เคย join ตารางของมันกับของคุณ แต่แอปอ่านตารางของมันได้ถ้า `cms` อนุญาต

บน 1.61.6 คู่มือให้ grant แบบนี้ ผมรันด้วย `cms` (เพราะเป็นเจ้าของ schema):

```sql
GRANT USAGE ON SCHEMA easy_cms TO app;
GRANT SELECT ON ALL TABLES IN SCHEMA easy_cms TO app;
ALTER DEFAULT PRIVILEGES FOR ROLE cms IN SCHEMA easy_cms GRANT SELECT ON TABLES TO app;
```

จากนั้น `app` อ่าน `ecms_posts` ได้แต่ลบไม่ได้ และบรรทัดที่สามทำให้ `ecms_pages` ที่ migration รุ่นหลังสร้าง ได้สิทธิ์ `SELECT` ให้ `app` มาเองโดยไม่ต้อง grant ใหม่ แต่ "ทุกตาราง" หมายถึงทุกตารางจริง ๆ รวม `ecms_users` ที่มีคอลัมน์ `password_hash` และ `ecms_sessions` ผมต้องดึงคืนด้วย `REVOKE SELECT ON ecms_users, ecms_sessions, ecms_login_attempts FROM app`

ตั้งแต่ 1.64.1 คู่มือแนะนำอีกแบบ ให้อ่านเนื้อหาของ CMS ผ่าน Local API หรือ REST ซึ่งใช้กฎสิทธิ์ ซ่อนฉบับร่าง และเติมคำแปลให้ ถ้าแอปจำเป็นต้องใช้ SQL ให้ grant เฉพาะตารางเนื้อหาที่อ่าน ระบุชื่อทีละตาราง และอย่าใช้ `ALL TABLES IN SCHEMA` หรือ `ALTER DEFAULT PRIVILEGES` เพราะจะรวม `ecms_users` (hash ของรหัสผ่าน) `ecms_sessions` ตารางของ API key และทุกตารางที่ migration เพิ่มทีหลังด้วย ผมรัน grant แบบใหม่บน 1.64.1 ด้วย `cms` (ตัวอย่างในคู่มือมี `ecms_categories` ด้วย แต่ config ของผมไม่มี collection นี้):

```sql
GRANT USAGE ON SCHEMA easy_cms TO app;
GRANT SELECT ON easy_cms.ecms_posts TO app;
```

ก่อน grant `app` ได้ `permission denied for schema easy_cms` หลัง grant:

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

อ่านได้อย่างเดียว และอ่านได้แค่โพสต์ ตาราง users ปิดอยู่โดยไม่ต้อง `REVOKE` และ `ecms_pages` ที่ migration `pages` เพิ่มหลัง grant ก็ปิดอยู่เช่นกัน แปลว่าต้อง grant เพิ่มอีกครั้งเมื่อเพิ่ม collection ที่แอปต้องอ่าน และนั่นคือจุดประสงค์: ตารางใหม่จะปิดอยู่จนกว่าคุณจะตัดสินใจเปิด

มีเรื่องหนึ่งที่ grant แก้ไม่ได้ คือแถวดิบรวมฉบับร่างด้วย `Price list` อยู่ในผลลัพธ์ ทั้งที่ API ไม่แสดงให้ผู้เยี่ยมชมเห็น กฎสิทธิ์อยู่ใน Easy CMS ไม่ได้อยู่ใน Postgres ดังนั้น API (`/api/cms/posts`) หรือ Local API จึงเป็นทางที่ปลอดภัยกว่า

## 9. ย้ายระบบที่เป็น L0 อยู่แล้วไป L1

ฐานข้อมูล `app_l0` คือ L0 ที่ใช้งานได้ตัวหนึ่ง คู่มือมีสคริปต์สำหรับย้าย: สร้าง role และ schema แบบข้างบน แล้วย้ายตารางด้วย superuser:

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

sequence ย้ายตามตารางไปด้วย (`easy_cms.ecms_admin_settings_id_seq` เจ้าของคือ `cms`) พอชี้ CMS ไปที่ `cms` มันก็เจอประวัติของตัวเองใน schema ใหม่:

```
$ npx easy-cms migrate:status
✓ applied  20261210024054_init
• pending  20261210024304_pages
$ npx easy-cms migrate
Applied 20261210024304_pages
Applied 1 migration(s).
```

ไม่มีอะไรถูกรันซ้ำ สำรองข้อมูลและหยุดแอปก่อน ตามที่คู่มือบอก และถ้าแอปเคยอ่านตาราง `ecms_` ตรง ๆ ตอนนี้จะอ่านไม่ได้แล้ว จนกว่าจะเพิ่ม grant แบบข้อ 8

## 10. L2: ฐานข้อมูลของตัวเอง

บน 1.61.6 คู่มือบอกแค่ `CREATE DATABASE cms OWNER cms` แล้วใช้ `url` ใหม่ ผมใช้ role `cms` ตัวเดิมจาก L1:

```
$ DATABASE_URL=postgres://cms:…@127.0.0.1:54327/cms npx easy-cms migrate
no schema has been selected to create in
```

`search_path = easy_cms` ของ role ตามไปทุกฐานข้อมูล และฐานข้อมูลใหม่ไม่มี schema `easy_cms` แก้ได้สองทาง ให้ L2 มี role ของตัวเอง หรือตั้ง path เฉพาะฐานข้อมูลนี้:

```sql
ALTER ROLE cms IN DATABASE cms SET search_path = public;
```

```
Applied 20261210024054_init
Applied 20261210024304_pages
Applied 2 migration(s).
```

ตอนนี้ข้อมูลของแอปอยู่อีกฐานข้อมูล และ Postgres ไม่มี query ข้ามฐานข้อมูลเลย:

```
$ node sql.mjs cms cms "select * from app.public.customers"
ERROR:  cross-database references are not implemented: "app.public.customers"  (SQLSTATE 0A000)
```

แต่ `cms` ยังเข้าระบบที่ฐานข้อมูล `app` เองได้อยู่ เหมือนตอน L1 ดึงสิทธิ์เชื่อมต่อที่ทุก role ได้โดยปริยายออก:

```sql
REVOKE CONNECT ON DATABASE app FROM PUBLIC;
```

```
$ node sql.mjs cms app "select 1"
ERROR:  permission denied for database "app"  (SQLSTATE 42501)
```

ตอนนี้ role ของ CMS ไม่เห็นแม้แต่ชื่อตารางของคุณ ส่วนแอปอ่านเนื้อหาของ CMS ผ่าน API เพราะ SQL ข้ามกันไม่ได้

บน 1.61.6 ผมรัน `GRANT CONNECT ON DATABASE app TO app` ด้วย แต่ไม่จำเป็น เพราะ `app` เป็นเจ้าของฐานข้อมูลและยังมีสิทธิ์เชื่อมต่อของตัวเองอยู่ (`app=CTc/app` ใน `pg_database.datacl`) ตอนรันบน 1.64.1 ผมไม่ได้รันบรรทัดนี้ และ `app` ก็ยังต่อได้ ให้ grant `CONNECT` เฉพาะ role อื่นที่ต้องใช้

ตั้งแต่ 1.64.1 คู่มือเขียนเรื่องทั้งหมดนี้ไว้แล้ว: `search_path` ของ role ที่ใช้ซ้ำจะตามไปด้วย, `ALTER ROLE cms IN DATABASE cms SET search_path = public` บรรทัดเดียวกัน และ `REVOKE CONNECT ON DATABASE app FROM PUBLIC` ผมรัน L2 ซ้ำบน 1.64.1 และได้ข้อความเดิมทุกตัว: "no schema has been selected to create in" ก่อน `ALTER ROLE`, error ข้ามฐานข้อมูล และ "permission denied for database "app""

## 11. สิ่งที่การแยกไม่ได้ให้

ทั้งหมดข้างบนเป็นเรื่องใครอ่านอะไรได้ ส่วนที่เหลือคู่มือพูดตรง ๆ: ระดับ L0 ถึง L2 ใช้ CPU หน่วยความจำ ดิสก์ และ lock ของ server ร่วมกัน การ import หนัก ๆ หรือการสำรองข้อมูลฝั่ง CMS ทำให้แอปช้าด้วย และกลับกันก็เช่นกัน Easy CMS เปิด pool ของตัวเอง (`max` ค่าเริ่มต้น 10) และไม่ใช้ pool ร่วมกับแอป แต่ pool แยกกันแยกได้แค่ connection ทั้งคู่ยังดึงจาก server เดียวกัน

ผมไม่ได้วัด CPU หรือดิสก์ แต่ลองของที่ใช้ร่วมกันที่ง่ายที่สุด คือช่องการเชื่อมต่อของ server ตอนที่ CMS อยู่บนฐานข้อมูลของตัวเอง (L2) สคริปต์ `flood.mjs` ของผมให้แอปเปิด connection ไปเรื่อย ๆ จน Postgres ปฏิเสธ ถือไว้ แล้วส่ง request ไปที่ CMS พร้อมกัน 20 ครั้ง:

![สี่ระดับวางเทียบกัน L0 ใช้ร่วม: ฐานข้อมูล app schema public role app แยกด้วย prefix ecms_ อย่างเดียว CMS อ่าน customers ได้และ role ของมันแก้ orders ได้ L1 schema ของตัวเอง: ฐานข้อมูล app schema easy_cms role cms ที่มี search_path easy_cms อ่าน customers ไม่ได้และแก้ orders ไม่ได้ แต่ยังเห็นชื่อตาราง L2 ฐานข้อมูลของตัวเอง: ฐานข้อมูล cms บน server เดิม SQL ข้ามฐานข้อมูลไม่ได้ แต่ต้อง revoke CONNECT บน app ด้วย L3 server ของตัวเอง: CPU หน่วยความจำ ดิสก์ lock และ max_connections เป็นของตัวเอง ไม่ได้ลองในบทความนี้ ด้านล่างกล่องสีแดง: L0 ถึง L2 ยังใช้ server เดียวกัน ตอนที่ผมลอง แอปจองช่องการเชื่อมต่อจนหมด แล้ว request ของ CMS 18 จาก 20 ครั้งล้มเหลว ทั้งที่อยู่ L2 คนละฐานข้อมูล](/images/blog/cms-beside-your-app-on-postgres/diagram-1.th.png)

```
$ node flood.mjs
app holds 96 connections; the next one: remaining connection slots are reserved for roles with the SUPERUSER attribute
20 CMS requests at once: {"200":2,"500":18}
```

`max_connections` คือ 100 สามช่องเก็บไว้ให้ superuser หนึ่งช่องเปิดค้างอยู่ใน pool ของ CMS แอปได้ไป 96 connection เดียวที่ CMS เปิดไว้ตอบได้สอง request อีก 18 ตัวที่ต้องเปิด connection ใหม่ล้มด้วย 500 รอบที่สองได้ 3 กับ 17 บน 1.64.1 ผมเปิด CMS ใหม่ทุกครั้งก่อนลอง และได้ตัวเลขเดิมทุกตัว: 96 แล้ว 2 กับ 18 แล้ว 3 กับ 17

บน 1.61.6 log ของ CMS ไม่ช่วยเท่าไร:

```
REST request failed: Failed query: select "id", "created_at", "updated_at", "status", "title", "slug", "cover", "body" from "ecms_posts" where … limit $3
params: published,published,1
```

มี SQL มี parameter แต่ไม่มีเหตุผล ข้อความ "remaining connection slots are reserved" ของ Postgres ไม่อยู่ใน log เลย ถ้าเกิดตอนกลางคืนจริง ๆ คุณคงไปไล่ดู query ก่อน

1.64.1 แก้เรื่องนี้แล้ว ตอนนี้บรรทัดนั้นมีเหตุผลจากฐานข้อมูลต่อท้าย จากการรันบน 1.64.1:

```
REST request failed: Failed query: select "id", "created_at", "updated_at", "status", "title", "slug", "cover", "body" from "ecms_posts" where … limit $3
params: published,published,10 → remaining connection slots are reserved for roles with the SUPERUSER attribute
```

ไม่ใช่ทั้ง 18 บรรทัดที่ได้เหตุผลนี้ 7 บรรทัดได้ อีก 11 บรรทัดลงท้ายด้วย `→ sorry, too many clients already` อันนี้คือ Postgres ปฏิเสธ connection ก่อนจะไปถึงการเช็กช่องที่กันไว้ให้ superuser เกิดเมื่อมี connection เริ่มพร้อมกันหลายตัว แล้วช่องว่างไม่กี่ช่องถูก connection อื่นที่กำลังจะโดนปฏิเสธจับไว้ชั่วครู่ ไม่ว่าแบบไหน log ตอนนี้ก็ชี้ไปที่ connection ไม่ใช่ที่ query ส่วนคำตอบบน production ยังเหมือนเดิมคือ `Internal Server Error` ถ้าไม่ได้ใส่ `NODE_ENV=production` ข้อความของ 500 จะเป็นข้อความเดียวกับใน log

ยังเหลืออีกบรรทัดที่ไม่มีเหตุผล ในการรันรอบหนึ่ง rate limiter บันทึก `warning: rateLimit: counts not saved: Error: Failed query: select count(*) from "ecms_rate_limits" …` พร้อม parameter แต่ไม่มีอะไรต่อท้าย

ทางแก้อยู่ที่ Postgres ไม่ใช่ที่ Easy CMS: เพดานต่อ role

```sql
ALTER ROLE app CONNECTION LIMIT 60;
```

```
app holds 60 connections; the next one: too many connections for role "app"
20 CMS requests at once: {"200":20}
```

ตอบครบทั้ง 20 และ pool ของ CMS โตจนถึง `max` คือ 10 บน 1.64.1 ได้ผลเหมือนกันและ connection 10 ตัวเท่าเดิม ให้ role ของ CMS มีเพดานด้วย จะได้ไม่แย่ง connection จนแอปไม่เหลือ

## 12. Pool: `max`, `writeConnections` และ 1.61.6

ทุก instance เปิดได้ถึง `max` connection (ค่าเริ่มต้น 10) ยอดรวมจึงเป็นจำนวน instance × `max` กฎในคู่มือคือให้อยู่ต่ำกว่า 10 ถึง 20 เปอร์เซ็นต์ของ `max_connections` เหลือที่ให้แอป migration และเครื่องมือของแอดมิน บน server ของผมคือ 10 ถึง 20 connection ได้ instance เดียว

ภายใน pool ยังมีอีกเรื่องที่ CMS ต้องดูแล คือการบันทึก เมื่อการอ่านที่ช้ายึด connection ไว้หมด การบันทึกต้องรอ `writeConnections` กัน connection ไว้จำนวนหนึ่งสำหรับการสร้าง แก้ และลบ นอกเหนือจาก `max`:

```ts
db: postgres({ url: process.env.DATABASE_URL, max: 10, writeConnections: 2 })
```

1.61.6 แก้สองเรื่องตรงนี้ ผมลองทั้งสองเรื่อง ทั้งกับ 1.61.6 และ 1.61.5 ที่ติดตั้งไว้ข้าง ๆ CMS รันด้วย `max: 1` เพื่อให้การอ่านช้า ๆ ครั้งเดียวยึด pool ได้หมด สคริปต์ `blocked.mjs` ใช้ superuser lock `ecms_posts` ไว้ 5 วินาที แทน query ที่ช้า ส่ง `GET /api/cms/posts` (ซึ่งไปรอ lock) อ่าน `pg_stat_activity` แล้ว 0.3 วินาทีต่อมาบันทึก global `site` ด้วย `PATCH`

1.61.6 กับ `writeConnections: 1`:

```
0.01s lock taken on easy_cms.ecms_posts
0.33s pg_stat_activity (cms):
    cms easy-cms        active  Lock
    cms easy-cms-write  idle    Client
0.35s PATCH /globals/site 200
5.01s lock released
5.01s GET /posts 200
```

1.61.5 ตั้งค่าเหมือนกัน:

```
0.01s lock taken on easy_cms.ecms_posts
0.33s pg_stat_activity (cms):
    cms easy-cms        active  Lock
    cms easy-cms        idle    Client
5.01s lock released
5.01s GET /posts 200
5.02s PATCH /globals/site 200
```

![แท่งแสดงเวลาจนการบันทึกได้คำตอบ ขณะที่การอ่านที่ช้ายึด connection อ่านตัวเดียวไว้ 1.61.6 กับ writeConnections 0: 5.03 วินาที 1.61.5 กับ writeConnections 1: 5.02 วินาที 1.61.6 กับ writeConnections 1: 0.35 วินาที ด้านล่างมีสองกล่อง 1.61.5: ตัวการบันทึกมี connection ของตัวเอง แต่การหา session ของ request ทำบน pool อ่านก่อน จึงไปต่อคิวหลังการอ่านที่ค้าง และ pool ทั้งสองชื่อ easy-cms 1.61.6: request ที่อาจเขียน คือทุกอย่างที่ไม่ใช่ GET หรือ HEAD หา session บน connection สำหรับเขียนด้วย และ pg_stat_activity แสดงมันเป็น easy-cms-write](/images/blog/cms-beside-your-app-on-postgres/diagram-2.th.png)

ใน 1.61.5 การบันทึกมี connection ของตัวเอง แต่ก่อนบันทึก REST handler ต้องหาว่าใครส่ง request มา และการหานั้นใช้ pool อ่าน การบันทึกจึงยังต่อคิวหลังการอ่านที่ช้าอยู่ดี `writeConnections` เลยไม่ได้ช่วยอะไรเมื่อเทียบกับไม่มี (5.03 วินาทีบน 1.61.6 ที่ `writeConnections: 0`) ใน 1.61.6 request ที่ไม่ใช่ `GET` หรือ `HEAD` หาผู้ส่งบน connection สำหรับเขียนด้วย

เรื่องที่สองคือชื่อ connection สำหรับเขียนตอนนี้แสดงเป็น `easy-cms-write` (`applicationName` ของคุณต่อด้วย `-write`) ใน `pg_stat_activity` ขณะที่ 1.61.5 เรียกทั้งสอง pool ว่า `easy-cms` ถ้ามีแดชบอร์ดหรือ alert ที่กรอง `application_name = 'easy-cms'` ตอนนี้มันนับแค่ pool อ่าน

รุ่นเดียวกันนี้เพิ่มเทสต์ที่ตรวจว่า query ได้ connection ตัวแรกที่ว่าง ไม่ใช่ไปต่อคิวหลัง query ที่ค้าง นั่นคือพฤติกรรมของ postgres.js ตอนนี้ และเทสต์จะคอยรักษาไว้

มีสองอย่างที่ pool ไม่ได้ทำ Easy CMS ไม่รองรับ read replica หน้า production ของคู่มือระบุว่าไม่รองรับ ทั้ง `max` และ `writeConnections` จึงชี้ไปที่ primary ตัวเดียว และมันไม่ใช้ pool หรือ transaction ร่วมกับแอปของคุณ เรื่องนั้นก็ไม่รองรับเช่นกัน

## 13. L3: server ของตัวเอง (ไม่ได้ลอง)

ผมไม่ได้เปิด server ตัวที่สอง การลองครั้งนี้ใช้ Postgres ตัวเดียวบนพอร์ตเดียวตลอด ตามคู่มือ สิ่งที่เปลี่ยนมีแค่ `url` สิ่งที่ L3 ให้เพิ่มคือทุกอย่างที่ข้อ 11 แสดงว่า L0 ถึง L2 ยังใช้ร่วมกัน: CPU หน่วยความจำ ดิสก์ lock และ `max_connections` ของตัวเอง เป็นระดับสำหรับ "CMS ต้องไม่กระทบประสิทธิภาพของแอป" แลกกับการมี server เพิ่มอีกตัวที่ต้อง patch สำรองข้อมูล และเฝ้าดู และแอปเข้าถึงเนื้อหาของ CMS ได้ทาง HTTP อย่างเดียว

## สิ่งที่บทความนี้ไม่ได้ครอบคลุม

- **role ที่อ่านและเขียนข้อมูลได้อย่างเดียว** `cms` เป็นเจ้าของ schema ของมัน จึงรัน migration เองได้ และลบตารางของตัวเองได้ด้วย คู่มือบอกว่า role ที่มีแค่สิทธิ์ข้อมูล และ option `schema` ของ `postgres()` ที่ไม่ต้องพึ่ง `search_path` อยู่ในแผน
- **การค้นหาแบบ trigram** ถ้าใช้ `index: 'trigram'` role ที่ L1 สร้าง `pg_trgm` เองไม่ได้ และหามันเจอแค่ใน schema ของตัวเอง ทางแก้ในคู่มือคือ `CREATE EXTENSION IF NOT EXISTS pg_trgm SCHEMA easy_cms;` ครั้งเดียวด้วยเจ้าของฐานข้อมูล (ไม่ได้ลอง)
- **PgBouncer** ผมต่อตรง ถ้าผ่าน pooler ให้ตั้งค่าอย่าง `statement_timeout` ไว้ที่ role เหมือน `search_path` (จากคู่มือ ไม่ได้ลอง)
- **CPU และดิสก์** ผมแสดงแค่ว่า connection ใช้ร่วมกัน ไม่ได้แสดง CPU หรือ I/O คู่มือบอกว่าใช้ร่วมกัน ถ้าอยากรู้ว่ามากแค่ไหนต้องทำ load test
- **PGlite** role และ schema ต้องใช้ server จริง `postgres({ pglite: … })` เหมาะกับ development และเทสต์ และ `writeConnections` ใช้กับมันไม่ได้

## สรุปทั้งหมด

1. L0 คือค่าเริ่มต้น ตารางของ CMS อยู่ใน schema ของคุณ แยกด้วย prefix `ecms_` และ CMS รันด้วยสิทธิ์ของแอป
2. L1 ใช้สามบรรทัดด้วย superuser: `CREATE ROLE cms`, `CREATE SCHEMA easy_cms AUTHORIZATION cms`, `ALTER ROLE cms SET search_path = easy_cms` ถ้าลืมบรรทัดสุดท้าย `migrate` จะหยุดที่ "permission denied for schema public"
3. ในฐานะ `cms` การอ่าน `customers` ได้ "permission denied for table customers" migration 48 statement ไม่เอ่ยถึงตารางของแอปเลย และ checksum ไม่เปลี่ยน แต่ role นี้ยังเห็นชื่อตาราง
4. ทุกคำสั่ง `easy-cms` บนฐานข้อมูลที่ใช้ migration ให้ใส่ `NODE_ENV=production` บน 1.61.6 push ของโหมด development ที่ไม่ได้เปลี่ยนอะไรยังทิ้งแถว `dev` ไว้ และ migration ถัดไปไม่ผ่าน ตั้งแต่ 1.64.1 กรณีนั้นไม่เขียนอะไร และจะเตือนก่อน push ที่จะเขียนแถวนั้น
5. ให้แอปอ่านเนื้อหาของ CMS ผ่าน API ถ้าจำเป็นต้องใช้ SQL ให้ grant ตารางเนื้อหาทีละชื่อตามคู่มือของ 1.64.1 อย่าใช้ `ALL TABLES` หรือ default privileges และจำไว้ว่าแถวดิบรวมฉบับร่างด้วย
6. L2 คือฐานข้อมูลใหม่กับ `url` ใหม่ ระวัง `search_path` ของ role ที่ตามไปด้วย และ `REVOKE CONNECT ON DATABASE app FROM PUBLIC`
7. L0 ถึง L2 ใช้ server เดียวกัน แอปที่จองช่องการเชื่อมต่อจนเต็มทำให้ request ของ CMS พัง 18 จาก 20 และ `CONNECTION LIMIT` ต่อ role แก้ได้ ตั้งแต่ 1.64.1 log ของ CMS บอกด้วยว่า query ล้มเพราะอะไร
8. บน 1.61.6 `writeConnections` ทำให้การบันทึกยังเร็วแม้มีการอ่านช้า ๆ ค้างอยู่ (0.35 วินาทีแทน 5 วินาที) และแสดงเป็น `easy-cms-write` ไม่มี read replica ถ้าเรื่องประสิทธิภาพสำคัญให้ใช้ L3
