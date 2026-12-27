/**
 * HexPhish Cloud v2 — D1 schema, migrations, settings and event persistence.
 * Author: hexvora777
 */
import {
  clamp,
  clientIp,
  encryptField,
  decryptField,
  encryptionEnabled,
  parseUserAgent,
  randomToken,
} from "./util.js";

export const DEFAULT_SETTINGS = {
  site_title: "Northwind Connect",
  block_bots: "0",
  cloak_mobile_only: "0",
  decoy_url: "",
  rate_limit_per_min: "0",
  retention_days: "0",
  otp_mode: "0",
  otp_label: "Verify your identity",
  notify_enabled: "1",
  notify_kinds: "credential,otp",
  turnstile_site_key: "",
  turnstile_secret: "",
  landing_html: "",
  landing_b_html: "",
  portal_html: "",
  otp_html: "",
  oauth_html: "",
  ab_test: "0",
  relay_url: "",
  webhook_url: "",
  viewer_token: "",
  report_title: "HexPhish Engagement Report",
  report_notes: "",
  public_url: "",
};

export const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
// Never returned to the browser; blank on save means "keep existing".
export const SECRET_SETTINGS = new Set(["turnstile_secret", "viewer_token"]);

export const EVENT_COLUMNS = [
  "id", "created_at", "kind", "campaign", "target", "username", "password",
  "ip", "country", "city", "user_agent", "referer", "source", "raw",
  "otp", "variant", "fp", "meta", "encrypted",
];

const NEW_EVENT_COLUMNS = [
  ["otp", "TEXT NOT NULL DEFAULT ''"],
  ["variant", "TEXT NOT NULL DEFAULT ''"],
  ["fp", "TEXT NOT NULL DEFAULT ''"],
  ["meta", "TEXT NOT NULL DEFAULT ''"],
  ["encrypted", "INTEGER NOT NULL DEFAULT 0"],
];

const readyDbs = new WeakSet();

export async function ensureSchema(db) {
  if (readyDbs.has(db)) return;
  await db.batch([
    db.prepare(`
      CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
        kind TEXT NOT NULL,
        campaign TEXT NOT NULL DEFAULT '',
        target TEXT NOT NULL DEFAULT '',
        username TEXT NOT NULL DEFAULT '',
        password TEXT NOT NULL DEFAULT '',
        ip TEXT NOT NULL DEFAULT '',
        country TEXT NOT NULL DEFAULT '',
        city TEXT NOT NULL DEFAULT '',
        user_agent TEXT NOT NULL DEFAULT '',
        referer TEXT NOT NULL DEFAULT '',
        source TEXT NOT NULL DEFAULT '',
        raw TEXT NOT NULL DEFAULT '',
        otp TEXT NOT NULL DEFAULT '',
        variant TEXT NOT NULL DEFAULT '',
        fp TEXT NOT NULL DEFAULT '',
        meta TEXT NOT NULL DEFAULT '',
        encrypted INTEGER NOT NULL DEFAULT 0
      )
    `),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_kind ON events(kind)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_campaign ON events(campaign)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_source ON events(source)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_at)"),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_events_target ON events(target)"),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL DEFAULT ''
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS campaigns (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        redirect_url TEXT NOT NULL DEFAULT '',
        expires_at TEXT NOT NULL DEFAULT '',
        max_clicks INTEGER NOT NULL DEFAULT 0,
        one_time INTEGER NOT NULL DEFAULT 0,
        otp_mode INTEGER NOT NULL DEFAULT 0,
        template TEXT NOT NULL DEFAULT '',
        ingest_token TEXT NOT NULL DEFAULT '',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS targets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        campaign TEXT NOT NULL DEFAULT '',
        email TEXT NOT NULL DEFAULT '',
        name TEXT NOT NULL DEFAULT '',
        token TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
      )
    `),
    db.prepare("CREATE INDEX IF NOT EXISTS idx_targets_campaign ON targets(campaign)"),
    db.prepare(`
      CREATE TABLE IF NOT EXISTS rate_limits (
        key TEXT PRIMARY KEY,
        window_start INTEGER NOT NULL DEFAULT 0,
        count INTEGER NOT NULL DEFAULT 0
      )
    `),
  ]);
  // Migrate tables created by older versions (fails silently once the column exists).
  for (const [column, definition] of NEW_EVENT_COLUMNS) {
    try {
      await db.prepare(`ALTER TABLE events ADD COLUMN ${column} ${definition}`).run();
    } catch {
      /* column already exists */
    }
  }
  readyDbs.add(db);
}

// ---------------------------------------------------------------- settings

export async function getSettings(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of rows.results || []) {
    if (row.key in settings) settings[row.key] = row.value ?? "";
  }
  return settings;
}

export async function saveSettings(env, patch) {
  const statements = [];
  for (const key of SETTING_KEYS) {
    if (!(key in patch)) continue;
    let value = patch[key];
    if (value === null || value === undefined) value = "";
    if (typeof value === "boolean") value = value ? "1" : "0";
    value = String(value);
    if (SECRET_SETTINGS.has(key) && value === "") continue; // keep existing secret
    statements.push(
      env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(
        key,
        clamp(value, 200000)
      )
    );
  }
  if (statements.length) await env.DB.batch(statements);
}

// ---------------------------------------------------------------- events

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function logEvent(env, request, row) {
  const cf = request.cf || {};
  // Attribute events to a target even when the caller only supplied an email username
  // (PyPhisher/CLI captures). Done before encryption so per-target funnels still work
  // when encryption at rest is enabled.
  const targetValue = clamp(
    row.target || (EMAIL_RE.test(String(row.username || "").trim()) ? String(row.username).trim() : ""),
    300
  );
  const ip = clamp(row.ip || clientIp(request), 64);
  const ua = clamp(row.user_agent || request.headers.get("User-Agent") || "", 1024);
  const referer = clamp(row.referer || request.headers.get("Referer") || "", 2048);
  const country = clamp(row.country || cf.country || request.headers.get("CF-IPCountry") || "", 64);
  const city = clamp(row.city || cf.city || "", 128);

  const meta = {
    ...parseUserAgent(ua),
    ...(row.meta && typeof row.meta === "object" ? row.meta : {}),
  };
  const encrypted = encryptionEnabled(env);
  const [username, password, otp, raw, metaText] = await Promise.all([
    encryptField(env, clamp(row.username || "", 2000)),
    encryptField(env, clamp(row.password || "", 2000)),
    encryptField(env, clamp(row.otp || "", 200)),
    encryptField(env, clamp(row.raw || "", 8000)),
    encryptField(env, JSON.stringify(meta)),
  ]);

  const result = await env.DB.prepare(
    `INSERT INTO events (kind, campaign, target, username, password, ip, country, city, user_agent, referer, source, raw, otp, variant, fp, meta, encrypted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      row.kind,
      clamp(row.campaign || "", 300),
      targetValue,
      username,
      password,
      ip,
      country,
      city,
      ua,
      referer,
      clamp(row.source || "", 64),
      raw,
      otp,
      clamp(row.variant || "", 32),
      clamp(row.fp || "", 128),
      metaText,
      encrypted ? 1 : 0
    )
    .run();

  return {
    id: result?.meta?.last_row_id ?? null,
    kind: row.kind,
    campaign: clamp(row.campaign || "", 300),
    target: targetValue,
    username: clamp(row.username || "", 2000),
    password: clamp(row.password || "", 2000),
    otp: clamp(row.otp || "", 200),
    ip,
    country,
    city,
    source: clamp(row.source || "", 64),
  };
}

export async function decryptRow(env, row) {
  if (!row || !row.encrypted) return row;
  const out = { ...row };
  for (const field of ["username", "password", "otp", "raw", "meta"]) {
    out[field] = await decryptField(env, row[field]);
  }
  if (!String(row.meta || "").startsWith("enc:v1:")) out.meta = row.meta || "";
  return out;
}

export async function decryptRows(env, rows) {
  const out = [];
  for (const row of rows) out.push(await decryptRow(env, row));
  return out;
}

/** Apply retention policy; returns number of deleted rows. */
export async function purgeExpired(env, days) {
  const n = parseInt(days, 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const cutoff = new Date(Date.now() - n * 86400 * 1000).toISOString();
  const res = await env.DB.prepare("DELETE FROM events WHERE created_at < ?").bind(cutoff).run();
  return res?.meta?.changes ?? 0;
}

// ---------------------------------------------------------------- campaigns

export async function listCampaigns(env) {
  const rows = await env.DB.prepare("SELECT * FROM campaigns ORDER BY created_at DESC, id DESC").all();
  return rows.results || [];
}

export async function getCampaign(env, name) {
  if (!name) return null;
  return env.DB.prepare("SELECT * FROM campaigns WHERE name = ?").bind(String(name)).first();
}

export async function saveCampaign(env, data) {
  const name = clamp(String(data.name || "").trim(), 120);
  if (!name) throw new Error("campaign name is required");
  const existing = await getCampaign(env, name);
  const ingestToken = data.ingest_token !== undefined
    ? clamp(String(data.ingest_token || "").trim(), 200)
    : existing?.ingest_token || randomToken(16);
  const fields = {
    description: clamp(data.description ?? existing?.description ?? "", 1000),
    redirect_url: clamp(data.redirect_url ?? existing?.redirect_url ?? "", 2048),
    expires_at: clamp(data.expires_at ?? existing?.expires_at ?? "", 40),
    max_clicks: Math.max(0, parseInt(data.max_clicks ?? existing?.max_clicks ?? 0, 10) || 0),
    one_time: data.one_time ?? existing?.one_time ?? 0 ? 1 : 0,
    otp_mode: data.otp_mode ?? existing?.otp_mode ?? 0 ? 1 : 0,
    template: clamp(data.template ?? existing?.template ?? "", 32),
    ingest_token: ingestToken,
    active: data.active ?? existing?.active ?? 1 ? 1 : 0,
  };
  if (existing) {
    await env.DB.prepare(
      `UPDATE campaigns SET description=?, redirect_url=?, expires_at=?, max_clicks=?, one_time=?, otp_mode=?, template=?, ingest_token=?, active=? WHERE name=?`
    )
      .bind(
        fields.description, fields.redirect_url, fields.expires_at, fields.max_clicks,
        fields.one_time, fields.otp_mode, fields.template, fields.ingest_token, fields.active, name
      )
      .run();
  } else {
    await env.DB.prepare(
      `INSERT INTO campaigns (name, description, redirect_url, expires_at, max_clicks, one_time, otp_mode, template, ingest_token, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        name, fields.description, fields.redirect_url, fields.expires_at, fields.max_clicks,
        fields.one_time, fields.otp_mode, fields.template, fields.ingest_token, fields.active
      )
      .run();
  }
  return getCampaign(env, name);
}

export async function deleteCampaign(env, name) {
  await env.DB.prepare("DELETE FROM targets WHERE campaign = ?").bind(String(name)).run();
  const res = await env.DB.prepare("DELETE FROM campaigns WHERE name = ?").bind(String(name)).run();
  return res?.meta?.changes ?? 0;
}

/** Resolve which campaign owns a per-campaign ingest token. */
export async function campaignByIngestToken(env, token) {
  if (!token) return null;
  return env.DB.prepare("SELECT * FROM campaigns WHERE ingest_token = ? AND ingest_token != ''").bind(String(token)).first();
}

export async function campaignEventCounts(env, campaign) {
  const rows = await env.DB.prepare(
    "SELECT kind, COUNT(*) AS n FROM events WHERE campaign = ? GROUP BY kind"
  ).bind(String(campaign)).all();
  const counts = {};
  for (const row of rows.results || []) counts[row.kind] = Number(row.n);
  return counts;
}

// ---------------------------------------------------------------- targets

export async function listTargets(env, campaign = "") {
  const sql = campaign
    ? "SELECT * FROM targets WHERE campaign = ? ORDER BY id DESC"
    : "SELECT * FROM targets ORDER BY id DESC LIMIT 5000";
  const stmt = campaign ? env.DB.prepare(sql).bind(String(campaign)) : env.DB.prepare(sql);
  const rows = await stmt.all();
  return rows.results || [];
}

export async function addTarget(env, { campaign = "", email = "", name = "", token = "" }) {
  const cleanEmail = clamp(String(email).trim(), 300);
  if (!cleanEmail) throw new Error("target email/label is required");
  const existing = await env.DB.prepare(
    "SELECT * FROM targets WHERE campaign = ? AND email = ?"
  ).bind(String(campaign), cleanEmail).first();
  if (existing) return { target: existing, created: false };
  const tok = clamp(token || randomToken(5), 64);
  const res = await env.DB.prepare(
    "INSERT INTO targets (campaign, email, name, token) VALUES (?, ?, ?, ?)"
  ).bind(String(campaign), cleanEmail, clamp(name, 300), tok).run();
  const target = await env.DB.prepare("SELECT * FROM targets WHERE id = ?").bind(res?.meta?.last_row_id).first();
  return { target, created: true };
}

export async function deleteTarget(env, id) {
  const res = await env.DB.prepare("DELETE FROM targets WHERE id = ?").bind(Number(id)).run();
  return res?.meta?.changes ?? 0;
}

// ---------------------------------------------------------------- rate limits

/** Sliding fixed-window counter. Returns {allowed, count, limit}. */
export async function checkRateLimit(env, key, limit, windowSec = 60) {
  const max = Number(limit) || 0;
  if (max <= 0) return { allowed: true, count: 0, limit: 0 };
  const now = Math.floor(Date.now() / 1000);
  const bucket = now - (now % windowSec);
  await env.DB.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
     ON CONFLICT(key) DO UPDATE SET
       count = CASE WHEN rate_limits.window_start < ? THEN 1 ELSE rate_limits.count + 1 END,
       window_start = CASE WHEN rate_limits.window_start < ? THEN ? ELSE rate_limits.window_start END`
  ).bind(String(key), bucket, bucket, bucket).run();
  const row = await env.DB.prepare("SELECT count FROM rate_limits WHERE key = ?").bind(String(key)).first();
  const count = Number(row?.count || 0);
  return { allowed: count <= max, count, limit: max };
}

export async function clearRateLimit(env, key) {
  await env.DB.prepare("DELETE FROM rate_limits WHERE key = ?").bind(String(key)).run();
}
