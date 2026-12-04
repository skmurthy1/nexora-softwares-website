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
oracle/                  # current deployment: Docker stack on Oracle Cloud
  docker-compose.yml     # nginx + Node API + Postgres, routed by the host's Traefik
  nginx.conf             # static serving, /api and /functions proxy, branded 404
  server/                # Node lead API backed by Postgres (+ Dockerfile)
  env.example            # DB password and optional Resend settings (copy to .env)
vps/                     # retired Hostinger deployment (kept for reference)
dist/                    # build output (generated, not committed)
```

All pages are written as `.html` files (`/pricing.html`, `/services/<slug>.html`, etc.) and internal links use those paths.

## Build

```bash
npm run build        # node scripts/build.mjs
npm run check        # validate titles, descriptions, canonicals, sitemap, robots
npm test             # node:test smoke tests over dist/
npm run scan:secrets # scan tracked files for credentials
```

CI runs the same four commands on every push (`.github/workflows/build.yml`).

`build.mjs` regenerates `dist/` from `src/`. Canonical URLs, Open Graph URLs, and `sitemap.xml` are derived from `site.domain` in `src/data/site.json`.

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

### Option B — Self-hosted Docker stack (Oracle Cloud)

`oracle/server/lead-api.mjs` is a Node 24 HTTP server backed by Postgres (`pg`). It listens on port `3310` inside the compose network and creates its tables on first boot.

Configuration (environment):

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3310` | Listen port |
| `HOST` | `0.0.0.0` | Bind address (private to the compose network) |
| `DATABASE_URL` | — | `postgres://fixsolar:<password>@db:5432/fixsolar` |
| `SITE_HOSTS` | `fixsolar.site,www.fixsolar.site` | Allowed Origin values (comma-separated) |
| `RESEND_API_KEY` | — | Optional; enables email notification |
| `INQUIRY_TO` | `cs@nexorasoftwares.com` | Notification recipient |
| `INQUIRY_FROM` | `Nexora Leads <onboarding@resend.dev>` | Notification sender |

It accepts both `/api/*` and `/functions/v1/app/api/*` paths, so the same frontend works unchanged. The client IP is taken from the **last** `X-Forwarded-For` hop (appended by the edge proxy), so rate limiting cannot be bypassed with a spoofed header.

To view stored leads:

```bash
docker exec fixsolar-db-1 psql -U fixsolar -d fixsolar \
  -c "select created_at, name, phone, service from inquiries order by created_at desc limit 20"
```

## Deploy to Oracle Cloud

The live stack lives at `/srv/fixsolar` on the Ubuntu VM and runs under Docker Compose:

```
/srv/fixsolar/
  dist/                 # built site, mounted read-only into nginx
  server/               # lead-api.mjs + Dockerfile (Node 24, pg)
  nginx.conf            # serves dist/, proxies /api and /functions/ to the API
  docker-compose.yml    # web (nginx) + api (Node) + db (Postgres 16, named volume)
  .env                  # DB_PASSWORD (+ optional Resend settings), chmod 600
```

The VM already runs Coolify's Traefik on ports 80/443. The `web` service joins the external `coolify` network and carries Traefik labels for `fixsolar.site` / `www.fixsolar.site`, so HTTPS certificates are issued automatically by the existing `letsencrypt` resolver — no second reverse proxy.

1. Build: `SITE_DOMAIN=https://fixsolar.site ANALYTICS=off node scripts/build.mjs`
2. Upload `dist/`, `oracle/docker-compose.yml`, `oracle/nginx.conf` and `oracle/server/` to `/srv/fixsolar/`.
3. Create `/srv/fixsolar/.env` with `DB_PASSWORD=<strong random>` (and optionally `RESEND_API_KEY`, `INQUIRY_TO`, `INQUIRY_FROM`).
4. Start or update:
   ```bash
   cd /srv/fixsolar
   sudo docker compose up -d --build
   ```
5. DNS: apex `A` → VM public IP, `www` as `CNAME` → apex. Traefik requests the certificate on the first HTTPS hit after DNS resolves.

For content-only updates, rebuild step 1, upload `dist/` into `/srv/fixsolar/dist` (replacing its contents), and nginx serves the new files immediately.

`npm run deploy` does exactly that over SSH (dist swap + `docker compose restart web`). Add `-- --nginx` to also upload `oracle/nginx.conf` and restart. Override `DEPLOY_HOST`, `DEPLOY_KEY`, `DEPLOY_KNOWN_HOSTS` or `DEPLOY_DIR` via environment if the server moves.

CSP violations are reported to `/csp-report`, which returns 204 and logs the payload to the container's stdout (`docker compose logs web`).

The CSP keeps `style-src 'unsafe-inline'` on purpose: pages use `style="..."` attributes (hero backgrounds, per-item colour accents), so a nonce would require rewriting every generated page. `script-src` stays `'self'` plus the Google Ads/Analytics hosts — there are no inline event handlers in the output.

Notes:
- The DB port is not published; only the site and API are reachable through Traefik.
- Compose project name is `fixsolar`, so containers are `fixsolar-web-1`, `fixsolar-api-1`, `fixsolar-db-1`.
- `vps/` (Caddy + SQLite) is the retired Hostinger layout, kept only for reference.

## Updating content

- Prices, options, services: `src/data/services.json`
- Categories and their copy: `src/data/categories.json`
- Format cards: `src/data/formats.json`
- Phone, WhatsApp, email, address, domain, analytics: `src/data/site.json`
- Policy pages: `src/raw/policy/*.html`

After any change, rebuild and redeploy. The build prints the page/service/category counts and fails loudly on leftover legacy links or placeholder junk.
