# Running easycms.dev

How the production site is deployed and looked after. To run the site on your own machine, see the
[main README](../README.md).

easycms.dev runs on a Hetzner Cloud server (CAX11, arm64, Ubuntu) with Docker: the `web`
container (this app, [`Dockerfile`](../Dockerfile)) and Caddy for HTTPS, defined in
[`compose.yaml`](compose.yaml). The SQLite database and uploads are files on the server's disk.

On the server, `/srv/easycms` holds:

| | |
|---|---|
| `compose.yaml`, `Caddyfile`, `add-release.sh` | copied from `deploy/` on every deploy |
| `studio/`, `studio.caddy` | Studio's files and site blocks, from the Easy CMS repo's releases |
| `.env` | the production variables, written by hand (mode 600, never committed) |
| `data/cms.db` | the database |
| `uploads/` | uploaded files |

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) deploys every push to `main`:
it builds the image on an arm64 runner, pushes it to `ghcr.io/maritonx/easy-cms-website` (tagged `latest` and the commit), and
the server pulls it and restarts `web`, which runs `easy-cms migrate` before it serves. Once `web`
is healthy it removes images no container uses (old deploys filled the 38 GB disk on 2026-11-28,
and SQLite stopped with `SQLITE_IOERR`), and warns in the run when the disk is 80% used. It needs
the repository secrets `DEPLOY_HOST`, `DEPLOY_SSH_KEY` (the `deploy` user's key) and
`DEPLOY_KNOWN_HOSTS` (`ssh-keyscan <host>`).

The server's `.env`:

| Variable | Value |
|---|---|
| `EASY_CMS_SECRET` | the production secret: settings such as the Resend key are encrypted with it |
| `SITE_ADDRESS` | `easycms.dev, www.easycms.dev` (Caddy gets the certificates); `:80` to test on the IP |
| `CRON_SECRET` | what cron-job.org sends to `/api/cms/jobs/run` every minute |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google sign-in for the admin and Drive backups |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile on the contact form |
| `EASY_CMS_BACKUP_KEY` | optional: encrypts backups. Keep a copy elsewhere: they can't be restored without it |
| `EASY_CMS_PREVIOUS_SECRETS` | optional: old secrets, comma-separated, while `EASY_CMS_SECRET` is replaced |
| `GTM_ID` | optional: the Google Tag Manager container until one is set in the admin |

## Cloudflare

DNS is on Cloudflare. The site works with the records `easycms.dev` and `www` either "DNS only"
or "Proxied"; Proxied gives the Audience page readers' countries (`CF-IPCountry`). The
Caddyfile trusts Cloudflare's addresses for the visitor's IP (`CF-Connecting-IP`), sends the app
only that address in `X-Forwarded-For` (Easy CMS takes the last one), and drops `CF-IPCountry`
from anyone else. Keep its lists in step with https://www.cloudflare.com/ips.

Proxied needs, in Cloudflare:

- SSL/TLS: **Full (strict)**; Caddy's certificates are valid ones.
- **Always Use HTTPS off**: Caddy redirects to HTTPS itself, but not Let's Encrypt's HTTP-01
  checks on port 80, which renew the certificates.
- Network → **IP Geolocation** on.
- `studio` and `sandbox` stay DNS only; `DEPLOY_HOST` is the server's IP, as SSH doesn't go
  through the proxy.

Behind it, requests are at most 100 MB and answered within 125 seconds, and `robots.txt`
(`s-maxage` of a year) stays in Cloudflare's cache until purged. To go back, set the records to
DNS only.

## Studio

Studio (`studio.easycms.dev`, its sandbox at `sandbox.easycms.dev`) is built in the Easy CMS
repo: its release workflow copies the files to `/srv/easycms/studio/` and its site blocks, with
their headers, to `/srv/easycms/studio.caddy`, which the Caddyfile imports, then reloads Caddy.
Here it needs only DNS records for `studio` and `sandbox` pointing at this server.

The sandbox runs code from shared links on a subdomain of this site. Its session cookies are
`__Host-` cookies, which subdomains never get; keep it that way: no cookie with
`Domain=easycms.dev` on this site.

## Day to day

From the server (`ssh deploy@<host>`, `cd /srv/easycms`):

- Logs: `docker compose logs -f web`
- New content from the repo: `docker compose exec web node --import tsx scripts/seed.mts` adds the
  releases, showcase entries, roadmap levels and posts (as drafts) that are missing. A post already
  in the database keeps its text: changing `content/posts` doesn't update it, so edit it in the
  admin too
- A new Easy CMS release on the changelog and the home page badge: add it to the top of
  `scripts/releases.json`, deploy, then `./add-release.sh` (from your own machine:
  `ssh -t deploy@<host> /srv/easycms/add-release.sh`). It shows what would change, asks, writes it
  and looks for it on the site
- Roll back: `WEB_IMAGE=ghcr.io/maritonx/easy-cms-website:<commit> docker compose up -d web`
- Back up: Settings → Backups in the admin, or copy `data/cms.db` and `uploads/`

## Without Docker

The same app runs as one Node process: Node 22.12 or later, `.env` with
`EASY_CMS_SECRET` and `SITE_URL`, then `pnpm install --frozen-lockfile && pnpm exec easy-cms
migrate && pnpm build` and `NODE_ENV=production pnpm start`, behind Caddy or nginx. Build on
the server's OS and architecture, since SQLite uses a native driver.

## Schema changes

Production runs `easy-cms migrate` each time `web` starts, before it serves, and refuses to start
when the config and the migrations differ. Commit the migration with the config change (main
README, [Changing the content model](../README.md#changing-the-content-model)).
