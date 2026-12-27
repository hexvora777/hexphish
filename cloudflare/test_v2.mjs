#!/usr/bin/env node
/**
 * HexPhish Cloud v2 feature tests (Node built-in SQLite as fake D1).
 * Run: node test_v2.mjs
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.js";

class FakeStatement {
  constructor(db, sql, args = []) { this.db = db; this.sql = sql; this.args = args; }
  bind(...args) { return new FakeStatement(this.db, this.sql, args); }
  async run() { const info = this.db.prepare(this.sql).run(...this.args); return { success: true, meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid) } }; }
  async all() { return { success: true, results: this.db.prepare(this.sql).all(...this.args) }; }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
}
class FakeD1 {
  constructor() { this.db = new DatabaseSync(":memory:"); }
  prepare(sql) { return new FakeStatement(this.db, sql); }
  async batch(statements) { const out = []; for (const s of statements) out.push(await s.run()); return out; }
}

const base = "https://lab.example";
function makeEnv(extra = {}) {
  const env = { DB: new FakeD1(), ADMIN_TOKEN: "admin-secret", INGEST_TOKEN: "ingest-secret", ...extra };
  const call = (path, init) => worker.fetch(new Request(base + path, init), env);
  const admin = (path, init = {}) => call(path, { ...init, headers: { Authorization: "Bearer admin-secret", ...(init.headers || {}) } });
  const json = (path, body, method = "POST", headers = {}) => call(path, { method, headers: { "Content-Type": "application/json", Authorization: "Bearer admin-secret", ...headers }, body: JSON.stringify(body) });
  return { env, call, admin, json };
}
const uaMobile = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";

// ---------------------------------------------------------------- 1. assets & PWA
{
  const { call } = makeEnv();
  let res = await call("/manifest.webmanifest");
  assert.equal(res.status, 200);
  const manifest = await res.json();
  assert.equal(manifest.short_name, "HexPhish");
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.share_target);
  res = await call("/sw.js");
  assert.match(res.headers.get("Content-Type"), /javascript/);
  assert.match(await res.text(), /hexphish-shell/);
  res = await call("/icon.svg");
  assert.match(res.headers.get("Content-Type"), /svg/);
  res = await call("/admin/assets/app.js");
  assert.match(await res.text(), /\/api\/viewer-token/);
  res = await call("/admin/assets/app.css");
  assert.match(res.headers.get("Content-Type"), /css/);
  res = await call("/admin");
  const shell = await res.text();
  for (const word of ["Captures", "Campaigns", "Analytics", "Templates", "Settings", "manifest.webmanifest", "Public URL"]) assert.ok(shell.includes(word), word);
}

// ---------------------------------------------------------------- 2. campaigns, pretty links, link controls
{
  const { call, admin, json } = makeEnv();
  // create campaign
  let res = await json("/api/campaigns", { name: "q1", description: "Q1 payroll", max_clicks: 0 });
  assert.equal(res.status, 200);
  const created = (await res.json()).campaign;
  assert.equal(created.name, "q1");
  assert.ok(created.ingest_token && created.ingest_token.length >= 16);

  // pretty link /c/q1/alice@example.com logs click and redirects to login
  res = await call("/c/q1/alice%40example.com", { headers: { "User-Agent": uaMobile, "CF-Connecting-IP": "203.0.113.1" } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "/login?c=q1&u=alice%40example.com");
  res = await admin("/api/events?kind=click");
  let data = await res.json();
  assert.equal(data.events.length, 1);
  assert.equal(data.events[0].campaign, "q1");
  assert.equal(data.events[0].source, "worker");

  // add targets, list with funnel, token link resolves email
  res = await json("/api/targets", { campaign: "q1", targets: [{ email: "alice@example.com", name: "Alice" }, { email: "bob@example.com" }, "carol@example.com"] });
  let out = await res.json();
  assert.equal(out.added, 3);
  res = await json("/api/targets", { campaign: "q1", targets: [{ email: "alice@example.com" }] });
  out = await res.json();
  assert.equal(out.added, 0);
  assert.equal(out.skipped, 1);
  res = await admin("/api/targets?campaign=q1");
  let targets = (await res.json()).targets;
  assert.equal(targets.length, 3);
  const alice = targets.find((t) => t.email === "alice@example.com");
  assert.ok(alice.token);
  res = await call("/c/q1/" + alice.token, { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "/login?c=q1&u=alice%40example.com");
  // credential submit for alice → funnel submitted
  res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "alice@example.com", password: "pw", campaign: "q1", target: "alice@example.com" }) });
  assert.equal(res.status, 302);
  res = await admin("/api/targets?campaign=q1");
  targets = (await res.json()).targets;
  const aliceAfter = targets.find((t) => t.email === "alice@example.com");
  assert.equal(aliceAfter.clicked, 2); // pretty link + target token link
  assert.equal(aliceAfter.submitted, 1);
  // events without an explicit target fall back to username for the funnel
  res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "bob@example.com", password: "pw2", campaign: "q1" }) });
  assert.equal(res.status, 302);
  res = await admin("/api/targets?campaign=q1");
  targets = (await res.json()).targets;
  assert.equal(targets.find((t) => t.email === "bob@example.com").submitted, 1);
  assert.equal(targets.find((t) => t.email === "alice@example.com").submitted, 1);
  // delete target
  res = await admin("/api/targets/" + alice.id, { method: "DELETE" });
  assert.equal((await res.json()).deleted, 1);

  // one-time link: second submission blocked
  await json("/api/campaigns", { name: "once", one_time: 1 });
  res = await call("/login?c=once&u=x", { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 200);
  res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "u", password: "p", campaign: "once", target: "x" }) });
  assert.equal(res.status, 302);
  res = await call("/login?c=once&u=x", { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /one-time link has already been used/i);

  // expired link
  await json("/api/campaigns", { name: "old", expires_at: "2020-01-01T00:00:00Z" });
  res = await call("/login?c=old&u=x", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /Link expired/i);

  // max clicks
  await json("/api/campaigns", { name: "capped", max_clicks: 1 });
  res = await call("/track/click?c=capped&u=a", { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 302);
  res = await call("/track/click?c=capped&u=a", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /maximum number of uses/i);

  // paused campaign
  await json("/api/campaigns", { name: "paused", active: false });
  res = await call("/login?c=paused&u=x", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /Campaign paused/i);

  // redirect_url after submit
  await json("/api/campaigns", { name: "redir", redirect_url: "https://example.org/thanks" });
  res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "u", password: "p", campaign: "redir" }) });
  assert.equal(res.headers.get("Location"), "https://example.org/thanks");

  // campaign rename + delete
  await json("/api/campaigns", { name: "renamed", description: "new" });
  res = await json("/api/campaigns/renamed", { description: "new", one_time: true, otp_mode: true, template: "oauth", active: true }, "PUT");
  assert.equal(res.status, 200);
  res = await json("/api/campaigns/q1", { name: "q1-renamed" }, "PUT");
  assert.equal(res.status, 200);
  assert.equal((await res.json()).campaign.name, "q1-renamed");
  res = await admin("/api/campaigns");
  const list = (await res.json()).campaigns;
  assert.ok(list.some((c) => c.name === "q1-renamed"));
  const renamed = list.find((c) => c.name === "renamed");
  assert.equal(renamed.one_time, 1);
  assert.equal(renamed.otp_mode, 1);
  res = await admin("/api/campaigns/renamed", { method: "DELETE" });
  assert.equal((await res.json()).deleted, 1);
}

// ---------------------------------------------------------------- 3. per-campaign ingest token
{
  const { env, call, admin, json } = makeEnv();
  const res = await json("/api/campaigns", { name: "tokcamp" });
  const campaign = (await res.json()).campaign;
  // per-campaign token works and fills campaign automatically
  let r = await call("/api/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + campaign.ingest_token },
    body: JSON.stringify({ kind: "credential", username: "zoe", password: "pw9", source: "pyphisher" }),
  });
  assert.equal(r.status, 201);
  // wrong token rejected
  r = await call("/api/ingest", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer nope" }, body: "{}" });
  assert.equal(r.status, 401);
  r = await admin("/api/events?campaign=tokcamp");
  const data = await r.json();
  assert.equal(data.events.length, 1);
  assert.equal(data.events[0].campaign, "tokcamp");
  assert.equal(data.events[0].username, "zoe");
  // OTP + meta via ingest
  r = await call("/api/ingest", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Ingest-Token": "ingest-secret" },
    body: JSON.stringify({ kind: "otp", otp: "654321", username: "zoe", campaign: "tokcamp", meta: { source_app: "bridge" } }),
  });
  assert.equal(r.status, 201);
  r = await admin("/api/events?kind=otp");
  const otpEvent = (await r.json()).events[0];
  assert.equal(otpEvent.otp, "654321");
  assert.match(otpEvent.meta, /source_app/);
  void env;
}

// ---------------------------------------------------------------- 4. OTP multi-step + fingerprints
{
  const { call, admin, json } = makeEnv();
  await json("/api/campaigns", { name: "otpcamp", otp_mode: 1, template: "oauth" });
  let res = await call("/login?c=otpcamp&u=dana", { headers: { "User-Agent": uaMobile } });
  let html = await res.text();
  assert.match(html, /Sign in to continue/); // oauth template
  assert.match(html, /\/track\/open\.gif\?c=otpcamp/);
  assert.match(html, /id="fpField"/);
  assert.match(html, /\/track\/fp/);

  // fingerprint beacon
  res = await call("/track/fp", { method: "POST", headers: { "Content-Type": "application/json", "User-Agent": uaMobile, "CF-Connecting-IP": "203.0.113.5" }, body: JSON.stringify({ c: "otpcamp", u: "dana", v: "a", fp: { screen: "1080x2400", tz: "Asia/Kolkata", locale: "en-IN", platform: "Linux armv8l", cores: 8 } }) });
  assert.equal(res.status, 200);
  const fpOut = await res.json();
  assert.match(fpOut.fp, /^fp_[0-9a-f]{16}$/);

  // login with fingerprint hidden field → redirect to /otp
  const fpJson = JSON.stringify({ screen: "1080x2400", tz: "Asia/Kolkata", locale: "en-IN", extra_field: "kept" });
  res = await call("/login", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile, "CF-Connecting-IP": "203.0.113.5" },
    body: new URLSearchParams({ username: "dana@example.com", password: "pw1", campaign: "otpcamp", target: "dana", fp: fpJson, otp_token_hint: "kept-extra" }),
  });
  assert.equal(res.status, 302);
  assert.match(res.headers.get("Location"), /^\/otp\?c=otpcamp&u=dana/);
  const cookies = res.headers.getSetCookie();
  const userCookie = cookies.find((c) => c.startsWith("lab_user=")).split(";")[0];

  // OTP page + submit
  res = await call("/otp?c=otpcamp&u=dana&v=a", { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 200);
  assert.match(await res.text(), /Verify your identity/);
  res = await call("/otp", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile, Cookie: userCookie },
    body: new URLSearchParams({ campaign: "otpcamp", target: "dana", variant: "a", otp: "123456" }),
  });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "/portal");

  // events have otp, variant, fp hash and meta
  res = await admin("/api/events?campaign=otpcamp&kind=credential");
  const cred = (await res.json()).events[0];
  assert.equal(cred.username, "dana@example.com");
  assert.equal(cred.variant, "a");
  assert.match(cred.fp, /^fp_/);
  const meta = JSON.parse(cred.meta);
  assert.equal(meta.extra.otp_token_hint, "kept-extra");
  assert.equal(meta.fp.tz, "Asia/Kolkata");
  assert.equal(meta.browser, "Chrome");
  assert.equal(meta.device, "Mobile");
  assert.equal(meta.os, "Android");
  res = await admin("/api/events?campaign=otpcamp&kind=otp");
  const otpEv = (await res.json()).events[0];
  assert.equal(otpEv.otp, "123456");
  assert.equal(otpEv.username, "dana@example.com");
}

// ---------------------------------------------------------------- 5. A/B templates + custom HTML
{
  const { call, json, admin } = makeEnv();
  await json("/api/settings", {
    landing_html: "<html><body><h1>A {{site_title}}</h1><p>{{campaign}} / {{target}} / {{variant}}</p><input id=fpField></body></html>",
    landing_b_html: "<html><body><h1>B {{site_title}}</h1><input id=fpField></body></html>",
    ab_test: true,
    site_title: "Acme <SSO>",
  });
  const seen = new Set();
  for (let i = 0; i < 30; i++) {
    const res = await call("/login?c=ab&u=u" + i, { headers: { "User-Agent": uaMobile } });
    const html = await res.text();
    assert.ok(!html.includes("<SSO>"), "site title must be escaped");
    if (html.includes("<h1>A")) { seen.add("a"); assert.match(html, /Acme &lt;SSO&gt;/); assert.match(html, /ab \/ u\d+ \/ a/); }
    else { seen.add("b"); assert.match(html, /<h1>B/); }
    assert.match(html, /\/track\/fp/);
  }
  assert.deepEqual([...seen].sort(), ["a", "b"]);
  // forced variant b
  let res = await call("/login?c=ab&u=x&v=b", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /<h1>B/);
  // custom portal + otp html
  await json("/api/settings", { portal_html: "<html><body>Hi {{user}} on {{site_title}}</body></html>", otp_html: "<html><body>OTP for {{campaign}}: {{error}}<input id=fpField></body></html>" });
  res = await call("/portal", { headers: { Cookie: "lab_user=%3Cb%3Eeve%3C%2Fb%3E" } });
  assert.equal(await res.text(), "<html><body>Hi &lt;b&gt;eve&lt;/b&gt; on Acme &lt;SSO&gt;</body></html>");
  res = await call("/otp?c=ab&u=x", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /OTP for ab:/);
  res = await admin("/api/settings");
  const s = (await res.json()).settings;
  assert.equal(s.site_title, "Acme <SSO>");
  assert.equal(s.turnstile_secret, "");
}

// ---------------------------------------------------------------- 6. settings, viewer token, read-only enforcement
{
  const { call, admin, json } = makeEnv();
  let res = await json("/api/settings", { rate_limit_per_min: "7", retention_days: "30", turnstile_secret: "ts-secret", site_title: "Lab", notify_enabled: false });
  assert.equal(res.status, 200);
  res = await admin("/api/settings");
  let data = await res.json();
  assert.equal(data.role, "admin");
  assert.equal(data.settings.rate_limit_per_min, "7");
  assert.equal(data.settings.turnstile_secret, "");
  assert.equal(data.settings.turnstile_secret_set, true);
  assert.equal(data.settings.notify_enabled, "0");
  // blank secret does not wipe the stored secret
  await json("/api/settings", { turnstile_secret: "", site_title: "Lab 2" });
  res = await admin("/api/settings");
  data = await res.json();
  assert.equal(data.settings.turnstile_secret_set, true);

  // public_url (custom domain) is used for generated campaign links; invalid values fall back
  await json("/api/settings", { public_url: "https://secure.example.org/" });
  res = await admin("/api/settings");
  assert.equal((await res.json()).settings.public_url, "https://secure.example.org/");
  await json("/api/campaigns", { name: "pubcamp" });
  res = await admin("/api/campaigns");
  let pub = (await res.json()).campaigns.find((c) => c.name === "pubcamp");
  assert.equal(pub.link, "https://secure.example.org/c/pubcamp");
  await json("/api/settings", { public_url: "javascript:alert(1)" });
  res = await admin("/api/campaigns");
  pub = (await res.json()).campaigns.find((c) => c.name === "pubcamp");
  assert.equal(pub.link, base + "/c/pubcamp");
  await json("/api/settings", { public_url: "" });

  // rotate viewer token
  res = await admin("/api/viewer-token", { method: "POST" });
  assert.equal(res.status, 200);
  const viewer = (await res.json()).viewer_token;
  assert.ok(viewer.length >= 32);
  const vcall = (path, init = {}) => call(path, { ...init, headers: { Authorization: "Bearer " + viewer, ...(init.headers || {}) } });
  res = await vcall("/api/events");
  assert.equal(res.status, 200);
  assert.equal((await res.json()).role, "viewer");
  res = await vcall("/api/analytics");
  assert.equal(res.status, 200);
  res = await vcall("/api/settings");
  assert.equal((await res.json()).role, "viewer");
  // viewer cannot mutate
  for (const [p, m] of [["/api/clear", "POST"], ["/api/settings", "POST"], ["/api/campaigns", "POST"], ["/api/viewer-token", "POST"], ["/api/purge", "POST"], ["/api/targets/1", "DELETE"]]) {
    res = await vcall(p, { method: m, headers: { "Content-Type": "application/json" }, body: m === "POST" ? "{}" : undefined });
    assert.equal(res.status, 403, p + " " + m);
  }
  // old viewer token works until rotated again
  res = await admin("/api/viewer-token", { method: "POST" });
  const viewer2 = (await res.json()).viewer_token;
  res = await vcall("/api/events");
  assert.equal(res.status, 401);
  res = await call("/api/events", { headers: { Authorization: "Bearer " + viewer2 } });
  assert.equal(res.status, 200);
  void json;
}

// ---------------------------------------------------------------- 7. encryption at rest
{
  const key = btoa("0123456789abcdef0123456789abcdef");
  const { env, call, admin, json } = makeEnv({ DATA_KEY: key });
  await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "secret-user@example.com", password: "TopSecret123", campaign: "enc", target: "t" }) });
  const rawRow = env.DB.db.prepare("SELECT username, password, raw, meta, encrypted FROM events LIMIT 1").get();
  assert.equal(rawRow.encrypted, 1);
  assert.match(rawRow.username, /^enc:v1:/);
  assert.match(rawRow.password, /^enc:v1:/);
  assert.ok(!rawRow.password.includes("TopSecret123"));
  assert.ok(!rawRow.raw.includes("TopSecret123"));
  // API decrypts for admins
  let res = await admin("/api/events?campaign=enc");
  let data = await res.json();
  assert.equal(data.events[0].username, "secret-user@example.com");
  assert.equal(data.events[0].password, "TopSecret123");
  assert.equal(JSON.parse(data.events[0].meta).browser, "Chrome");
  assert.equal(JSON.parse(data.events[0].meta).device, "Mobile");
  // CSV export decrypts too
  res = await admin("/api/export?format=csv&campaign=enc");
  const csv = await res.text();
  assert.match(csv, /secret-user@example\.com,TopSecret123/);
  // analytics works with encrypted meta
  res = await admin("/api/analytics");
  data = await res.json();
  assert.equal(data.totals.credential, 1);
  assert.equal(data.browsers.length, 1);
  // wrong key produces placeholder, not ciphertext
  const env2 = { ...env, DATA_KEY: btoa("ffffffffffffffffffffffffffffffff") };
  res = await worker.fetch(new Request(base + "/api/events?token=admin-secret"), env2);
  data = await res.json();
  assert.match(data.events[0].password, /decrypt failed/);

  // Email-only submissions are attributed to the target before encryption, so the
  // per-target funnel works even with encryption at rest.
  await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "auto@example.com", password: "pw-auto", campaign: "enc" }) });
  res = await admin("/api/events?campaign=enc&target=auto%40example.com");
  data = await res.json();
  assert.equal(data.events.length, 1);
  assert.equal(data.events[0].target, "auto@example.com");
  assert.equal(data.events[0].password, "pw-auto");
  res = await json("/api/targets", { campaign: "enc", targets: [{ email: "auto@example.com" }] });
  assert.equal((await res.json()).added, 1);
  res = await admin("/api/targets?campaign=enc");
  data = await res.json();
  assert.equal(data.targets[0].submitted, 1);
  await json; void json;
}

// ---------------------------------------------------------------- 8. bot filtering, cloaking, rate limit, turnstile
{
  const { call, json } = makeEnv();
  const deskUa = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
  await json("/api/settings", { block_bots: true, cloak_mobile_only: true, decoy_url: "https://www.example.com/" });
  let res = await call("/login?c=g&u=x", { headers: { "User-Agent": "python-requests/2.31" } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Location"), "https://www.example.com/");
  res = await call("/login?c=g&u=x", { headers: { "User-Agent": deskUa } });
  assert.equal(res.status, 302); // cloaked non-mobile
  res = await call("/login?c=g&u=x", { headers: { "User-Agent": uaMobile } });
  assert.equal(res.status, 200);
  // blocked bot click is not logged
  await call("/track/click?c=g&u=x", { headers: { "User-Agent": "curl/8.0" } });
  res = await call("/api/events?token=admin-secret");
  assert.equal((await res.json()).events.length, 0);

  // rate limit per IP
  await json("/api/settings", { block_bots: false, cloak_mobile_only: false, decoy_url: "", rate_limit_per_min: "2" });
  res = await call("/login?c=rl&u=x", { headers: { "User-Agent": uaMobile, "CF-Connecting-IP": "198.51.100.20" } });
  assert.equal(res.status, 200);
  res = await call("/login?c=rl&u=x", { headers: { "User-Agent": uaMobile, "CF-Connecting-IP": "198.51.100.20" } });
  assert.equal(res.status, 200);
  res = await call("/login?c=rl&u=x", { headers: { "User-Agent": uaMobile, "CF-Connecting-IP": "198.51.100.20" } });
  assert.equal(res.status, 429);
  // another IP unaffected
  res = await call("/login?c=rl&u=x", { headers: { "User-Agent": uaMobile, "CF-Connecting-IP": "198.51.100.21" } });
  assert.equal(res.status, 200);

  // Turnstile: enabled but token missing → 403 without any network call
  await json("/api/settings", { rate_limit_per_min: "0", turnstile_site_key: "site-key", turnstile_secret: "secret-key" });
  res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "u", password: "p", campaign: "ts" }) });
  assert.equal(res.status, 403);
  res = await call("/login?c=ts&u=x", { headers: { "User-Agent": uaMobile } });
  assert.match(await res.text(), /cf-turnstile/);
}

// ---------------------------------------------------------------- 9. notifications + Telegram bot (mocked fetch)
{
  const { env, call, admin, json } = makeEnv({ TELEGRAM_BOT_TOKEN: "bot-token", TELEGRAM_CHAT_ID: "4242", TELEGRAM_WEBHOOK_SECRET: "hook-secret" });
  const sent = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const u = String(url);
    sent.push({ url: u, body: init.body });
    if (u.includes("api.telegram.org") && u.endsWith("/sendMessage")) return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200, headers: { "Content-Type": "application/json" } });
    if (u.includes("discord.com")) return new Response("{}", { status: 204 });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  try {
    // webhook alerts: Telegram + Discord (from settings webhook_url)
    await json("/api/settings", { webhook_url: "https://discord.com/api/webhooks/1/abc", notify_kinds: "credential,otp" });
    await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "alert@example.com", password: "pw!", campaign: "alerts", target: "t" }) });
    await new Promise((r) => setTimeout(r, 20));
    const tg = sent.find((s) => s.url.endsWith("/sendMessage"));
    assert.ok(tg, "telegram alert sent");
    const tgBody = JSON.parse(tg.body);
    assert.equal(tgBody.chat_id, "4242");
    assert.match(tgBody.text, /alert@example\.com/);
    const dc = sent.find((s) => s.url.includes("discord.com"));
    assert.ok(dc, "discord alert sent");
    assert.match(JSON.parse(dc.body).content, /CREDENTIAL/);

    // non-alerting kind does not notify
    sent.length = 0;
    await call("/track/open.gif?c=alerts&u=t", { headers: { "User-Agent": uaMobile } });
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(sent.length, 0);

    // Telegram webhook: bad secret → 401
    let res = await call("/telegram/webhook", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: { chat: { id: 4242 }, text: "/stats" } }) });
    assert.equal(res.status, 401);
    const hook = (update) => call("/telegram/webhook", { method: "POST", headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": "hook-secret" }, body: JSON.stringify(update) });
    // wrong chat ignored
    sent.length = 0;
    res = await hook({ message: { chat: { id: 9999 }, text: "/stats" } });
    assert.equal(res.status, 200);
    assert.equal((await res.json()).handled, false);
    assert.equal(sent.filter((s) => s.url.endsWith("/sendMessage")).length, 0);
    // /stats
    res = await hook({ message: { chat: { id: 4242 }, text: "/stats" } });
    const statsReply = JSON.parse(sent.filter((s) => s.url.endsWith("/sendMessage")).pop().body);
    assert.match(statsReply.text, /HexPhish stats/);
    assert.match(statsReply.text, /credential: <b>1<\/b>/);
    // /latest
    await hook({ message: { chat: { id: 4242 }, text: "/latest 3" } });
    const latestReply = JSON.parse(sent.filter((s) => s.url.endsWith("/sendMessage")).pop().body);
    assert.match(latestReply.text, /alert@example\.com/);
    // /campaigns
    await hook({ message: { chat: { id: 4242 }, text: "/campaigns" } });
    assert.match(JSON.parse(sent.filter((s) => s.url.endsWith("/sendMessage")).pop().body).text, /alerts/);
    // /export json → sendDocument with FormData
    sent.length = 0;
    await hook({ message: { chat: { id: 4242 }, text: "/export json" } });
    const doc = sent.find((s) => s.url.endsWith("/sendDocument"));
    assert.ok(doc && doc.body instanceof FormData);
    // /clear requires confirm
    sent.length = 0;
    await hook({ message: { chat: { id: 4242 }, text: "/clear" } });
    res = await admin("/api/events");
    assert.equal((await res.json()).events.length, 2);
    await hook({ message: { chat: { id: 4242 }, text: "/clear confirm" } });
    res = await admin("/api/events");
    assert.equal((await res.json()).events.length, 0);
    // /help
    sent.length = 0;
    await hook({ message: { chat: { id: 4242 }, text: "/help" } });
    assert.match(JSON.parse(sent[0].body).text, /\/latest \[n\]/);
  } finally {
    globalThis.fetch = realFetch;
  }
  void env;
}

// ---------------------------------------------------------------- 10. analytics, retention, scheduled, relay
{
  const { env, call, admin, json } = makeEnv();
  const mobileChrome = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36";
  const iphoneSafari = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
  const desktopFirefox = "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0";
  const hit = (ua, c, u, kind = "open") => call("/track/open.gif?c=" + c + "&u=" + u, { headers: { "User-Agent": ua, "CF-Connecting-IP": "203.0.113.9", "CF-IPCountry": "IN" } });
  await hit(mobileChrome, "c1", "a");
  await hit(mobileChrome, "c1", "b");
  await hit(iphoneSafari, "c2", "a");
  await hit(desktopFirefox, "c2", "b");
  await call("/track/click?c=c1&u=a", { headers: { "User-Agent": mobileChrome } });
  await json("/api/campaigns", { name: "c1", otp_mode: 1 });
  await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": mobileChrome }, body: new URLSearchParams({ username: "a@x.com", password: "p", campaign: "c1", target: "a", variant: "a" }) });
  await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": mobileChrome }, body: new URLSearchParams({ username: "b@x.com", password: "p", campaign: "c1", target: "b", variant: "b" }) });

  let res = await admin("/api/analytics");
  let a = await res.json();
  assert.equal(a.totals.open, 4);
  assert.equal(a.totals.click, 1);
  assert.equal(a.totals.credential, 2);
  assert.equal(a.funnel.opens, 4);
  assert.equal(a.funnel.credentials, 2);
  assert.equal(a.countries[0].country, "IN");
  const browsers = Object.fromEntries(a.browsers.map((x) => [x.browser, x.n]));
  assert.equal(browsers.Chrome, 5);
  assert.equal(browsers.Safari, 1);
  assert.equal(browsers.Firefox, 1);
  const devices = Object.fromEntries(a.devices.map((x) => [x.device, x.n]));
  assert.equal(devices.Mobile, 6);
  assert.equal(devices.Desktop, 1);
  const variants = Object.fromEntries(a.variants.map((x) => [x.variant, x.n]));
  assert.deepEqual(variants, { a: 1, b: 1 });
  const c1 = a.campaigns.find((r) => r.campaign === "c1");
  assert.equal(c1.open, 2); assert.equal(c1.click, 1); assert.equal(c1.credential, 2);
  assert.ok(a.daily.length >= 1);
  res = await admin("/api/analytics?campaign=c2");
  const only = await res.json();
  assert.equal(only.totals.open, 2);
  assert.equal(only.totals.credential, 0);

  // retention purge: age one event then purge
  env.DB.db.prepare("UPDATE events SET created_at = '2020-01-01T00:00:00.000Z' WHERE campaign = 'c2'").run();
  await json("/api/settings", { retention_days: "30" });
  res = await admin("/api/purge", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
  const purged = await res.json();
  assert.equal(purged.deleted, 2);
  // scheduled handler runs too
  let waited = false;
  await worker.scheduled({}, env, { waitUntil: (p) => { waited = true; return p; } });
  assert.equal(waited, true);
  res = await admin("/api/events");
  assert.equal((await res.json()).events.length, 5);
}

// ---------------------------------------------------------------- 11. relay mode (upstream forwarding + cookie capture)
{
  const { call, admin, json } = makeEnv();
  const seen = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    seen.push({ url: String(url), body: String(init.body || "") });
    return new Response("", { status: 302, headers: { "Set-Cookie": "SESSIONID=abc123; Path=/; HttpOnly", Location: "/home" } });
  };
  try {
    await json("/api/settings", { relay_url: "https://upstream.example/login" });
    let res = await call("/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": uaMobile }, body: new URLSearchParams({ username: "relay@example.com", password: "pw", campaign: "relay" }) });
    assert.equal(res.status, 302);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, "https://upstream.example/login");
    assert.match(seen[0].body, /username=relay%40example\.com/);
    res = await admin("/api/events?campaign=relay");
    const ev = (await res.json()).events[0];
    const meta = JSON.parse(ev.meta);
    assert.deepEqual(meta.relay.cookies, ["SESSIONID=abc123"]);
    assert.equal(meta.relay.status, 302);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// ---------------------------------------------------------------- 12. old-schema migration (v1 database upgrades in place)
{
  const env = { DB: new FakeD1(), ADMIN_TOKEN: "admin-secret" };
  env.DB.db.exec(`CREATE TABLE events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
    kind TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '', target TEXT NOT NULL DEFAULT '',
    username TEXT NOT NULL DEFAULT '', password TEXT NOT NULL DEFAULT '', ip TEXT NOT NULL DEFAULT '',
    country TEXT NOT NULL DEFAULT '', city TEXT NOT NULL DEFAULT '', user_agent TEXT NOT NULL DEFAULT '',
    referer TEXT NOT NULL DEFAULT '', source TEXT NOT NULL DEFAULT '', raw TEXT NOT NULL DEFAULT ''
  )`);
  env.DB.db.prepare("INSERT INTO events (kind, campaign, username, password) VALUES ('credential', 'legacy', 'old@user', 'oldpw')").run();
  const res = await worker.fetch(new Request(base + "/api/events?token=admin-secret"), env);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.events[0].username, "old@user");
  assert.equal(data.events[0].otp, "");
  assert.equal(data.events[0].variant, "");
  assert.equal(data.events[0].encrypted, 0);
  // new events can be logged on the migrated table
  const login = await worker.fetch(new Request(base + "/login", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ username: "new@user", password: "np", campaign: "legacy" }) }), env);
  assert.equal(login.status, 302);
  const res2 = await worker.fetch(new Request(base + "/api/events?token=admin-secret"), env);
  assert.equal((await res2.json()).events.length, 2);
}

console.log("All v2 worker tests passed.");
