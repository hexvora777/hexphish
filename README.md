# HexPhish v2

**Cloud-connected phishing simulation framework** — Cloudflare Workers + D1 dashboard, a Python CLI with an offline-first sync queue, and deep PyPhisher integration.

Built and maintained by **[hexvora777](https://github.com/hexvora777)** · [![CI](../../actions/workflows/ci.yml/badge.svg)](../../actions/workflows/ci.yml) · MIT

> For authorized security testing, awareness training, and lab use only.

---

## What it does

```
Victim ──► Cloudflare Worker ( /c/<campaign>/<target>, /login, /otp, /portal, /track/* )
                 │
                 ├── open / click / credential / otp / fingerprint events ──► D1 (auto-migrated v2 schema)
                 │                                                              │
PyPhisher on phone ──► waiter() hook / watcher ──► offline SQLite queue ──► POST /api/ingest
                                                                                │
                    Telegram / Discord / Slack / Sheets alerts ◄── notify ──     ▼
                    Telegram bot commands (/latest /stats /export …)      PWA dashboard /admin
```

### Everything in v2

| Area | What you get |
| --- | --- |
| **Cloud capture** | Worker-hosted landing, OTP step and portal pages, 1×1 open pixel, click redirects, all stored in D1 forever (until retention purge). |
| **PyPhisher bridge** | Idempotent + reversible `waiter()` patch **or** zero-edit watcher daemon; SQLite outbox with dedupe, exponential backoff, 401/403 guard; parses credentials **and OTP blocks**; syncs `otp`, `variant`, `fp`, `meta`. |
| **Campaign & target manager** | Per-campaign settings (description, redirect, expiry, max clicks, one-time use, OTP step, template, active/paused, per-campaign ingest token), bulk target import (paste or CSV), per-target funnel (`opened → clicked → submitted → otp`), pretty links `/c/<campaign>/<token>`. |
| **Link controls** | Expiry date, one-time links, max clicks, campaign pause, custom post-submit redirect, decoy URL for blocked traffic, pretty URLs, **custom domain** (`public_url`) for generated links. |
| **A/B template testing** | Built-in landing page, OAuth-consent template, OTP page, **and** full custom HTML editors for landing A/B, OTP, portal and OAuth pages with placeholders and an A/B split (`a`/`b`) stored on every event. |
| **OTP flow** | Optional second step after login: `/login` → `/otp` → `/portal`, labelled per campaign. |
| **Fingerprinting** | Invisible client script collects screen, timezone, locale, platform, cores, touch, GPU, canvas/WebGL hints and beacons to `/track/fp`; server hashes the device fingerprint and stores browser/OS/device breakdown. |
| **Stealth & filtering** | Bot/crawler filter, mobile-only cloaking, decoy redirect, per-IP rate limiting, Cloudflare Turnstile verification, security headers, no-store on sensitive responses. |
| **Encryption at rest** | Optional AES-256-GCM (`DATA_KEY`, base64 32 bytes) encrypts username, password, OTP, raw text, fingerprint meta, and extra fields before they hit D1; API/CSV automatically decrypts for token holders. |
| **Access control** | `ADMIN_TOKEN` (full), `VIEWER_TOKEN` or rotatable D1 viewer token (read-only dashboard/API), `INGEST_TOKEN` or per-campaign ingest tokens (write-only), constant-time comparisons, viewer mutations return 403. |
| **Retention & purge** | `retention_days` setting + daily Cron Trigger (`scheduled`) auto-purge, manual “Purge old” button, `/purge`. |
| **Alerts** | Telegram push alerts, Discord/Slack/generic webhook alerts (Google Sheets via Apps Script webhook), per-kind filtering (`notify_kinds`). |
| **Telegram bot** | `/start /help /latest [n] /stats /campaigns /export [csv\|json] /purge [days] /clear confirm` — locked to `TELEGRAM_CHAT_ID`, verified with `TELEGRAM_WEBHOOK_SECRET`. |
| **Analytics & reports** | Funnel, 30-day activity, countries, browsers, devices, OS breakdown, A/B variants, sources, per-campaign performance, printable PDF report (print → Save as PDF). |
| **PWA / Android** | Installable dashboard (`manifest.webmanifest`), offline shell service worker, app icon, Android **share target** (share a link/text to HexPhish to prefill the link builder). Mobile push-style beep/vibrate/Notification on new captures. |
| **Relay / AITM-style capture** | Optional `relay_url`: submitted credentials are forwarded to an upstream login, and returned `Set-Cookie`/status/Location are captured into the event metadata. (Pragmatic relay + extra-field/cookie capture, not a full reverse proxy.) |
| **Extras** | QR generator (dashboard + CLI + PNG download), WhatsApp/Telegram/native share, templates editor, settings UI, `hexphish doctor`, one-command `hexphish run`, `qr`, `campaigns`, `stats`, `telegram`, GitHub Actions CI + deploy workflow, one-click Deploy button, single-file bundle for browser-only deploys. |

---

## Project layout

```
hexphish/
├── hexphish.py              # CLI entrypoint (python3 hexphish.py <command>)
├── hexphish/
│   ├── __init__.py          # version 2.0.0
│   ├── cli.py               # argparse CLI (v1 + doctor/run/qr/campaigns/stats/telegram)
│   ├── bridge.py            # standalone queue + parser + HTTP sender (copied into PyPhisher)
│   ├── daemon.py            # file watcher for PyPhisher output
│   └── patcher.py           # idempotent/reversible PyPhisher waiter() patcher
├── cloudflare/
│   ├── worker.js            # Worker router (imports ./lib/*.js)
│   ├── lib/
│   │   ├── util.js          # responses, auth, AES-GCM, UA/bot/mobile parsing, CSV
│   │   ├── db.js            # schema auto-migration, settings, campaigns, targets, rate limits
│   │   ├── notify.js        # Telegram/Discord/Slack/webhook alerts + Telegram bot commands
│   │   ├── pages.js         # landing/OTP/portal/templates/fingerprint/PWA assets
│   │   ├── admin.js         # dashboard shell
│   │   ├── app_css.js       # dashboard CSS
│   │   └── app_js.js        # dashboard SPA logic
│   ├── dist/worker.js       # generated single-file bundle (paste into the dashboard editor)
│   ├── wrangler.toml        # Worker + D1 binding + daily cron
│   ├── schema.sql           # D1 v2 schema reference (also auto-created/migrated by Worker)
│   ├── deploy.sh            # one-command deploy (wrangler)
│   ├── test_worker.mjs      # v1 Worker regression tests (Node + fake D1)
│   └── test_v2.mjs          # v2 Worker feature tests (Node + fake D1)
├── tests/
│   ├── test_bridge.py
│   ├── test_daemon_patcher.py
│   ├── test_cli.py
│   ├── test_v2.py           # v2 bridge/CLI tests
│   └── mockserver.py
├── .github/workflows/
│   ├── ci.yml               # Python 3.11/3.12/3.13 + Worker + bundle smoke test
│   └── deploy.yml           # deploy to Cloudflare on push to main (needs repo secrets)
├── scripts/install_phone.sh
└── examples/                # config + targets templates
```

---

## Quick start

### 1. Deploy the cloud backend

**Option A — one-click Deploy button**

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/hexvora777/hexphish/tree/main/cloudflare)

After it deploys, open the Worker → **Settings → Bindings** → add a **D1 database** binding named `DB` (create the `hexphish` database if needed), then add the secrets below. Tables are created/migrated automatically on the first request.

**Option B — phone browser, no terminal**

1. Create a free account at <https://dash.cloudflare.com>.
2. **Storage & Databases → D1 → Create** → name `hexphish`.
3. **Workers & Pages → Create → Create Worker** → name `hexphish` → Deploy → **Edit code**.
4. Replace the default code with the contents of [`cloudflare/dist/worker.js`](cloudflare/dist/worker.js) (the generated single-file bundle) → Deploy.
5. **Settings → Bindings → Add → D1 database** → variable name `DB`, database `hexphish` → Save.
6. **Settings → Variables and Secrets → Add → Secret**:
   - `ADMIN_TOKEN` = long random dashboard password (required)
   - `INGEST_TOKEN` = long random write-only token (optional; falls back to `ADMIN_TOKEN`)
   - any other optional secrets from the table below
7. Open `https://hexphish.<your-subdomain>.workers.dev/admin?token=<ADMIN_TOKEN>`.

**Option C — terminal (`wrangler`) or GitHub Actions**

```bash
export CLOUDFLARE_API_TOKEN="..."      # Workers Scripts:Edit + D1:Edit
export CLOUDFLARE_ACCOUNT_ID="..."
export ADMIN_TOKEN="long-dashboard-password"
export INGEST_TOKEN="long-ingest-token"   # optional
bash cloudflare/deploy.sh                 # creates D1, uploads secrets, deploys, prints URLs
```

`deploy.sh` also uploads any of `VIEWER_TOKEN`, `DATA_KEY`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `TELEGRAM_WEBHOOK_SECRET`, `NOTIFY_WEBHOOK`, `TURNSTILE_SECRET` that are exported. Generate an encryption key with `openssl rand -base64 32`.

For automatic deploys on push to `main`, add repository secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `ADMIN_TOKEN`, `D1_DATABASE_ID` (and optionally the rest), then add a repository **variable** `DEPLOY_ENABLED=true` (Settings → Secrets and variables → Actions → Variables). `.github/workflows/deploy.yml` then runs the Worker tests, patches `database_id`, and deploys; until then the deploy job is skipped.

Or run it from the CLI: `python3 hexphish.py deploy` (copies `cloudflare/` to `~/.local/share/hexphish/deploy`; `--keep-local` deploys in place).

### Worker secrets / variables

| Name | Required | Purpose |
| --- | --- | --- |
| `ADMIN_TOKEN` | yes | Full admin access to dashboard + APIs + bot. |
| `INGEST_TOKEN` | no | Write-only token for `POST /api/ingest`. Falls back to `ADMIN_TOKEN`. |
| `VIEWER_TOKEN` | no | Static read-only token. You can also rotate a D1-stored viewer token in **Settings** (`POST /api/viewer-token`). |
| `DATA_KEY` | no | Base64 32-byte key → AES-256-GCM encryption at rest for sensitive event columns. |
| `TELEGRAM_BOT_TOKEN` | no | Telegram alerts + bot command replies. |
| `TELEGRAM_CHAT_ID` | no | Allowed Telegram chat id (bot ignores other chats). |
| `TELEGRAM_WEBHOOK_SECRET` | no | Validates `X-Telegram-Bot-Api-Secret-Token` on `/telegram/webhook`. |
| `NOTIFY_WEBHOOK` | no | Discord / Slack / generic webhook URL for alerts (also editable in Settings). |
| `TURNSTILE_SECRET` | no | Fallback Turnstile server secret (Settings value takes precedence). |

Bindings: `DB` (D1). Cron Trigger: daily at 03:17 UTC (`wrangler.toml`) purges expired events and stale rate-limit buckets.

### 2. Configure the CLI

```bash
python3 hexphish.py init \
  --worker-url https://hexphish.YOUR.workers.dev \
  --ingest-token "long-ingest-token" \
  --admin-token "long-dashboard-password" \
  --campaign "camp-1" --target "demo"
```

Creates `hexphish.json` (chmod 600) picked up by every command (`--config` to override). Check everything with `python3 hexphish.py doctor` (add `--offline` to skip network probes).

### 3. Connect PyPhisher

**One command** (clones if missing, configures, patches, runs PyPhisher):

```bash
python3 hexphish.py run --pyphisher-dir ./pyphisher \
  --worker-url https://hexphish.YOUR.workers.dev --ingest-token "long-ingest-token" \
  --campaign "camp-1" --target "demo"
```

Or step by step:

```bash
python3 hexphish.py integrate --pyphisher-dir ./pyphisher --clone
cd pyphisher && python3 pyphisher.py --noupdate
```

Every credential / OTP / IP block captured by `waiter()` is queued in SQLite and synced to the dashboard, tagged with your campaign/target/source. Use `--no-patch` (or `run --no-patch`) for the zero-edit watcher daemon, which tails `creds.txt`, `ip.txt`, `~/.site/creds.txt`, `~/.site/ip.txt`, `~/.site/usernames.txt`, handles rotation/truncation, and is immune to PyPhisher updates. Undo the patch anytime with `integrate --revert`.

### 4. Create campaigns, targets & tracked links

Dashboard → **Campaigns**: create a campaign (description, redirect URL, expiry, max clicks, one-time, OTP step, template, active), add targets by paste or CSV upload, copy pretty links `/c/<campaign>/<token>`, campaign-wide `/c/<campaign>` links, or tracked click links.

Or CLI:

```bash
python3 hexphish.py campaigns create --name "payroll-q1" --description "Q1 payroll" \
  --otp-mode --max-clicks 50 --template oauth --redirect-url https://example.org/thanks
python3 hexphish.py campaigns list
python3 hexphish.py qr --campaign payroll-q1 --target alice@example.com --output qr.png
python3 hexphish.py link --campaign "payroll-q1" --target "alice@example.com"
python3 hexphish.py targets targets.csv --campaign "payroll-q1" --output links.csv
```

### 5. Watch captures anytime (phone)

Open `https://<worker>.workers.dev/admin?token=<ADMIN_TOKEN>` → **Add to Home screen** to install the PWA. Tabs:

- **Captures** — live auto-refresh, new-capture beep/vibrate/notification, kind/campaign/source filters, search, expandable details (OTP, variant, fingerprint, extra fields, relay cookies, raw text), CSV/JSON export, clear.
- **Campaigns** — CRUD, link controls, per-campaign ingest token, copy/QR/share links, target list with funnel counts, CSV import, delete targets.
- **Analytics** — funnel, activity bars, country/browser/device/OS breakdowns, A/B variants, campaign performance, printable PDF report.
- **Links** — link + QR builder with WhatsApp/Telegram/native share; Android share-target prefill.
- **Templates** — edit landing A/B, OAuth, OTP, portal HTML with placeholder reference.
- **Settings** — stealth (bot filter, mobile-only cloak, decoy URL, rate limit, Turnstile), OTP, alert kinds/webhook, relay URL, retention, viewer token rotation, viewer-token status, encryption-at-rest status.

CLI equivalents:

```bash
python3 hexphish.py status
python3 hexphish.py stats
python3 hexphish.py events --kind credential --campaign payroll-q1
python3 hexphish.py export --format csv --output captures.csv
```

---

## CLI reference

| Command | Description |
| --- | --- |
| `init` | Create `hexphish.json` with worker URL, tokens, campaign defaults |
| `doctor` | Check Python, config, Worker `/healthz`, ingest/admin auth, binaries, PyPhisher patch, queue (`--offline`, `--pyphisher-dir`) |
| `run` | One command: clone/configure/patch PyPhisher and run it with sync (`--dry-run`, `--no-patch`, `--skip-integrate`, `--daemon-only`) |
| `link` | Print click link, landing URL, tracking pixel and HTML snippet |
| `qr` | QR link/image for a tracked link (`--tool click\|login\|pixel`, `--pretty`, `--output qr.png`) |
| `targets CSV` | Build per-target tracked links into `links.csv` |
| `campaigns list\|create\|delete` | Manage cloud campaigns, link controls, templates and per-campaign ingest tokens |
| `stats` | Funnel, totals, top countries/browsers/devices/variants from `/api/analytics` (`--campaign`, `--days`, `--json`) |
| `telegram set\|info\|delete` | Manage the Telegram bot webhook (`--bot-token`, `--secret` or env) |
| `integrate` | Install bridge + `files/cloud.json` and patch `pyphisher.py` (`--clone`, `--no-patch`, `--revert`) |
| `daemon` | Watch PyPhisher files and sync (`--once` for a single pass) |
| `deploy` | Deploy Worker + D1 + secrets using Cloudflare API token |
| `status` | Config summary, queue stats, `/healthz` check, dashboard URL |
| `events` | Print cloud events (`--kind`, `--campaign`, `--source`, `--limit`, `--json`) |
| `export` | Download all captures (`--format csv\|json --output file`) |
| `clear` | Delete all cloud events (requires `--yes`) |
| `version` | Print version |

Every command accepts `--config PATH`. Precedence: CLI flags → environment (`HEXPHISH_*`) → config file.

---

## Dashboard features in detail

### Campaign link controls

| Field | Behaviour |
| --- | --- |
| `active` | Paused campaigns serve the decoy/error page and log nothing. |
| `expires_at` | After this ISO time the link is dead (decoy/error). |
| `max_clicks` | Blocks once `click` events reach the limit (`0` = unlimited). |
| `one_time` | Locks after the first credential or OTP submission. |
| `redirect_url` | Victim is sent here after login (or after OTP when OTP is on) instead of `/portal`. |
| `otp_mode` | Forces the OTP step for this campaign even if the global setting is off. |
| `template` | `oauth` uses the consent-style page, `custom` uses your `landing_html`, empty uses the built-in page. |
| `ingest_token` | Post captures for this campaign with `Authorization: Bearer <token>` (campaign auto-filled). |

### Templates & placeholders

Editable in **Templates** or via `POST /api/settings`: `landing_html`, `landing_b_html`, `oauth_html`, `otp_html`, `portal_html`. Placeholders: `{{campaign}} {{target}} {{variant}} {{site_title}} {{pixel_url}} {{turnstile}} {{error}} {{user}}`.

- A/B test: enable `ab_test` and provide both `landing_html` and `landing_b_html`; visitors are split `a`/`b` (sticky via `hx_variant` cookie, forceable with `?v=a|b`), and the variant is saved on every event and summarised in Analytics.
- The fingerprint script and `#fpField` hidden input are injected automatically before `</body>` if missing.
- Turnstile widget is rendered only when `turnstile_site_key` is set; POSTs are verified against `siteverify` when both site key and secret are configured.

### Alerts

- Telegram: set `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID` secrets.
- Discord / Slack / generic: set `webhook_url` in Settings or `NOTIFY_WEBHOOK`. Discord gets an embed-style `content`, Slack gets `text`, others get a JSON alert payload.
- Google Sheets: create an Apps Script web app that appends `e.postData.contents` to a sheet (deploy as “Anyone”) and set its `/exec` URL as `webhook_url`.
- `notify_kinds` defaults to `credential,otp`; `notify_enabled=false/0` mutes alerts.

### Telegram bot

```bash
export TELEGRAM_BOT_TOKEN="123456:ABC..."
python3 hexphish.py telegram set --worker-url https://hexphish.YOUR.workers.dev --secret "long-random-secret"
```

Set the same `TELEGRAM_BOT_TOKEN`, your `TELEGRAM_CHAT_ID`, and `TELEGRAM_WEBHOOK_SECRET` as Worker secrets. Commands (only from `TELEGRAM_CHAT_ID`):

`/start` `/help` · `/latest [n]` · `/stats` · `/campaigns` · `/export [csv|json]` (sends a file) · `/purge [days]` · `/clear confirm`

### Fingerprinting

The injected script collects `screen`, `viewport`, `dpr`, `tz`, `locale`, `platform`, `cores`, `memory`, `touch`, `gpu`, `languages`, `canvas` and sends them to `POST /track/fp` (JSON `{c,u,v,fp}`). The server hashes the object to `fp_<16 hex>` (`SHA-256`) and stores it on the event/fingerprint record along with parsed browser/OS/device. Login forms also submit the fingerprint as a hidden field, so credentials carry the same hash without relying on the beacon.

### Encryption at rest

Set `DATA_KEY` to `openssl rand -base64 32`. Events are written with `encrypted=1`; `username`, `password`, `otp`, `raw`, `fp`, and `meta` are stored as `enc:v1:<base64(iv||ciphertext)>` AES-256-GCM values. Admin APIs and exports decrypt transparently. Without the matching key, values show as `[decrypt failed]` instead of raw ciphertext. Search with `q=` then only matches plaintext columns (campaign, target, ip, source, variant).

### Viewer token

- Static: set `VIEWER_TOKEN` secret.
- Rotatable: `POST /api/viewer-token` (admin) generates and stores a new token in D1 settings and returns it once; old D1 viewer tokens stop working immediately. Dashboard Settings → **Rotate viewer token**.
- Viewers can read events, exports, analytics, campaigns, targets and settings but every mutation returns `403`.

### Custom domain (bring your own URL)

Connect your own domain to the Worker so shared links use your hostname instead of `*.workers.dev`:

1. Add the domain to Cloudflare (free plan) and point its nameservers to Cloudflare so DNS is managed there.
2. Worker → **Settings → Domains & Routes → Add → Custom domain** → enter e.g. `secure.yourdomain.com` → Add domain. Cloudflare creates the DNS record and TLS certificate automatically (usually 1–3 minutes).
3. Open `https://secure.yourdomain.com/admin?token=<ADMIN_TOKEN>` → **Settings → Public URL** → enter `https://secure.yourdomain.com` → **Save settings**.
   All generated links (campaign links, Links/QR builder, copy buttons) now use the custom domain. The API equivalent is `POST /api/settings` with `{"public_url": "https://secure.yourdomain.com"}`.
4. For CLI/QR output, point `worker_url` in `hexphish.json` at the custom domain too:

```bash
python3 hexphish.py init --force --worker-url https://secure.yourdomain.com \
  --ingest-token "<INGEST_TOKEN>" --admin-token "<ADMIN_TOKEN>" --campaign camp-1 --target demo
```

Notes:

- Only `http(s)://host[:port]` values are accepted for `public_url`; anything else falls back to the Worker URL.
- The cron trigger (`17 3 * * *`) is configured by `wrangler.toml` / `deploy.sh`; if you deployed from the dashboard editor, add it manually under **Settings → Triggers → Cron Triggers**.
- A root domain (`https://yourdomain.com/c/...`) works too as long as the domain (or subdomain) is routed to the Worker.
- The same routes/pages work unchanged on the custom domain — `/login`, `/c/<campaign>/<token>`, `/otp`, `/track/*`, `/api/*`, `/admin`.

---

## Cloud API (Worker)

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/healthz` | — | `ok` |
| GET | `/` | — | Redirect to `/login` |
| GET | `/login?c=<campaign>&u=<target>` | — | Landing page (A/B, templates, Turnstile, cloak, pixel) |
| POST | `/login` | — | Store `credential`, cookie, redirect `/otp` or campaign redirect or `/portal` |
| GET | `/otp?c=&u=` | — | OTP step page |
| POST | `/otp` | cookie | Store `otp`, redirect campaign redirect or `/portal` |
| GET | `/portal` | cookie | Mock portal page |
| GET | `/c/<campaign>[/<target-or-token>]` | — | Pretty link: log click, resolve target token, redirect to `/login` |
| GET | `/track/click?c=&u=` | — | Log `click`, redirect to `/login` |
| GET | `/track/open.gif?c=&u=` | — | 1×1 pixel, logs `open` |
| POST | `/track/fp` | — | Fingerprint beacon (JSON), logs `fp` |
| POST | `/api/ingest` | `INGEST_TOKEN` / `ADMIN_TOKEN` / campaign token | Bridge write endpoint |
| POST | `/telegram/webhook` | `X-Telegram-Bot-Api-Secret-Token` | Telegram bot updates |
| GET | `/manifest.webmanifest`, `/sw.js`, `/icon.svg` | — | PWA assets |
| GET | `/admin` | token in UI | Mobile PWA dashboard (also `/admin/assets/app.js`, `/admin/assets/app.css`) |
| GET | `/api/events` | admin / viewer | Events + stats + campaigns (`kind`, `campaign`, `source`, `target`, `variant`, `since`, `until`, `q`, `limit`) |
| GET | `/api/export?format=csv\|json` | admin / viewer | Download captures (same filters) |
| GET | `/api/analytics?campaign=&days=` | admin / viewer | Totals, funnel, daily, countries, browsers, devices, OS, variants, sources, campaign performance |
| GET/POST | `/api/campaigns` | GET any / POST admin | List (with stats/target counts/links) or create/update campaign |
| PUT/POST/DELETE | `/api/campaigns/<name>` | admin | Update (rename moves targets/events), delete |
| GET/POST | `/api/targets?campaign=` | GET any / POST admin | List with funnel counts; bulk add `{campaign, targets:[{email,name}]}` (auto-creates campaign) |
| DELETE | `/api/targets/<id>` | admin | Delete target |
| GET/POST | `/api/settings` | GET any / POST admin | Read (secrets blanked + `*_set` flags) / patch settings |
| POST | `/api/viewer-token` | admin | Rotate D1 viewer token (returns plaintext once) |
| POST | `/api/purge` | admin | Purge events older than `retention_days` (or `{days}`) |
| POST | `/api/clear` | admin | Delete all events |

Auth headers: `Authorization: Bearer <token>`, `X-Admin-Token`, `X-Ingest-Token`, or `?token=` for dashboard/GET convenience. `ADMIN_TOKEN` is admin; `VIEWER_TOKEN` or D1 `viewer_token` is viewer.

Ingest payload:

```json
{
  "kind": "credential",         // credential | otp | visit | open | click | fp
  "campaign": "camp-1",
  "target": "alice",
  "username": "alice@example.com",
  "password": "secret",
  "otp": "",
  "variant": "",
  "fp": "",
  "meta": { "carrier": "Jio" },
  "ip": "203.0.113.10",
  "raw": "[username]: alice@example.com\n[password]: secret",
  "source": "pyphisher",
  "country": "IN"
}
```

Event kinds: `credential`, `otp`, `click`, `open`, `visit`, `fp`. Sources: `worker` (default for page events), `pyphisher`, `api`, or any custom label.

---

## Settings reference (`POST /api/settings`)

| Key | Default | Notes |
| --- | --- | --- |
| `site_title` | `Northwind Connect` | Shown in built-in pages and `{{site_title}}`. |
| `block_bots` | `0` | `1` blocks known bots/crawlers/tools. |
| `cloak_mobile_only` | `0` | `1` serves decoy to non-mobile UAs. |
| `decoy_url` | `` | Redirect blocked traffic here; empty = bland “unavailable” page. |
| `rate_limit_per_min` | `60` | Per-IP victim request limit (`0` = off). |
| `retention_days` | `30` | Auto-purge age (`0` = keep forever). |
| `otp_mode` | `0` | Global OTP second step. |
| `otp_label` | `Verification code` | Field label. |
| `notify_enabled` | `1` | `0`/`false` mutes alerts. |
| `notify_kinds` | `credential,otp` | Comma-separated kinds that alert. |
| `turnstile_site_key` / `turnstile_secret` | `` | Cloudflare Turnstile; secret is never returned (blank keeps existing). |
| `landing_html`, `landing_b_html`, `oauth_html`, `otp_html`, `portal_html` | `` | Custom HTML templates. |
| `ab_test` | `0` | `1` splits between landing A and B when both exist. |
| `relay_url` | `` | Forward login POST upstream and capture cookies. |
| `webhook_url` | `` | Discord/Slack/generic/Sheets webhook. |
| `viewer_token` | `` | D1 viewer token (never returned; rotate via `/api/viewer-token`). |
| `report_title`, `report_notes` | `` | PDF report header/notes. |
| `public_url` | `` | Custom domain (e.g. `https://secure.yourdomain.com`) used for generated links in the dashboard and `/api/campaigns`. Empty or invalid → Worker URL. |

Custom landing/OAuth/portal/OTP templates must include a form posting to `/login` (or `/otp`) with `username`, `password` (or `otp`) fields — use `{{pixel_url}}`, `{{turnstile}}`, and the auto-injected `#fpField` script. The settings UI table is the source of truth if keys change.

---

## Configuration reference

`hexphish.json` (CLI):

```json
{
  "worker_url": "https://hexphish.YOUR.workers.dev",
  "ingest_token": "…",
  "admin_token": "…",
  "campaign": "camp-1",
  "target": "demo",
  "source": "pyphisher",
  "variant": "",
  "enabled": true,
  "flush_interval": 15
}
```

`pyphisher/files/cloud.json` (bridge, written by `integrate`): same fields plus `queue_path` (defaults to `pyphisher/files/hexphish_queue.db`). Environment overrides: `HEXPHISH_WORKER_URL`, `HEXPHISH_INGEST_TOKEN`, `HEXPHISH_CAMPAIGN`, `HEXPHISH_TARGET`, `HEXPHISH_SOURCE`, `HEXPHISH_VARIANT`, `HEXPHISH_QUEUE_PATH`, `HEXPHISH_CONFIG`.

Bridge queue details:

- Every event is written to SQLite before sending (`hexphish_queue.db`), including `otp`, `variant`, `fp`, `meta`; v1 queues are auto-migrated.
- Content-hash dedupe prevents double-pushing from hooks + watcher.
- Failed sends get exponential backoff (10s → 20s → … → 300s cap); offline phone retries forever.
- Flusher thread runs in the background; PyPhisher's capture loop is never blocked.
- Invalid credentials (401/403) stop the batch so the rest stay queued for after you fix the token.
- OTP blocks (e.g. `[username]: bob\n[OTP]: 123456`) are synced as `kind: "otp"`; credential blocks that also contain an OTP carry both.

---

## Phone (Termux / AntiGem) notes

```bash
pkg install git python php openssh -y     # PyPhisher's local server + tunnelers need php/ssh
bash scripts/install_phone.sh "https://hexphish.YOUR.workers.dev" "INGEST_TOKEN" "camp-1" "demo"
python3 hexphish.py doctor
cd pyphisher && python3 pyphisher.py --noupdate   # or: python3 hexphish.py run
```

- On Android, keep mobile hotspot enabled while PyPhisher runs (Cloudflared needs it per PyPhisher's README).
- `hexphish run` prepares PyPhisher's website templates automatically (and `hexphish websites` does it standalone). This works around upstream PyPhisher v2.1 pointing at a missing `websites.zip` release asset: HexPhish falls back to the published archive, extracts it to `~/.websites`, generates `templates.json` when missing (grouping `*_otp` folders into their base template) and stamps `version.txt` so PyPhisher skips its broken download. Tunnelers (`cloudflared`, `loclx`) are still downloaded by PyPhisher on first run.
- Termux/Android Python reports `platform.uname().system == "Android"`; upstream PyPhisher exits with "Device not supported!". `hexphish integrate` / `run` patch that check (Android → Linux) together with the bridge hooks.
- Use `--noupdate` so PyPhisher's self-updater doesn't overwrite the injected hooks. The watcher daemon (`--no-patch` + `daemon`) is immune to updates.
- Captured data is stored both locally (PyPhisher's `creds.txt`, `/sdcard/.creds.txt`) and in Cloudflare D1.
- Add the dashboard to your home screen for one-tap access from anywhere; you can share a link into HexPhish to prefill the link builder.

---

## Tests

```bash
# Worker / D1 logic (Node 22+ built-in SQLite as fake D1)
cd cloudflare && node test_worker.mjs && node test_v2.mjs

# Python bridge, daemon, patcher, CLI against a mock Worker
python3 -m unittest discover -s tests -v
```

- `test_worker.mjs` — v1 regression suite (login, pixel, click redirect, credential capture, portal, admin auth, ingest auth, export, XSS, clear, schema migrations, etc.).
- `test_v2.mjs` — PWA assets, campaigns, pretty links, link controls (pause/expiry/max clicks/one-time/redirect), targets + funnel, per-campaign ingest tokens, OTP flow, fingerprint beacons, A/B + custom templates + escaping, settings + secret masking, viewer token rotation + read-only enforcement, AES-256-GCM encryption at rest, bot filtering/cloaking/rate limit/Turnstile, Telegram + Discord alerts + Telegram bot commands, analytics/funnel/report data, retention purge + scheduled cron, relay cookie capture, v1→v2 DB migration.
- `tests/test_v2.py` — OTP parsing/sync, v1 queue migration, `doctor` offline/online, `run` dry-run + end-to-end hooked fake PyPhisher, `campaigns`, `stats`, `qr`, `telegram`.

---

## Security notes

- Never commit `hexphish.json`, `cloud.json`, `.dev.vars`, or tokens — all are gitignored.
- Rotate `ADMIN_TOKEN`, `INGEST_TOKEN`, viewer tokens and `TELEGRAM_WEBHOOK_SECRET` if they leak; set `DATA_KEY` before collecting real data because changing keys later can't decrypt old rows.
- Trace mode (`block_bots`/`cloak_mobile_only` off) is intended for your own lab testing; enable them (plus Turnstile and rate limits) for realistic campaigns.
- Keep `TELEGRAM_CHAT_ID` set, otherwise anyone who finds the bot could query `/latest`.

---

## Credits & license

- **HexPhish** © 2026 hexvora777 (Mohanraj) — MIT License, see [LICENSE](LICENSE).
- PyPhisher integration targets [KasRoudra2/PyPhisher](https://github.com/KasRoudra2/PyPhisher) (MIT, by KasRoudra); PyPhisher itself is not bundled.
- Runs on Cloudflare Workers + D1 (free tier is sufficient: 100k Worker requests/day, 5 GB D1 storage).
- QR images via `api.qrserver.com`; Telegram Bot API; Cloudflare Turnstile (all optional).

Use only on systems you own or have written authorization to assess.
