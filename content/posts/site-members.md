---
title: "Members of your website: sign-up, email links, and pages only they can read"
slug: site-members
language: en
category: Guide
publishedAt: 2026-12-15
coverText: "members only"
excerpt: "People who sign in on your site, not to the admin. A small \"members only\" site built step by step: sign-up, email links and pages only members can read, with what a visitor, a member and an admin each see and the real answers of the API."
---
Easy CMS has two kinds of people who sign in. The team, who use the admin: editors, authors, the person who runs the site. And **members**: the customers, subscribers or club members who sign in on the website itself. [An earlier post](/blog/who-can-sign-in) was about the first kind: who may sign in to the admin, with which password or provider. This one is about the second.

By the end you'll have a small "members only" site: visitors sign up, confirm their email, sign in and out, reset a forgotten password, and read lessons that visitors can't. I ran every step on Easy CMS 1.61.4 on my laptop, with emails printed to the server log instead of sent. The outputs below are from that run. After 1.63.0 came out, I made the same site again on 1.63.0 and reran the API calls and the admin's pages. The two rough edges I found on 1.61.4 are gone since 1.61.5; sections 8, 11, 13 and 14 show what changed. Everything else I reran answered exactly as on 1.61.4.

You need Node 22.12 or newer and about twenty minutes.

## 1. A site

```bash
npm create easy-cms@latest my-site -- --db sqlite --yes
cd my-site
npx easy-cms admin:create --email admin@example.test --name Admin
```

That's the team's first account. Everything else in this post is in `easy-cms.config.ts`.

## 2. A role for members

Members and the team share the built-in `users` collection and the same sign-in. What makes someone a member is their role:

```ts
import { consoleEmail, defineConfig, isSignedIn } from '@easy-cms/core'

export default defineConfig({
  // …
  // Emails go to the server log. Use smtp() or a provider on a real site.
  email: consoleEmail({ from: 'Cooking club <no-reply@example.test>' }),
  auth: {
    roles: ['admin', 'editor', 'member'],
    members: {
      roles: ['member'],
      signUp: { role: 'member' },
      pages: { verifyEmail: '/account/verify', resetPassword: '/account/reset' },
    },
  },
})
```

- `roles` lists every role; `members.roles` says which of them are members. `admin` can't be one, and the config refuses to start if you try.
- `signUp` lets visitors make their own account, with that role.
- `pages` are the pages **on your site** that the links in members' emails open. Set them; section 13 shows what happens without them.

Signing up needs `email` in the config. In production it also needs a site URL for the links: `serverURL`, or `admin.siteURL` as a full URL.

## 3. Content only members can read

```ts
collections: [
  {
    slug: 'lessons',
    useAsTitle: 'title',
    access: { read: isSignedIn },
    fields: [
      { name: 'title', type: 'text', required: true },
      { name: 'summary', type: 'textarea' },
    ],
  },
],
```

Only `read` is set. The other rules fall back to the default, which is `isStaff`: signed-in users who are **not** members. So members read lessons, and only the team writes them. If you set no `read` rule at all, members couldn't read them either. That's the point of the default: making a member account shouldn't quietly open every collection to it.

I added two lessons in the admin, then asked for them as a visitor:

```
$ curl -i http://localhost:4121/api/cms/lessons
HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8
www-authenticate: Bearer
{"errors":[{"message":"You must be logged in","code":"UNAUTHORIZED"}]}
```

`/api/cms/lessons/1` answers the same. A visitor learns nothing about which lessons exist. A signed-in user who may not do something gets `403` instead.

## 4. A page on the site

Members need pages: a sign-up form, a sign-in form, and the two pages the email links open. In a Nuxt or Next.js app these are your own routes. With the standalone server (`easy-cms serve`), which is what `npm create easy-cms` gives you, I used **root endpoints**, which serve a path from the site's root:

```ts
import { readFileSync } from 'node:fs'

const page = () =>
  new Response(readFileSync(new URL('./site/account.html', import.meta.url), 'utf8'), {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  })

endpoints: [
  { path: '/account', method: 'get', root: true, handler: page },
  { path: '/account/verify', method: 'get', root: true, handler: page },
  { path: '/account/reset', method: 'get', root: true, handler: page },
],
```

`site/account.html` is one deliberately plain page, about 150 lines of HTML and vanilla JavaScript. It's on the same origin as the API, so the session cookie just works. It's there to show the flow, not as a design to copy. Every call it makes is in the steps below.

![The page at /account as a visitor: "Cooking club", "Not signed in: a visitor.", then "Lessons (members only)" with "The API answered 401: You must be logged in. Sign in to read them.", and forms to join (name, email, password), sign in, and ask for a link when you forgot your password.](/images/blog/site-members/site-visitor.png)

## 5. Signing up

A sign-up is two requests. First the form asks for a token when it's shown:

```
$ curl http://localhost:4121/api/cms/auth/signup
{"token":"1796728649562.Qtb8…","turnstile":null,"verifyEmail":true}
```

The token says when the form was loaded, signed with the site's secret. The sign-up then sends it back with the fields, plus an empty `website` field that people never see:

```js
await fetch('/api/cms/auth/signup', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ name, email, password, token, website: '' }),
})
```

That's the spam protection, the same as the form builder's. I tried it three ways:

```
# sent at once, with the token
400 {"errors":[{"message":"could not be sent","field":"form","code":"VALIDATION_ERROR"}]}
# three seconds later, with "website" filled in
400 {"errors":[{"message":"could not be sent","field":"form","code":"VALIDATION_ERROR"}]}
# three seconds later, "website" empty
202 {"verify":true,"message":"Check your email for a link to confirm it."}
```

A token less than 2 seconds old is too fast for a person; one older than a day is refused with "was open too long: reload the page". For more, add Cloudflare Turnstile with `signUp.turnstile: { siteKey, secretKey }`.

The `202` is the same whether or not the email already has an account. Nobody learns who is a member by trying addresses. When I signed up again with Ana's address after she had confirmed it, the answer was the same `202`, and no email was sent.

The email appeared in the server log:

```
Email to ana@example.test
From: Cooking club <no-reply@example.test>
Subject: Confirm your email

Thanks for signing up. Confirm your email to sign in.
The link works within 7 day(s). If you didn't sign up, ignore this email.

http://localhost:4121/account/verify?token=eyJ1IjoiMiIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3MzMzNDYyMTIyfQ.K6GX…
```

The token is signed, not encrypted. The part before the dot is base64 JSON you can read: `{"u":"2","p":"verify","e":1797333462122}`, the account id, the purpose, and when it stops working (7 days, the `auth.inviteExpiration` default). The signature after the dot is what can't be forged.

## 6. Before the email is confirmed

The account exists, but it can't sign in yet:

```
# Ana's right password
401 {"errors":[{"message":"Confirm your email first: follow the link we sent you","code":"UNAUTHORIZED"}]}
# a wrong password
401 {"errors":[{"message":"Invalid email or password","code":"UNAUTHORIZED"}]}
```

The helpful message only comes with the right password, so it tells a stranger nothing. From 1.61.5 the admin's login page shows it too (section 13).

What if someone signs up again with an address that is still waiting? I signed Ben up twice, with two different passwords. Both answers were `202`, and Ben got two emails. The first link then failed:

```
400 {"errors":[{"message":"This link has expired or is not valid","field":"token","code":"VALIDATION_ERROR"}]}
```

The waiting account takes the password of the latest sign-up, and older links stop working. That's on purpose. Without it, someone could sign up with your address and their password, and wait for you to click the link. With it, whoever confirms the email chose the password.

Unconfirmed accounts stay until someone deletes them. Easy CMS doesn't clean them up for you.

## 7. Confirming

Ana's link opens `/account/verify?token=…` on the site. The page sends the token on:

```js
const token = new URLSearchParams(location.search).get('token')
const r = await fetch('/api/cms/auth/verify-email', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ token }),
})
```

That confirms the email and signs her in, in the same answer. The session's user has `member: true`:

```json
{"id":2,"email":"ana@example.test","name":"Ana","role":"member","active":true,"emailVerified":true,…,"member":true}
```

A link confirms once. The same link a second time got the same `400` as above.

![The page at /account signed in as a member: "Signed in as ana@example.test · role member · member: true", and under "Lessons (members only)" the two lessons, Stocks and sauces and Knife skills, with a Sign out button.](/images/blog/site-members/site-member.png)

## 8. What a member can do

With Ana's session cookie:

| Request | Answer |
|---|---|
| `GET /lessons` | `200`, both lessons |
| `POST /lessons` | `403` "You are not allowed to do this" |
| `GET /posts?draft=true` | `200`, published posts only |
| `GET /users` | `200`, one document: Ana |
| `GET /users/1` (the admin) | `404` |
| `PATCH /users/2` `{"role":"admin","name":"Ana P."}` | `200`, name changed, role still `member` |
| `GET /admin/backups` and other `/admin/*` | `403` |

Two of those deserve a sentence. The template's `posts` rule is `user ? true : published`, which treats any signed-in user like an editor. It's still safe for members, because drafts are never read for them, whatever they ask. And changing their own role isn't refused, it's ignored: `role`, `active` and `emailVerified` can only be changed by an admin.

Then I tried Ana's email and password on the admin's login page:

![The admin's Log in page with ana@example.test filled in and the message "This account is for the website, not the admin."](/images/blog/site-members/admin-member-login.png)

The admin says no. The admin finds out she's a member from the answer to a sign-in that **succeeded**, so the session cookie is already set. On 1.61.4 it stayed: afterwards, `/api/cms/auth/me` in that browser returned Ana. Harmless, since everything under `/admin` refuses her, but if your site and admin share a domain, a member who typed their password into the admin was now signed in on the site. From 1.61.5 the admin signs her out again. On 1.63.0 the message is the same, and `/api/cms/auth/me` in that browser then returned `{"user":null}`, with no cookies left.

## 9. Signing out

Writes with a session cookie need the `x-csrf-token` header, from `GET /api/cms/auth/me`. Signing out is a write:

```
$ curl -X POST -b ana.jar http://localhost:4121/api/cms/auth/logout
403 {"errors":[{"message":"CSRF check failed: send the x-csrf-token header from GET /auth/me","code":"FORBIDDEN"}]}

$ curl -X POST -b ana.jar -H "x-csrf-token: $CSRF" http://localhost:4121/api/cms/auth/logout
HTTP/1.1 200 OK
clear-site-data: "cache"
set-cookie: ecms-session=…; Path=/; SameSite=Lax; HttpOnly; Max-Age=0
set-cookie: ecms-csrf=; Path=/; SameSite=Lax; Max-Age=0
{"message":"Logged out"}
```

`clear-site-data: "cache"` tells the browser to drop pages it kept for this user. It doesn't touch storage, so a guest cart in `localStorage` survives.

## 10. A forgotten password

```
POST /api/cms/auth/forgot-password {"email":"ana@example.test"}
200 {"message":"If an account has this email, a link is on its way."}
POST /api/cms/auth/forgot-password {"email":"nobody@example.test"}
200 {"message":"If an account has this email, a link is on its way."}
```

Only Ana got an email:

```
Subject: Reset your password

Someone asked to reset the password of your account.
The link works once, within 1 hour(s). If it wasn't you, ignore this email: your password stays the same.

http://localhost:4121/account/reset?token=eyJ1IjoiMiIsInAiOiJyZXNldCIsImUiOjE3OTY3MzIzNTU1Nzl9.O_HX…
```

Because Ana is a member, the link opens `pages.resetPassword` on the site, not the admin. The page asks for a new password and sends it with the token to `POST /api/cms/auth/reset-password`. Then:

- the page was signed in as Ana, and the log had a second email, "Your password was changed";
- an older session of Ana's, in another cookie jar, now got `{"user":null}`: every other session ended;
- the same link again: `400` "This link has expired or was already used". The link is tied to the password it replaces, so it's spent the moment that changes.

Asking again and again doesn't flood an inbox. Three requests per email and IP within 15 minutes send an email; more get the same `200` and nothing is sent. My three extra requests produced two emails.

## 11. Rate limits

Sign-in allows 5 failed attempts per email and IP in 15 minutes (`auth.maxLoginAttempts`, `auth.lockWindow`). I gave Ben's account five wrong passwords, then the right one:

```
HTTP/1.1 429 Too Many Requests
retry-after: 900
{"errors":[{"message":"Too many failed login attempts. Try again later.","code":"TOO_MANY_REQUESTS"}]}
```

The right password is refused too until the window passes. That's what makes guessing slow.

Sign-ups are limited per IP with the same numbers, and **every** sign-up counts, not just failed ones. On 1.61.4 my sixth sign-up from my laptop in 15 minutes got exactly that `429`, with the same "failed login attempts" message, which is confusing on a sign-up form. From 1.61.5 it has its own. On 1.63.0, once the limit was reached, the next sign-up got:

```
HTTP/1.1 429 Too Many Requests
retry-after: 900
{"errors":[{"message":"Too many sign-ups from this address. Try again later.","code":"TOO_MANY_REQUESTS"}]}
```

Signing in from the same IP right after still worked. Behind a proxy, the server must see the visitor's address: with `easy-cms serve`, pass `--trust-proxy` behind a proxy you control, or every visitor shares the proxy's IP and its five sign-ups.

Confirmation and reset links have their own limit: 5 bad tokens per IP in 15 minutes.

## 12. What the admin sees

Members are in **Settings → Users**, mixed in with the team. The list shows emails and dates, not roles, so I gave the collection two tabs in the config. Declaring `users` adds to the built-in collection; it doesn't replace it:

```ts
{
  slug: 'users',
  admin: {
    views: [
      { id: 'members', label: { en: 'Members', th: 'สมาชิก' }, where: { role: { equals: 'member' } }, columns: ['name', 'emailVerified'] },
      { id: 'team', label: { en: 'Team', th: 'ทีมงาน' }, where: { role: { not_equals: 'member' } }, columns: ['name', 'role'] },
    ],
  },
},
```

![Settings → Users → Members: two members, ana@example.test (Ana P., Email confirmed Yes) and ben@example.test (Ben, Email confirmed No), with the tabs All, Members and Team above the list.](/images/blog/site-members/members.png)

Opening Ben shows **Email confirmed** in the side panel, unticked. It only exists when `signUp` is set:

![The edit page of ben@example.test: Email, Name, Role "member", Active ticked, a New password field and "Email a link to set the password". On the right, under Details, "Email confirmed" is not ticked.](/images/blog/site-members/member-edit.png)

An admin can tick it for someone whose email never arrives. I did that for a third member, Cai, through the API (`PATCH /users/4 {"emailVerified":true}`). She could sign in at once, and her unused link stopped working. Unticking **Active** ended Cai's session straight away (`/auth/me` returned `{"user":null}`), and her next sign-in got "Invalid email or password".

**Settings → Email** lists every email sent, including these, under the kinds "Email check" and "Password reset", without what they said.

## 13. Without `pages`

The guide says that without `pages`, "links open the admin's pages". On 1.61.4 that was the rough edge worth knowing before you ship.

### On 1.61.4: a dead end

I removed `pages` and signed Cai up. Her email linked to:

```
http://127.0.0.1:4121/admin/verify-email?token=eyJ1IjoiNCIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3MzMzNjkyNTY0fQ.0PhK…
```

The admin has no `verify-email` page. The link took her to `/admin/login?redirect=/verify-email?token=…`. Signing in there with her right password showed:

![On 1.61.4: the admin's Log in page with cai@example.test filled in and the message "Invalid email or password".](/images/blog/site-members/verify-default-1.61.4.png)

The API had said "Confirm your email first"; the admin shows its generic message for any `401`. So without `pages.verifyEmail`, a new member has no way to confirm their email and no hint why they can't sign in. Easy CMS only warns about missing `pages` when the admin is turned off (`admin.enabled: false`).

The reset link without `pages.resetPassword` does open a real admin page, and it works: the password changed and the member was signed in. But the page then sends them to `/` of the admin, which is the login page, with no message.

So on 1.61.4, set both `pages` whenever you use `signUp`.

### On 1.63.0: the admin's own pages

1.61.5 added a `verify-email` page to the admin. I made the site again on 1.63.0, without `pages`, and signed Cai up:

```
$ npm create easy-cms@latest my-site -- --db sqlite --yes
$ npm ls @easy-cms/core --depth=0
`-- @easy-cms/core@1.63.0
```

Her email linked to the same kind of address:

```
http://127.0.0.1:4131/admin/verify-email?token=eyJ1IjoiNCIsInAiOiJ2ZXJpZnkiLCJlIjoxNzk3NTAwMDAwMjIyfQ.COzT…
```

Before she confirmed, I tried her password on the admin's login page. It now says what the API says:

![On 1.63.0: the admin's Log in page with cai@example.test filled in and the message "Confirm your email first: follow the link we sent you."](/images/blog/site-members/admin-unconfirmed.png)

The link opens a page of its own, without asking her to sign in:

![The admin's "Confirm your email" page: "Confirm the email address of your account to finish signing up." and a "Confirm my email" button.](/images/blog/site-members/verify-default.png)

Opening it confirms nothing. It waits for the button, because some mail scanners open every link in an email, and a link that works once would be used up before the member sees it. When I pressed **Confirm my email**, the page said "Email confirmed" and "Your email is confirmed, and you are signed in on the website." `/api/cms/auth/me` in that browser returned Cai with `member: true`, and `/admin` still sent her to the login page. The same link again said "This link has expired or was already used", and to sign in or sign up again.

The reset link opens `/admin/reset-password` as before. After the new password, the page now says "Password changed" and "Your new password is set, and you are signed in on the website.", instead of sending the member to the login page.

Neither page linked back to my site. The code shows a "Go to the website" button only when `admin.siteURL` is set, and I hadn't set it. So the default links work now, but they show the admin's pages, not yours. I'd still set both `pages`.

![Top: sign up (GET /auth/signup for a token, wait 2 s or more, POST; 202, the same answer for any email), the email (/account/verify?token=…, works for 7 days, once; signing in before it is 401), confirmed (POST /auth/verify-email, signed in as a member, member: true), forgot password (/account/reset?token=…, 1 hour, once; every other session ends). Bottom: a visitor gets 401 for lessons and only published posts; a member gets 200 for lessons (isSignedIn), 403 to create, only their own account in users, never drafts, 403 for the admin and /admin/*; the admin reads and writes lessons and sees every member, ticking Email confirmed or Active. Failed sign-ins: 5 per email and IP in 15 minutes, then 429 for 15 minutes. Sign-ups: 5 per IP in 15 minutes. Reset emails: 3 per email and IP.](/images/blog/site-members/diagram-1.png)

## 14. Without email confirmation

With `signUp: { role: 'member', verifyEmail: false }`, signing up signs in at once, with a `200` and the user and the session, like every other call that starts one. On 1.61.4 the guide said `201`, though the answer was already `200`. From 1.61.5 the guide says `200` too; the code didn't change. On 1.63.0:

```
200 {"user":{"id":6,"email":"dan@example.test","name":"Dan","role":"member","active":true,"emailVerified":true,…,"member":true},"exp":"2026-12-17T09:34:43.672Z","csrfToken":"…"}
```

Still, check for a `2xx`, not for one number. I'd keep email confirmation on: without it, anyone can make accounts in other people's names.

## What this doesn't cover

- **Members' own documents.** A wishlist or a saved recipe that only its owner sees is a `read` rule that returns `{ owner: { equals: user.id } }`; the [access control guide](https://easycms.dev/guide/access-control) has the pattern.
- **Signing in with Google or another provider** (not run). Members are matched by email; a member who signs in with a provider while their sign-up is still unconfirmed gets it confirmed and the password from the sign-up is removed. See the [single sign-on guide](https://easycms.dev/guide/sso).
- **Turnstile** (not run). One setting, `signUp.turnstile`, and the token request then returns the site key.
- **A real email provider.** Everything here went to the server log. The [email guide](https://easycms.dev/guide/email) covers SMTP and the providers.
- **Many sites.** With the multi-tenant plugin, members don't belong to a tenant: one account works on every tenant's site.
- **`admin.siteURL` and the admin's member pages** (not run). With it set, the admin's confirm and reset pages show a "Go to the website" button.

## The whole thing

1. Add a member role to `auth.roles` and list it in `auth.members.roles`.
2. `signUp: { role }`, and `email` in the config. Leave `verifyEmail` on.
3. Set **both** `pages.verifyEmail` and `pages.resetPassword` to pages on your site. Without them, on 1.61.4 the confirmation link leads nowhere. From 1.61.5 it opens the admin's own **Confirm my email** page, which works, but it isn't your site.
4. Give members access on purpose: `read: isSignedIn` on what they may read. Everything else stays with the team.
5. Your pages: fetch a sign-up token when the form is shown, send it with an empty `website`; send `?token=` to `verify-email` or `reset-password`; send `x-csrf-token` with writes, sign-out included.
6. Expect `401` for visitors, `403` for members where they aren't allowed, `429` with `retry-after` after five failures. From 1.61.5, too many sign-ups get their own `429` message.
7. Behind a proxy, make sure the server sees visitors' IPs.
8. In the admin, give `users` a Members view with **Email confirmed**, and use **Active** to shut an account.
9. On 1.61.4, a member who signs in on the admin's login page stays signed in on the site. From 1.61.5 the admin signs them out again. Upgrade if you can.
