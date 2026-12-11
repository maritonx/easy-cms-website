---
title: "PDPA consent on a Thai website: Google Tag Manager, Consent Mode v2 and proof of every choice, step by step"
slug: pdpa-consent-mode
language: en
category: Guide
publishedAt: 2027-02-23
coverText: "Consent Mode v2"
excerpt: "Put Google Tag Manager on a Thai site with Easy CMS and Nuxt so that nothing tracks a visitor before they choose, show a banner in Thai, keep a record of each choice, and let visitors change their mind from the footer. What dataLayer showed at each step, and one bug I hit."
---
A lot of Thai websites put the Google Tag Manager snippet in `<head>`, add a cookie banner from somewhere, and call it done. Open the browser's devtools on one of those sites and you'll often see Google Analytics cookies before you've clicked anything. The banner is decoration.

Thailand's Personal Data Protection Act (PDPA) has been in full force since June 2022. For cookies that aren't needed to run the site, such as analytics and advertising, it expects the same things the EU's GDPR does: ask first, for each purpose separately, make saying no as easy as saying yes, let people change their mind, and be able to show what they chose.

This post builds that for a small Thai shop site with Nuxt and Easy CMS's analytics plugin. Everything below ran for real: a fresh Nuxt app, Easy CMS 1.61.1, Chrome. I checked the one bug at the end again on 1.61.2. Wherever I say what `dataLayer` holds, I printed it.

One caution before we start: I'm a developer, not a lawyer. This post covers the mechanics. Your privacy policy and what you collect are a question for someone who reads the Act for a living.

## What we're building

- A Nuxt site in Thai, with Google Tag Manager set up from the admin, not hard-coded.
- Consent Mode v2 set to **denied** for every category until the visitor chooses.
- A banner in Thai with **Accept all** and **Reject all** side by side, plus **Settings** to choose per category.
- A record of every choice: a random ID, the categories, the banner's version and the time. No IP address.
- A **Cookie settings** link in the footer that opens the banner again.

## 1. A Nuxt site with Easy CMS

```bash
npx nuxi@latest init shop-th --template minimal
cd shop-th
npm create easy-cms@latest -- --db sqlite --yes
npm install @easy-cms/plugin-analytics
```

`create-easy-cms` sees the Nuxt project and adds the `@easy-cms/nuxt` module, an `easy-cms.config.ts` and a random `EASY_CMS_SECRET` in `.env`. Then add the plugin to the config:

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
  // … your collections
})
```

`defaults.gtm` is only a starting value. Once someone saves **Settings → Analytics & consent** in the admin, the admin's value wins, so marketing can change the container without a deploy. I used a made-up ID, `GTM-ABC1234`, in `.env`. Google serves an empty container for an ID it doesn't know, which is enough to watch what happens.

## 2. The page

With the plugin installed, the Nuxt module adds the script to every page by itself: `<script src="/api/cms/analytics.js" async>`. On Next.js you put `<EasyAnalytics />` in the root layout; on any other site you paste that one script tag.

Two things in the page matter. The banner speaks the page's language, read from `<html lang>`, so set it. And give visitors a way back to the banner. Any element with `data-easy-consent` opens it.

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

## 3. Settings in the admin

Run `npm run dev`, open `/admin`, and create the first admin on the setup page. (On Easy CMS 1.61.1 or older, use the page, not `npx easy-cms admin:create`, while the dev server is running. More on that at the end.)

**Settings → Analytics & consent** holds the container ID, whether to show the banner, the banner's title and text (empty means the built-in text, in Thai on Thai pages), the privacy policy page, where to ask for consent, and how long to keep the records. I set the privacy page to `/privacy` and left the rest alone.

![Settings → Analytics & consent in the Thai admin: the Google Tag Manager container GTM-ABC1234, "Show the consent banner" ticked, empty banner title and text, and the privacy policy page set to /privacy](/images/blog/pdpa-consent-mode/admin-settings.png)

**Ask for consent** has two options. **Everywhere** is the default, and the one I'd keep for a Thai site. The other, **Only in the EU/EEA, UK, Switzerland and Thailand**, denies by default in those 33 countries and grants elsewhere. Google works out the region from the visitor's IP, so a Thai visitor on a foreign VPN is treated as foreign.

## 4. The first visit

A new visitor sees this:

![A Thai coffee shop's home page with the consent banner at the bottom: the title "Cookies on this site" in Thai, a short text with a link to the privacy policy, and three buttons: Reject all and Accept all in the same color and size, and Settings as a link](/images/blog/pdpa-consent-mode/banner.png)

**Reject all** and **Accept all** are the same size and color, with **Reject all** first. That's on purpose: a greyed-out "reject" link under a big green "accept" button doesn't make saying no as easy as saying yes.

Here is `dataLayer` before any click, as printed from the page:

```js
[
  ['consent', 'default', {
    ad_storage: 'denied', ad_user_data: 'denied',
    ad_personalization: 'denied', analytics_storage: 'denied',
    wait_for_update: 500,
  }],
  ['set', 'ads_data_redaction', true],
  // then Tag Manager's own gtm.js, gtm.dom, gtm.load
]
```

The consent defaults come first, before Tag Manager loads, which is the order Google asks for. All four Consent Mode v2 signals are denied. `ads_data_redaction` tells Google's ad tags to drop click identifiers while `ad_storage` is denied.

The page had **no cookies at all** at this point. It had requested `gtm.js`, though. Tag Manager loads before the choice. Whether the tags inside it send anything depends on how they're set up, which I'll come back to.

## 5. Choosing

**Settings** shows the three categories. **Necessary** is ticked and can't be unticked. It covers the cookie that remembers this choice.

![The banner opened to its settings: Necessary (always on, ticked and disabled), Analytics and Marketing, each with a one-line Thai description and a checkbox, and the buttons Reject all, Accept all and Save my choice](/images/blog/pdpa-consent-mode/banner-settings.png)

I ticked **Analytics** only and pressed **Save my choice**. Three things happened.

`dataLayer` got an update and an event:

```js
['consent', 'update', {
  analytics_storage: 'granted',
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
}]
{ event: 'easy_consent', consent: { analytics: true, marketing: false } }
```

A first-party cookie, `easy_consent`, was set for 12 months:

```json
{ "v": "9mfqvi", "id": "ac886d11-9f43-44f9-9c8a-2d33dc1dff46", "a": 1, "m": 0, "t": 1796365859332 }
```

That's the banner's version, a random ID, analytics yes, marketing no, and the time.

And the page sent the same choice to `POST /api/cms/analytics/consent`, without cookies (`credentials: 'omit'`), so a record names no one, even when the visitor happens to be signed in.

On the next page load there's no banner. The script reads the cookie and pushes the defaults, then the stored choice, then the `easy_consent` event, all before Tag Manager starts. Tags see the right consent state from the first event.

## 6. The proof

Each choice is a row in **Consent records**, under Settings. I turned on the Analytics, Marketing and banner version columns:

![The Consent records list in the Thai admin: two rows with the same random ID, the newer one with Analytics "no" and Marketing "no", the older with Analytics "yes" and Marketing "no", both with banner version 9mfqvi](/images/blog/pdpa-consent-mode/admin-records.png)

There are two rows because I changed my mind (next section). Both have the same ID, the one in the visitor's cookie, so the history of one browser reads top to bottom.

A record holds the ID, the two categories, the banner's version and the time. There's no IP address and no user agent. Admins can read and delete records, and nobody can edit them. I tried a `PATCH` on a record as the admin and got `403 You are not allowed to do this`. Proof that can be edited afterwards isn't proof.

Records are deleted after **Keep records for (days)**: 730 by default, 30 at least. The plugin removes old records a few at a time whenever a new one arrives, so there's no job to schedule.

The endpoint that writes them is public, because a visitor without an account has to be able to record a choice. It accepts only an ID of 8 to 64 letters, digits and dashes, a short version string and two booleans. Anything else gets a `400`, and the CMS's rate limit applies as for any other request.

## 7. Changing your mind

The PDPA asks that withdrawing consent be as easy as giving it. Here that's one click: **ตั้งค่าคุกกี้** in the footer opens the banner straight to its settings, with the stored choice ticked and the keyboard focus on **Reject all**. I pressed it:

```js
['consent', 'update', {
  analytics_storage: 'denied', ad_storage: 'denied',
  ad_user_data: 'denied', ad_personalization: 'denied',
}]
```

A new record was written with the same ID. Note what this does and doesn't do. From now on, Google's tags won't set or read cookies for analytics on this browser. Cookies that were already set stay until they expire, and data already sent to Google stays in Google Analytics. Deleting that is a separate request, made in Google Analytics, not something a banner can do.

## 8. When the banner changes

Suppose you add a new purpose to the text, or point to a new privacy policy. A visitor who agreed to the old wording hasn't agreed to the new one.

The banner's version is a short hash of its texts in every language: title, text and privacy page. Change any of them in the admin and the version changes. A visitor whose cookie carries the old version gets the banner again. I tested it by putting an old version in the cookie and reloading: the banner was back. The records keep the version too, so you can tell which wording each choice answered.

## 9. Not in the admin, not in previews

Editors open the site all day. In the admin's live preview frame, and on any page opened with `?preview=`, the script defines `easyConsent` and `easyAnalytics` as do-nothing functions and returns. I opened `/?preview=1`: no banner, and no `dataLayer` at all. Editors' visits never reach your reports, and you can't turn that off.

## 10. In Tag Manager: basic or advanced

Google describes two ways to run Consent Mode:

- **Advanced:** tags load before the choice, with consent denied. Google's own tags then send cookieless pings: no cookies, no identifiers, used for modelling.
- **Basic:** tags don't fire at all until the visitor agrees.

Easy CMS loads Tag Manager before the choice, with everything denied. What happens next is up to the tags in your container. A GA4 tag with its default settings behaves the advanced way: before consent it sends cookieless pings.

If you want the basic behaviour, and for a Thai site I would start there, make the tags wait for the visitor's answer. Easy CMS gives you the signal: an `easy_consent` event, pushed when the visitor chooses and again on every page load once they have.

In Tag Manager:

1. **Variables → New → Data Layer Variable**, name `consent.analytics`.
2. **Triggers → New → Custom Event**, event name `easy_consent`, firing on *Some Custom Events* where `consent.analytics` equals `true`.
3. Fire your **Google tag** (GA4) on that trigger instead of *Initialization – All Pages*.
4. Do the same for Google Ads and other marketing tags, with `consent.marketing`.

Then also open each tag's **Advanced Settings → Consent Settings → Require additional consent for tag to fire** and add `analytics_storage` (or the ad signals). Belt and braces: even if someone later adds an *All Pages* trigger, the tag still waits for consent.

A visitor who never answers sends nothing. A visitor who says yes is counted from the page where they said it.

## 11. Events marketing can use

The plugin pushes events with GA4's standard names, so a GA4 tag picks them up with no extra code: `generate_lead` when an Easy CMS form is sent, `login` and `sign_up` from the shop's client, and the full shop set (`view_item`, `add_to_cart`, `begin_checkout`, `purchase`) if you use the e-commerce plugin. For anything else there's `track`. The search box on my test page does this:

```ts
window.easyAnalytics?.track('search', { search_term: q.value })
```

and `dataLayer` got `{ event: 'search', search_term: 'เอธิโอเปีย' }`. Pushing to `dataLayer` doesn't send anything by itself. Consent Mode and your triggers decide what leaves the browser.

## 12. Your own consent tool, and CSP

If the company already uses Cookiebot, OneTrust or a banner of its own, turn **Show the consent banner** off. The defaults stay denied, and your tool grants consent with `gtag('consent', 'update', …)`, which most do already, or with:

```js
window.easyConsent.set({ analytics: true, marketing: false })
```

If your site sends a Content Security Policy, allow Tag Manager: `script-src 'self' https://www.googletagmanager.com`, plus whatever your tags load.

## One bug I hit

My first run went wrong halfway. I had created the admin with `npx easy-cms admin:create` while `nuxt dev` was running, as `create-easy-cms` suggests. A few minutes later `/api/cms/analytics.js` returned 500 and the server log was full of `Failed query: select … from ecms_globals`.

What I saw: when the CLI exited, it removed SQLite's write-ahead log, `cms.db-wal`, and its index, `cms.db-shm`, while the dev server still had the database open. The dev server carried on writing into a file that no longer existed. It answered `200`, read back what it had written, and none of it reached `cms.db`. A settings change and a consent record were gone. I reproduced it on a clean database; the same steps with the standalone `easy-cms serve` leave the log alone.

Why: the CLI only did what SQLite does when the last connection closes. It was the last one as far as it could tell, because the dev server had lost its locks. `nuxi dev` watches the files in the project root, and when one changes it opens the file, reads it to see whether the contents changed, and closes it. That runs in the same process as the server. On macOS and Linux, SQLite's file locks belong to the whole process, and closing any handle to a file drops every lock the process holds on it. So the first time `cms.db` changed, the dev server's locks were gone, and SQLite inside the server didn't know. `easy-cms serve` has no such watcher, which is why it wasn't affected.

The fix is in Easy CMS 1.61.2 ([easy-cms#569](https://github.com/maritonx/easy-cms/pull/569)). During development, Easy CMS's Nuxt module now stops `nuxi dev` from opening the database files: the watcher gets an error, and falls back to comparing modification times, which it already does when a read fails. SQLite itself doesn't open files through Node, so it isn't affected. I've also reported the watcher to Nuxt CLI ([nuxt/cli#1728](https://github.com/nuxt/cli/issues/1728)).

I ran the same steps again on a fresh database: `nuxt dev` creates the tables, then `npx easy-cms admin:create`, then a settings change through the dev server. On 1.61.1, only `cms.db` was left right after the command. On 1.61.2, `cms.db-wal` and `cms.db-shm` were still there, and the settings change was in the file after I stopped the server.

So update to 1.61.2. If you're stuck on an older version, on SQLite, do one of these:

- Stop `nuxt dev` before running an `easy-cms` command against the same file.
- Create the first admin from `/admin`, as above.
- Keep the database out of the project root, for example `file:./.data/cms.db` (create the folder first). `nuxi dev` only watches the files directly in the root.

## What it doesn't do

- **It's experimental.** The plugin follows Easy CMS's version number but isn't covered by the stability promise yet: event names, settings fields and the `easyConsent` API may still change in a minor release.
- **No IAB TCF.** If you sell ads through networks that need a TCF string, you need a certified consent platform; turn the banner off and connect that tool.
- **The banner's look is basic.** Three CSS variables, `--easy-consent-accent`, `--easy-consent-bg` and `--easy-consent-fg`, and it follows dark mode. The banner sits in a shadow root, so your site's CSS can't reach anything else in it.
- **The record proves a browser's choice, not a person's.** That's by design, since it holds nothing that names anyone. It's what you show when someone asks "did this browser agree?".
- **It doesn't write your privacy policy.** You still need one that says what you collect, why, for how long and who gets it.

## The whole thing

The site took two Vue files and one line in the config. Banner, consent defaults, records and withdrawal come from the plugin, and marketing can change the container and the wording from the admin. The [analytics guide](/docs/analytics) has every setting and event, including server-side purchases through GA4's Measurement Protocol, which I've left for another post.

If you run a Thai site and do consent differently, especially if a lawyer told you to, I'd like to hear about it in [GitHub discussions](https://github.com/maritonx/easy-cms/discussions).
