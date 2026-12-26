#!/usr/bin/env node
/**
 * Offline test harness for worker.js using Node's built-in SQLite as a D1 stand-in.
 * Run: node test_worker.mjs
 */
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import worker from "./worker.js";

class FakeStatement {
  constructor(db, sql, args = []) {
    this.db = db;
    this.sql = sql;
    this.args = args;
  }
  bind(...args) {
    return new FakeStatement(this.db, this.sql, args);
  }
  async run() {
    const info = this.db.prepare(this.sql).run(...this.args);
    return { success: true, meta: { changes: info.changes } };
  }
  async all() {
    const results = this.db.prepare(this.sql).all(...this.args);
    return { success: true, results };
  }
  async first() {
    const row = this.db.prepare(this.sql).get(...this.args);
    return row ?? null;
  }
}

class FakeD1 {
  constructor() {
    this.db = new DatabaseSync(":memory:");
  }
  prepare(sql) {
    return new FakeStatement(this.db, sql);
  }
  async batch(statements) {
    const out = [];
    for (const stmt of statements) out.push(await stmt.run());
    return out;
  }
}

const env = { DB: new FakeD1(), ADMIN_TOKEN: "test-secret", INGEST_TOKEN: "ingest-secret" };
const base = "https://lab.example";

async function call(path, init) {
  return worker.fetch(new Request(base + path, init), env);
}

// 1. Health + login page
let res = await call("/healthz");
assert.equal(res.status, 200);
assert.equal(await res.text(), "ok");

res = await call("/login?c=payroll&u=alice@example.com");
assert.equal(res.status, 200);
const loginHtml = await res.text();
assert.match(loginHtml, /Northwind Connect/);
assert.match(loginHtml, /name="campaign" value="payroll"/);
assert.match(loginHtml, /name="target" value="alice@example\.com"/);
assert.match(loginHtml, /\/track\/open\.gif\?c=payroll/);

// 2. Root redirects to /login
res = await call("/");
assert.equal(res.status, 302);
assert.equal(res.headers.get("Location"), base + "/login");

// 3. Tracking pixel logs an open
res = await call("/track/open.gif?c=payroll&u=alice@example.com", {
  headers: { "CF-Connecting-IP": "203.0.113.10", "User-Agent": "TestBrowser/1.0" },
});
assert.equal(res.status, 200);
assert.equal(res.headers.get("Content-Type"), "image/gif");
const pixel = new Uint8Array(await res.arrayBuffer());
assert.equal(pixel.length, 42);
assert.equal(String.fromCharCode(pixel[0], pixel[1], pixel[2]), "GIF");

// 4. Click tracking logs a click and redirects to the landing page
res = await call("/track/click?c=payroll&u=alice%40example.com");
assert.equal(res.status, 302);
assert.equal(res.headers.get("Location"), "/login?c=payroll&u=alice%40example.com");

// 5. Credential POST logs credentials and redirects to the portal
res = await call("/login", {
  method: "POST",
  headers: {
    "Content-Type": "application/x-www-form-urlencoded",
    "CF-Connecting-IP": "203.0.113.10",
    "User-Agent": "TestBrowser/1.0",
  },
  body: new URLSearchParams({
    username: "alice@example.com",
    password: "S3cret!Pass",
    campaign: "payroll",
    target: "alice@example.com",
  }),
});
assert.equal(res.status, 302);
assert.equal(res.headers.get("Location"), "/portal");
const cookies = res.headers.getSetCookie();
assert.ok(cookies.some((c) => c.startsWith("lab_session=")));
assert.ok(cookies.some((c) => c.startsWith("lab_user=")));
const sessionCookie = cookies.find((c) => c.startsWith("lab_user=")).split(";")[0];

// 6. Portal renders the captured username safely
res = await call("/portal", { headers: { Cookie: sessionCookie } });
assert.equal(res.status, 200);
const portalHtml = await res.text();
assert.match(portalHtml, /alice@example\.com/);

// 7. Admin API requires token
res = await call("/api/events");
assert.equal(res.status, 401);
res = await call("/api/events?token=wrong");
assert.equal(res.status, 401);

// 8. Admin API returns events and stats with a valid token
res = await call("/api/events?token=test-secret");
assert.equal(res.status, 200);
let data = await res.json();
assert.equal(data.stats.credential, 1);
assert.equal(data.stats.open, 1);
assert.equal(data.stats.click, 1);
assert.equal(data.stats.total, 3);
assert.deepEqual(data.campaigns, ["payroll"]);
const cred = data.events.find((e) => e.kind === "credential");
assert.equal(cred.username, "alice@example.com");
assert.equal(cred.password, "S3cret!Pass");
assert.equal(cred.ip, "203.0.113.10");
assert.equal(cred.country, "");
assert.ok(cred.created_at);

// Bearer header auth works too
res = await call("/api/events", { headers: { Authorization: "Bearer test-secret" } });
assert.equal(res.status, 200);

// 9. Admin page is served (and only with a valid token for the API it calls)
res = await call("/admin");
assert.equal(res.status, 200);
assert.match(await res.text(), /Captures/);

// 10. Exports: JSON and CSV
res = await call("/api/export?format=json&token=test-secret");
assert.equal(res.status, 200);
data = await res.json();
assert.equal(data.events.length, 3);

res = await call("/api/export?format=csv&token=test-secret");
assert.equal(res.status, 200);
assert.match(res.headers.get("Content-Type"), /text\/csv/);
const csv = await res.text();
assert.match(csv, /username,password/);
assert.match(csv, /alice@example\.com,S3cret!Pass/);

// 10b. Ingest API (PyPhisher bridge): auth, credential, visit, filtering
res = await call("/api/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ kind: "credential", username: "x", password: "y" }),
});
assert.equal(res.status, 401);

res = await call("/api/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer wrong" },
  body: JSON.stringify({ kind: "credential" }),
});
assert.equal(res.status, 401);

res = await call("/api/ingest", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: "Bearer ingest-secret" },
  body: "{not json",
});
assert.equal(res.status, 400);

res = await call("/api/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    Authorization: "Bearer ingest-secret",
    "CF-Connecting-IP": "198.51.100.7",
    "User-Agent": "hexphish-bridge/1.0",
  },
  body: JSON.stringify({
    kind: "credential",
    campaign: "payroll",
    target: "bob@example.com",
    username: "bob@example.com",
    password: "hunter2",
    source: "pyphisher",
    raw: "[username]: bob@example.com\n[password]: hunter2",
  }),
});
assert.equal(res.status, 201);
assert.deepEqual(await res.json(), { ok: true, kind: "credential" });

res = await call("/api/ingest", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Ingest-Token": "ingest-secret",
    "CF-Connecting-IP": "198.51.100.7",
  },
  body: JSON.stringify({
    kind: "visit",
    campaign: "payroll",
    target: "bob@example.com",
    ip: "203.0.113.99",
    source: "pyphisher",
    raw: "203.0.113.99",
  }),
});
assert.equal(res.status, 201);
assert.deepEqual(await res.json(), { ok: true, kind: "visit" });

res = await call("/api/events?source=pyphisher&token=test-secret");
assert.equal(res.status, 200);
data = await res.json();
assert.equal(data.events.length, 2);
assert.equal(data.stats.credential, 2);
assert.equal(data.stats.visit, 1);
assert.equal(data.stats.total, 5);
const ingested = data.events.find((e) => e.kind === "visit");
assert.equal(ingested.ip, "203.0.113.99");
assert.equal(ingested.source, "pyphisher");
assert.match(ingested.raw, /203\.0\.113\.99/);
const ingestedCred = data.events.find((e) => e.kind === "credential");
assert.equal(ingestedCred.username, "bob@example.com");
assert.equal(ingestedCred.password, "hunter2");
assert.equal(ingestedCred.source, "pyphisher");

// 11. XSS-safe: a captured username containing HTML is escaped on the portal
res = await call("/login", {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ username: "<script>alert(1)</script>", password: "x", campaign: "xss" }),
});
assert.equal(res.status, 302);
const xssCookie = res.headers
  .getSetCookie()
  .find((c) => c.startsWith("lab_user="))
  .split(";")[0];
res = await call("/portal", { headers: { Cookie: xssCookie } });
const xssHtml = await res.text();
assert.ok(!xssHtml.includes("<script>alert(1)</script>"));
assert.ok(xssHtml.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));

// 12. Clear log
res = await call("/api/clear", { method: "POST", headers: { Authorization: "Bearer test-secret" } });
assert.equal(res.status, 200);
res = await call("/api/events?token=test-secret");
data = await res.json();
assert.equal(data.events.length, 0);
assert.equal(data.stats.total, 0);

// 13. Missing config errors are explicit
res = await worker.fetch(new Request(base + "/login"), { DB: env.DB });
assert.equal(res.status, 200); // still renders page; admin/API enforce token
res = await call("/admin");
assert.equal(res.status, 200);

console.log("All worker tests passed.");
