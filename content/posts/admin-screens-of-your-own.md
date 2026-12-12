---
title: "Screens of your own in a generated admin: a filter, a forecast, a button and a form, as plain Web Components"
slug: admin-screens-of-your-own
language: en
category: Guide
publishedAt: 2026-12-28
coverText: "customElements.define"
excerpt: "Add a quick filter above a list, a forecast view in place of the table, a list action, a button beside Save and a form of your own to the CRM template. Plain Web Components with no build step, and the search, filters, selection, Save and validation stay the admin's."
---
The admin Easy CMS generates from your config gets you a long way: lists with search and filters, forms with validation, a board for a state machine, dashboards per role. Then a team asks for one screen the config can't describe. Sales wants to see deals by the month they close, with a total per month. The founder wants one button that adds up the pipeline they're looking at.

Easy CMS 1.61 lets you add those as Web Components, in four places:

- **above a list**, to change its filter
- **in place of the table**, as another way to show the same documents
- **beside Save** on a document
- **in place of the form**

This post adds one of each to the [CRM template](https://studio.easycms.dev/?template=crm), plus a list action, which is plain config. I wrote it on 1.61.0, and ran it all again on 1.64.2 before posting. On 1.61.0 two things didn't work the way the docs say. Both were fixed in 1.61.2; the end of the post says what each did then and does now.

## Start

```bash
npm create easy-cms@latest -- my-crm --template crm
cd my-crm && npm run dev
```

The template has companies, contacts and deals, and deals move through a pipeline: lead, qualified, proposal, won or lost. (The [previous post](/blog/crm-from-one-file) builds it.)

Make a file for the components and tell the admin to load it:

```ts
// easy-cms.config.ts
admin: {
  modules: ['./admin/crm.js'],
  // …
},
```

A module is one ES module with no imports. Easy CMS serves it from the same origin as the admin, so the admin's Content Security Policy doesn't change. It reads the file on every request, so you can edit it and reload without restarting. A URL on another site is refused.

A component is a custom element. The admin creates it, sets properties on it and listens for events from it. That's the whole contract:

```js
// admin/crm.js
const send = (el, type, detail) => el.dispatchEvent(new CustomEvent(type, { detail }))
```

Why Web Components and not Vue or React components? The admin is a prebuilt Vue app. If you could hand it a Vue component, its internals would become an API I could never change. Properties in and events out is small enough to keep stable, and you can write the inside however you like.

## 1. A quick filter above the list

Sales asked for "closing in the next 7 days" and "the next 30" as one click. The list's own filter can do it, but it takes six.

```ts
// on the deals collection
admin: {
  list: { header: ['crm-close-filter'] },
},
```

The component gets the list's `query` (`{ where, sort, search, page, limit }`) and sends `query` to change it:

```js
class CloseFilter extends HTMLElement {
  set query(q) {
    this._query = q
    this.render()
  }
  render() {
    // The user's own conditions, without ours on closeDate.
    const others = (this._query?.where?.and ?? []).filter((c) => !('closeDate' in c))
    const today = new Date()
    const day = (d) => d.toISOString().slice(0, 10)
    const until = (days) => day(new Date(today.getTime() + days * 86400000))
    const ranges = [['Any time', null], ['Closing in 7 days', until(7)], ['Closing in 30 days', until(30)]]
    this.replaceChildren(
      ...ranges.map(([label, end]) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label
        b.onclick = () => {
          const mine = end ? [{ closeDate: { gte: day(today), lte: end } }] : []
          send(this, 'query', { where: { and: [...others, ...mine] } })
        }
        return b
      }),
    )
  }
}
customElements.define('crm-close-filter', CloseFilter)
```

(The full file also marks the active button with `aria-pressed` and styles it. I've left that out here.)

The `where` you send **replaces** the list's filter. That's deliberate: what you send shows in the filter panel as a chip the user can remove, and the address follows (`?where[and][0][closeDate][gte]=2026-12-04&…`). A saved view keeps it. So keep the user's own conditions, as `others` does, or your button wipes out the filter they set.

## 2. A forecast in place of the table

The table lists deals. A forecast groups them by the month they close, with the open value per month. That's a **layout**: another button in the list's **Show as** switcher, beside List and Board.

```ts
admin: {
  list: {
    header: ['crm-close-filter'],
    layouts: [
      {
        name: 'forecast', // ?show=forecast
        label: { en: 'Forecast', th: 'คาดการณ์' },
        icon: 'calendar',
        component: 'crm-forecast',
        limit: 100,
      },
    ],
  },
},
```

![The deals list shown as a forecast: deals grouped by close month with each month's open value, one selected, and the admin's own bar of actions for the selection at the bottom](/images/blog/admin-screens-of-your-own/forecast.png)

Your component draws only the documents. The search, the filters, the saved views, **Total value**, the sort and the bar of actions for selected documents are all still the admin's. In the screenshot, one deal is checked and the bar at the bottom offers the pipeline's transitions for it. I didn't write any of that.

The component gets `docs` (the current page), `total`, `page`, `totalPages`, `selection` and `loading`. It sends `select` with the ids chosen, `open` with an id, and `query` for a page. The admin sets several of those in a row, so draw once after the last:

```js
class Forecast extends HTMLElement {
  set docs(v) { this._docs = v; this.later() }
  set selection(v) { this._selection = v; this.later() }
  set loading(v) { this._loading = v; this.later() }
  set api(fn) { this._api = fn }
  later() {
    if (this._pending) return
    this._pending = true
    queueMicrotask(() => { this._pending = false; this.render() })
  }
```

The list loads with `depth: 0`, so a deal's `company` is an id. The component gets `api`, which calls the REST API as the logged-in user, so it asks for the names once:

```js
  async companies(docs) {
    this._names ??= new Map()
    const missing = [...new Set(docs.map((d) => d.company))].filter((id) => id && !this._names.has(id))
    if (!missing.length || !this._api) return
    const q = `where[id][in]=${missing.join(',')}&limit=${missing.length}&depth=0`
    for (const c of (await this._api('GET', `/companies?${q}`)).docs) this._names.set(c.id, c.name)
  }
```

Give `limit`: the REST API's default page is 10. `api` runs with the user's access rules. A salesperson who can't read a company gets no name for it, not an error.

The rest of `render()` groups by `closeDate.slice(0, 7)`, adds up `value` for deals that aren't won or lost, and draws a row per deal. Each row has a checkbox and a name button:

```js
box.onchange = () => {
  const next = new Set(chosen)
  box.checked ? next.add(d.id) : next.delete(d.id)
  send(this, 'select', [...next])
}
name.onclick = () => send(this, 'open', d.id) // opens it as a table row would
```

With no documents, `docs` is empty and the layout should say so itself. Mine prints "No deals match."

The styles use only the admin's CSS variables: `var(--surface)`, `var(--border)`, `var(--accent-soft)` for a selected row, `var(--text-muted)`. Those are the stable part of the admin's look, and they follow its light and dark themes. The admin's class names (`btn`, `card`) work too, but they can change in any release.

## 3. A list action: the total of what you're looking at

This one is config only, no component. A **list action** is a button in the list's header that runs once on the server, with the list's filter as it is when you press it:

```ts
listActions: [
  {
    name: 'total',
    label: { en: 'Total value', th: 'มูลค่ารวม' },
    default: 'editors',
    run: async ({ cms, user, where }) => {
      const seen = { where, user, overrideAccess: false }
      const count = await cms.count('deals', seen)
      const sum = await cms.aggregate('deals', { sum: 'value', ...seen })
      return { message: `${count} deals in this list, ฿${(sum ?? 0).toLocaleString('en-US')} in all` }
    },
  },
],
```

With "Closing in 30 days" on, pressing it said **3 deals in this list, ฿750,000 in all**: 210,000 + 60,000 + 480,000. Right.

`where` is the list's filter and search, so the action works on what the user sees. `user` with `overrideAccess: false` applies that user's read rules on top, so a salesperson's total doesn't include deals they can't read. `cms.aggregate` sums in the database, not in JavaScript. Who may press it defaults to whoever may update the collection; `default: 'editors'` only matters when roles are managed from the admin. Each run goes into the audit log as `action.total`, with the filter.

## 4. A button beside Save

"Called today" sets the deal's `lastContact` to now. Add the field and the component:

```ts
fields: [
  // …
  { name: 'lastContact', type: 'date', admin: { position: 'sidebar' } },
],
admin: {
  edit: { header: ['crm-log-call'] },
},
```

```js
class LogCall extends HTMLElement {
  set doc(v) { this._doc = v; this.render() }
  set readOnly(v) { this._readOnly = v; this.render() }
  render() {
    // A won deal is locked (`lock: true`): the server would refuse the change.
    const locked = this._readOnly === true || this._doc?.stage === 'won'
    this._button ??= Object.assign(document.createElement('button'), { type: 'button', textContent: 'Called today' })
    this._button.disabled = locked
    this._button.onclick = () =>
      send(this, 'set-field', { path: 'lastContact', value: new Date().toISOString() })
    if (!this._button.isConnected) this.append(this._button)
  }
}
```

`set-field` changes the form like typing would. Nothing is saved until the user presses Save.

Two things I learned by running it:

- **Send a full timestamp.** My first version sent `'2026-12-04'`. A date-only string is midnight UTC, and in Bangkok the field showed 07:00.
- **`readOnly` is about the document, not one field.** In the template, a won deal is locked by its state (`won: { lock: true }`). The field's own input was disabled, but my button wasn't, because a won deal is still a document the user may edit. I pressed it and saved. The server refused, and the admin showed the error by the field: *Last contact: can't change while "won"*. The data is safe, since the server is the one that decides. But a button that leads to an error is a bad button, hence the check on `doc.stage`.

## 5. A form of your own

The last slot replaces the form itself: the title, the fields and the tabs. Everything else stays: Save, delete, versions, the side column, the "unsaved changes" bar. A company form is a good small example:

```ts
// on companies
admin: {
  edit: { component: 'crm-company-form' },
},
```

![A company's edit page with a form of our own: an empty name shows "is required" under the input, and the admin's error summary above lists it](/images/blog/admin-screens-of-your-own/company-form.png)

The component gets `doc` (the form as edited) and `errors` (a field's path → its message after a save), and changes fields with `set-field`. Three rules make it behave:

**Build the inputs once, then only update them.** If you redraw on every `doc`, the input being typed in is replaced, and the cursor jumps out of it after every key.

```js
update() {
  if (!this._inputs) this.build()
  for (const f of FIELDS) {
    const input = this._inputs[f.name]
    const value = this._doc?.[f.name] ?? ''
    // Never under the user's cursor: the form follows the input, not the other way round.
    if (input !== document.activeElement && input.value !== value) input.value = value
    const message = this._errors?.[f.name] ?? ''
    this._errorOf[f.name].textContent = message
    input.setAttribute('aria-invalid', String(!!message))
    if (message) input.setAttribute('aria-describedby', this._errorOf[f.name].id)
    else input.removeAttribute('aria-describedby')
  }
}
```

**Give each input `id="field-<path>"`.** The admin's error summary above the form links to it and focuses it.

**Accessibility is yours now.** Labels, `aria-invalid`, and the message next to its input. The admin can't add those to a form it didn't draw.

The messages arrive translated. Since 1.61, a validation error carries a rule and its parameters (`required`, `minLength` with `{ min: 3 }`), and the admin turns that into the user's language before handing it to you. An admin in Thai gives the component Thai messages without any code in it.

## Two bugs, fixed in 1.61.2

**A layout's `limit` over 100 showed nothing.** The config accepts a `limit` up to 1000, and the docs say so. My first forecast had `limit: 200`, and on 1.61.0 the list showed *limit must be an integer from 1 to 100*. The layout asked the REST API for its whole page at once, and the REST API caps a page at 100. Since 1.61.2 the admin loads a bigger page in parts of up to 100. On 1.64.2, with 154 deals and `limit: 200`, the forecast showed all 154, from two requests of 100 and 54.

**The summary link didn't focus a custom form's title input.** The company name is the collection's `useAsTitle`. On the generated form, the title is the big heading input with its own id, `doc-title`. On 1.61.0 the summary's link for it looked for that id, even when your component had replaced the form. Mine has `field-name`, so clicking **Name** in the summary did nothing. Since 1.61.2 the link goes to `field-<path>` when the page has no heading input. On 1.64.2, clicking **Name** put the cursor in my empty name input.

Both fixes shipped in 1.61.2, on 4 December, the day I found the bugs. So any `limit` up to 1000 works, and `id="field-<path>"` is all a form of your own needs for the summary's links.

## What you can't do (yet)

- **Replace the whole edit page.** That's on purpose: Save, drafts, versions and locking stay the system's, so a component can't save around the rules. For a page of your own, there's `admin.pages`.
- **Use Vue, React or Svelte for these slots.** You can build admin components with a framework (`@easy-cms/admin-build`), but as of 1.64.2 the built ones still only get the older properties: not `query`, `docs`, `selection` or `errors`, and they can't send `query`, `select` or `open`. Plain Web Components get everything.
- **See your components in Studio.** Studio runs the admin modules of Easy CMS's own packages, and shows a note for yours until you export the project.
- **Add list actions to a global.** Globals get `edit.header` and `edit.component`, but no actions yet.
- **Rely on the button to stop a double press.** The admin disables a list action while it runs. The server doesn't, so an action that must not run twice should claim something first.

## The whole thing

The four components come to about 200 lines of plain JavaScript with no build step, and the config gained about 30. The [plugins guide](/docs/plugins#list-layouts) lists every property and event, and the [actions guide](/docs/actions#list-actions) covers list actions.

If you build a layout, I'd like to see it, especially one that isn't cards: a map, a timeline, a seating plan. [GitHub discussions](https://github.com/maritonx/easy-cms/discussions) is the place.
