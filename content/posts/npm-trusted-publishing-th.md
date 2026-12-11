---
title: "Publish npm 32 แพ็กเกจโดยไม่มี npm token: trusted publishing และทุกแบบที่มันพังให้เราเห็น"
slug: npm-trusted-publishing-th
language: th
category: Engineering
publishedAt: 2027-01-28
coverText: "32 packages · 0 tokens"
excerpt: "Easy CMS ออก 32 แพ็กเกจในเวอร์ชันเดียวกันด้วยการ merge pull request ครั้งเดียว ไม่มี npm token เก็บไว้ที่ไหนเลย GitHub Actions พิสูจน์ตัวตนกับ npm ด้วย OIDC และทุกเวอร์ชันมี provenance บทความนี้เล่า workflow และความล้มเหลวห้าแบบที่เจอใน release 569 รอบ พร้อมสิ่งที่แก้แต่ละแบบ"
---
Easy CMS คือแพ็กเกจ npm 32 ตัว: core, admin, adapter ของฐานข้อมูลและที่เก็บไฟล์, plugin สิบสี่ตัว, CLI และตัวสร้างโปรเจกต์ ทุกตัวใช้เวอร์ชันเดียวกัน การออก release คือคลิกเดียว: merge pull request ชื่อ "Version Packages" ราวสองนาทีครึ่งหลังจากนั้นทั้ง 32 ตัวขึ้น npm แต่ละตัวมี provenance ที่ผูกกับ commit และ workflow run ที่ build มันพอดี

ไม่มี npm token สำหรับงานนี้ใน repository ใน secrets ของ repository หรือบนเครื่องใครเลย workflow ที่ออก release พิสูจน์ตัวตนกับ npm ด้วย OIDC token อายุสั้นจาก GitHub นี่คือ *trusted publishing* ของ npm และเราใช้มาตั้งแต่วันแรกของโปรเจกต์

ส่วนใหญ่มันทำงานได้ดี แต่ใน release 569 รอบมันก็พังมาห้าแบบ และสองแบบในนั้นดูจาก docs ไม่ออก บทความนี้เริ่มจาก workflow แล้วไล่ความล้มเหลวทีละแบบพร้อมสิ่งที่เราเปลี่ยน

## Workflow

ตัดเหลือส่วนที่สำคัญ:

```yaml
# .github/workflows/release.yml
on:
  push:
    branches: [main]
  workflow_dispatch:

concurrency: ${{ github.workflow }}-${{ github.ref }}

# Publishing uses npm trusted publishing (OIDC): each package on npmjs.com trusts
# maritonx/easy-cms + release.yml, so no npm token is stored in the repository.
permissions:
  contents: write
  pull-requests: write
  id-token: write

jobs:
  release:
    runs-on: ubuntu-24.04
    steps:
      - uses: actions/checkout@v7
        with:
          fetch-depth: 2
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: 24
          cache: pnpm
          registry-url: https://registry.npmjs.org
      # Trusted publishing needs npm 11.5.1 or newer.
      - run: npm install -g npm@11
      - run: pnpm install --frozen-lockfile
      - id: versions
        run: |
          if [ "${{ github.event_name }}" = workflow_dispatch ] ||
            git diff HEAD^ HEAD -- 'packages/*/package.json' | grep -q '^+  "version":'; then
            echo "changed=true" >> "$GITHUB_OUTPUT"
          fi
      - id: changesets
        uses: changesets/action@v2
        with:
          version-script: pnpm version-packages
          publish-script: ${{ steps.versions.outputs.changed == 'true' && 'pnpm release' || '' }}
          create-github-releases: false
          push-git-tags: false
        env:
          NPM_CONFIG_PROVENANCE: true
```

มีสี่บรรทัดที่ทำงานของ trusted publishing:

- **`id-token: write`** ให้ job ขอ OIDC token จาก GitHub ที่บอกว่า "นี่คือ release.yml ใน maritonx/easy-cms บน commit นี้"
- **`registry-url`** ให้ `setup-node` เขียน `.npmrc` สำหรับ registry ของ npm
- **`npm install -g npm@11`** npm ที่มากับ Node 24 เก่าเกินไปสำหรับ trusted publishing ต้องเป็น 11.5.1 ขึ้นไป
- **ไม่มี `NODE_AUTH_TOKEN`** ที่ไหนเลย เมื่อ npm ไม่เจอ token แต่มี OIDC token ให้ใช้ มันจะเอา OIDC token ไปแลกเป็นสิทธิ์ publish อายุสั้น ถ้าแพ็กเกจบน npmjs.com เชื่อ repository และไฟล์ workflow นี้

อีกฝั่งของข้อตกลงอยู่บน npmjs.com: แต่ละแพ็กเกจตั้ง *trusted publisher* เป็น GitHub Actions, `maritonx` / `easy-cms` / `release.yml` ไม่มี environment การตั้งค่านี้ไม่อยู่ใน git ซึ่งจะสำคัญในภายหลัง

![เส้นทางของแพ็กเกจหนึ่งตัวใน release: OIDC token จาก GitHub ของ maritonx/easy-cms และ release.yml แล้วผ่านการตรวจสี่ข้อ: npm 11.5.1 ขึ้นไป, แพ็กเกจมีอยู่บน npm, แพ็กเกจเชื่อ repo และ workflow นี้, ติ๊ก Allow npm publish แล้ว จากนั้น publish พร้อม provenance ถ้าไม่ผ่านข้อ 2, 3 หรือ 4 ได้ E404 เหมือนกันโดยไม่บอกเหตุผล แพ็กเกจอื่นยัง publish ต่อ และขั้น deploy หลังจากนั้นไม่ทำงาน check-npm-packages.mjs จับข้อ 2 ได้ก่อน release แต่มองไม่เห็นข้อ 3 กับ 4](/images/blog/npm-trusted-publishing/diagram-1.th.png)

ที่เหลือคือ [Changesets](https://github.com/changesets/changesets) ทุก pull request ที่แก้แพ็กเกจจะเพิ่มไฟล์ markdown เล็กๆ บอกว่าเปลี่ยนอะไร และเป็น patch หรือ minor ทุกครั้งที่ push เข้า `main` action จะรวมไฟล์พวกนั้นเป็น pull request "Version Packages" ที่เพิ่มเวอร์ชันและเขียน changelog การ merge PR นั้นจะ push เวอร์ชันใหม่เข้า `main` ขั้น `versions` เห็นเวอร์ชันที่เปลี่ยน แล้ว `pnpm release` (`turbo run build && changeset publish`) ก็ publish

การใช้เวอร์ชันเดียวกันทั้งหมดมาจากบรรทัดเดียวใน `.changeset/config.json`:

```json
"fixed": [["@easy-cms/*", "easy-cms", "create-easy-cms"]]
```

`fixed` แปลว่าถ้าแพ็กเกจไหนในกลุ่มได้เวอร์ชันใหม่ ทุกตัวได้ด้วย patch ของ plugin SEO ทำให้ `@easy-cms/db-postgres` ขยับจาก 1.61.0 เป็น 1.61.1 ไปด้วย พร้อม changelog ว่างๆ ดูรกบน npm แต่ไม่มีใครต้องมานั่งคิดว่า `@easy-cms/admin` ตัวไหนเข้ากับ `@easy-cms/core` ตัวไหน คำตอบทั้งหมดคือ "ใช้ 1.61.1 ทุกตัว"

ตรวจผลเองได้:

```bash
npm view @easy-cms/core@1.61.1 _npmUser
```

คำตอบคือ `GitHub Actions <npm-oidc-no-reply@github.com>` ไม่ใช่คน และหน้าเวอร์ชันบน npmjs.com แสดง provenance พร้อมลิงก์ไปที่ commit และ run

## พังแบบที่ 1: trusted publishing สร้างแพ็กเกจใหม่ไม่ได้

แบบนี้เจอแทบทุกครั้งที่มีแพ็กเกจใหม่

Trusted publishing publish *เวอร์ชัน* ใหม่ของแพ็กเกจที่เชื่อคุณได้ แต่สร้าง*แพ็กเกจ*ไม่ได้ เพราะบน npm ยังไม่มีอะไรให้เก็บการตั้งค่าความเชื่อถือ release แรกของ plugin ใหม่จึงพังสำหรับ plugin ตัวนั้น:

```
E404: Not Found - PUT https://registry.npmjs.org/@easy-cms%2fplugin-ecommerce - Not found
```

404 ตอน PUT คือวิธีที่ npm บอกว่า "คุณ publish ตัวนี้ไม่ได้" โดยไม่บอกว่าเพราะอะไร

มันแย่กว่าแค่แพ็กเกจเดียวพัง `changeset publish` ทำต่อไปเรื่อยๆ แพ็กเกจอีก 31 ตัวจึงถูก publish และ log บอกว่า `Publish command exited with code 1, but some packages were published` job เป็นสีแดง ขั้นตอนหลังจากนั้นจึงไม่ทำงาน ของเราคือ Docker image และการ deploy Studio ผลคือ release ที่อยู่บน npm 31 ตัว ขาดไปหนึ่ง และไม่ได้ deploy

วันแรก release แรกสุด (ตอนนั้นยังใช้ `NPM_TOKEN`) พังแบบเดียวกันตอนสร้าง `@easy-cms/core` และแพ็กเกจสิบตัวแรกถูก publish ด้วยมือ หลังย้ายมาใช้ trusted publishing ก็เกิดกับ `plugin-seo` ในเดือนกันยายน, `plugin-ecommerce` ในเดือนตุลาคม และ `db-memory` ในเดือนพฤศจิกายน ซึ่งพังในสอง release รอบหนึ่งลองสี่ครั้งติด ก่อนจะมีคน publish ด้วยมือ

วิธีแก้คือขั้นตอนที่ทำด้วยมือ publish เวอร์ชันแรกจากเครื่องตัวเอง แล้วตั้ง trusted publisher บน npmjs.com เวอร์ชันแรกพวกนั้นไม่มี provenance เพราะไม่ได้มาจาก CI เรายอมรับข้อนี้ไว้ในบันทึกการตัดสินใจเรื่อง release: เวอร์ชันแรกของแพ็กเกจใหม่มาจากเครื่องของผู้ดูแล

ตั้งแต่พฤศจิกายนมีตัวตรวจ `scripts/check-npm-packages.mjs` ที่ถาม registry ว่าแพ็กเกจ public แต่ละตัวมีอยู่หรือยัง มันรันในทุก pull request เป็นคำเตือน เพื่อให้ยัง merge แพ็กเกจใหม่ได้ และรันใน pull request "Version Packages" เป็น error ก่อนถึง release ที่จะพัง:

```
::warning title=Not on npm yet::@easy-cms/plugin-x has never been published; the release would fail for it.
The release publishes with trusted publishing, which can only publish packages that exist and trust it. For each:
  1. Publish a first version by hand: pnpm --filter <name> publish --access public --no-git-checks
  2. On npmjs.com, Settings > Trusted Publisher > GitHub Actions: maritonx / easy-cms / release.yml, no environment
  3. Under "Allowed actions", tick "Allow npm publish": without it the release may only stage, and npm answers E404
Steps 2 and 3 in one command: npx npm@12 trust github <name> --file release.yml --repo maritonx/easy-cms --allow-publish -y
```

ข้อ 3 คือพังแบบที่ 2

## พังแบบที่ 2: เชื่อถือแล้ว แต่ทำได้แค่ stage

ปลายเดือนพฤศจิกายน `db-memory` 1.57.2 พังด้วย E404 แบบเดียวกัน ทั้งที่ตั้ง trusted publisher ไว้ถูกต้องแล้ว

npm เพิ่ม "Allowed actions" เข้ามาในการตั้งค่า trusted publisher และค่า default ของ publisher ที่ตั้งใหม่ให้แค่ *stage* เวอร์ชัน ไม่ได้ให้ publish ถ้าไม่ได้ติ๊ก **Allow npm publish** workflow ที่ออก release ก็ได้รับความเชื่อถือแต่ยังได้ 404 และ error ไม่ได้พูดถึงเรื่องนี้เลย ติ๊กช่องนั้นแล้วสั่ง re-run job ที่พัง 1.57.2 ก็ขึ้นพร้อม provenance

นี่คือเหตุผลที่ตัวตรวจเตือนเรื่องช่องติ๊กได้อย่างเดียว ตรวจไม่ได้ มันเห็นว่าแพ็กเกจมีอยู่ใน registry หรือไม่ แต่มองไม่เห็นการตั้งค่า trusted publisher ของแพ็กเกจ ข้อความจึงบอกครบทั้งสามขั้นทุกครั้ง

## พังแบบที่ 3: E409 ตอน push หลัง release

เดือนตุลาคม release พังสามรอบในวันเดียวด้วย:

```
E409: 409 Conflict - PUT https://registry.npmjs.org/@easy-cms%2fplugin-mcp - Cannot publish over previously staged version "0.68.1".
```

ตัว release สำเร็จไปแล้ว ที่พังคือการ push เข้า `main` *ครั้งถัดๆ ไป* ไม่กี่นาทีหลังจากนั้น ตอนนั้น workflow รัน `changeset publish` ทุกครั้งที่ push ซึ่งจะ publish ทุกเวอร์ชันที่ยังไม่อยู่บน npm npm ใช้เวลาสักพักกว่าจะแสดงเวอร์ชันที่เพิ่งรับไป `changeset publish` จึงเห็นว่า "0.68.1 ยังไม่มี" แล้วลองอีกรอบ และ npm ตอบว่ามีแล้ว

วิธีแก้คือขั้น `versions` ใน workflow ข้างบน มัน publish เฉพาะเมื่อ push นั้นเปลี่ยนบรรทัด `"version"` ใน `packages/*/package.json` ซึ่งในทางปฏิบัติคือการ merge "Version Packages" ถ้า release พังก็ใช้ "Re-run failed jobs" และมี `workflow_dispatch` สำหรับสั่ง publish เวอร์ชันปัจจุบันด้วยมือ

ความหน่วงแบบเดียวกันโผล่ที่อื่นด้วย หลัง 1.61.1 ถูก publish `npm view @easy-cms/plugin-ai@1.61.1` ตอบ 404 อยู่ราวหนึ่งนาที workflow Docker ของเราซึ่งติดตั้งจาก npm ตอนนี้จึงรัน `npm pack` เวอร์ชันใหม่ทุก 20 วินาที สูงสุด 60 ครั้ง ก่อนเริ่ม build

## พังแบบที่ 4: action กับ prerelease

ตอนออก release candidate ของ 1.0 เราใช้โหมด prerelease ของ Changesets เป็นครั้งแรก release พังด้วย `ENOENT` ที่ `.changeset/pre/changes.md` Changesets 3 เปลี่ยนวิธีเก็บสถานะ prerelease แต่ `changesets/action@v1` ยังอ่านแบบเก่า ย้ายไปใช้ `changesets/action@v2` ก็หาย และคอมเมนต์ใน workflow บอกเหตุผลไว้ จะได้ไม่มีใครถอยกลับไป

## พังแบบที่ 5: เรื่องเล็กๆ

- **changeset ที่อ้างชื่อแพ็กเกจที่ไม่มีอยู่** `@easy-cms/cli` แทนที่จะเป็น `easy-cms` Changesets หยุดทันที
- **GitHub มีปัญหาชั่วครู่** สอง run พังเพราะ GitHub API error "Re-run failed jobs" แก้ได้ทั้งคู่
- **ตัวจัดรูปแบบโค้ด** Changesets 3.1 เริ่มจัดรูปแบบ changelog เอง มันเจอ `biome.json` ของเราแล้วรัน `pnpm exec @biomejs/biome` ซึ่งเป็นชื่อแพ็กเกจ ไม่ใช่ชื่อโปรแกรม จึงจบด้วย 254 release พัง และ PR Version Packages หยุดอัปเดต จนเราตั้ง `"format": false` ใน config ของ Changesets

ยังมีคำเตือนในทุก log ของ release ที่ไม่ใช่ความล้มเหลว: `Failed to replace env in config: ${NODE_AUTH_TOKEN}` `setup-node` เขียน `.npmrc` โดยมี placeholder นี้ไว้สำหรับการ publish ด้วย token เราไม่ได้ตั้งตัวแปรนี้ npm จึงเตือนแล้วไปใช้ OIDC

## ถ้าจะตั้งเอง

1. **ให้ job มี `id-token: write`** และติดตั้ง npm 11.5.1 ขึ้นไป npm ที่มากับ Node 24 เก่าเกินไป
2. **เอา `NODE_AUTH_TOKEN` และ `NPM_TOKEN` ออกให้หมด** ไม่อย่างนั้นจะไม่รู้ว่าตัวไหนเป็นคน publish
3. **publish แพ็กเกจใหม่ทุกตัวด้วยมือหนึ่งครั้ง** ก่อน release แรก แล้วตั้ง trusted publisher พร้อมติ๊ก **Allow npm publish** หรือใช้คำสั่ง `npm trust` บรรทัดเดียวข้างบน
4. **เพิ่มตัวตรวจแพ็กเกจที่ยังไม่อยู่บน npm** ให้เป็น error ก่อนถึง release ที่จะพัง ของเรายาว 75 บรรทัด
5. **publish เฉพาะเมื่อเวอร์ชันเปลี่ยน** ไม่ใช่ทุก push ไม่อย่างนั้นความหน่วงของ registry จะให้ E409 มา
6. **เตรียมรับการ publish ไม่ครบ** ทำให้ขั้นตอนหลัง publish รันซ้ำได้อย่างปลอดภัย เพราะ "Re-run failed jobs" คือวิธีที่คุณจะปิด release ให้จบ

## สิ่งที่ยังไม่ดี

- **แพ็กเกจใหม่เริ่มต้นโดยไม่มี provenance** เวอร์ชันแรกถูก publish จาก laptop ของใครสักคน เวอร์ชันหลังจากนั้นมี provenance ทั้งหมด ยกเว้นตัวแรก
- **ช่องติ๊กตรวจจาก CI ไม่ได้** แพ็กเกจอาจมีอยู่แล้ว เชื่อ workflow ที่ถูกต้อง แต่ยัง publish ไม่ได้
- **ไม่ตรวจเนื้อหาของแพ็กเกจ** เราไม่ได้รัน publint หรือ "are the types wrong" กับ tarball แต่มี smoke test ที่ publish ไปที่ registry Verdaccio ในเครื่อง แล้วสร้างโปรเจกต์จากมัน
- **`NPM_CONFIG_PROVENANCE: true` อาจไม่จำเป็น** เท่าที่ผมเข้าใจ npm ใส่ provenance เองเมื่อใช้ trusted publishing ผมยังเก็บไว้จนกว่าจะยืนยันได้

Trusted publishing เอา secret ที่มีค่าที่สุดของโปรเจกต์นี้ออกไป: token ที่ publish 32 แพ็กเกจที่คนติดตั้งลง server ของตัวเองได้ สิ่งที่ต้องจ่ายคือการตั้งค่าไม่กี่อย่างที่อยู่บน npmjs.com ไม่ได้อยู่ใน git และขั้นตอนทำมือครั้งแรกของแพ็กเกจใหม่แต่ละตัว เมื่อมีตัวตรวจแล้ว ผมเลือกแบบนี้อีกครั้ง

[ส่วน Releases ใน CONTRIBUTING.md](https://github.com/maritonx/easy-cms/blob/main/CONTRIBUTING.md) มีขั้นตอนที่เราทำ ถ้าคุณ publish monorepo ด้วย trusted publishing และหาวิธีสร้างแพ็กเกจใหม่ได้โดยไม่ต้องใช้ laptop อยากฟังมาก
