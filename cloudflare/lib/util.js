/**
 * HexPhish Cloud v2 — shared utilities (responses, auth, crypto, UA parsing).
 * Author: hexvora777
 */

export const PIXEL_B64 =
  "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

export const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "X-Frame-Options": "DENY",
};

export const esc = (value) =>
  String(value ?? "").replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case "&": return "&amp;";
      case "<": return "&lt;";
      case ">": return "&gt;";
      case '"': return "&quot;";
      default: return "&#39;";
    }
  });

export function htmlResponse(body, status = 200, extraHeaders = {}) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function textResponse(text, status = 200, contentType = "text/plain; charset=utf-8") {
  return new Response(text, {
    status,
    headers: {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      ...SECURITY_HEADERS,
    },
  });
}

export function redirectResponse(location, status = 302, extraHeaders = {}) {
  return new Response(null, {
    status,
    headers: { Location: location, "Cache-Control": "no-store", ...SECURITY_HEADERS, ...extraHeaders },
  });
}

export function decodeBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function bytesToB64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomToken(bytes = 16) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export function parseCookies(request) {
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

export function getCookie(request, name) {
  return parseCookies(request)[name] || "";
}

export function clientIp(request) {
  const direct = request.headers.get("CF-Connecting-IP");
  if (direct) return direct.trim();
  const forwarded = request.headers.get("X-Forwarded-For") || "";
  return forwarded.split(",")[0].trim();
}

export function constantTimeEqual(a, b) {
  const sa = String(a ?? "");
  const sb = String(b ?? "");
  let diff = sa.length ^ sb.length;
  const len = Math.max(sa.length, sb.length);
  for (let i = 0; i < len; i++) {
    diff |= (sa.charCodeAt(i) || 0) ^ (sb.charCodeAt(i) || 0);
  }
  return diff === 0;
}

/** Extract the presented token from headers, query string or admin cookie. */
export function presentedToken(request, { query = true, adminCookie = true } = {}) {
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

export function isAdmin(request, env) {
  const expected = env.ADMIN_TOKEN || "";
  if (!expected) return false;
  return constantTimeEqual(presentedToken(request), expected);
}

/** Viewer token = env.VIEWER_TOKEN or D1 setting viewer_token (rotatable from the dashboard). */
export async function authRole(request, env, settings = null) {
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

// ---------------------------------------------------------------- crypto at rest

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

export function encryptionEnabled(env) {
  return Boolean(env.DATA_KEY);
}

/** Encrypt a string field with AES-256-GCM. Returns plaintext when DATA_KEY is unset. */
export async function encryptField(env, value) {
  const text = String(value ?? "");
  if (!text) return text;
  const key = await dataKey(env);
  if (!key) return text;
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(text));
  return "enc:v1:" + bytesToB64(iv) + ":" + bytesToB64(new Uint8Array(ct));
}

export async function decryptField(env, value) {
  const text = String(value ?? "");
  if (!text.startsWith("enc:v1:")) return text;
  const key = await dataKey(env);
  if (!key) return "[encrypted — DATA_KEY missing or invalid]";
  try {
    const [, , ivB64, ctB64] = text.split(":");
    const iv = b64ToBytes(ivB64);
    const ct = b64ToBytes(ctB64);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, ct);
    return new TextDecoder().decode(plain);
  } catch {
    return "[encrypted — decrypt failed]";
  }
}

// ---------------------------------------------------------------- UA / bot detection

export const BOT_UA_RE =
  /(bot|crawler|spider|slurp|curl|wget|python-requests|python-urllib|go-http-client|httpclient|headlesschrome|phantomjs|puppeteer|playwright|selenium|scrapy|facebookexternalhit|preview|monitor|uptime|validator)/i;

export function isBot(userAgent) {
  return BOT_UA_RE.test(String(userAgent || ""));
}

export function isMobile(userAgent) {
  return /(android|iphone|ipad|ipod|mobile|windows phone|opera mini)/i.test(String(userAgent || ""));
}

/** Lightweight UA summariser stored in events.meta.browser etc. */
export function parseUserAgent(userAgent) {
  const ua = String(userAgent || "");
  let browser = "Other";
  let browserVersion = "";
  const browsers = [
    ["Edg", /Edg(?:e)?\/([\d.]+)/],
    ["Opera", /OPR\/([\d.]+)/],
    ["Samsung Internet", /SamsungBrowser\/([\d.]+)/],
    ["Chrome", /Chrome\/([\d.]+)/],
    ["Firefox", /Firefox\/([\d.]+)/],
    ["Safari", /Version\/([\d.]+).*Safari/],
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
    ["ChromeOS", /CrOS/],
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

export function clamp(value, max = 4000) {
  return String(value ?? "").slice(0, max);
}

export function csvCell(value) {
  const s = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

export function buildCsv(cols, rows) {
  const lines = [cols.join(",")];
  for (const row of rows) lines.push(cols.map((c) => csvCell(row[c])).join(","));
  return lines.join("\r\n");
}

/** Parse a datetime-local / ISO / date string into an ISO timestamp, or "" if invalid. */
export function normalizeDate(value) {
  const s = String(value || "").trim();
  if (!s) return "";
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString();
}

/** Convert common Sheets / Apps Script webhook formats into a JSON body. */
export function encodeForm(obj) {
  return Object.entries(obj)
    .map(([k, v]) => encodeURIComponent(k) + "=" + encodeURIComponent(String(v ?? "")))
    .join("&");
}
