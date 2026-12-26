# HexPhish

**Cloud-connected phishing simulation framework** — Cloudflare Workers + D1 dashboard, a Python CLI with an offline-first sync queue, and deep PyPhisher integration.

Built and maintained by **[hexvora777](https://github.com/hexvora777)**.

> For authorized security testing, awareness training, and lab use only.

---

## What it does

```
Victim ──► Cloudflare Worker page (/login, /track/click)
                 │
                 ├── open / click / credential events ──► Cloudflare D1 (SQLite)
                 │                                              │
PyPhisher on phone ──► waiter() hook / watcher ──► offline queue ──► POST /api/ingest
                                                               │
                                                               ▼
                                    /admin dashboard (anytime, any device, mobile-first)
```

- **Cloud-hosted pages** — the Worker serves the landing page, portal, click redirects and tracking pixel, so the link works anywhere over HTTPS.
- **Permanent capture storage** — every open, click, credential and visit goes into Cloudflare D1, viewable through the dashboard at any time, even after tunnels close or the phone reboots.
- **PyPhisher bridge** — captures made by PyPhisher's PHP templates are parsed, queued offline and synced to the cloud. Works two ways: a zero-edit watcher daemon or an idempotent reversible patch of `waiter()`.
- **Never loses captures** — SQLite outbox with dedupe, exponential backoff retry, and 401/403 guard. Phone offline → events wait locally and flush when online.
- **Mobile-first dashboard** — live auto-refresh, stats (credentials, clicks, opens, visits), campaign/source/kind filters, search, expandable raw capture text, tracked-link generator, CSV/JSON export, clear log.
- **Per-target links** — generate tracked links for a CSV of targets (`hexphish targets`).
- **CLI (`hexphish`)** — `init`, `link`, `targets`, `integrate`, `daemon`, `deploy`, `status`, `events`, `export`, `clear`.
- **Zero heavy dependencies** — Python side is 100% standard library; Worker is one JavaScript file; tests use Node's built-in SQLite and Python `unittest`.

---

## Project layout

```
hexphish/
├── hexphish.py              # CLI entrypoint (python3 hexphish.py <command>)
├── hexphish/
│   ├── cli.py               # argparse CLI
│   ├── bridge.py            # standalone queue + parser + HTTP sender (copied into PyPhisher)
│   ├── daemon.py            # file watcher for PyPhisher output
│   └── patcher.py           # idempotent/reversible PyPhisher waiter() patcher
├── cloudflare/
│   ├── worker.js            # Worker + D1 API + login/portal/tracking + dashboard
│   ├── wrangler.toml        # Worker + D1 binding
│   ├── schema.sql           # D1 schema (also auto-created by worker.js)
│   ├── deploy.sh            # one-command deploy (wrangler)
│   └── test_worker.mjs      # offline Worker tests (Node + fake D1)
├── tests/
│   ├── test_bridge.py       # parser, queue, offline retry, auth failures
│   ├── test_daemon_patcher.py
│   ├── test_cli.py          # end-to-end CLI against mock Worker
│   └── mockserver.py
├── scripts/install_phone.sh # Termux/Android one-shot setup
└── examples/                # config + targets templates
```

---

## Quick start

### 1. Deploy the cloud backend

**Option A — phone browser (no terminal)**

1. Create a free account at <https://dash.cloudflare.com>.
2. **Storage & Databases → D1 → Create** → name `hexphish`.
3. **Workers & Pages → Create → Create Worker** → name `hexphish` → Deploy → **Edit code** → replace everything with `cloudflare/worker.js` → Deploy.
4. Worker **Settings → Bindings → Add → D1 database** → variable name `DB`, database `hexphish` → Save.
5. **Settings → Variables and Secrets → Add → Secret** → `ADMIN_TOKEN` = long random dashboard password.
6. Add another secret `INGEST_TOKEN` = long random write-only token (optional but recommended; falls back to `ADMIN_TOKEN` if omitted).
7. Open `https://hexphish.<your-subdomain>.workers.dev/admin?token=<ADMIN_TOKEN>`. Tables are created automatically on first request.

**Option B — terminal (`wrangler`)**

```bash
cd hexphish
python3 hexphish.py init --worker-url https://hexphish.YOUR.workers.dev \
  --admin-token "long-dashboard-password" --ingest-token "long-ingest-token" \
  --campaign "camp-1" --target "demo"

export CLOUDFLARE_API_TOKEN="..."      # Workers Scripts:Edit + D1:Edit
export CLOUDFLARE_ACCOUNT_ID="..."
python3 hexphish.py deploy             # creates D1, uploads secrets, deploys, prints URLs
```

(`deploy` copies `cloudflare/` to `~/.local/share/hexphish/deploy` so your repo stays clean. Use `--keep-local` to deploy in place.)

### 2. Configure the CLI

```bash
python3 hexphish.py init \
  --worker-url https://hexphish.YOUR.workers.dev \
  --ingest-token "long-ingest-token" \
  --admin-token "long-dashboard-password" \
  --campaign "camp-1" --target "demo"
```

Creates `hexphish.json` (chmod 600) that all commands pick up automatically (`--config` to use another path).

### 3. Connect PyPhisher (optional but recommended)

```bash
# clone if you don't have it, then patch + configure in one go
python3 hexphish.py integrate --pyphisher-dir ./pyphisher --clone
```

Then run PyPhisher with updates disabled so your patch is never overwritten:

```bash
cd pyphisher
python3 pyphisher.py --noupdate
```

Every credential (`creds.txt`) and IP (`ip.txt`) captured by `waiter()` is queued and pushed to your dashboard, tagged with your campaign/target/source, while PyPhisher's local files and mailing continue to work as usual.

**Prefer not to modify PyPhisher?** Use the zero-edit watcher instead:

```bash
python3 hexphish.py daemon --pyphisher-dir ./pyphisher
```

It tails `creds.txt`, `ip.txt`, `~/.site/creds.txt`, `~/.site/ip.txt`, `~/.site/usernames.txt`, remembers offsets, handles truncation/deletion, and syncs new blocks.

**Undo the patch at any time:**

```bash
python3 hexphish.py integrate --pyphisher-dir ./pyphisher --revert
```

### 4. Create & share tracked links

```bash
python3 hexphish.py link --campaign "payroll-q1" --target "alice@example.com"
# or bulk from a CSV of emails/labels:
python3 hexphish.py targets targets.csv --campaign "payroll-q1" --output links.csv
```

Or use the dashboard's **Tracked link generator** and copy button.

### 5. Watch captures anytime

```bash
python3 hexphish.py status          # queue stats + worker connectivity + dashboard URL
python3 hexphish.py events          # table of latest cloud captures
python3 hexphish.py events --kind credential --campaign payroll-q1
python3 hexphish.py export --format csv --output captures.csv
```

Or open `https://<worker>.workers.dev/admin?token=<ADMIN_TOKEN>` on any phone.

---

## CLI reference

| Command | Description |
| --- | --- |
| `init` | Create `hexphish.json` with worker URL, tokens, campaign defaults |
| `link` | Print click link, landing URL, tracking pixel and HTML snippet |
| `targets CSV` | Build per-target tracked links into `links.csv` |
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

## Cloud API (Worker)

| Method | Route | Auth | Purpose |
| --- | --- | --- | --- |
| GET | `/` | — | Redirect to `/login` |
| GET | `/login?c=<campaign>&u=<target>` | — | Landing page (logs `open` via pixel) |
| POST | `/login` | — | Store credential, set cookies, redirect `/portal` |
| GET | `/portal` | cookie | Mock portal page |
| GET | `/track/click?c=&u=` | — | Log `click`, redirect to login |
| GET | `/track/open.gif?c=&u=` | — | 1×1 pixel, logs `open` |
| POST | `/api/ingest` | `Bearer <INGEST_TOKEN>` | Bridge write endpoint (JSON, see below) |
| GET | `/admin?token=<ADMIN_TOKEN>` | token | Mobile dashboard |
| GET | `/api/events` | admin token | Events + stats + campaigns (`kind`, `campaign`, `source`, `limit`) |
| GET | `/api/export?format=csv\|json` | admin token | Download captures |
| POST | `/api/clear` | admin token | Delete all events |
| GET | `/healthz` | — | `ok` |

Ingest payload:

```json
{
  "kind": "credential",         // credential | visit | open | click
  "campaign": "camp-1",
  "target": "alice",
  "username": "alice@example.com",
  "password": "secret",
  "ip": "203.0.113.10",
  "raw": "[username]: alice@example.com\n[password]: secret",
  "source": "pyphisher",
  "country": "IN"                // optional; request.cf country used otherwise
}
```

Event kinds: `credential`, `click`, `open`, `visit`. Sources: `worker` (default for page events), `pyphisher`, or any custom label.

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
  "enabled": true,
  "flush_interval": 15
}
```

`pyphisher/files/cloud.json` (bridge, written by `integrate`): same fields plus `queue_path` (defaults to `pyphisher/files/hexphish_queue.db`). Environment overrides: `HEXPHISH_WORKER_URL`, `HEXPHISH_INGEST_TOKEN`, `HEXPHISH_CAMPAIGN`, `HEXPHISH_TARGET`, `HEXPHISH_SOURCE`, `HEXPHISH_QUEUE_PATH`, `HEXPHISH_CONFIG`.

Bridge queue details:

- Every event is written to SQLite before sending (`hexphish_queue.db`).
- Content-hash dedupe prevents double-pushing from hooks + watcher.
- Failed sends get exponential backoff (10s → 20s → … → 300s cap); offline phone retries forever.
- Flusher thread runs in the background; PyPhisher's capture loop is never blocked.
- Invalid credentials (401/403) stop the batch so the rest stay queued for after you fix the token.

---

## Phone (Termux / AntiGem) notes

```bash
pkg install git python php openssh -y     # PyPhisher's local server + tunnelers need php/ssh
bash scripts/install_phone.sh "https://hexphish.YOUR.workers.dev" "INGEST_TOKEN" "camp-1" "demo"
cd pyphisher && python3 pyphisher.py --noupdate
```

- On Android, keep mobile hotspot enabled while PyPhisher runs (Cloudflared needs it per PyPhisher's README).
- First PyPhisher run downloads the template archive (~900 MB) and the tunnelers.
- Use `--noupdate` so PyPhisher's self-updater doesn't overwrite the injected hooks. The watcher daemon (`--no-patch` + `daemon`) is immune to updates.
- Captured data is stored both locally (PyPhisher's `creds.txt`, `/sdcard/.creds.txt`) and in Cloudflare D1.

---

## Tests

```bash
# Worker / D1 logic (Node's built-in SQLite as fake D1)
cd cloudflare && node test_worker.mjs

# Python bridge, daemon, patcher, CLI against a mock Worker
python3 -m unittest discover -s tests -v
```

The test suites cover: login page, tracking pixel, click redirect, credential capture, portal rendering, admin auth, ingest auth (Bearer + `X-Ingest-Token`), credential/visit ingest, stats/filters, JSON/CSV export, XSS escaping, clear log, schema migrations, credential/IP parsing, dedupe, offline queue + retry backoff, 401/403 handling, file-offset watching + truncation, patch idempotency + revert, real-PyPhisher compatibility, and the full `init → integrate → daemon → events → export → clear → revert` CLI flow.

---

## Credits & license

- **HexPhish** © 2026 hexvora777 (Mohanraj) — MIT License, see [LICENSE](LICENSE).
- PyPhisher integration targets [KasRoudra2/PyPhisher](https://github.com/KasRoudra2/PyPhisher) (MIT, by KasRoudra); PyPhisher itself is not bundled.
- Runs on Cloudflare Workers + D1 (free tier is sufficient: 100k Worker requests/day, 5 GB D1 storage).

Use only on systems you own or have written authorization to assess.
