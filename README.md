# Nexora Softwares — website

Marketing site for Nexora Softwares: a dependency-free static build (94 pages) covering the full service catalog, 50 industry categories, formats, pricing, work, and contact. Lead capture is provided by a small backend (Qoder Sites Function or a self-hosted Node API).

Live test deployment: https://fixsolar.site

## Screenshots

Captured from the live deployment at https://fixsolar.site (1440×900).

| Home | Pricing |
| --- | --- |
| ![Home page](docs/screenshots/home.png) | ![Pricing page](docs/screenshots/pricing.png) |

| Industry categories | Website formats |
| --- | --- |
| ![Categories page](docs/screenshots/categories.png) | ![Formats page](docs/screenshots/formats.png) |

![Contact page](docs/screenshots/contact.png)

Mobile home page (390px viewport):

<img src="docs/screenshots/home-mobile.png" alt="Home page on mobile" width="390">


## Requirements

- Node.js 22+ (uses the built-in `node:sqlite` on the VPS build; the site builder itself has no dependencies)
- No `npm install` is required — there is no `package.json`

## Project layout

```
scripts/build.mjs        # renders src/ -> dist/ (no dependencies)
scripts/serve.mjs        # tiny static server for dist/ on http://localhost:4173
src/                     # page templates, CSS/JS assets, data files, raw content
  data/site.json         # brand, phone, WhatsApp, email, domain, analytics IDs
  data/services.json     # service catalog (groups, prices, options)
  data/categories.json   # 50 industry categories
  data/formats.json      # website format cards
functions/               # Qoder Sites Function backend (Deno)
  index.ts               # entry point
  routes.mjs             # validation, rate limit, DB inserts, optional email
db/schema.sql            # tables applied through the Qoder Sites migration flow
vps/                     # self-hosted deployment for fixsolar.site
  lead-api.mjs           # dependency-free Node API (SQLite) on 127.0.0.1:3310
  fixsolar-api.service   # systemd unit
  fixsolar.caddy         # Caddy vhost to append to /etc/caddy/Caddyfile
dist/                    # build output (generated, not committed)
```

All pages are written as `.html` files (`/pricing.html`, `/services/<slug>.html`, etc.) and internal links use those paths.

## Build

```bash
node scripts/build.mjs
```

This regenerates `dist/` from `src/`. Canonical URLs, Open Graph URLs, and `sitemap.xml` are derived from `site.domain` in `src/data/site.json`.

Two environment overrides are supported:

| Variable | Effect |
|---|---|
| `SITE_DOMAIN` | Replaces the site domain used for canonicals, OG tags, sitemap and robots (e.g. `https://fixsolar.site`) |
| `ANALYTICS=off` | Omits the Google tag / Ads tag entirely (useful for test deployments) |

Example — build for the fixsolar.site test deployment without polluting analytics:

```bash
SITE_DOMAIN=https://fixsolar.site ANALYTICS=off node scripts/build.mjs
```

## Local preview

```bash
node scripts/build.mjs
node scripts/serve.mjs        # http://localhost:4173
```

`serve.mjs` serves `dist/`, maps `/dir/` to `/dir/index.html`, and returns a 404 with the branded `404.html` for missing paths.

## Lead API

The frontend posts JSON to `/functions/v1/app/api/inquiries` and `/functions/v1/app/api/subscribe` (same-origin; the site's `src/assets/js/site.js` contains the calls). Both backends below expose the same routes:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Liveness check (`{"ok":true}`) |
| POST | `/api/inquiries` | Store a quote/enquiry lead |
| POST | `/api/subscribe` | Store a newsletter subscriber (idempotent) |

Request protections (both backends): JSON content type required, 10 KB body cap, control-character stripping and length limits, Indian 10-digit phone normalization, optional email validation, hidden honeypot (`company_website`), submit-time check (`started`, at least 3 s old), per-IP rate limit (one request per 30 s), and an Origin allow-list.

### Option A — Qoder Sites Function

- `functions/index.ts` + `functions/routes.mjs` run as the site's `function_backend` on Qoder Sites (Deno runtime).
- Apply `db/schema.sql` through the Qoder Sites migration flow. The tables are `inquiries` and `subscribers`; the Function accesses them directly with the platform-provided database client.
- Optional email notification via Resend. Set these as Qoder Site secrets:
  - `RESEND_API_KEY`
  - `INQUIRY_TO` (default `cs@nexorasoftwares.com`)
  - `INQUIRY_FROM` (default `Nexora Leads <onboarding@resend.dev>`)
- If no Resend key is set, leads are still stored; email is best-effort.

### Option B — Self-hosted Node API (VPS)

`vps/lead-api.mjs` is a dependency-free HTTP server using `node:sqlite`. It listens on `127.0.0.1:3310` behind Caddy and stores leads in SQLite (WAL mode) at `DATA_DIR/leads.db`, creating the tables on first run.

Configuration (environment):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3310` | Listen port |
| `HOST` | `127.0.0.1` | Bind address (keep private; Caddy proxies to it) |
| `DATA_DIR` | `/srv/fixsolar/data` | Directory for `leads.db` |
| `SITE_HOSTS` | `fixsolar.site,www.fixsolar.site` | Allowed Host/Origin values (comma-separated) |
| `RESEND_API_KEY` | — | Optional; enables email notification |
| `INQUIRY_TO` | `cs@nexorasoftwares.com` | Notification recipient |
| `INQUIRY_FROM` | `Nexora Leads <onboarding@resend.dev>` | Notification sender |

It accepts both `/api/*` and `/functions/v1/app/api/*` paths, so the same frontend works unchanged. The client IP is taken from the **last** `X-Forwarded-For` hop (the one Caddy appends), so rate limiting cannot be bypassed with a spoofed header.

To view stored leads on the server:

```bash
node -e "const {DatabaseSync}=require('node:sqlite');const d=new DatabaseSync('/srv/fixsolar/data/leads.db');console.log(d.prepare('select * from inquiries order by id desc limit 20').all())"
```

## Deploy to the Hostinger VPS

The production layout on the VPS is `/srv/fixsolar`:

```
/srv/fixsolar/
  current -> releases/<timestamp>      # symlink flipped per deploy
  releases/<timestamp>/dist/           # built site
  releases/<timestamp>/server/         # lead-api.mjs
  data/leads.db                        # SQLite database
  env.secrets                          # optional, systemd EnvironmentFile
```

1. Build: `SITE_DOMAIN=https://fixsolar.site ANALYTICS=off node scripts/build.mjs`
2. Package and upload: `tar czf /tmp/dist.tgz -C dist . && scp /tmp/dist.tgz root@<host>:/tmp/`
3. Create a new release and flip the symlink:
   ```bash
   REL=/srv/fixsolar/releases/$(date +%Y%m%d-%H%M)
   mkdir -p "$REL/dist" "$REL/server"
   tar xzf /tmp/dist.tgz -C "$REL/dist"
   cp /srv/fixsolar/current/server/lead-api.mjs "$REL/server/"
   chown -R deploy:deploy /srv/fixsolar/releases
   ln -sfn "$REL" /srv/fixsolar/current
   ```
4. Install the API unit once (then just copy `vps/lead-api.mjs` on updates):
   ```bash
   cp vps/fixsolar-api.service /etc/systemd/system/
   systemctl daemon-reload && systemctl enable --now fixsolar-api
   systemctl restart fixsolar-api    # after API updates
   ```
5. Caddy: append `vps/fixsolar.caddy` to `/etc/caddy/Caddyfile` (back it up first), then:
   ```bash
   caddy validate --config /etc/caddy/Caddyfile
   systemctl reload caddy
   ```
   Caddy obtains and renews Let's Encrypt certificates automatically once DNS points at the server.
6. DNS: point the apex `A` record at the VPS IP; `www` can be a `CNAME` to the apex. The vhost redirects `www` to the apex.

Gotcha: in the site block's `try_files`, do **not** fall back to `/404.html` — that serves missing pages with status 200. Let the request fail and have `handle_errors` serve the branded 404 so the status stays 404.

## Updating content

- Prices, options, services: `src/data/services.json`
- Categories and their copy: `src/data/categories.json`
- Format cards: `src/data/formats.json`
- Phone, WhatsApp, email, address, domain, analytics: `src/data/site.json`
- Policy pages: `src/raw/policy/*.html`

After any change, rebuild and redeploy. The build prints the page/service/category counts and fails loudly on leftover legacy links or placeholder junk.
