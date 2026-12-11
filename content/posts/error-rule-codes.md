---
title: "Validation errors in the admin's language: one field on the error, and the messages it still can't translate"
slug: error-rule-codes
language: en
category: Engineering
publishedAt: 2027-01-14
coverText: "\"rule\": \"email\""
excerpt: "The Easy CMS admin is in Thai, but its validation errors came from the server in English. Instead of translating on the server, we added a rule name and its numbers to each error and let the client say it. Over REST, the eleven rules, and what still arrives in English."
---
Our admin has a Thai translation, and it's a good one. Until 1.61.0, a Thai editor who mistyped an email address read this under the field:

```
must be a valid email address
```

The menus, buttons and help text around it were in Thai. Only the error was in English, because it came from the server, and the server doesn't know what language the admin is in. The admin keeps that choice in the browser.

There were two ways to fix it. This post is about the one we picked, what it looks like on the wire, and the messages that still come through in English after the fix.

## Translate on the server, or say which rule failed?

The first idea was to translate on the server. The admin sends `Accept-Language: th`, and the server answers "ต้องเป็นอีเมลที่ถูกต้อง".

We didn't do that, for three reasons:

- **The server would have to know every client's language.** The admin is one client. A Next.js site, a mobile app and a script are others, each with its own strings and its own way of choosing a language. Thai text on the server helps the admin and nobody else.
- **`message` is read by people and by programs.** Logs, tests and existing clients match on "is required". Changing it to depend on a header would break them in ways nobody would notice right away.
- **The admin already had its own translations.** About 1,400 strings in each of its two languages. What it was missing was a way to tell which check had failed.

So the server keeps saying `message` in English and adds two fields: which built-in check failed (`rule`), and its numbers (`params`). The client turns those into text. `code` stays `VALIDATION_ERROR`, so anything that checks it works as before.

## What it looks like over REST

I set up a small `contacts` collection on 1.61.2:

```ts
{
  slug: 'contacts',
  fields: [
    { name: 'name', type: 'text', required: true, minLength: 2 },
    { name: 'email', type: 'email', required: true, unique: true },
    { name: 'age', type: 'number', min: 18 },
    { name: 'plan', type: 'select', options: ['basic', 'pro'] },
    {
      name: 'phone',
      type: 'text',
      validate: (value) =>
        value == null || /^[0-9]{9,10}$/.test(String(value)) ? true : 'use 9 or 10 digits',
    },
  ],
}
```

Then I sent one bad value for each field:

```
POST /api/cms/contacts
{ "name": "A", "email": "not-an-email", "age": 15, "plan": "gold", "phone": "12-34" }
```

```json
400
{ "errors": [
  { "message": "must be at least 2 characters", "field": "name",
    "code": "VALIDATION_ERROR", "rule": "minLength", "params": { "min": 2 } },
  { "message": "must be a valid email address", "field": "email",
    "code": "VALIDATION_ERROR", "rule": "email" },
  { "message": "must be at least 18", "field": "age",
    "code": "VALIDATION_ERROR", "rule": "min", "params": { "min": 18 } },
  { "message": "must be one of: basic, pro", "field": "plan",
    "code": "VALIDATION_ERROR", "rule": "option" },
  { "message": "use 9 or 10 digits", "field": "phone",
    "code": "VALIDATION_ERROR" }
] }
```

Every error still has its English `message`. Four of them also have a `rule`. The last one has no rule, because it came from the field's own `validate` function. More on that below.

GraphQL returns the same objects in `extensions.fields`. The Local API has them on `ValidationError.errors`.

## Eleven rules

| `rule` | `params` | English | Thai |
|---|---|---|---|
| `required` | | is required | ต้องกรอก |
| `email` | | must be a valid email address | ต้องเป็นอีเมลที่ถูกต้อง |
| `number` | | must be a number | ต้องเป็นตัวเลข |
| `date` | | must be a valid date | ต้องเป็นวันที่ที่ถูกต้อง |
| `option` | | must be one of the options | ต้องเป็นหนึ่งในตัวเลือก |
| `minLength` | `min` | must be at least {min} characters | ต้องมีอย่างน้อย {min} ตัวอักษร |
| `maxLength` | `max` | must be at most {max} characters | ต้องมีไม่เกิน {max} ตัวอักษร |
| `min` | `min` | must be at least {min} | ต้องไม่น้อยกว่า {min} |
| `max` | `max` | must be at most {max} | ต้องไม่เกิน {max} |
| `minItems` | `min` | must have at least {min} | ต้องมีอย่างน้อย {min} รายการ |
| `maxItems` | `max` | must have at most {max} | ต้องมีไม่เกิน {max} รายการ |

The list is short on purpose. Each entry is a check the CMS makes itself, with at most one number. It's also a union type (`ValidationRule`), so a client written in TypeScript gets a compile error if it forgets one.

`minItems` and `maxItems` cover arrays, blocks and relationship fields alike. The server's English says "rows", "blocks" or "items"; the admin's text just says "items".

## In the admin: twenty lines

The admin's side is a lookup:

```ts
const RULES: Record<ValidationRule, MessageKey> = {
  required: 'validation.required',
  email: 'validation.email',
  // … one line per rule
}

/** An error's text: a built-in rule in the admin's language, anything else as the server said. */
function errorText(e: ApiErrorItem): string {
  const key = e.rule ? RULES[e.rule] : undefined
  return key ? t(key, e.params ?? {}) : e.message
}
```

`Record<ValidationRule, MessageKey>` is what keeps it complete. Add a twelfth rule to the core and the admin stops compiling until it has a text for it.

The same form, with the admin set to Thai:

![The Thai admin's "create contact" form after Save. A red box at the top lists four fields to fix. Name, Email and Age have Thai messages: at least 2 characters, a valid email address, not less than 18. Phone says "use 9 or 10 digits" in English. The same messages appear in red under each field.](/images/blog/error-rule-codes/errors.th.png)

Name, email and age are in Thai. Phone is still English, and that's correct: the admin printed what my own function returned.

![Left, the server: built-in checks (required, email, number, date, option, min and max length, min and max, min and max items) answer 400 VALIDATION_ERROR with message, field, rule and params. Right, the admin: rule ? t(RULES[rule], params) : message. age with min 18 becomes the Thai text for "not less than 18". Errors with no rule are shown as sent: your own validate, must be unique, type errors.](/images/blog/error-rule-codes/diagram-1.png)

## What still comes through in English

This is the part I'd want to know before relying on it.

**Your own `validate`.** Whatever string you return is shown as it is, in every language. That's on purpose: the CMS can't translate your text. If your admin is in Thai and nothing else reads the API, return Thai. If other clients read the API too, you have to choose one language for everyone. There's no way to return a rule of your own yet.

**Unique fields.** A second contact with the same email got this:

```json
{ "message": "must be unique", "field": "email", "code": "VALIDATION_ERROR" }
```

There's no rule, so the Thai admin showed "must be unique" in English. The unique check isn't part of the field checks that got rules. It runs in its own step that asks the database whether the value is taken, and it reports its error without a rule. The same goes for "is already used" on role keys and folder names, and for the "already a connection named…" message under Integrations.

**The options list.** The English message for `plan` names the options ("must be one of: basic, pro"). The rule has no `params`, because options are strings and `params` only holds numbers. So the Thai text says "must be one of the options" without naming them. The dropdown in the admin shows them anyway, but an API client that translates `option` loses the list.

**Messages with no rule at all.** "must be a string", "must be true or false", "must be an array", "must be JSON-serializable", the rich-text shape checks. You mostly see these from scripts that send the wrong type, not from the admin, whose inputs can't produce them.

**Screens that print the first message.** The edit form uses `errorText`. About a dozen other places in the admin show `e.errors[0]?.message` directly: the board and calendar views, upload, backups, roles, API keys and a few settings panels. A save from one of those screens that fails a built-in check shows the English message, even though the error has a rule. I found this in the code, not on screen.

**Other clients.** The TypeScript client types its errors as `{ message, code? }`. The `rule` and `params` are in the object at runtime, but TypeScript doesn't know about them, so you need a cast. The MCP server sends assistants `field: message` only, which suits a language model.

## What the tests cover

- `packages/core/test/document.test.ts`: the rule and params on errors from the checks themselves.
- `packages/integration/test/rest.test.ts`: `rule` in the REST response.
- `packages/plugin-graphql/test/graphql.test.ts`: `rule` in GraphQL's `extensions.fields`.
- `packages/admin/test/lib.test.ts`: `errorText` in Thai for a rule, and a field's own message left as it is.

There's no test that a unique error or a board error reaches the admin in Thai, because they don't.

## The whole thing

- Keep `message` in one language for logs, tests and old clients. Add a small, closed list of rule names next to it, with their numbers.
- Let each client say the rule in its own language. In TypeScript, a `Record<Rule, Text>` makes forgetting one a compile error.
- Know what the list doesn't cover: your own `validate` messages, unique values, the options list, type errors, and admin screens that print the first message as it is.

The next steps are plain from the list above: a rule for unique values, a way for `validate` to return a rule, and the remaining admin screens using `errorText`. None of them are in 1.61.2.
