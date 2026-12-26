-- HexPhish Cloud schema (Cloudflare D1 / SQLite)
-- The Worker also creates/migrates these objects automatically on first request.

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  kind TEXT NOT NULL,              -- credential | click | open | visit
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
  raw TEXT NOT NULL DEFAULT ''     -- raw capture text (PyPhisher block, etc.)
);

CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind);
CREATE INDEX IF NOT EXISTS idx_events_campaign ON events(campaign);
