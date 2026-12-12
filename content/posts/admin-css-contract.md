---
title: "Theming a generated admin without breaking on upgrade: 28 CSS variables, 12 hooks and nothing else"
slug: admin-css-contract
language: en
category: Guide
publishedAt: 2026-12-31
coverText: "28 vars · 12 hooks"
excerpt: "How Easy CMS lets you restyle its admin with a stylesheet of your own, and why the promise covers 28 CSS variables and 12 data-ecms hooks but not class names. Dark mode in two places, a brand color that keeps its text readable, fonts and the CSP, and the test that keeps it."
---
Every CMS with a generated admin gets the same request sooner or later: *can it look like our brand?* And every one that says yes runs into the same trouble a few releases later. Someone wrote `.sidebar > ul li:nth-child(3) a { … }`, the sidebar's markup changed, and their admin looks broken after an upgrade that said nothing about the sidebar.

Easy CMS 1.60 added theming: a name, logo and color, a font, a favicon, and stylesheets of your own. The interesting part isn't the stylesheet. It's the sentence in the docs that says which parts of the admin you can rely on, and the much longer list of things it leaves out.

I first wrote this on 1.61.1, from the code and the docs. On 12 December 2026 I built the theme below on Easy CMS 1.64.3 and ran it: the 28 variables and 12 hooks are the same. One thing was added, a fifth screen before login (`verify-email`, since 1.61.5). The outputs below are from that run.

## What you write

```ts
// easy-cms.config.ts
admin: {
  brand: {
    name: 'Acme Coffee',
    logo: '/acme-logo.svg',
    color: '#b45309',
    favicon: '/favicon.svg',
    font: {
      family: 'IBM Plex Sans Thai',
      stylesheet: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;600&display=swap',
    },
  },
  css: ['./admin/theme.css'],
},
```

```css
/* admin/theme.css */
:root {
  --radius: 6px;
  --radius-sm: 4px;
  --font: "Brand Sans", var(--font-base);
}

[data-ecms="sidebar"] {
  background: var(--surface-2);
}
```

That's the whole API. It works the same on Nuxt, Next.js and the standalone server, and the login page gets the theme too. With this config, the admin's `:root` had `--radius: 6px` on every page I opened, the login page included, and `--font` began with `"Brand Sans"`, followed by the admin's own fonts.

## The promise, in one sentence

From the guide:

> The admin's markup changes from release to release. Two things don't change without a note in the changelog: the **CSS variables** and the **`data-ecms` hooks**.

And straight after it, in a warning box: class names, element order and other selectors work, but they aren't promised, and any release may change them.

That's deliberately narrow. The admin is a Vue app that we keep changing. If every class name were public, every refactor would be a breaking change, and we'd stop refactoring. So we picked two small surfaces that we can keep stable, and said plainly that everything else is ours.

![Three rings. Inside, promised: 28 CSS variables and 12 data-ecms hooks, which change only with a changelog note. Middle, works but not promised: class names, element order, any other selector. Outside, the admin's own: --kind-*, --accent-hover, --accent-text and the markup.](/images/blog/admin-css-contract/diagram-1.png)

## Why variables

The admin styles itself with CSS custom properties. There are 28 of them in the contract:

| | |
|---|---|
| Brand | `--brand` |
| Accent | `--accent`, `--accent-ink`, `--accent-soft` |
| Surfaces | `--bg`, `--surface`, `--surface-2` |
| Text | `--text`, `--text-muted`, `--faint` |
| Lines | `--border`, `--border-strong`, `--focus` |
| Status | `--danger`, `--danger-soft`, `--ok`, `--success-soft`, `--info`, `--info-soft`, `--warning-text`, `--warning-soft` |
| Shape | `--radius`, `--radius-sm`, `--shadow`, `--shadow-sm` |
| Type | `--font`, `--font-base`, `--mono` |

Overriding a variable isn't the same kind of thing as overriding a selector. When you set `--radius: 6px`, you don't need to know which elements are rounded. Every card and dialog that the admin draws with `var(--radius)` follows, including ones added in the next release. A selector override covers the elements that existed when you wrote it. A variable override covers the design decision.

It also means the contract is small enough to keep. Twenty-eight names is a list that a test can check, and a reviewer too. A few thousand class names isn't.

Not every variable in the stylesheet is public. `--kind-*` (the colors of file types), `--accent-hover` and `--accent-text` are listed in the guide as the admin's own. `--accent-text` is computed from your brand color, so overriding it would fight the code that keeps text readable (more on that below).

## Why `data-ecms`, not classes

To say "the sidebar", you need a selector. We could have promised `.sidebar`. We didn't, because a class does two jobs: our styles use it, and yours would too. The day we rename it for our own reasons, your stylesheet breaks.

`data-ecms` attributes exist only for you. Our own CSS doesn't use them, so there's no reason for us to touch them. There are 12:

- **The frame:** `app`, `topbar`, `sidebar`, `nav`, `main`
- **Pages:** `page-header`, `edit-sidebar`, `auth`
- **Where your components go:** `list-header`, `list-layout`, `edit-header`, `edit-component`

Two companion attributes tell you where you are. `data-ecms-view` on `main` says which page it is (`dashboard`, `list`, `create`, `edit`, `global`, `page`), and on `auth` which screen before login (`login`, `setup`, `forgot-password`, `reset-password`, `verify-email`). So you can style one kind of page without caring how the router names things:

```css
[data-ecms="main"][data-ecms-view="list"] {
  background: var(--surface-2);
}
[data-ecms="main"][data-ecms-view="edit"] [data-ecms="page-header"] {
  border-bottom: 1px solid var(--border);
}
```

The contract has already grown once, the intended way. 1.60 shipped eight hooks. 1.61 added `list-header`, `edit-header`, `list-layout` and `edit-component`, for the new places your own components can go, and the changelog said so: *New hooks … join the CSS contract.* Adding is cheap. Removing or renaming one is the thing that needs the note.

It grew a little again in 1.61.5. Members got a page in the admin to confirm their email, so `auth` has a fifth `data-ecms-view` value, `verify-email`. The guide lists it, and so does the test further down, which checks the guide's views against the router's route names. The changelog mentions the new page, not the new value.

On 1.64.3, with a component of my own in each of the four places, these were the hooks on each page:

```text
login            auth=login
verify-email     auth=verify-email
dashboard        app topbar sidebar nav main=dashboard page-header
list             app topbar sidebar nav main=list page-header list-header
?show=cards      … main=list page-header list-header list-layout
create           … main=create page-header edit-header
edit             … main=edit page-header edit-header edit-sidebar
edit, own form   … main=edit page-header edit-component edit-sidebar
global           … main=global page-header edit-sidebar
admin page       … main=page page-header
```

All 12, each where the guide says.

## Dark mode is set in two places

This is the part people get wrong, us included, the first time.

The admin has three theme settings: light, dark and system. "Dark" sets `data-theme="dark"` on `<html>`. "System" removes the attribute and follows `prefers-color-scheme`. So the dark colors live in two rules:

```css
:root[data-theme="dark"] {
  --surface: #17171b;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --surface: #17171b;
  }
}
```

Set your dark surface only in the first rule, and you might guess that a user on a dark OS who never touched the setting gets your light surface. I guessed that too, and it's not what happens. I tried it on 1.64.3 with a dark surface of `#2a1d10`, in a browser on a dark OS:

```text
only the first rule        system: #141417   picked Dark: #2a1d10   picked Light: #fff
both rules, as the guide   system: #2a1d10   picked Dark: #2a1d10   picked Light: #fff
```

`#141417` is the admin's own dark surface. The admin's `:root:not([data-theme="light"])` is more specific than a plain `:root`, so on "system" it wins and your dark colors never show. Only people who picked Dark in the menu see your theme. The guide says it in four words, "change dark colors in both", and shows the pair.

The `:not([data-theme="light"])` matters too. I wrote the media rule on plain `:root` and picked Light on the same dark OS: the surface was my dark `#2a1d10` and `--text` was the light theme's `#18181b`, dark text on a dark surface.

Some variables have no dark value at all: `--brand`, `--radius`, the fonts. The accent shades are derived from `--brand` with `color-mix()`, separately for light and dark, so one brand color gives you both.

## A brand color that keeps its text readable

`brand.color` is the one color you pick. Buttons are filled with it, with text on top. Pick a light yellow and white text becomes unreadable.

So the admin doesn't just trust it. It computes the color's relative luminance the way WCAG does, checks whether white text on it reaches a contrast of 4.5:1, and uses dark text if it doesn't. That result goes into `--accent-text`, which is one of the variables we keep for ourselves. With `#b45309` it was `#ffffff`. I restarted with a light yellow, `#fde047`, and it was `#18181b`.

This is the only contrast check there is. If you set `--surface` to something dark in your own stylesheet and leave `--text` dark, nothing stops you. The admin can check the one color it asked for. It can't check a stylesheet.

## Fonts and the Content Security Policy

The admin sends a strict Content Security Policy: fonts only from its own origin. A font from Google Fonts or Bunny needs that opened, and only for the origins you name. `brand.font.stylesheet`'s origin joins `style-src`, `brand.font.origins` joins `font-src`, and for a Google Fonts stylesheet `https://fonts.gstatic.com` is added for you. With the config above, the header had `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` and `font-src 'self' data: https://fonts.gstatic.com`. Each value is checked against a strict origin pattern before it reaches the header, and a test makes sure a value like `; script-src 'unsafe-inline'` can't smuggle a directive in. The config check stops it even earlier: with that value in `brand.font.origins`, the server didn't start (*must be an https origin, without a path*).

`brand.font.family` comes before the admin's own fonts, which include a Thai one. So a Latin-only brand font still shows Thai text in the admin's Thai font instead of falling back to whatever the system has. The variable for that is `--font-base`, new in 1.60, so you can write `--font: "Brand Sans", var(--font-base)` in your own stylesheet too.

## Your stylesheets are served, not linked

`admin.css` takes file paths and package exports, not URLs. A remote URL fails validation:

```text
Invalid Easy CMS config (1 problem):
  • admin.css[0]: must be a package export or a file path, not a URL
    → they are served from your server, e.g. './admin/theme.css'
```

The API serves each file itself, at `/api/cms/admin/ui/css/0.css` and so on, with an ETag. Only the files named in the config are served, so it can't be turned into a way to read other files. Because they come from the admin's own origin, they need no change to the CSP, and a file you edit while the server runs shows on the next page load. On 1.64.3, `0.css` answered `200` with an ETag and a second request with that ETag got `304`. `1.css`, which the config doesn't name, got `404`. A line I added to the file came back on the next request, with a new ETag.

Plugins can add stylesheets too. Theirs load first and the config's last, so yours win a tie.

## How the promise is kept today

A promise is only as good as whatever stops us from breaking it. For the contract's first releases, the variables were kept by code review and the changelog rule: no test failed if someone renamed `--surface-2`. Now a test keeps them, and it takes the list from the docs.

**The guide is the test's input.** A unit test reads the two tables in the admin theme guide, the same Markdown the docs site is built from, and checks them against the code:

- Each of the 28 variables must be defined on `:root` in the admin's stylesheet.
- The ones with dark colors must be defined in both dark rules, `[data-theme="dark"]` and the `prefers-color-scheme` block, with the same value. That's the mistake from the dark mode section, caught in our own stylesheet.
- Every hook in the table must appear in the admin's Vue components, and every `data-ecms` attribute in the components must be in the table, so a new hook can't ship undocumented.
- The `data-ecms-view` values in the guide must be route names, since that's where the attribute gets its value.

It needs no browser. On 1.64.3's code it ran 67 checks in 160 ms, most of it loading the files.

![The guide's two tables, 28 variables and 12 hooks with the data-ecms-view values, on the left; the admin's code, styles.css with its light and two dark rules, the Vue components' data-ecms attributes and router.ts's route names, on the right. Both feed css-contract.test.ts in the middle, a unit test with no browser: each variable set on :root, dark colors set the same in both dark rules, hooks matching both ways, views that are route names, and still 28 and 12. Below, the end-to-end test checks the frame hooks with topbar and six views on real pages; not checked: that the admin still uses a variable.](/images/blog/admin-css-contract/diagram-2.png)

**Removing a row counts too.** The test also checks that there are 28 variables and 12 hooks. Taking a variable out of the guide breaks the promise just as much as taking it out of the stylesheet, so that fails as well. I deleted the `--mono` row from a copy of the guide:

```text
AssertionError: expected [ '--brand', '--accent', …(25) ] to have a length of 28 but got 27
```

Adding one means changing a number in the test, on purpose. Taking `verify-email` out of the guide's `auth` row fails too, in the check that the views are route names.

**A docs-only change still runs it.** In our CI, a pull request that touches only docs gets lint and nothing else. The theme guide is now the exception: it's the contract, so a pull request that edits only its tables still runs the full suite.

**The end-to-end test checks the pages.** A hook in the source doesn't prove it's on the right page. The theming test logs in with a theme loaded and checks that the frame hooks, `topbar` included, are in the page, and that `main` says `dashboard`, `list`, `create`, `edit`, `global` and `page` on those pages (the last one on an admin page that the form builder plugin adds). It also reads computed styles back: `--radius` must be the `10px` the test theme sets, and `--font` must start with its font. The four hooks from 1.61 are checked in the tests for the features they belong to.

**What it still can't tell.** The test checks that a variable is defined, not that the admin still uses it. If a refactor stopped drawing cards with `var(--radius)` and wrote `12px` instead, the variable would still be there, your override would quietly do nothing, and no test would fail. That part is still kept by review.

## What it doesn't do

- **No theme editor.** Theming is a config file and a stylesheet. There's no color picker in the admin.
- **No Tailwind classes on the admin's markup.** The markup isn't yours to add classes to. A stylesheet built with Tailwind works if you write rules with `@apply` on the hooks and leave out Tailwind's preflight, which would reset the whole admin.
- **No screenshots in the docs yet.** The guide shows code, not a themed admin.
- **No contrast check on your stylesheet.** As above: the admin checks `brand.color` and nothing else.

## The whole thing

Two config options, a stylesheet, and a short list of names we promise not to change: 28 variables and 12 hooks. The [admin theme guide](/docs/admin-theme) has the full tables and examples for fonts, dark mode and Tailwind.

If you've maintained a theme for some other admin across upgrades, I'd like to know which part of it broke most often. It tells us whether we drew the line in the right place.
