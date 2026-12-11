---
title: "สำรองฐานข้อมูลแบบเข้ารหัสไปที่ bucket S3 และกู้คืนด้วยมือ ทีละขั้น"
slug: encrypted-backups-s3-th
language: th
category: Guide
publishedAt: 2027-01-07
coverText: "AES-256-GCM → S3"
excerpt: "backup รายวันของเว็บ Easy CMS ที่เข้ารหัสก่อนออกจาก server และเก็บไว้สองที่ แล้วตามด้วยส่วนที่คนมักข้าม คือการกู้คืนจาก bucket รวมถึงการถอดรหัสไฟล์ด้วย Node สิบสองบรรทัด เผื่อวันที่ไม่มี CMS ให้ใช้"
---
backup ที่ไม่เคยกู้คืนดูเลยคือความหวัง ไม่ใช่ backup บทความนี้ตั้ง backup รายวันให้เว็บ Easy CMS ที่เข้ารหัสก่อนออกจาก server และเก็บไว้สองที่ แล้วกู้คืนจาก bucket ด้วยมือ แบบที่คุณต้องทำในวันที่แย่

ผมรันทุกขั้นบน Easy CMS 1.61.3 บนเครื่องตัวเอง โดยใช้ server ที่เข้ากับ S3 ได้ใน Docker แทน Cloudflare R2 หรือ AWS S3 ผลข้างล่างมาจากการรันครั้งนั้น ตอนลองครั้งแรกบน 1.61.2 มีสองเรื่องที่ผิดปกติหลังกู้คืน 1.61.3 แก้ทั้งสองเรื่องแล้ว ข้อ 11 เล่าว่าอะไรเปลี่ยนไป

ต้องมี Node 20 ขึ้นไป, Docker สำหรับ bucket ในเครื่อง และเวลาประมาณยี่สิบนาที

## 1. เว็บกับ plugin สำหรับ backup

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npm install @easy-cms/plugin-backups
```

backup ลงดิสก์ของ server เองมีอยู่ใน core แล้ว plugin เพิ่มที่ปลายทาง คือ Google Drive และ storage ที่เข้ากับ S3 ได้ทุกเจ้า (Cloudflare R2, Backblaze B2, AWS S3, Wasabi)

## 2. กุญแจเข้ารหัส เก็บไว้ที่อื่น

backup คือฐานข้อมูลทั้งก้อน: เนื้อหา อีเมลของผู้ใช้ hash ของรหัสผ่าน hash ของ API key ถ้ามันไปอยู่ใน bucket ต้องอ่านไม่ออกถ้าไม่มีกุญแจที่คุณเก็บแยกไว้

```bash
openssl rand -hex 32
```

ใส่ผลลัพธ์ใน `.env` บน server:

```
EASY_CMS_BACKUP_KEY=<ตัวอักษร 64 ตัว>
```

แล้วเก็บสำเนาไว้ใน password manager ตอนนี้เลย ถ้าไม่มีกุญแจ จะไม่มีใครกู้ backup ได้ รวมถึงคุณ นั่นคือจุดประสงค์ และก็คือความเสี่ยงด้วย

กุญแจนี้คนละตัวกับ `EASY_CMS_SECRET` ตัวนั้นใช้เซ็น session และคุณอาจเปลี่ยนมันได้ ตัวนี้ต้องเหมือนเดิมตลอดเวลาที่คุณยังเก็บ backup เก่าไว้

## 3. Config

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

กุญแจที่สั้นกว่า 32 ตัวอักษรจะทำให้ CMS ไม่ยอม boot แต่ถ้าไม่มีกุญแจเลย จะไม่หยุด `encryptionKey: undefined` แปลว่า "ไม่ต้องเข้ารหัส" ถ้าลืมตั้งตัวแปรบน server backup จะไม่ถูกเข้ารหัส หน้า Backups จะขึ้นคำเตือนระหว่างที่ backup ออกจาก server ให้เปิดดูหน้านั้นหลัง deploy ครั้งแรก

## 4. bucket ปลายทาง

ในบทความนี้ผมใช้ RustFS ซึ่งเป็น server ที่เข้ากับ S3 ได้ รันใน Docker:

```bash
docker run -d --name rustfs-backup -p 9000:9000 \
  -e RUSTFS_ACCESS_KEY=backup-demo \
  -e RUSTFS_SECRET_KEY=<string สุ่มยาวๆ> \
  rustfs/rustfs:1.0.0
```

แล้วสร้าง bucket ชื่อ `my-site-backups` ด้วย `PUT` ที่เซ็นแล้ว สำหรับเว็บจริงให้ใช้ bucket แบบ **private** ที่ R2, B2, S3 หรือ Wasabi กับกุญแจที่อ่าน เขียน และลบได้แค่ใน bucket นั้น [ตารางในคู่มือ](https://easycms.dev/guide/backups#s3-compatible) บอก endpoint และ region ของแต่ละเจ้า

## 5. เชื่อม bucket ในหน้า admin

เปิดเว็บ (`npm run dev`) เข้าสู่ระบบ แล้วไปที่ **ตั้งค่า → Integrations** ใต้ **Backups** เลือก **S3-compatible storage → Connect** ครั้งแรกหน้า admin จะแสดงว่าการเชื่อมต่อนี้ส่งอะไรไปที่ไหน กดยอมรับเพื่อไปต่อ

สิ่งที่ผมกรอก:

| ช่อง | ค่า |
|---|---|
| Name | Local bucket |
| Endpoint | `http://localhost:9000` (เว้นว่างสำหรับ AWS S3) |
| Bucket | `my-site-backups` |
| Access key ID / Secret access key | กุญแจจากขั้นที่ 4 |
| Folder in the bucket | ที่นี่เว้นว่าง ถ้า bucket มีอย่างอื่นอยู่ด้วยใส่ `backups/` |

ตอนบันทึก มันจะเขียนไฟล์เล็กๆ ลง bucket แล้วลบทิ้ง เพื่อเช็กกุญแจ กุญแจหรือชื่อ bucket ที่ผิดจะพังตรงนี้ ไม่ใช่ตอนตีสาม

## 6. เก็บที่ไหน และเก็บกี่ไฟล์

**ตั้งค่า → Backups → แก้ไข** bucket ที่เชื่อมแล้วจะขึ้นใต้หัวข้อ **เก็บไว้ที่ และเก็บกี่ไฟล์** ข้างๆ **เซิร์ฟเวอร์นี้**:

![แผงตั้งค่า backup ภาษาไทย: ทำเมื่อไร ทุกวัน เวลา 03:00 ใต้หัวข้อเก็บไว้ที่ และเก็บกี่ไฟล์ เซิร์ฟเวอร์นี้ถูกติ๊กไว้ เก็บ 7 ไฟล์ และ "S3-compatible storage · Local bucket" ถูกติ๊กไว้ เก็บ 30 ไฟล์ ข้างหลังแผงคือรายการ backup วันที่ 8 ธ.ค. 2569 ตอน 11:16 และ 11:14](/images/blog/encrypted-backups-s3/settings.th.png)

ผมเก็บ 7 ไฟล์บน server และ 30 ไฟล์ใน bucket ดิสก์ของ server เป็นสำเนาที่แพงและเปราะบาง ส่วน storage ของ bucket ราคาถูกและอยู่รอดแม้ server หาย

ก่อนผมกดอะไร ในรายการมี backup อยู่แล้วหนึ่งไฟล์ คือแถว 11:14 ที่เป็น **ตามรอบ** ผมเปิดเว็บตอน 11:13 ซึ่งเลยตีสามมานานแล้ว backup ของวันนั้นจึงถึงเวลา และตัวรัน job ก็ทำให้หนึ่งนาทีต่อมา มันอยู่บน server อย่างเดียว เพราะตอนนั้นยังไม่ได้ติ๊ก bucket ระหว่างนั้นหน้านี้จะเตือนว่า backup อยู่แค่บนดิสก์ของ server นี้

ค่า `frequency`, `at` และ `keep` ใน config เป็นแค่ค่าเริ่มต้นที่นี่ admin เปลี่ยนได้ และ **ใช้ค่าจากโค้ด** เอาค่าเดิมกลับมา ถ้าตั้ง `locked: true` ใน config จะเปลี่ยนในหน้า admin ไม่ได้

## 7. Backup ตอนนี้

backup ตามรอบรันพร้อม scheduled job ของเว็บ คือทุกนาทีบน server ที่รันตลอดอย่าง `easy-cms serve` หรือจาก cron ที่เรียก `<api>/jobs/run` บนโฮสต์แบบ serverless ถ้าอยากได้ backup ตอนนี้เลย กด **Backup ตอนนี้**:

![ตั้งค่า → Backups ภาษาไทย ตารางเวลาคือทุกวัน เวลา 03:00 เซิร์ฟเวอร์นี้ · 7 และ S3-compatible storage · Local bucket · 30 แถวบนคือ backup วันที่ 8 ธ.ค. 2569 11:16 สำเร็จ โดย admin@example.test 8.0 KB easy-cms-2026-12-08-1116.db.gz.enc เก็บแล้วทั้งบนเซิร์ฟเวอร์นี้และใน Local bucket พร้อมปุ่มดาวน์โหลด แถวล่างคือ backup ตามรอบตอน 11:14 ขนาด 7.5 KB เก็บแล้วบนเซิร์ฟเวอร์นี้](/images/blog/encrypted-backups-s3/list.th.png)

สำเร็จ 8.0 KB เก็บไว้ทั้งสองที่ สำเนาใน bucket ตรงกับบน server ทุกไบต์:

```
$ ls backups/
easy-cms-2026-12-08-1114.db.gz.enc
easy-cms-2026-12-08-1116.db.gz.enc
$ # ใน bucket:
    8183 easy-cms-2026-12-08-1116.db.gz.enc
```

ถ้า bucket ล่ม CMS จะลองใหม่หลัง 1, 5 และ 30 นาทีจากไฟล์บน server แล้วค่อยบอกว่าสำเนานั้นล้มเหลว [plugin notify](https://easycms.dev/guide/notifications) แจ้งคุณได้เมื่อเกิดเรื่องนี้

## 8. ในไฟล์มีอะไร

```
$ xxd -l 32 easy-cms-2026-12-08-1116.db.gz.enc
00000000: 4543 4d53 4241 4b31 f85c 0651 62d0 d713  ECMSBAK1.\.Qb...
00000010: 6af2 dfa5 2c9e 930a 7c77 aabf e996 2ad7  j...,...|w....*.
```

โครงสร้าง:

| ไบต์ | คืออะไร |
|---|---|
| 8 | `ECMSBAK1` ให้รู้ว่าเป็นไฟล์อะไร |
| 12 | IV สุ่ม ใหม่ทุกไฟล์ |
| ที่เหลือ ลบ 16 | ไฟล์ SQLite ที่ gzip แล้ว เข้ารหัสด้วย AES-256-GCM |
| 16 ตัวสุดท้าย | tag ของ GCM ที่พิสูจน์ว่าไม่มีอะไรถูกแก้ |

กุญแจ AES คือ SHA-256 ของ `EASY_CMS_BACKUP_KEY` ของคุณ ในไฟล์ไม่มีอย่างอื่น ไม่มีคำใบ้เรื่องกุญแจ ไม่มีชื่อเว็บนอกจากในชื่อไฟล์

## 9. กู้คืนแบบปกติ

การกู้คืนทำบน server ไม่ใช่ในหน้า admin ดึงไฟล์ลงมาจาก bucket แล้วถอดรหัสด้วย CLI ซึ่งอ่านกุญแจจาก config และ `.env` ของเว็บ:

```
$ npx easy-cms backup:decrypt easy-cms-2026-12-08-1116.db.gz.enc
Decrypted …/easy-cms-2026-12-08-1116.db.gz.enc to …/easy-cms-2026-12-08-1116.db.gz
```

มันไม่ยอมเขียนทับไฟล์ที่มีอยู่:

```
$ npx easy-cms backup:decrypt easy-cms-2026-12-08-1116.db.gz.enc
…/easy-cms-2026-12-08-1116.db.gz already exists; choose another name with --out.
```

ถ้ากุญแจผิด:

```
The backup could not be decrypted: wrong key, or a changed file
```

จากนั้นแตกไฟล์ แล้วดูข้างในก่อนจะเชื่อมัน:

```
$ gunzip -k easy-cms-2026-12-08-1116.db.gz
$ file easy-cms-2026-12-08-1116.db
easy-cms-2026-12-08-1116.db: SQLite 3.x database, …
$ sqlite3 easy-cms-2026-12-08-1116.db "select id, title from ecms_posts"
1|Opening hours
2|Price list
3|Refund policy
```

เพื่อลองทั้งกระบวนการ ผมลบ "Refund policy" ในหน้า admin แล้ว:

1. หยุด server
2. คัดลอกไฟล์ที่แตกแล้วไปทับ `cms.db`
3. ลบ `cms.db-wal` และ `cms.db-shm`
4. เปิด server

โพสต์กลับมาครบทั้งสาม

ต้องลบไฟล์ `-wal` และ `-shm` เพราะเป็นของฐานข้อมูลเก่า และ SQLite จะพยายามเอามันไปใช้กับฐานข้อมูลใหม่

ถ้าใช้ Postgres ตัว backup ก็ยังเป็นไฟล์ SQLite คุณคัดลอกมันเข้าฐานข้อมูลว่างด้วย `easy-cms copy` คู่มือมีขั้นตอนอยู่

## 10. กู้คืนโดยไม่มี Easy CMS

สมมติว่าอีกสองปีข้างหน้า เว็บไม่อยู่แล้ว คุณมี bucket ที่เต็มไปด้วยไฟล์ `.enc` และกุญแจใน password manager คุณไม่ต้องใช้ Easy CMS เพื่ออ่านมัน Node ทำได้:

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

ผลคือไฟล์ `.db.gz` เดียวกับที่ `backup:decrypt` เขียน เก็บโค้ดไม่กี่บรรทัดนี้ไว้ข้างๆ กุญแจ เพราะมันคือรูปแบบไฟล์ทั้งหมด

ผมลองสลับไบต์หนึ่งตัวกลางไฟล์ด้วย Node ปฏิเสธด้วย `Unsupported state or unable to authenticate data` และ CLI ให้ข้อความ "wrong key, or a changed file" แบบเดียวกัน GCM ตรวจทั้งไฟล์ก่อนจะคืนอะไรออกมา คุณจึงกู้ backup ที่เสียหายโดยไม่รู้ตัวไม่ได้

## 11. หลังกู้คืน

backup คัดลอกฐานข้อมูลระหว่างที่ตัวมันเองยังทำไม่เสร็จ สำเนาจึงมีแถวของ backup นั้นอยู่ด้วย บน 1.61.3 แถวนั้นในสำเนาเป็นสำเร็จ (done):

```
$ sqlite3 easy-cms-2026-12-08-1116.db \
    "select id, state, trigger, filename, size from ecms_database_backups"
1|done|scheduled|easy-cms-2026-12-08-1114.db.gz.enc|7671.0
2|done|manual|easy-cms-2026-12-08-1116.db.gz.enc|
```

ขนาดว่างอยู่ เพราะยังไม่รู้ขนาดจนกว่าสำเนาจะถูกบีบอัดเสร็จ หลังกู้คืน หน้า Backups เป็นแบบนี้:

![ตั้งค่า → Backups ภาษาไทย หลังกู้คืน: backup วันที่ 8 ธ.ค. 2569 11:16 สำเร็จ โดย admin@example.test ไม่มีขนาด easy-cms-2026-12-08-1116.db.gz.enc เก็บแล้วบนเซิร์ฟเวอร์นี้และใน Local bucket ข้างล่างคือ backup ตามรอบตอน 11:14 ขนาด 7.5 KB](/images/blog/encrypted-backups-s3/after-restore.th.png)

กด **Backup ตอนนี้** ได้ทันที:

```
POST /admin/backups → 202 {"id":3,"state":"pending",…}
Backup easy-cms-2026-12-08-1117.db.gz.enc written (8826 bytes)
```

รายการแสดง backup ที่ฐานข้อมูลรู้จักตอนทำสำเนา backup ที่ใหม่กว่านั้นจะหายจากรายการ แต่ไฟล์ยังอยู่บน server และใน bucket

บน 1.61.2 มีสองเรื่องที่ต่างออกไป:

- **backup ที่กู้คืนมาบอกว่ายังทำอยู่** สำเนาเก็บแถวของตัวเองเป็น `running` หลังกู้คืน หน้านั้นจึงขึ้นว่ากำลัง backup และปุ่ม **Backup ตอนนี้** ตอบ `409 A backup is already running` แถวนั้นค้างอยู่อย่างนั้นจนกว่า job จะรันและเปลี่ยนเป็นไม่สำเร็จ ซึ่งต้องรอ 30 นาทีขึ้นไป
- **ถ้า config มีแค่ backup ที่ตั้งเวลาไว้ จะไม่มีอะไรรันตามเวลาเลย** `easy-cms serve` เริ่มตัวรัน job เฉพาะเมื่อมีการเผยแพร่ตามเวลา, webhook, อีเมล, `jobs`, outbox หรือ realtime config ของผมไม่มีสักอย่าง "ทุกวัน เวลา 03:00" จึงไม่เคยเกิดขึ้น และแถวที่ค้างก็ไม่เคยถูกเคลียร์ ต้องรัน `npx easy-cms jobs:run` เองถึงจะได้ทั้งสองอย่าง

1.61.3 เริ่มตัวรัน job เสมอเมื่อฐานข้อมูลทำ backup ได้ คือ SQLite หรือ Postgres ที่ตั้ง `backups.sqlite` ไว้ เว็บของผมที่มีแค่ `backups` ใน config ทำ backup ตามรอบได้เองหนึ่งนาทีหลังเปิดเว็บ (ข้อ 6) ถ้ายังใช้ 1.61.2 อยู่ ให้อัปเกรด ระหว่างที่ยังอัปเกรดไม่ได้ ให้รัน job จาก cron ของ server:

```
*/5 * * * * cd /srv/my-site && npx easy-cms jobs:run
```

คู่มือบอกว่า dashboard จะเตือน admin เมื่อไม่มี backup ตามรอบที่เสร็จเลยในสองรอบ ผมไม่ได้รอสองวันเพื่อดู

![ซ้ายคือการสำรอง: ทุกวันตอน 03:00 หรือกด Backup ตอนนี้ คัดลอก SQLite แล้ว gzip ตามด้วย ECMSBAK1, IV 12 ไบต์, AES-256-GCM และ tag 16 ไบต์ โดย key = sha256(EASY_CMS_BACKUP_KEY) เก็บ 7 ไฟล์บน server นี้และ 30 ไฟล์ใน bucket S3 ลองใหม่หลัง 1, 5 และ 30 นาที ขวาคือการกู้คืน: ไฟล์ .enc จาก bucket, backup:decrypt หรือ decrypt.mjs, gunzip แล้วดูข้างในด้วย sqlite3 จากนั้นหยุด แทน cms.db ลบ -wal และ -shm แล้วเปิด แถวของ backup เองกลับมาเป็นสำเร็จ ไม่มีขนาด และกด Backup ตอนนี้ได้ทันที Easy CMS 1.61.3: serve เริ่มตัวรัน job เสมอเมื่อฐานข้อมูลทำ backup ได้](/images/blog/encrypted-backups-s3/diagram-1.th.png)

## ใช้ Google Drive แทน (ไม่ได้ลอง)

ส่วนนี้ผมไม่ได้รัน มาจากคู่มือ Drive ทำงานผ่านแอป Google Cloud ของคุณเอง และขอสิทธิ์แค่ `drive.file` จึงเห็นเฉพาะไฟล์ที่มันสร้าง

1. ใน Google Cloud console สร้าง project แล้วเปิด **Google Drive API**
2. ใน **Google Auth Platform** ตั้ง audience เป็น **External** แล้วกด **Publish app** แอปที่ค้างอยู่ใน *Testing* จะหลุดการเชื่อมต่อหลัง 7 วัน และ backup จะหยุด
3. **Clients → Create client → Web application** ใส่ redirect URI ที่แสดงใน **ตั้งค่า → Integrations → Google Drive → App keys**
4. วาง client ID กับ secret ใน **App keys** แล้วกด **Connect**

backup จะไปอยู่ในโฟลเดอร์ชื่อ **Easy CMS backups – ชื่อเว็บของคุณ**

## สิ่งที่บทความนี้ไม่ครอบคลุม

- **ไฟล์ที่อัปโหลด** backup มีแค่ฐานข้อมูล ให้ backup โฟลเดอร์หรือ bucket ของไฟล์อัปโหลดแยกเอง เปิด versioning ของ bucket S3 เป็นทางที่ง่ายสุด
- **ไฟล์ที่ดาวน์โหลดจากหน้า admin ถูกถอดรหัสแล้ว** สะดวก แต่แปลว่าไฟล์ที่ดาวน์โหลดไว้บนโน้ตบุ๊กของใครสักคนคือฐานข้อมูลทั้งก้อนที่อ่านได้เลย
- **กุญแจ** ทำหายแล้ว backup ก็เป็นแค่ขยะ ถ้ามันหลุดไปพร้อม bucket การเข้ารหัสก็ไม่ได้ช่วยอะไร
- **โฮสต์แบบ serverless** `backups/` บนดิสก์ของ function หายไปทุกครั้งที่ deploy ให้ส่ง backup ไปปลายทาง หรือตั้ง `backups.storage` เป็น bucket แบบ private

## สรุปทั้งหมด

1. ใช้ 1.61.3 ขึ้นไป `npm install @easy-cms/plugin-backups` แล้วเพิ่ม `backups` และ `backupsPlugin()` ใน config
2. `openssl rand -hex 32` ใส่ใน `EASY_CMS_BACKUP_KEY` และเก็บสำเนาไว้ใน password manager
3. เชื่อม bucket แบบ private ที่ ตั้งค่า → Integrations → Backups
4. ติ๊กมันที่ ตั้งค่า → Backups → แก้ไข พร้อมจำนวนที่เก็บของมันเอง
5. กด **Backup ตอนนี้** แล้วเช็กว่าเก็บไว้ทั้งสองที่
6. ลองกู้คืน: `backup:decrypt`, `gunzip`, ดูข้างใน, หยุด server, แทน `cms.db`, ลบ `-wal` และ `-shm`, เปิด server
7. เก็บ `decrypt.mjs` ไว้ข้างๆ กุญแจ
8. หลังกู้คืน backup ที่กู้มาจะแสดงเป็นสำเร็จโดยไม่มีขนาด และ backup ที่ใหม่กว่าจะหายจากรายการ แต่ไฟล์ยังอยู่ที่เดิม
