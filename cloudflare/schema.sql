-- HexPhish Cloud v2 schema (Cloudflare D1 / SQLite)
-- The Worker also creates/migrates these objects automatically on first request;
-- this file documents the full v2 layout for manual setups.

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  kind TEXT NOT NULL,              -- credential | otp | click | open | visit | fp
  campaign TEXT NOT NULL DEFAULT '',
  target TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL DEFAULT '',
  password TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  city TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  referer TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '', -- worker | pyphisher | api | custom
  raw TEXT NOT NULL DEFAULT '',     -- raw capture text (PyPhisher block, etc.)
  otp TEXT NOT NULL DEFAULT '',     -- one-time code (OTP step / PyPhisher)
  variant TEXT NOT NULL DEFAULT '', -- A/B template variant: a | b
  fp TEXT NOT NULL DEFAULT '',      -- fingerprint hash (fp_xxxxxxxxxxxxxxxx)
  meta TEXT NOT NULL DEFAULT '',    -- JSON: browser/os/device, fp fields, extra fields, relay info
  encrypted INTEGER NOT NULL DEFAULT 0 -- 1 when sensitive columns hold enc:v1: ciphertext
);

CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind);
CREATE INDEX IF NOT EXISTS idx_events_campaign ON events(campaign);
CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS campaigns (
  name TEXT PRIMARY KEY,
  description TEXT NOT NULL DEFAULT '',
  redirect_url TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL DEFAULT '',   -- ISO datetime, empty = never
  max_clicks INTEGER NOT NULL DEFAULT 0, -- 0 = unlimited
  one_time INTEGER NOT NULL DEFAULT 0,   -- 1 = lock after first credential/OTP
  otp_mode INTEGER NOT NULL DEFAULT 0,   -- 1 = show OTP step after login
  template TEXT NOT NULL DEFAULT '',     -- '' (default) | oauth | custom
  ingest_token TEXT NOT NULL DEFAULT '', -- per-campaign ingest token
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE IF NOT EXISTS targets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign TEXT NOT NULL,
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  token TEXT NOT NULL UNIQUE,            -- pretty link /c/<campaign>/<token>
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE(campaign, email)
);

CREATE INDEX IF NOT EXISTS idx_targets_campaign ON targets(campaign);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL DEFAULT 0
);

-- Default settings seeded by the Worker (lib/db.js DEFAULT_SETTINGS):
--   site_title, block_bots, cloak_mobile_only, decoy_url, rate_limit_per_min,
--   retention_days, otp_mode, otp_label, notify_enabled, notify_kinds,
--   turnstile_site_key, turnstile_secret, landing_html, landing_b_html,
--   portal_html, otp_html, oauth_html, ab_test, relay_url, webhook_url,
--   viewer_token, report_title, report_notes
