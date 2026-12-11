---
title: "Content in Thai and English: what's translated, what's shared, and what the website gets when a translation is missing"
slug: content-in-two-languages
language: en
category: Guide
publishedAt: 2026-12-17
coverText: "localized: true"
excerpt: "A Thai café site in Easy CMS gets English. Which fields to translate, what the database stores, the REST queries for one language and for both, what a missing English value returns, how filters, search and slugs behave per language, and what an editor sees."
---
A small café in Chiang Mai has a website in Thai. Tourists ask for English. The owner wants to add English posts without a second site, and without English pages that are half Thai by accident.

This tutorial adds English to an Easy CMS site that already has Thai content. It covers what's translated and what's shared, what the database stores, the REST queries the website uses, and what it gets back when English is missing. Then what an editor sees in the admin, and the places where a missing translation behaves differently from what you might expect.

I ran every step on Easy CMS 1.61.4. After 1.63.0 came out, I built the same site again on it and reran sections 1 to 10. Three things changed: the admin's Translations column and edit page now notice a missing Thai version, the list's search finds English titles, and the search adapter no longer indexes fallback text. Sections 6 to 9 show both versions. Nothing else in the article works differently on 1.63.0.

This is about the language of the **content**. The language of the admin's own buttons and menus is a separate setting; [A Thai-first CMS admin](/blog/thai-first-admin) explains how the two are kept apart. Here I only touch it where a screenshot shows both.

## 1. A site with Thai posts

```bash
npm create easy-cms@latest site -- --db sqlite --yes
cd site
npx easy-cms admin:create --email admin@example.test --name Admin
npm run dev
```

The template has a `posts` collection with drafts: `title` (required), `slug` (made from the title), `cover` and `body`. I added three Thai posts over REST: "เวลาเปิดร้าน" (opening hours) and "เมนูหน้าฝน" (rainy-season menu), published, and "ที่จอดรถ" (parking), a draft. Slugs keep Thai letters:

```
{"id":3,"title":"ที่จอดรถ","slug":"ที่จอดรถ","status":"draft"}
{"id":2,"title":"เมนูหน้าฝน","slug":"เมนูหน้าฝน","status":"published"}
{"id":1,"title":"เวลาเปิดร้าน","slug":"เวลาเปิดร้าน","status":"published"}
```

Then I made the first migration, as you would before a first deploy:

```
$ npx easy-cms migrate:create init
Created …/easy-cms/migrations/20261208111633_init.sql (40 statements).
```

## 2. Add English

Languages go in the config. Each field says whether it's translated:

```ts
export default defineConfig({
  // …
  localization: { locales: ['th', 'en'], defaultLocale: 'th' },
  collections: [
    {
      slug: 'posts',
      labels: { singular: { en: 'Post', th: 'โพสต์' }, plural: { en: 'Posts', th: 'โพสต์' } },
      drafts: true,
      fields: [
        { name: 'title', type: 'text', label: { en: 'Title', th: 'ชื่อเรื่อง' }, required: true, localized: true },
        { name: 'slug', type: 'slug', from: 'title', localized: true },
        { name: 'cover', type: 'upload', label: { en: 'Cover', th: 'รูปปก' } }, // one image for every language
        { name: 'body', type: 'richText', label: { en: 'Body', th: 'เนื้อหา' }, localized: true },
        { name: 'featured', type: 'boolean', label: { en: 'Featured', th: 'ปักหมุด' } }, // shared too
      ],
    },
  ],
})
```

Two kinds of translation sit side by side here. `label: { en, th }` is the admin's interface: what the field is called. `localized: true` is the content: the field keeps one value per language. Leave `localized` off and the field is shared: one cover photo and one "featured" tick for both languages.

What to translate is a content decision. Words are usually localized. Images, prices, dates, categories and flags usually aren't. The guide lists the field types that can be localized: text, textarea, email, slug, rich text, number, boolean, date, JSON, select, upload, relationship, array and blocks. Groups can't be, but their fields can.

`defaultLocale` matters more than it looks. It's the language used when a request doesn't name one, and it's the only language other languages fall back to.

## 3. What the database stores

`npm run dev` pushed the change at once (`Schema pushed (5 statements)`). For production you create a migration, and it shows exactly what happens:

```
$ npx easy-cms migrate:create add-english
$ cat easy-cms/migrations/20261208111658_add_english.sql
ALTER TABLE `ecms_posts` ADD `title__en` text;
ALTER TABLE `ecms_posts` ADD `slug__en` text;
ALTER TABLE `ecms_posts` ADD `body__en` text;
ALTER TABLE `ecms_posts` ADD `featured` integer;
CREATE UNIQUE INDEX `ecms_posts_slug__en_unique` ON `ecms_posts` (`slug__en`);
```

(I've left out the `--> statement-breakpoint` lines.) Each localized field gets one more column per language. The default language keeps the plain column, so the Thai posts didn't move:

```
$ sqlite3 cms.db "select id, title, title__en, slug, slug__en, status from ecms_posts"
1|เวลาเปิดร้าน||เวลาเปิดร้าน||published
2|เมนูหน้าฝน||เมนูหน้าฝน||published
3|ที่จอดรถ||ที่จอดรถ||draft
```

That's why turning `localized` on for an existing field is safe: its values become the default language's. It also means a language is part of the schema. You add one in the config and deploy it with a migration, not from the admin. And `status` is one column. More on that in section 10.

## 4. Reading in a language

Over REST, a read takes `?locale=` and `?fallbackLocale=`. Here is post 1, still Thai only, read four ways (no login, as a visitor):

```
GET /api/cms/posts/1
{"id":1,"title":"เวลาเปิดร้าน","slug":"เวลาเปิดร้าน","body":{…"ร้านเปิดทุกวัน 8 โมงเช้าถึง 6 โมงเย็น"…},"cover":null,"featured":null,"status":"published"}

GET /api/cms/posts/1?locale=en
{"id":1,"title":"เวลาเปิดร้าน","slug":"เวลาเปิดร้าน","body":{…"ร้านเปิดทุกวัน 8 โมงเช้าถึง 6 โมงเย็น"…},"cover":null,"featured":null,"status":"published"}

GET /api/cms/posts/1?locale=en&fallbackLocale=false
{"id":1,"title":null,"slug":null,"body":null,"cover":null,"featured":null,"status":"published"}

GET /api/cms/posts/1?locale=all
{"id":1,"title":{"th":"เวลาเปิดร้าน","en":null},"slug":{"th":"เวลาเปิดร้าน","en":null},"body":{"th":{…},"en":null},"cover":null,"featured":null,"status":"published"}
```

- No `locale`: the default language, Thai.
- `locale=en`: English, and where English is empty, the Thai value. That's the fallback, on by default (`localization.fallback: true`).
- `fallbackLocale=false`: empty stays `null`.
- `locale=all`: every localized field becomes a `{ th, en }` map, so you get both languages in one request. Shared fields stay plain values.

Look at the second response again. It doesn't say anywhere that the title is Thai. With fallback on, an English page can show Thai text, and nothing in the response tells your page that it happened. If you'd rather show "Not available in English", read with `fallbackLocale=false` and decide yourself.

A language the config doesn't know is refused:

```
GET /api/cms/posts/1?locale=ja
400 {"errors":[{"message":"Unknown locale \"ja\" (use one of: th, en, all)","code":"BAD_USER_INPUT"}]}
```

The same options work in the Local API: `cms.find('posts', { locale: 'en' })`, `{ locale: 'en', fallbackLocale: false }`, `{ locale: 'all' }`.

## 5. Writing a translation

A write sets one language and keeps the others:

```
PATCH /api/cms/posts/1?locale=en
{"title":"Opening hours","body":{…"Open every day, 8 am to 6 pm."…}}
→ {"id":1,"title":"Opening hours","slug":"opening-hours","status":"published"}
```

```
1|เวลาเปิดร้าน|Opening hours|เวลาเปิดร้าน|opening-hours
```

The Thai title stayed. The English slug was made from the English title. Slugs are kept unique per language: a second post titled "Opening hours" in English got `opening-hours-2`. Its Thai slug column stayed empty, because it had no Thai title.

For post 2 I translated only the title, not the body. That's the realistic case: a translation in progress.

With `?locale=all` a write takes the maps directly, `{"title":{"th":"…","en":"…"}}`. It replaces the whole map, so leave out a language and it's emptied.

## 6. Required, in the second language

`title` is `required: true`. What that means with two languages surprised me a little, so I tried each case.

Creating a post in English without a title is refused, as you'd expect:

```
POST /api/cms/posts?locale=en  {"status":"published","featured":true}
400 {"errors":[{"message":"is required","field":"title","code":"VALIDATION_ERROR","rule":"required"}]}
```

Creating one in English with a title works, and it's published with no Thai title at all:

```
POST /api/cms/posts?locale=en  {"title":"Wi-Fi password","status":"published","featured":true,…}
→ {"id":4,"title":"Wi-Fi password","slug":"wi-fi-password",…,"featured":true,"status":"published"}

$ sqlite3 cms.db "select id, quote(title), title__en from ecms_posts where id = 4"
4|NULL|Wi-Fi password
```

`required` checks the language being written, and only that one. And fallback only goes one way, toward the default language. So the Thai read of post 4 has nothing to fall back to:

```
GET /api/cms/posts/4
{"title":null,"slug":null}
```

A required field is `null` on the Thai site. If your Thai pages assume a title is always there, a post like this breaks them.

The rest follows from the same rule:

| Write | Result |
|---|---|
| `PATCH /posts/1` `{"title":""}` (Thai) | 400 `is required` |
| `PATCH /posts/1?locale=en` `{"title":""}` | 400 `is required`: once there's an English title, you can't clear it in English |
| `PATCH /posts/2?locale=all` `{"title":{"en":"Rainy menu"}}` | 400 `is required`: with `all`, the default language is checked |
| drafts | not checked at all, in any language |

The guide's line, "`required` and custom `validate` apply to the locale being written", is right. With `locale=all`, the locale being written counts as the default one. Since 1.62.0 the guide lists this under its limits ([#587](https://github.com/maritonx/easy-cms/issues/587)), with a `beforeChange` hook that requires English before publishing. The same hook works for Thai. All of this is unchanged on 1.63.0.

In the admin, post 4 opened in Thai looks like this on 1.63.0:

![The edit page of post #4 in the English admin on 1.63.0, Content language set to Thai, with a small orange dot on Thai. The big title field is empty and shows its placeholder, Title; the slug line says "made from the title when empty". Cover is empty, Body (marked TH) is empty, and Featured is ticked. The header shows Published.](/images/blog/content-in-two-languages/missing-thai.png)

The page header says "#4" because there's no Thai title to show, and the shared **Featured** box is ticked, as it is in English. The only sign that Thai is missing is the dot on **Thai**. On 1.61.4 there was no dot either, so nothing marked the Thai title as missing. The first clear sign of trouble comes when someone presses **Save**:

![The same page after pressing Save: a red box at the top says "Fix 1 field(s) before saving: Title: is required", the title field is underlined in red with "is required" below it, and a message reads "Please fix the highlighted fields." Content language is still Thai, with its dot.](/images/blog/content-in-two-languages/required.png)

So an editor who opens an English-only post in Thai, and only meant to tick a box, can't save until they write a Thai title. That's fair. But the post was already published without one.

## 7. What the editor sees

When a collection has localized fields, the edit page has a **Content language** switcher next to **Save**. Here is post 2, opened in Thai and switched to English:

![The edit page of "Rainy-season menu" in the English admin. At the top right, "Content language" with two buttons, Thai and English; English is selected and has a small orange dot. The title reads Rainy-season menu, the slug rainy-season-menu. The Body field, marked EN, is empty. Cover and Featured have no language mark. The post is Published.](/images/blog/content-in-two-languages/switch.png)

Four things to notice:

- **Localized fields carry the language.** Body has an `EN` badge. Cover and Featured don't: they're shared, and changing them changes both languages.
- **The dot** on English means this post still needs English. The rule: some localized field has a Thai value and no English one. Here the body.
- **Empty means empty.** The body is blank, though the website's English read returns the Thai body. The edit form asks with `fallbackLocale=false`, so an editor never sees Thai text in the English form and thinks it's done.
- **The choice sticks.** The content language is saved in the browser (`easy-cms-content-locale`), separate from the admin's own language. Switching with unsaved changes asks first (from the code; I didn't try it).

In the Thai admin the same page says **ภาษาของเนื้อหา**, with **ไทย** and **อังกฤษ**, and the labels from the config: **เนื้อหา**, **รูปปก**, **ปักหมุด**. The content stays the same. Only the interface changes.

On 1.61.4, post 4 had no dot anywhere, though its Thai title is missing. The dot only looked for languages other than the default, so a post written in English first never asked for its Thai version. That's the case where an editor most needs a warning. From 1.61.5 the rule counts the default language too: a language is missing when a localized field is empty in it and has a value in another. On 1.63.0, post 4 has a dot on **Thai**, as in section 6.

## 8. The list

The list shows the default language, with a **Translations** column. Green means translated, grey with a dashed border "not translated yet". The tooltip and screen-reader text say so. In the Thai admin the column is **คำแปล**: แปลแล้ว / ยังไม่ได้แปล.

### On 1.61.4: an English-only post looks done, and its title can't be searched

![The Posts list in the English admin on 1.61.4, 5 items, with columns Title, Translations, Status and Updated. ปิดร้านวันสงกรานต์: TH green, EN grey with a dashed border, Published. ที่จอดรถ: TH green, EN grey, Draft. Wi-Fi password: TH green, EN green, Published. เมนูหน้าฝน: TH green, EN grey, Published. เวลาเปิดร้าน: TH green, EN green, Published.](/images/blog/content-in-two-languages/list-1.61.4.png)

Two rows don't add up:

- **"Wi-Fi password" shows TH in green.** It has no Thai title, no Thai slug and no Thai body. The column never checks the default language: any language not on the missing list is drawn as translated, and the default is never on it. I'd call this a bug. Post 4 needs Thai, and the list says it's done.
- **Its title is English** in a list that "shows the default language". When the Thai title is empty, the list shows the first language that has one. That's helpful, but it doesn't match the search box next to it:

![The same list on 1.61.4 with "Wi-Fi" typed in the Search Title box: 0 items, and "No results."](/images/blog/content-in-two-languages/list-search-1.61.4.png)

The list loads documents with `locale=all`, and a filter with `locale=all` runs on the default language's column. So the search box only searches Thai titles. "Wi-Fi password" is on the screen one moment and not found the next. The same goes for "Opening" or "menu": the search box can't find a post by its English title.

### On 1.63.0: the missing Thai is marked, and the search finds English titles

1.61.5 fixed both. I made the same site on 1.63.0 (`npm create easy-cms@latest` installed `@easy-cms/core@1.63.0` and `easy-cms@1.63.0`), added the same posts, and opened the list:

![The Posts list in the English admin on 1.63.0, 5 items. ที่จอดรถ: TH green, EN grey with a dashed border, Draft. ปิดร้านวันสงกรานต์: TH green, EN grey, Published. Wi-Fi password: TH grey with a dashed border, EN green, Published. เมนูหน้าฝน: TH green, EN grey, Published. เวลาเปิดร้าน: TH green, EN green, Published.](/images/blog/content-in-two-languages/list.png)

"Wi-Fi password" now shows **TH** grey, not translated. The column uses the same rule as the dots: a language is missing when some localized field is empty in it and has a value in another language. The default language is no longer skipped.

The search box now looks in every language. It asks for `title.th` or `title.en`, Thai first:

![The same list on 1.63.0 with "Wi-Fi" typed in the Search Title box: 1 item, Wi-Fi password, TH grey and EN green, Published.](/images/blog/content-in-two-languages/list-search.png)

The same query with "Opening", sent over REST the way the list sends it, finds post 1 by its English title. From 1.62.0 the ⌘K search does the same. I asked its endpoint, `/api/cms/admin/ui/search`: on the Thai content language, "Wi-Fi" finds post 4 and "Opening" finds เวลาเปิดร้าน. It shows each title in the language being edited, else the first language that has one.

![Left, the ecms_posts table with title, title__en, slug, slug__en, body, body__en, cover, featured and status; read with ?locale=en gives title__en, or the Thai title when it's empty; &fallbackLocale=false keeps empty as null (what the admin's edit form asks for); ?locale=all gives { "th": "…", "en": "…" } maps (what the admin's list asks for); Thai has nothing to fall back to, so a post written only in English reads title: null in Thai. Right, where and sort: title with locale=en means title__en, title.th names Thai. A post not translated yet shows its Thai title in English, but like on it finds nothing, it sorts first (NULL), and its Thai slug isn't found in slug__en. The search adapter, from 1.62.0, indexes each language's own text only: a Thai word no longer finds an untranslated post in English (1.61.4 indexed fallback text too). One query finds either slug: locale=en&where[or][0][slug][equals]=…&where[or][1][slug.th][equals]=…. Easy CMS 1.63.0, SQLite, locales th (default) and en; status is one column, so a post is published in every language at once.](/images/blog/content-in-two-languages/diagram-1.png)

## 9. Filters, sort and search on the website

The website's own filters follow one rule: a filter or sort on a localized field uses the column of the language being read. With fallback, what a page shows and what a filter sees aren't always the same thing. Since 1.62.0 the guide lists this as a limit ([#586](https://github.com/maritonx/easy-cms/issues/586)). The outputs below are from 1.61.4. 1.63.0 gave the same ones, plus post 5, which I had added earlier in that run.

Published posts, as a visitor:

```
GET /posts?locale=en&sort=title
[{"id":1,"title":"Opening hours","slug":"opening-hours"},{"id":2,"title":"Rainy-season menu","slug":"rainy-season-menu"},{"id":4,"title":"Wi-Fi password","slug":"wi-fi-password"}]

GET /posts?sort=title
[{"id":4,"title":null,"slug":null},{"id":2,"title":"เมนูหน้าฝน","slug":"เมนูหน้าฝน"},{"id":1,"title":"เวลาเปิดร้าน","slug":"เวลาเปิดร้าน"}]

GET /posts?locale=en&where[title][like]=menu
[{"id":2,"title":"Rainy-season menu","slug":"rainy-season-menu"}]

GET /posts?locale=en&where[title][like]=เมนู
[]

GET /posts?locale=en&where[title.th][like]=เมนู
[{"id":2,"title":"Rainy-season menu","slug":"rainy-season-menu"}]
```

(Post 5, below, came later; post 3 is a draft and hidden from visitors.) A Thai sort puts post 4 first, with `title: null`. `like` in English doesn't look at Thai, even for a post whose English page shows Thai. `title.th` names a language explicitly, and the result still comes back in the language read.

Signed in, with drafts, sorting in English puts the untranslated draft first, because its `title__en` is NULL, though it shows its Thai title:

```
GET /posts?locale=en&sort=title&draft=true
[{"id":3,"title":"ที่จอดรถ"},{"id":1,"title":"Opening hours"},{"id":2,"title":"Rainy-season menu"},{"id":4,"title":"Wi-Fi password"}]
```

To list only posts that have English, filter on the English column:

```
GET /posts?locale=en&where[title][exists]=true
[{"id":4,"title":"Wi-Fi password"},{"id":2,"title":"Rainy-season menu"},{"id":1,"title":"Opening hours"}]
```

A **search adapter** is separate from `where`. I added `search: memorySearch()` with `search: { fields: ['title', 'body'] }` on posts. The guide says each language is indexed on its own.

### On 1.61.4: the English index holds Thai fallback text

In the code, each language was indexed as it reads, fallback included:

```
GET /search?q=สงกรานต์&locale=en
{"total":1,"hits":[{"collection":"posts","id":5,"title":"ปิดร้านวันสงกรานต์"}]}
GET /search?q=เมนู&locale=th
{"total":1,"hits":[{"collection":"posts","id":2,"title":"เมนูหน้าฝน"}]}
GET /search?q=เมนู&locale=en
{"total":0,"hits":[]}
GET /search?q=โกโก้&locale=en
{"total":1,"hits":[{"id":2,"title":"Rainy-season menu"}]}
```

(I've trimmed each hit to its id and title.) "โกโก้" (cocoa) is only in post 2's Thai body, which its English side still falls back to. So English search finds a Thai word in an untranslated post, and in the Thai body of a half-translated one. But it doesn't find "เมนู", because post 2's English title replaced the Thai one in the English index. That's consistent once you know it, but it isn't what `where` does.

### On 1.63.0: each language's own text only

From 1.62.0 the index reads each language with `fallbackLocale: false`. The same searches on 1.63.0:

```
GET /search?q=สงกรานต์&locale=en
{"total":0,"hits":[]}
GET /search?q=สงกรานต์&locale=th
{"total":1,"hits":[{"collection":"posts","id":5,"title":"ปิดร้านวันสงกรานต์"}]}
GET /search?q=เมนู&locale=th
{"total":1,"hits":[{"collection":"posts","id":2,"title":"เมนูหน้าฝน"}]}
GET /search?q=เมนู&locale=en
{"total":0,"hits":[]}
GET /search?q=โกโก้&locale=en
{"total":0,"hits":[]}
GET /search?q=Wi-Fi&locale=en
{"total":1,"hits":[{"collection":"posts","id":4,"title":"Wi-Fi password"}]}
```

An English search now finds only English text, the way `where` works. The Songkran post and the Thai body of post 2 are found in Thai only. If your English search page should also find untranslated posts, search the Thai index too and merge the results.

If you use a search engine rather than `memorySearch()`, an index built on 1.61.6 or earlier still holds the fallback text. Each document is fixed when it's next saved, or all at once with `npx easy-cms search:reindex`. `memorySearch()` is rebuilt at each start, so it needs nothing. I only ran `memorySearch()`.

## 10. Slugs per language, and the 404 waiting for you

I added post 5, "ปิดร้านวันสงกรานต์" (closed for Songkran), in Thai only, and published it. A typical website builds English links from an English list, then looks the post up by slug:

```
GET /posts/5?locale=en
{"title":"ปิดร้านวันสงกรานต์","slug":"ปิดร้านวันสงกรานต์"}

GET /posts?locale=en&where[slug][equals]=ปิดร้านวันสงกรานต์
{"docs":[],"totalDocs":0}
```

The English read hands out the Thai slug, through fallback. Then the English lookup searches `slug__en`, which is empty, and finds nothing. The link on your English list is a 404. It's the same on 1.63.0; the guide's limits name this case ([#586](https://github.com/maritonx/easy-cms/issues/586)).

Either list only translated posts in English (`where[title][exists]=true`, above), or look the slug up in both languages in one query:

```
GET /posts?locale=en&where[or][0][slug][equals]=ปิดร้านวันสงกรานต์&where[or][1][slug.th][equals]=ปิดร้านวันสงกรานต์
{"docs":[{"id":5,"title":"ปิดร้านวันสงกรานต์","slug":"ปิดร้านวันสงกรานต์"}],"totalDocs":1}
```

The same query with `opening-hours` finds post 1 through its English slug. If you redirect a found-by-Thai-slug page to its English slug once one exists, you keep one URL per language.

## 11. Publishing is per post, not per language

`status` is a single column. A post is a draft or published in every language at once. The code has no per-language status. Publishing the Thai post publishes its empty English side too, which then reads as Thai through fallback. On 1.63.0 this is still so, and the guide lists it as a limit ([#588](https://github.com/maritonx/easy-cms/issues/588)).

If you need "English isn't ready yet", the tools above do it: `fallbackLocale=false` on English pages, or `where[title][exists]=true` on English lists. A localized boolean such as `readyInEnglish` would work as well (`boolean` can be localized). I didn't run that.

The guide adds two things I didn't test: versions keep every language, and restoring one brings them all back. Live preview gets the content language as `locale`.

## Translating with AI (not run)

This part needs an AI provider key, so I didn't run it. It's from the guide and the code. With `@easy-cms/plugin-ai` and a provider connected, a localized text, textarea or rich text field edited in English has **Translate from TH** when the Thai value has text. The result goes into the field for review, with **Undo**. A post that still misses English fields gets a bar above the form, "{count} fields are not translated into EN yet.", with **Translate them from TH**: one request per field, and Undo takes them all back. Rich text keeps its formatting; only the text is translated. It reads the Thai as saved, so save Thai changes first.

Note what it inherits from section 7: it translates *from the default language*. Post 4, written in English first, has nothing to translate from. From 1.61.5 it gets a dot on Thai, but you write the Thai yourself.

## What this doesn't cover

- **Changing `defaultLocale` later.** The guide says the migration copies values between columns with `UPDATE` statements. Review that one before you deploy it.
- **More than a few languages.** Each language adds a column per localized field. That's fine for two or three, heavy for twenty.
- **Localized arrays and blocks.** They hold a whole list per language, in a child table with a `_locale` column. My posts had none.
- **The admin's interface language.** See [A Thai-first CMS admin](/blog/thai-first-admin). On 1.61.5 and 1.61.6 Thai labels got a space around them ("เพิ่ม โพสต์"; from the changelog, I didn't run those). From 1.62.0 the space stays only next to a label that isn't Thai ("เพิ่มโพสต์", but "เพิ่ม Post"), so the Thai screenshots read as they did on 1.61.4.
- **Search engines other than `memorySearch()`.** After upgrading from 1.61.6 or earlier, run `easy-cms search:reindex` (section 9). I didn't run one.
- **The limits that are still open.** `where` and sort without fallback ([#586](https://github.com/maritonx/easy-cms/issues/586)), `required` for the written language only ([#587](https://github.com/maritonx/easy-cms/issues/587)) and no publishing per language ([#588](https://github.com/maritonx/easy-cms/issues/588)) are the same on 1.63.0. The guide's "Limits" section has the workarounds.

## The whole thing

1. `localization: { locales: ['th', 'en'], defaultLocale: 'th' }`, and `localized: true` on the fields that hold words. Leave images, flags and prices shared.
2. `easy-cms migrate:create`: each localized field gets a `__en` column; existing values stay as the default language's.
3. Read with `?locale=en`, both languages with `?locale=all`, and `&fallbackLocale=false` when you want to know that English is missing. Fallback only goes to the default language, and the response doesn't say it happened.
4. Write with `?locale=en`; other languages are kept. `required` checks only the language written, so a post can be published with no Thai title.
5. Filters and sort use the column of the language read, fallback not included. Name a language with `title.th`. From 1.62.0 the search adapter doesn't include fallback either; on 1.61.4 it did.
6. On the website, list English with `where[title][exists]=true`, or look slugs up in both languages, or untranslated posts become 404s.
7. Publishing is per post. To hold back a language, filter it out on the website.
8. In the admin, from 1.61.5, the dots and the Translations column mark the default language too when it's missing, and the list's search box finds a title in any language; from 1.62.0 ⌘K does too. On 1.61.4 they only looked for missing *non-default* languages, and the search box only searched the default language.
