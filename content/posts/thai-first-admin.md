---
title: "A Thai-first CMS admin: i18n without vue-i18n, and docs in two languages"
slug: thai-first-admin
language: en
category: Engineering
publishedAt: 2026-12-11
coverText: "ภาษาไทย"
excerpt: "How Easy CMS keeps its admin in Thai and English with one typed file, separates UI language from content language, and tests docs in both."
---
Many CMS admins are written in English first. Translations often come later, from the community, and can lag behind new releases. For a developer that's fine. For an editor at a Thai company who updates the website between other jobs, an English admin means every button costs a moment of thought.

Easy CMS is built for that editor. The design doc lists the editor's needs in one line: an admin that's easy to use, in Thai, with drafts, preview and history. The localization ADR starts the same way: most of my clients build Thai websites that also need English. So Thai went in at v0.1, next to English, and it was never a "later" item.

This post covers what that took: a hand-rolled i18n file instead of vue-i18n, keeping the admin's language apart from the content's language, a few places where Thai text breaks English assumptions, and docs kept in two languages. [The first post in this series](/blog/payload-style-cms-nuxt) explains what Easy CMS is, so I won't repeat it here.

I first wrote this post on Easy CMS 1.13.0. For 1.64.2 I built the example again from npm, reran every check and retook the screenshots. The approach is the same. The numbers grew, and two things work differently: Thai texts now keep a space next to a label that isn't Thai (1.62.0), and the config can replace any of the admin's texts (1.58.0).

## The whole admin i18n is one file

The admin is a prebuilt Vue SPA. All of its text lives in `packages/admin/app/src/lib/i18n.ts`: 3,160 lines, 1,455 keys, each in English and Thai. Here is the part that does the work:

```ts
// packages/admin/app/src/lib/i18n.ts (trimmed)
export type Locale = 'en' | 'th'

const en = {
  'nav.create': 'New {name}',
  'list.selected': '{count} selected',
  // … 1,453 more
} as const

export type MessageKey = keyof typeof en

const th: Record<MessageKey, string> = {
  'nav.create': 'สร้าง {name}',
  'list.selected': 'เลือกแล้ว {count} รายการ',
  // …
}

export function t(key: MessageKey, params: Record<string, string | number> = {}): string {
  const template = custom.value[locale.value]?.[key] ?? messages[locale.value][key] ?? en[key]
  const fill = (name: string) => String(params[name] ?? `{${name}}`)
  if (locale.value === 'th') return spacedThai(template, fill)
  return template.replace(/\{(\w+)\}/g, (_, name: string) => fill(name))
}
```

The English object is the source of truth. Its keys become a type, and the Thai object must be a `Record` of exactly those keys. A missing Thai string fails `vue-tsc`. So does a leftover key that English no longer has, because TypeScript rejects extra properties in an object literal. A typo in `t('nav.creat')` fails too. I checked all three again on a three-key copy of the pattern: TS2741, TS2353 and TS2345. I get "is every string translated?" from the type checker, for free.

`vue-i18n` isn't in the admin's dependencies. The admin ADR records "a built-in TH/EN dictionary" and a size budget for the first load, but not a reason for skipping a library.

`custom` is new since I first wrote this. From 1.58.0, `admin.messages` in the config replaces any of these texts, by language:

```ts
admin: { locale: 'th', messages: { th: { 'dashboard.subtitle': 'งานของทีมวันนี้' } } },
```

The Thai dashboard then said "งานของทีมวันนี้" under its greeting. The keys are the admin's own, so they can change in any release, outside semver; a key the admin doesn't have is skipped with a warning in the browser's console. It changes the wording, not the languages: `messages` takes `en` and `th` only.

What the file doesn't do matters as much:

- **No plural rules.** Thai nouns don't change for number. You count with a classifier word: `เลือกแล้ว 3 รายการ` is roughly "selected 3 items". English gets away with `(s)`, as in `{n} field(s)`, in 11 strings. With only these two languages, plural machinery would serve nobody.
- **Whole sentences, never fragments.** Word order differs, so every key is a full template. `New {name}` is `สร้าง {name}` in Thai. Thai doesn't put spaces between words, but a label in the config may be English, and an English word run into Thai is hard to read. So since 1.62.0, `t()` keeps the space next to a placeholder only when the letter on either side isn't Thai. In my run, the list's button read `เพิ่มบทความ` for posts, labelled `บทความ` in Thai, and `เพิ่ม Note` for a `notes` collection with no labels. When I first wrote this, the template was `สร้าง{name}`, with no space at all.
- **Dates and numbers come from `Intl`.** `formatDate` uses `Intl.DateTimeFormat('th-TH')`, which uses the Buddhist calendar. The same moment reads `21 Oct 2026, 16:30` in English and `21 ต.ค. 2569 16:30` in Thai. Since 1.22.0 it's in the config's `timeZone`, or the browser's without one. Numbers are grouped with `Intl.NumberFormat` (`90,000`). I didn't write any of that.

The cost: both dictionaries ship to every user. In the published 1.64.2 package they take about 42 KB of gzipped JavaScript, up from 24 KB on 1.13.0, and they're now part of the admin's main chunk rather than a file of their own. For two languages that's still acceptable. For ten, I'd lazy-load them, and at that point a library starts to earn its place.

## Interface language is not content language

Early on I had to separate two things that sound like one: the language of the admin, and the language of the content being edited.

A Thai editor may translate a post into English while keeping the admin in Thai. A foreign colleague may fix a typo in the Thai version with the admin in English. So the admin keeps two settings, in two `localStorage` keys: `easy-cms-locale` for the interface, and `easy-cms-content-locale` for the content. In the English admin, after switching the content to Thai, they held:

```
{"easy-cms-locale":"en","easy-cms-content-locale":"th"}
```

Each person picks the interface language for themselves, from the menu behind their avatar (it says **English** in the Thai admin) or from ⌘K. Even plugin components get both settings: `uiLocale` for their labels, and `locale` for the content they edit.

![The English admin on Easy CMS 1.64.2 editing the Thai version of a post. At the top right, "Content language" with Thai selected and English beside it, then Save. The title is เริ่มต้นใช้ Easy CMS ใน 5 นาที, its slug เริ่มต้นใช้-easy-cms-ใน-5-นาที, and the Body field, marked TH, holds the Thai text. Menu, Cover, Publishing and "Published at" are in English.](/images/blog/thai-first-admin/translate-en-light.webp)

The developer sets the default interface language and the content languages in the config:

```ts
// easy-cms.config.ts (trimmed from examples/nuxt-blog)
export default defineConfig({
  admin: { locale: 'th' },
  localization: { locales: ['th', 'en'], defaultLocale: 'th' },
  collections: [
    {
      slug: 'posts',
      fields: [
        { name: 'title', type: 'text', label: { en: 'Title', th: 'ชื่อเรื่อง' }, required: true, localized: true },
        { name: 'cover', type: 'upload', label: { en: 'Cover', th: 'รูปปก' } }, // shared by every language
      ],
    },
  ],
})
```

Two kinds of translation sit in that snippet. `label: { en, th }` translates the interface: the field's name in the admin. `localized: true` translates the content: the field stores one value per language, in its own column (`title`, `title__en`). Images and categories usually stay shared.

One detail matters here. When an editor opens the English version, the admin asks for it with `fallbackLocale=false`. In my run the edit page asked for `/api/cms/posts/1?depth=0&draft=true&locale=en&fallbackLocale=false`. Reads on the website fall back to Thai when English is empty: a Thai-only post read with `?locale=en` came back with its Thai title, `"ที่จอดรถ"`, and with `&fallbackLocale=false` the title was `null`. The edit form must show the empty field. Otherwise the editor sees Thai text in the English form and thinks it's done.

And one cost: if a developer leaves out `label`, the admin builds one from the field name. `publishedAt` becomes "Published at", in English, even when the admin is in Thai. A collection without `labels` is named from its slug, so `notes` showed as "Notes" in the Thai menu. Thai field names need Thai labels in the config.

![The same post in the Thai admin on 1.64.2: the menu, buttons and content language switcher (ไทย, อังกฤษ) are in Thai, and the last-saved date is in the Buddhist calendar, 11 ธ.ค. 2569 15:50. The "Published at" field has no Thai label, so its name is English, and its date input reads 10/12/2026, 10:00.](/images/blog/thai-first-admin/edit-th-light.webp)

## Where Thai text breaks English assumptions

Most of these are one line of code. All of them break silently if you only test in English.

| English assumption | What happens to Thai | What the code does |
|---|---|---|
| A slug is `[a-z0-9-]` | `เริ่มต้นใช้ Easy CMS ใน 5 นาที` becomes `easy-cms-5` | `slugify` keeps letters, marks and digits of any script: the CMS made `เริ่มต้นใช้-easy-cms-ใน-5-นาที` |
| Letters are `\p{L}` | Without `\p{M}`, vowel and tone marks are dropped: `เร-มต-นใช-easy-cms-ใน-5-นาท` | The regex is `[^\p{L}\p{M}\p{N}]+` |
| Length is `string.length` | `ที่นี่` has length 6, but people see 2 characters | The SEO plugin counts graphemes with `Intl.Segmenter` |
| Words are split by spaces | Reading time comes out far too short | The recipe counts characters, about 900 a minute for Thai |
| The system font is fine | Thai renders in whatever Thai font the OS has | The admin ships Anuphan; the Thai subset is 19 KB. A brand font (`admin.brand.font`, 1.60.0) goes in front of it, so Anuphan still draws Thai the brand font lacks |

Thai also stacks vowels and tone marks above and below the letter, so look for clipping wherever you set a tight `line-height`. The admin's body text uses 1.55 and headings 1.25.

Two things aren't fully solved. Search: `{ like: '…' }` is a plain, case-insensitive substring match, with no Thai word breaking: `ต้นใช้`, which isn't a word, finds "เริ่มต้นใช้ Easy CMS ใน 5 นาที". On Postgres a trigram index (#176) keeps it fast in Thai, but since 1.16.0 it needs three characters: a shorter `like` on such a field is refused with a 400 (I didn't run Postgres for this post). A search adapter (#177) breaks Thai words with `Intl.Segmenter`: `memorySearch()` found the post by `แอป`, which sits inside `ฝังอยู่ในแอปของคุณ`. But the built-in adapter keeps its index in memory; for large sites you need an engine that handles Thai. And the browser's own date input ignores the admin's language: in the Thai screenshot it shows `10/12/2026, 10:00` next to `11 ธ.ค. 2569 15:50`.

## Docs in two languages, kept honest by tests

The docs site has 91 Markdown pages in `website/` and the same 91 in `website/th/`. Two languages of docs drift apart unless something stops them, so the site's tests check:

- every page in the sidebar exists in both languages, and every sidebar entry has an English and a Thai title (`sidebar.test.ts`);
- every guide page is in the sidebar, in both languages;
- every config option, field option, Local API method and CLI command has a row in the reference pages, in both languages (`reference.test.ts`). It reads the option names from the core's TypeScript types, so a new option without Thai docs fails CI.

On the 1.64.2 source, the two files ran 86 tests, all passing.

Screenshots follow the same rule. `e2e/screenshots.ts` starts the Nuxt example on a throwaway database, seeds it with Thai and English content, and captures every view in both languages and both themes: 30 views, 120 images. It finds buttons by their accessible names in each language, so a renamed Thai label breaks the script, not the docs. The screenshots in this post are my own, from the 1.64.2 run, taken the same way: 1440 × 900, light theme, the content in the admin's language first, then the other one.

The project's 81 decision records are in Thai, and GitHub issues are in English.

The real cost is time. Every docs change is written twice. Every new admin string needs a Thai version before the type checker lets it through. I think that's the right place for the cost: at the moment of writing, not months later when someone notices.

## If you build for a non-English market

- **Ship the second language in the first release.** Retrofitting `t()` around 1,400 strings is much harder than writing them that way.
- **Let the type checker count your translations.** `Record<keyof typeof en, string>` needs no tooling.
- **Use `Intl` before writing your own.** Dates, numbers, language names (`Intl.DisplayNames` gives "อังกฤษ" for `en` in a Thai UI) and graphemes are already there.
- **Keep the UI language and the content language apart**, in state, in URLs and in your plugin API.
- **Test with real text.** Seed fixtures in the language, not lorem ipsum. Slugs, counters, spacing and search break on real Thai, not on "Hello world".

## Limits

The admin interface speaks English and Thai only; a third language means a pull request to `i18n.ts`, since `admin.messages` only rewords those two. Content languages can be any codes, but each localized field gets a column per language, so it fits a handful of languages (the roadmap says up to about five), not fifty. And as above, Thai `like` search is still a substring match, and the built-in search adapter is in-memory only.

---

Easy CMS is MIT-licensed: [github.com/maritonx/easy-cms](https://github.com/maritonx/easy-cms) · [docs](/docs). If you try it, tell me what got in your way in the [feedback issue](https://github.com/maritonx/easy-cms/issues/137).

*I drafted this post with Claude, working from the project's design docs and git history. The decisions, and the mistakes, are mine.*
