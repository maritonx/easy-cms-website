---
title: "Publishing 32 npm packages with no npm token: trusted publishing, and every way it failed for us"
slug: npm-trusted-publishing
language: en
category: Engineering
publishedAt: 2027-01-28
coverText: "32 packages · 0 tokens"
excerpt: "Easy CMS releases 32 packages at one version by merging a pull request. No npm token is stored anywhere; GitHub Actions proves who it is to npm with OIDC, and every version gets provenance. The workflow, and the five kinds of failure we hit in 569 release runs, and their fixes."
---
Easy CMS is 32 npm packages: the core, the admin, database and storage adapters, fourteen plugins, the CLI and the project generator. They all share one version. A release is one click: merge the pull request called "Version Packages". About two and a half minutes later all 32 are on npm, each with a provenance statement that links it to the exact commit and workflow run that built it.

There's no npm token in the repository, in the repository's secrets, or on anyone's laptop for this. The release workflow proves who it is to npm with a short-lived OIDC token from GitHub. That's npm's *trusted publishing*, and we've used it since the first day of the project.

It mostly works. In 569 release runs it has also failed in five distinct ways, and two of them aren't obvious from the docs. This is the workflow, then each failure and what we changed.

## The workflow

Trimmed to the parts that matter:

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

Four lines do the trusted-publishing work:

- **`id-token: write`** lets the job ask GitHub for an OIDC token that says "this is release.yml in maritonx/easy-cms, on this commit".
- **`registry-url`** makes `setup-node` write an `.npmrc` for the npm registry.
- **`npm install -g npm@11`**: Node 24 ships with an npm that's too old for trusted publishing. It needs 11.5.1 or newer.
- **No `NODE_AUTH_TOKEN`** anywhere. When npm finds no token but an OIDC token is available, it trades the OIDC token for a short-lived publish credential, if the package on npmjs.com trusts this repository and this workflow file.

The other side of the deal is on npmjs.com: each package has a *trusted publisher* set to GitHub Actions, `maritonx` / `easy-cms` / `release.yml`, no environment. That setting isn't in git, which matters later.

![The path of one package through a release: a GitHub OIDC token for maritonx/easy-cms and release.yml, then four checks: npm 11.5.1 or newer, the package exists on npm, it trusts this repo and workflow, Allow npm publish is ticked. Then published with provenance. A no at checks 2, 3 or 4 gives the same E404 with no reason; the other packages still publish and the deploys after it don't run. check-npm-packages.mjs catches check 2 before the release, but can't see 3 or 4.](/images/blog/npm-trusted-publishing/diagram-1.png)

The rest is [Changesets](https://github.com/changesets/changesets). Every pull request that changes a package adds a small markdown file saying what changed and whether it's a patch or minor. On each push to `main`, the action collects those files into a "Version Packages" pull request that bumps versions and writes changelogs. Merging that PR pushes new versions to `main`, the `versions` step sees them, and `pnpm release` (`turbo run build && changeset publish`) publishes.

One version for everything comes from one line in `.changeset/config.json`:

```json
"fixed": [["@easy-cms/*", "easy-cms", "create-easy-cms"]]
```

`fixed` means if any package in the group gets a new version, they all do. A patch to the SEO plugin makes `@easy-cms/db-postgres` go from 1.61.0 to 1.61.1 too, with an empty changelog entry. That's noisy on npm, but nobody ever has to work out which `@easy-cms/admin` goes with which `@easy-cms/core`. "Use 1.61.1 of everything" is the whole answer.

You can check the result yourself:

```bash
npm view @easy-cms/core@1.61.1 _npmUser
```

The answer is `GitHub Actions <npm-oidc-no-reply@github.com>`, not a person, and the version page on npmjs.com shows the provenance with links to the commit and the run.

## Failure 1: trusted publishing can't create a package

This one has bitten us on almost every new package so far.

Trusted publishing can publish a new *version* of a package that trusts you. It can't create a *package*, because there's nothing on npm yet to hold the trust setting. So the first release of a new plugin fails for that plugin:

```
E404: Not Found - PUT https://registry.npmjs.org/@easy-cms%2fplugin-ecommerce - Not found
```

A 404 on a PUT is npm's way of saying "you're not allowed to publish this". It doesn't say why.

It's worse than one failed package. `changeset publish` keeps going, so the other 31 packages are published, and the log says `Publish command exited with code 1, but some packages were published`. The job is red, so the steps after it don't run: in our case the Docker image and the Studio deploy. You're left with a release that's on npm for 31 packages, missing one, and not deployed.

On day one, the very first release (still with an `NPM_TOKEN` then) failed the same way creating `@easy-cms/core`, and the first ten packages were published by hand. After the move to trusted publishing it happened to `plugin-seo` in September, `plugin-ecommerce` in October, and `db-memory` in November, which failed in two releases, one of them four attempts in a row, before someone published it by hand.

The fix is a manual step. Publish the first version from your machine, then set the trusted publisher on npmjs.com. Those first versions don't have provenance, because they didn't come from CI. We accepted that in the decision record about releases: a new package's first version comes from the maintainer's machine.

Since November there's a check, `scripts/check-npm-packages.mjs`, that asks the registry whether each public package exists. It runs on every pull request as a warning, so you can still merge a new package, and on the "Version Packages" pull request as an error, before the release that would fail:

```
::warning title=Not on npm yet::@easy-cms/plugin-x has never been published; the release would fail for it.
The release publishes with trusted publishing, which can only publish packages that exist and trust it. For each:
  1. Publish a first version by hand: pnpm --filter <name> publish --access public --no-git-checks
  2. On npmjs.com, Settings > Trusted Publisher > GitHub Actions: maritonx / easy-cms / release.yml, no environment
  3. Under "Allowed actions", tick "Allow npm publish": without it the release may only stage, and npm answers E404
Steps 2 and 3 in one command: npx npm@12 trust github <name> --file release.yml --repo maritonx/easy-cms --allow-publish -y
```

Step 3 is failure 2.

## Failure 2: trusted, but only allowed to stage

In late November `db-memory` 1.57.2 failed with the same E404, even though its trusted publisher was set correctly.

npm had added "Allowed actions" to the trusted publisher settings, and the default for a newly set up publisher let it *stage* a version, not publish it. Without **Allow npm publish** ticked, the release workflow is trusted and still gets a 404. Nothing in the error mentions it. Ticking the box and re-running the failed job published 1.57.2 with provenance.

This is why the check script can only warn about the tick, not check it. It can see whether a package exists on the registry. It can't see a package's trusted publisher settings, so the message lists all three steps every time.

## Failure 3: E409 on a push right after a release

In October three release runs failed in one day with:

```
E409: 409 Conflict - PUT https://registry.npmjs.org/@easy-cms%2fplugin-mcp - Cannot publish over previously staged version "0.68.1".
```

The release had worked. What failed were the *next* pushes to `main`, a few minutes later. At the time the workflow ran `changeset publish` on every push, which publishes any version that isn't on npm yet. npm takes a little while before it shows a version it just accepted, so `changeset publish` saw "0.68.1 isn't there", tried again, and npm said it already had it.

The fix is the `versions` step in the workflow above. It publishes only when the push itself changes a `"version"` line in some `packages/*/package.json`, which in practice means merging "Version Packages". For a failed release there's "Re-run failed jobs", and `workflow_dispatch` to publish the current versions by hand.

The same lag shows up elsewhere. After 1.61.1 was published, `npm view @easy-cms/plugin-ai@1.61.1` returned 404 for about a minute. Our Docker workflow, which installs from npm, now runs `npm pack` for the new version every 20 seconds, up to 60 times, before it starts building.

## Failure 4: the action and a prerelease

For the 1.0 release candidate we used Changesets' prerelease mode for the first time. The release failed with `ENOENT` on `.changeset/pre/changes.md`. Changesets 3 had changed how prerelease state is stored, and `changesets/action@v1` read the old layout. Moving to `changesets/action@v2` fixed it, and the comment in the workflow says why, so nobody pins it back.

## Failure 5: the small ones

- **A changeset naming a package that doesn't exist.** `@easy-cms/cli` instead of `easy-cms`. Changesets stops on it.
- **GitHub having a bad minute.** Two runs failed on GitHub API errors. "Re-run failed jobs" fixed both.
- **The formatter.** Changesets 3.1 started formatting changelogs itself. It found our `biome.json` and ran `pnpm exec @biomejs/biome`, the package's name rather than its binary, which exits with 254. Releases failed and the Version Packages PR stopped updating until we set `"format": false` in the Changesets config.

There's also a warning in every release log that isn't a failure: `Failed to replace env in config: ${NODE_AUTH_TOKEN}`. `setup-node` writes `.npmrc` with that placeholder for token-based publishing. We don't set the variable, so npm warns and then uses OIDC.

## What I'd tell someone setting this up

1. **Give the job `id-token: write`** and install npm 11.5.1 or newer. Node 24's own npm is too old.
2. **Remove `NODE_AUTH_TOKEN` and `NPM_TOKEN`** completely. Otherwise you don't know which one published.
3. **Publish every new package once by hand** before its first release, then set the trusted publisher with **Allow npm publish**. Or use the one-line `npm trust` command above.
4. **Add a check for packages that aren't on npm yet**, as an error before the release that would fail. Ours is 75 lines.
5. **Publish only when versions change**, not on every push, or the registry's lag will give you E409s.
6. **Expect a partial publish.** Make the steps after publishing safe to re-run, because "Re-run failed jobs" is how you'll finish a release.

## What's still not great

- **New packages start without provenance.** The first version is published from someone's laptop. Everything after has provenance; that one doesn't.
- **The tick box can't be checked from CI.** A package can exist, trust the right workflow, and still be unable to publish.
- **No package-content checks.** We don't run publint or "are the types wrong" on the tarballs. We do publish to a local Verdaccio registry and scaffold a project from it in a smoke test.
- **`NPM_CONFIG_PROVENANCE: true` may be redundant.** As far as I can tell, npm adds provenance on its own under trusted publishing. I've left it in until I've confirmed that.

Trusted publishing removed the single most valuable secret this project had: a token that could publish 32 packages that people install into their servers. What it costs is a few settings that live on npmjs.com and not in git, and a manual first step for each new package. With the check script, that's a trade I'd make again.

The [release section of CONTRIBUTING.md](https://github.com/maritonx/easy-cms/blob/main/CONTRIBUTING.md) has the steps we follow. If you publish a monorepo with trusted publishing and have found a way to create a new package without a laptop, I'd like to hear it.
