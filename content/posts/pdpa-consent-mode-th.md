---
title: "ขอความยินยอมตาม PDPA บนเว็บไทย: Google Tag Manager, Consent Mode v2 และหลักฐานของทุกการเลือก ทีละขั้น"
slug: pdpa-consent-mode-th
language: th
category: Guide
publishedAt: 2027-02-23
coverText: "Consent Mode v2"
excerpt: "ติดตั้ง Google Tag Manager บนเว็บไทยด้วย Nuxt แบบที่ไม่มีอะไรติดตามผู้เข้าชมก่อนเขาเลือก แสดง banner ภาษาไทย เก็บบันทึกทุกการเลือก และให้เปลี่ยนใจได้จาก footer สิ่งที่เห็นใน dataLayer ในแต่ละขั้น วิธีตั้งให้ทำงานแบบ basic และบั๊กหนึ่งตัวที่เจอระหว่างทาง"
---
เว็บไทยจำนวนมากวาง snippet ของ Google Tag Manager ไว้ใน `<head>` ใส่ cookie banner จากที่ไหนสักแห่ง แล้วถือว่าเสร็จ ลองเปิด devtools บนเว็บแบบนั้นดู หลายเว็บมีคุกกี้ของ Google Analytics ตั้งแต่ก่อนเราจะคลิกอะไรเลย banner เป็นแค่ของประดับ

พ.ร.บ.คุ้มครองข้อมูลส่วนบุคคล (PDPA) บังคับใช้เต็มรูปแบบตั้งแต่มิถุนายน 2565 สำหรับคุกกี้ที่ไม่จำเป็นต่อการทำงานของเว็บ เช่น คุกกี้วิเคราะห์และคุกกี้โฆษณา สิ่งที่กฎหมายคาดหวังคล้ายกับ GDPR ของ EU คือ ถามก่อน แยกตามวัตถุประสงค์ ปฏิเสธต้องง่ายเท่ายอมรับ เปลี่ยนใจได้ และพิสูจน์ได้ว่าเขาเลือกอะไร

บทความนี้ทำสิ่งนั้นให้เว็บร้านค้าเล็กๆ ภาษาไทยด้วย Nuxt และ plugin analytics ของ Easy CMS ทุกขั้นข้างล่างรันจริง: แอป Nuxt ใหม่, Easy CMS 1.61.1, Chrome (บั๊กท้ายบทความผมตรวจซ้ำบน 1.61.2 ด้วย) ทุกครั้งที่บอกว่า `dataLayer` มีอะไร ผมพิมพ์ออกมาดูจริง

ข้อควรระวังก่อนเริ่ม: ผมเป็นนักพัฒนา ไม่ใช่นักกฎหมาย บทความนี้พูดถึงกลไก ส่วนนโยบายความเป็นส่วนตัวและสิ่งที่คุณเก็บ ควรถามคนที่อ่านกฎหมายเป็นอาชีพ

## สิ่งที่จะทำ

- เว็บ Nuxt ภาษาไทย ที่ตั้งค่า Google Tag Manager จากหน้า admin ไม่ได้เขียนตายตัวในโค้ด
- Consent Mode v2 เป็น **denied** ทุกหมวด จนกว่าผู้เข้าชมจะเลือก
- banner ภาษาไทย มีปุ่ม **ยอมรับทั้งหมด** และ **ปฏิเสธทั้งหมด** วางคู่กัน และ **ตั้งค่า** เพื่อเลือกรายหมวด
- บันทึกของทุกการเลือก: ID สุ่ม, หมวดที่เลือก, เวอร์ชันของ banner และเวลา ไม่เก็บ IP
- ลิงก์ **ตั้งค่าคุกกี้** ใน footer ที่เปิด banner ได้อีกครั้ง

## 1. เว็บ Nuxt กับ Easy CMS

```bash
npx nuxi@latest init shop-th --template minimal
cd shop-th
npm create easy-cms@latest -- --db sqlite --yes
npm install @easy-cms/plugin-analytics
```

`create-easy-cms` เห็นว่าเป็นโปรเจกต์ Nuxt จึงเพิ่ม module `@easy-cms/nuxt`, ไฟล์ `easy-cms.config.ts` และ `EASY_CMS_SECRET` แบบสุ่มใน `.env` ให้ จากนั้นเพิ่ม plugin ใน config:

```ts
// easy-cms.config.ts
import { defineConfig } from '@easy-cms/core'
import { sqlite } from '@easy-cms/db-sqlite'
import { analyticsPlugin } from '@easy-cms/plugin-analytics'

export default defineConfig({
  secret: process.env.EASY_CMS_SECRET ?? '',
  db: sqlite({ url: process.env.DATABASE_URL ?? 'file:./cms.db' }),
  admin: { locale: 'th' },
  plugins: [analyticsPlugin({ defaults: { gtm: process.env.GTM_ID } })],
  // … collection ของคุณ
})
```

`defaults.gtm` เป็นแค่ค่าเริ่มต้น เมื่อมีคนกดบันทึก **ตั้งค่า → Analytics และความยินยอม** ใน admin ค่าใน admin จะชนะ ทีมการตลาดจึงเปลี่ยน container ได้โดยไม่ต้อง deploy ผมใช้ ID สมมติ `GTM-ABC1234` ใน `.env` Google ส่ง container ว่างกลับมาสำหรับ ID ที่ไม่รู้จัก ซึ่งพอสำหรับดูว่าเกิดอะไรขึ้น

## 2. หน้าเว็บ

เมื่อติดตั้ง plugin แล้ว module ของ Nuxt จะใส่ script ให้ทุกหน้าเอง: `<script src="/api/cms/analytics.js" async>` บน Next.js ให้วาง `<EasyAnalytics />` ใน root layout ส่วนเว็บอื่นๆ ก็วาง script tag บรรทัดเดียวนี้

ในหน้าเว็บมีสองเรื่องที่สำคัญ banner พูดภาษาเดียวกับหน้าเว็บ โดยอ่านจาก `<html lang>` จึงต้องตั้งค่านี้ และต้องมีทางให้ผู้เข้าชมกลับไปที่ banner ได้ element ไหนก็ได้ที่มี `data-easy-consent` จะเปิด banner

```vue
<!-- app/app.vue -->
<script setup lang="ts">
useHead({ htmlAttrs: { lang: 'th' } })
</script>

<template>
  <div class="site">
    <header><NuxtLink to="/">ร้านกาแฟบ้านสวน</NuxtLink></header>
    <NuxtPage />
    <footer>
      <NuxtLink to="/privacy">นโยบายความเป็นส่วนตัว</NuxtLink>
      ·
      <a href="#" data-easy-consent>ตั้งค่าคุกกี้</a>
    </footer>
  </div>
</template>
```

## 3. ตั้งค่าใน admin

รัน `npm run dev` เปิด `/admin` แล้วสร้าง admin คนแรกในหน้า setup (ถ้าใช้ Easy CMS 1.61.1 หรือเก่ากว่า ระหว่างที่ dev server รันอยู่ ให้ใช้หน้านี้ ไม่ใช่ `npx easy-cms admin:create` เหตุผลอยู่ท้ายบทความ)

**ตั้งค่า → Analytics และความยินยอม** มี container ID, จะแสดง banner หรือไม่, หัวข้อและข้อความของ banner (ว่างไว้ = ข้อความในตัว เป็นภาษาไทยในหน้าภาษาไทย), หน้านโยบายความเป็นส่วนตัว, จะขอความยินยอมที่ไหน และเก็บบันทึกไว้นานเท่าไร ผมตั้งหน้านโยบายเป็น `/privacy` ที่เหลือปล่อยไว้

![ตั้งค่า → Analytics และความยินยอม ใน admin ภาษาไทย: Google Tag Manager container GTM-ABC1234, ติ๊ก "แสดง banner ขอความยินยอม", หัวข้อและข้อความของ banner ว่าง และหน้านโยบายความเป็นส่วนตัวเป็น /privacy](/images/blog/pdpa-consent-mode/admin-settings.png)

**ขอความยินยอม** มีสองตัวเลือก **ทุกประเทศ** เป็นค่าเริ่มต้น และเป็นตัวที่ผมจะใช้กับเว็บไทย อีกตัวคือ **เฉพาะ EU/EEA, สหราชอาณาจักร, สวิตเซอร์แลนด์ และไทย** ซึ่งปฏิเสธเป็นค่าเริ่มต้นใน 33 ประเทศนั้น และอนุญาตที่อื่น Google ดูภูมิภาคจาก IP ของผู้เข้าชม คนไทยที่ใช้ VPN ต่างประเทศจึงถูกนับเป็นคนต่างประเทศ

## 4. การเข้าชมครั้งแรก

ผู้เข้าชมใหม่เห็นแบบนี้:

![หน้าแรกของร้านกาแฟ มี banner ขอความยินยอมอยู่ด้านล่าง: หัวข้อ "คุกกี้บนเว็บไซต์นี้" ข้อความสั้นๆ พร้อมลิงก์นโยบายความเป็นส่วนตัว และปุ่มสามปุ่ม: ปฏิเสธทั้งหมด กับ ยอมรับทั้งหมด สีและขนาดเท่ากัน และ ตั้งค่า เป็นลิงก์](/images/blog/pdpa-consent-mode/banner.png)

**ปฏิเสธทั้งหมด** กับ **ยอมรับทั้งหมด** ขนาดและสีเท่ากัน และ **ปฏิเสธทั้งหมด** อยู่ก่อน ตั้งใจให้เป็นแบบนี้ ลิงก์ "ปฏิเสธ" สีเทาใต้ปุ่ม "ยอมรับ" สีเขียวใหญ่ๆ ไม่ได้ทำให้การปฏิเสธง่ายเท่าการยอมรับ

นี่คือ `dataLayer` ก่อนคลิกอะไร ที่พิมพ์ออกมาจากหน้าเว็บ:

```js
[
  ['consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied',
    ad_personalization: 'denied', analytics_storage: 'denied',
    wait_for_update: 500,
  }],
  ['set', 'ads_data_redaction', true],
  // แล้วตามด้วย gtm.js, gtm.dom, gtm.load ของ Tag Manager เอง
]
```

ค่าเริ่มต้นของความยินยอมมาก่อน Tag Manager จะโหลด ตามลำดับที่ Google ขอ สัญญาณทั้งสี่ของ Consent Mode v2 เป็น denied ส่วน `ads_data_redaction` บอกแท็กโฆษณาของ Google ให้ตัดตัวระบุการคลิกทิ้งตราบที่ `ad_storage` ยังเป็น denied

ตอนนี้หน้าเว็บ**ไม่มีคุกกี้เลยสักตัว** แต่ได้ขอ `gtm.js` ไปแล้ว Tag Manager โหลดก่อนผู้เข้าชมเลือก ส่วนแท็กข้างในจะส่งอะไรหรือไม่ ขึ้นกับว่าตั้งแท็กไว้อย่างไร ซึ่งจะกลับมาพูดอีกที

## 5. การเลือก

**ตั้งค่า** แสดงสามหมวด **จำเป็น** ติ๊กไว้และเอาออกไม่ได้ ใช้กับคุกกี้ที่จำการเลือกนี้

![banner ที่เปิดหน้าตั้งค่า: จำเป็น (เปิดตลอด ติ๊กไว้และกดไม่ได้), การวิเคราะห์ และการตลาด แต่ละหมวดมีคำอธิบายภาษาไทยหนึ่งบรรทัดและ checkbox และปุ่ม ปฏิเสธทั้งหมด, ยอมรับทั้งหมด และ บันทึกการเลือก](/images/blog/pdpa-consent-mode/banner-settings.png)

ผมติ๊ก **การวิเคราะห์** อย่างเดียวแล้วกด **บันทึกการเลือก** มีสามอย่างเกิดขึ้น

`dataLayer` ได้ update หนึ่งรายการและ event หนึ่งตัว:

```js
['consent', 'update', {
  analytics_storage: 'granted',
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
}]
{ event: 'easy_consent', consent: { analytics: true, marketing: false } }
```

คุกกี้ first-party ชื่อ `easy_consent` ถูกตั้งไว้ 12 เดือน:

```json
{ "v": "9mfqvi", "id": "ac886d11-9f43-44f9-9c8a-2d33dc1dff46", "a": 1, "m": 0, "t": 1796365859332 }
```

คือเวอร์ชันของ banner, ID สุ่ม, วิเคราะห์ใช่, การตลาดไม่ และเวลา

และหน้าเว็บส่งการเลือกเดียวกันไปที่ `POST /api/cms/analytics/consent` โดยไม่แนบคุกกี้ (`credentials: 'omit'`) บันทึกจึงไม่ระบุตัวใคร แม้ผู้เข้าชมจะล็อกอินอยู่ก็ตาม

หน้าถัดไปไม่มี banner แล้ว script อ่านคุกกี้ แล้ว push ค่าเริ่มต้น ตามด้วยการเลือกที่เก็บไว้ แล้วตามด้วย event `easy_consent` ทั้งหมดก่อน Tag Manager เริ่ม แท็กจึงเห็นสถานะความยินยอมที่ถูกต้องตั้งแต่ event แรก

## 6. หลักฐาน

ทุกการเลือกเป็นหนึ่งแถวใน **บันทึกความยินยอม** ใต้เมนูตั้งค่า ผมเปิดคอลัมน์การวิเคราะห์ การตลาด และเวอร์ชัน banner:

![รายการบันทึกความยินยอมใน admin ภาษาไทย: สองแถวที่มี ID สุ่มเดียวกัน แถวใหม่ การวิเคราะห์ "ไม่" การตลาด "ไม่" แถวเก่า การวิเคราะห์ "ใช่" การตลาด "ไม่" ทั้งสองแถวเวอร์ชัน banner 9mfqvi](/images/blog/pdpa-consent-mode/admin-records.png)

มีสองแถวเพราะผมเปลี่ยนใจ (หัวข้อถัดไป) ทั้งสองแถวมี ID เดียวกัน คือ ID ในคุกกี้ของผู้เข้าชม ประวัติของเบราว์เซอร์หนึ่งเครื่องจึงอ่านจากบนลงล่างได้

บันทึกหนึ่งแถวมี ID, สองหมวด, เวอร์ชันของ banner และเวลา ไม่มี IP และไม่มี user agent admin อ่านและลบได้ แต่ไม่มีใครแก้ได้ ผมลอง `PATCH` บันทึกด้วยบัญชี admin ได้ `403 You are not allowed to do this` หลักฐานที่แก้ทีหลังได้ไม่ใช่หลักฐาน

บันทึกถูกลบเมื่อครบ **เก็บบันทึกไว้ (วัน)**: ค่าเริ่มต้น 730 วัน ต่ำสุด 30 วัน plugin ลบบันทึกเก่าทีละไม่กี่แถวทุกครั้งที่มีบันทึกใหม่เข้ามา จึงไม่ต้องตั้ง job เอง

endpoint ที่เขียนบันทึกเปิดสาธารณะ เพราะผู้เข้าชมที่ไม่มีบัญชีต้องบันทึกการเลือกได้ มันรับแค่ ID ที่เป็นตัวอักษร ตัวเลข และขีด ยาว 8 ถึง 64 ตัว, เวอร์ชันสั้นๆ และ boolean สองตัว อย่างอื่นได้ `400` และ rate limit ของ CMS ใช้กับ request นี้เหมือน request อื่น

## 7. เปลี่ยนใจ

PDPA ขอให้การถอนความยินยอมง่ายเท่าการให้ ในเว็บนี้คือคลิกเดียว **ตั้งค่าคุกกี้** ใน footer เปิด banner ตรงไปที่หน้าตั้งค่า ติ๊กตามที่เลือกไว้ และ focus ของคีย์บอร์ดอยู่ที่ **ปฏิเสธทั้งหมด** ผมกดปุ่มนั้น:

```js
['consent', 'update', {
  analytics_storage: 'denied', ad_storage: 'denied',
  ad_user_data: 'denied', ad_personalization: 'denied',
}]
```

บันทึกใหม่ถูกเขียนด้วย ID เดิม ลองดูว่าสิ่งนี้ทำอะไรได้และไม่ได้ ต่อจากนี้แท็กของ Google จะไม่ตั้งหรืออ่านคุกกี้วิเคราะห์บนเบราว์เซอร์นี้ คุกกี้ที่ตั้งไปแล้วยังอยู่จนหมดอายุ และข้อมูลที่ส่งไป Google แล้วยังอยู่ใน Google Analytics การลบข้อมูลนั้นเป็นคำขอแยกที่ต้องทำใน Google Analytics ไม่ใช่สิ่งที่ banner ทำได้

## 8. เมื่อ banner เปลี่ยน

สมมติคุณเพิ่มวัตถุประสงค์ใหม่ในข้อความ หรือชี้ไปที่นโยบายความเป็นส่วนตัวฉบับใหม่ คนที่ยินยอมตามถ้อยคำเก่าไม่ได้ยินยอมตามถ้อยคำใหม่

เวอร์ชันของ banner คือ hash สั้นๆ ของข้อความทุกภาษา ทั้งหัวข้อ ข้อความ และหน้านโยบาย เปลี่ยนอย่างใดอย่างหนึ่งใน admin เวอร์ชันก็เปลี่ยน ผู้เข้าชมที่คุกกี้มีเวอร์ชันเก่าจะเห็น banner อีกครั้ง ผมทดสอบโดยใส่เวอร์ชันเก่าในคุกกี้แล้ว reload banner กลับมา บันทึกก็เก็บเวอร์ชันไว้ด้วย จึงบอกได้ว่าการเลือกแต่ละครั้งตอบถ้อยคำชุดไหน

## 9. ไม่ทำงานใน admin และ preview

editor เปิดเว็บทั้งวัน ในเฟรม live preview ของ admin และในหน้าที่เปิดด้วย `?preview=` script จะตั้ง `easyConsent` และ `easyAnalytics` เป็นฟังก์ชันที่ไม่ทำอะไร แล้วจบ ผมเปิด `/?preview=1` ไม่มี banner และไม่มี `dataLayer` เลย การเข้าชมของ editor ไม่ไปถึงรายงาน และปิดพฤติกรรมนี้ไม่ได้

## 10. ใน Tag Manager: basic หรือ advanced

Google อธิบายการใช้ Consent Mode ไว้สองแบบ:

- **Advanced:** แท็กโหลดก่อนผู้เข้าชมเลือก โดยความยินยอมเป็น denied แท็กของ Google จะส่ง ping แบบไม่มีคุกกี้: ไม่มีคุกกี้ ไม่มีตัวระบุ ใช้สำหรับการประมาณค่า (modelling)
- **Basic:** แท็กไม่ทำงานเลยจนกว่าผู้เข้าชมจะยินยอม

Easy CMS โหลด Tag Manager ก่อนผู้เข้าชมเลือก โดยทุกอย่างเป็น denied ส่วนต่อจากนั้นขึ้นกับแท็กใน container ของคุณ แท็ก GA4 ที่ตั้งค่าตามปกติทำงานแบบ advanced คือก่อนได้ความยินยอมจะส่ง ping แบบไม่มีคุกกี้

ถ้าต้องการแบบ basic ซึ่งสำหรับเว็บไทยผมจะเริ่มจากแบบนี้ ให้แท็กรอคำตอบของผู้เข้าชม Easy CMS ให้สัญญาณไว้แล้ว คือ event `easy_consent` ที่ push ตอนผู้เข้าชมเลือก และ push ซ้ำทุกครั้งที่โหลดหน้าหลังจากเลือกแล้ว

ใน Tag Manager:

1. **Variables → New → Data Layer Variable** ชื่อ `consent.analytics`
2. **Triggers → New → Custom Event** ชื่อ event `easy_consent` ทำงานเมื่อ *Some Custom Events* ที่ `consent.analytics` เท่ากับ `true`
3. ให้ **Google tag** (GA4) ทำงานด้วย trigger นี้ แทน *Initialization – All Pages*
4. ทำแบบเดียวกันกับ Google Ads และแท็กการตลาดอื่น โดยใช้ `consent.marketing`

แล้วเปิด **Advanced Settings → Consent Settings → Require additional consent for tag to fire** ของแต่ละแท็ก เพิ่ม `analytics_storage` (หรือสัญญาณโฆษณา) กันไว้อีกชั้น ถ้าวันหลังมีคนเพิ่ม trigger *All Pages* แท็กก็ยังรอความยินยอม

ผู้เข้าชมที่ไม่ตอบ ไม่ส่งอะไรเลย ผู้เข้าชมที่ตอบตกลง ถูกนับตั้งแต่หน้าที่เขาตอบ

## 11. event ที่ทีมการตลาดใช้ได้

plugin push event ด้วยชื่อมาตรฐานของ GA4 แท็ก GA4 จึงรับได้โดยไม่ต้องเขียนโค้ดเพิ่ม: `generate_lead` เมื่อส่งฟอร์มของ Easy CMS, `login` และ `sign_up` จาก client ของร้านค้า และชุดร้านค้าครบ (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`) ถ้าใช้ plugin e-commerce อย่างอื่นใช้ `track` ช่องค้นหาในหน้าทดสอบของผมทำแบบนี้:

```ts
window.easyAnalytics?.track('search', { search_term: q.value })
```

แล้ว `dataLayer` ได้ `{ event: 'search', search_term: 'เอธิโอเปีย' }` การ push เข้า `dataLayer` ไม่ได้ส่งอะไรออกไปเอง Consent Mode และ trigger ของคุณเป็นตัวตัดสินว่าอะไรออกจากเบราว์เซอร์

## 12. เครื่องมือขอความยินยอมของคุณเอง และ CSP

ถ้าบริษัทใช้ Cookiebot, OneTrust หรือ banner ของตัวเองอยู่แล้ว ให้ปิด **แสดง banner ขอความยินยอม** ค่าเริ่มต้นยังเป็น denied และเครื่องมือของคุณให้ความยินยอมด้วย `gtag('consent', 'update', …)` ซึ่งเครื่องมือส่วนใหญ่ทำอยู่แล้ว หรือด้วย:

```js
window.easyConsent.set({ analytics: true, marketing: false })
```

ถ้าเว็บส่ง Content Security Policy ให้อนุญาต Tag Manager: `script-src 'self' https://www.googletagmanager.com` และทุกอย่างที่แท็กของคุณโหลด

## บั๊กที่เจอ

รอบแรกพังกลางทาง ผมสร้าง admin ด้วย `npx easy-cms admin:create` ระหว่างที่ `nuxt dev` รันอยู่ ตามที่ `create-easy-cms` แนะนำ ไม่กี่นาทีต่อมา `/api/cms/analytics.js` ตอบ 500 และ log ของ server เต็มไปด้วย `Failed query: select … from ecms_globals`

สิ่งที่เห็น: ตอน CLI จบการทำงาน มันลบ write-ahead log ของ SQLite (`cms.db-wal`) และ index ของมัน (`cms.db-shm`) ทิ้ง ขณะที่ dev server ยังเปิดฐานข้อมูลอยู่ dev server เขียนต่อลงไฟล์ที่ไม่มีอยู่แล้ว ตอบ `200` อ่านสิ่งที่เขียนกลับมาได้ แต่ไม่มีอะไรไปถึง `cms.db` เลย การแก้ค่าตั้งหนึ่งครั้งและบันทึกความยินยอมหนึ่งแถวหายไป ผมทำซ้ำบนฐานข้อมูลใหม่ได้ ส่วนขั้นตอนเดียวกันกับ `easy-cms serve` แบบ standalone ไม่ลบ log

ทำไม: CLI แค่ทำสิ่งที่ SQLite ทำเมื่อ connection สุดท้ายปิด และเท่าที่มันมองเห็น มันคือ connection สุดท้ายจริงๆ เพราะ dev server เสีย lock ไปแล้ว `nuxi dev` เฝ้าดูไฟล์ใน root ของโปรเจกต์ เมื่อไฟล์ไหนเปลี่ยน มันจะเปิดไฟล์นั้น อ่านดูว่าเนื้อหาเปลี่ยนไหม แล้วปิด งานนี้รันใน process เดียวกับ server บน macOS และ Linux lock ของ SQLite เป็นของทั้ง process และการปิด handle ตัวไหนก็ตามของไฟล์ จะทำให้ lock ทุกตัวที่ process ถือบนไฟล์นั้นหลุดหมด ครั้งแรกที่ `cms.db` เปลี่ยน dev server จึงเสีย lock ไป โดยที่ SQLite ใน server ไม่รู้ตัว `easy-cms serve` ไม่มี watcher แบบนี้ จึงไม่โดน

ตัวแก้อยู่ใน Easy CMS 1.61.2 ([easy-cms#569](https://github.com/maritonx/easy-cms/pull/569)) ระหว่าง development ตอนนี้ Nuxt module ของ Easy CMS กันไม่ให้ `nuxi dev` เปิดไฟล์ฐานข้อมูล watcher จะได้ error กลับไป แล้วเปลี่ยนไปเทียบเวลาแก้ไขไฟล์แทน ซึ่งเป็นสิ่งที่มันทำอยู่แล้วเมื่ออ่านไฟล์ไม่ได้ ตัว SQLite ไม่ได้เปิดไฟล์ผ่าน Node จึงไม่โดนไปด้วย ผมรายงานเรื่อง watcher ไปที่ Nuxt CLI แล้วด้วย ([nuxt/cli#1728](https://github.com/nuxt/cli/issues/1728))

ผมรันขั้นตอนเดิมอีกครั้งบนฐานข้อมูลใหม่: ให้ `nuxt dev` สร้างตาราง แล้วรัน `npx easy-cms admin:create` แล้วแก้ค่าตั้งผ่าน dev server บน 1.61.1 หลังคำสั่งจบเหลือแค่ `cms.db` บน 1.61.2 `cms.db-wal` กับ `cms.db-shm` ยังอยู่ และค่าตั้งที่แก้อยู่ในไฟล์หลังผมหยุด server

ดังนั้นอัปเดตเป็น 1.61.2 ถ้ายังต้องใช้รุ่นเก่า บน SQLite ให้เลือกทำอย่างใดอย่างหนึ่ง:

- หยุด `nuxt dev` ก่อนรันคำสั่ง `easy-cms` กับไฟล์เดียวกัน
- สร้าง admin คนแรกจาก `/admin` แบบข้างบน
- ย้ายฐานข้อมูลออกจาก root ของโปรเจกต์ เช่น `file:./.data/cms.db` (สร้างโฟลเดอร์ไว้ก่อน) `nuxi dev` ดูแค่ไฟล์ที่อยู่ใน root ตรงๆ

## สิ่งที่ยังทำไม่ได้

- **ยังเป็น experimental** plugin ใช้เลขเวอร์ชันเดียวกับ Easy CMS แต่ยังไม่อยู่ใต้สัญญาเรื่องความเสถียร ชื่อ event, field ของการตั้งค่า และ API ของ `easyConsent` ยังเปลี่ยนได้ในรุ่น minor
- **ไม่มี IAB TCF** ถ้าขายโฆษณาผ่านเครือข่ายที่ต้องการ TCF string ต้องใช้ consent platform ที่ได้รับการรับรอง ปิด banner แล้วเชื่อมเครื่องมือนั้นแทน
- **หน้าตาของ banner เรียบๆ** มีตัวแปร CSS สามตัว `--easy-consent-accent`, `--easy-consent-bg` และ `--easy-consent-fg` และรองรับโหมดมืด banner อยู่ใน shadow root CSS ของเว็บจึงเข้าไปแตะส่วนอื่นข้างในไม่ได้
- **บันทึกพิสูจน์การเลือกของเบราว์เซอร์ ไม่ใช่ของคน** ตั้งใจให้เป็นแบบนั้น เพราะไม่มีอะไรที่ระบุตัวใคร ใช้ตอบคำถามว่า "เบราว์เซอร์นี้ยินยอมหรือไม่"
- **ไม่ได้เขียนนโยบายความเป็นส่วนตัวให้** คุณยังต้องมีนโยบายที่บอกว่าเก็บอะไร เพื่ออะไร นานแค่ไหน และส่งให้ใคร

## สรุป

เว็บนี้ใช้ไฟล์ Vue สองไฟล์และ config หนึ่งบรรทัด banner, ค่าเริ่มต้นของความยินยอม, บันทึก และการถอนความยินยอมมาจาก plugin และทีมการตลาดเปลี่ยน container และถ้อยคำได้จาก admin [คู่มือ analytics](/th/docs/analytics) มีการตั้งค่าและ event ทุกตัว รวมถึงการส่ง purchase จากฝั่ง server ผ่าน Measurement Protocol ของ GA4 ซึ่งขอเก็บไว้เป็นอีกบทความ

ถ้าคุณดูแลเว็บไทยและจัดการเรื่องความยินยอมต่างจากนี้ โดยเฉพาะถ้านักกฎหมายบอกให้ทำ อยากฟังครับ ที่ [GitHub discussions](https://github.com/maritonx/easy-cms/discussions)
