---
title: "Easy CMS vs Payload, Strapi and Directus: what we checked, and where we lose"
slug: easy-cms-vs-payload-strapi-directus
language: en
category: Engineering
publishedAt: 2027-02-09
coverText: "where we lose"
excerpt: "The comparison table on our home page asks four questions, and Easy CMS wins all four, because we picked them. This post covers the ones we didn't pick, where Payload, Strapi or Directus is the better choice, each claim sourced from the other product's own site."
---
I make Easy CMS, so treat this post as what it is: a comparison written by one of the products in it.

Our home page has a comparison table. It asks four questions: are SSO, roles and an audit log free? Do you avoid running a second server? Is the schema typed code? Are the admin and docs in Thai? Easy CMS gets four out of four, and no other product gets more than one.

That table is accurate, and it's also rigged, in the ordinary way a vendor's table is rigged: we chose the four questions. Payload is more mature than Easy CMS, and that isn't a row. Directus runs on seven databases, and that isn't a row either.

The site has a longer comparison with eleven rows, and every product page there has a "choose them if" list. This post goes through the rows we didn't put on the home page. They're the places where you should pick something else.

## How the facts were checked

Every fact about another product comes from that product's own site, docs or GitHub, and the comparison page links each source. Where we couldn't confirm something, the cell says "See the official site" instead of guessing. Two cells still say that: Payload's list of APIs, and WordPress's team features.

The check was on **17 October 2026**. Prices, versions and star counts move, so follow the links for today's.

One correction to our own table. It marks Payload "partly" on running without a second server, because Payload runs inside a Next.js app. That's true of where Payload lives. But Payload's Local API can be called from other code too, and our own October post about building a Payload-style CMS for Nuxt says so. If you're on Next.js, Payload doesn't need a second server either.

## Where we win, briefly

For completeness, here are the four rows. You've heard them before.

| | Easy CMS | Payload | Strapi | Directus |
|---|---|---|---|---|
| SSO, roles, audit log free | Yes, MIT, no paid edition | SSO is an Enterprise plan | SSO and audit logs are Enterprise | No SSO in the free Core |
| No second server | Inside Next.js or Nuxt, or standalone | Inside Next.js | A separate Node server | A separate Node server |
| Schema is typed code | Yes | Yes | Built in the admin, saved as files | Built in the studio, YAML snapshots |
| Admin and docs in Thai | Every string and page | Admin near-complete | About a quarter of the admin | Partial, by the community |

Two notes. Payload ties us on "typed code", and it's the product closest to Easy CMS in shape. The real difference between them is Nuxt: Easy CMS treats Nuxt and Next.js the same. And the Thai row matters a lot to us and to almost nobody outside Thailand.

## Where we lose

### Maturity

Easy CMS 1.0 came out on 17 October 2026. The first npm release was 25 September 2026. Compare:

| | Current major | GitHub stars (Oct 2026) |
|---|---|---|
| Payload | version 3 since November 2024 | about 45k |
| Strapi | version 5 since September 2024 | about 73k |
| Directus | version 12 since June 2026 | about 39k |
| Easy CMS | 1.0 in October 2026 | we don't show ours |

The major numbers tell the story too: Directus is on its twelfth. Stars aren't quality, but they are a fair stand-in for "someone has hit your problem before and written about it". With Easy CMS, that someone is usually me.

Seven weeks after 1.0, we're on 1.61. That's sixty-one minor releases, each adding features, with a test suite of more than 1,200 cases behind them. Semver means none of those should break your code. It also means the product changes under you every few days. Some teams want that. Many reasonably don't.

And most of it is one person's work so far. Our roadmap lists finding a co-maintainer as a goal, so the project doesn't depend on one person. If the bus factor matters for your client, it should count against us.

### Ecosystem

Easy CMS has official plugins: SEO, forms, redirects, nested pages, multi-tenant, a shop, GraphQL, MCP and a few more. There is no marketplace, and some of those plugins are still experimental: the shop, analytics, GraphQL, MCP and social. Experimental means their options and data may change in a minor release.

Strapi has the largest community and plugin catalogue of the three, and the largest hiring pool. Payload has many examples, and it is now part of Figma.

### Databases

Easy CMS runs on SQLite (a file or Turso) and Postgres (or PGlite). That's all. MySQL isn't planned, and there's no MongoDB.

- **Directus** runs on Postgres, MySQL, MariaDB, MS SQL, SQLite, OracleDB and CockroachDB, and it can **introspect a database you already have**: point it at your tables and you get an admin and an API on top. Easy CMS can't do that at all. It owns its schema.
- **Strapi** adds MySQL and MariaDB.
- **Payload** adds MongoDB.

If your data is already in MySQL or SQL Server, this alone decides it.

### People who don't write code

In Easy CMS, the content model is TypeScript in your repo. A collection or a field gets added by a developer, reviewed and deployed. That's the point of it, and it's also a real limit.

- In **Strapi**, you build content types in the admin with the Content-type Builder (in development mode), and they're saved as schema files.
- In **Directus**, non-developers can change the data model in the data studio, and the tables are real.

If your client's team should add a field on Tuesday afternoon without calling you, choose one of those. Our design notes say it plainly: Easy CMS doesn't compete with Directus or Airtable for people who don't write code.

### Hosting

There's no Easy CMS Cloud. You deploy it yourself, to your own Vercel, Netlify, Cloudflare Workers or server. Strapi has Strapi Cloud (from $35 a month). Directus has hosted plans, and Payload has one-click templates for Vercel and Cloudflare. If "nothing to deploy" is the requirement, we're not it.

### Getting there from somewhere else

There's no import tool from Payload or Strapi. Moving from WordPress has a written recipe and a script. Moving from the others means writing the config and a seed script yourself.

### Proof at scale, and the security story

We run a load test every night against 1,000,000 posts, and we publish the slow cases next to the fast ones. A random page deep in the list takes about 7 seconds, and queries inside blocks take about 6. With 200 editors at once, reads wait for database connections (p95 18 seconds). We'd rather you read that from us than find it in production.

On security, Easy CMS is self-reviewed against OWASP ASVS level 1. There hasn't been an external penetration test yet; it's on the roadmap. SAML, SCIM, passkeys and streaming the audit log to a SIEM aren't built.

## So when should you choose them?

From each product's page on our site, in the words we wrote there:

**Payload**, if:
- you want the most mature embedded CMS for Next.js, with a large community and many examples
- you need MongoDB
- you need visual editing or enterprise support from the vendor

**Strapi**, if:
- one backend serves many frontends and teams that aren't in one codebase
- you want the largest community, plugins and hiring pool
- you prefer building content types in an admin screen

**Directus**, if:
- you already have a SQL database and want an admin and APIs on top of it
- you need MySQL, MS SQL, Oracle or CockroachDB
- non-developers should change the data model themselves

## And when Easy CMS

If you build with Nuxt or Next.js, or want one backend on your own server for another frontend. If you want the content model, access rules and workflows in code, reviewed and deployed with the rest of the app. If you'd rather run one deployment and one database for content, members, a shop and forms. And if you need SSO, field permissions and an audit log without a sales call.

The fastest way to check is [Studio](https://studio.easycms.dev): the real admin from a config, in your browser, nothing to install. If you think one of the facts above is wrong, or out of date, tell me in [GitHub discussions](https://github.com/maritonx/easy-cms/discussions) with a link. The comparison page gets fixed first, then this post.
