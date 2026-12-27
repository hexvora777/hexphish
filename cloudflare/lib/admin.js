/**
 * HexPhish Cloud v2 — admin dashboard HTML shell and static assets.
 * The SPA logic lives in ./app_js.js, styles in ./app_css.js.
 * Author: hexvora777
 */
import { APP_CSS } from "./app_css.js";
import { APP_JS } from "./app_js.js";
import { SERVICE_WORKER } from "./pages.js";

export function adminShell() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0d1117">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<title>Captures — HexPhish</title>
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
      <div class="sub" id="updated">Cloud console · loading…</div>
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
      <input id="fSearch" type="search" placeholder="Search user, password, OTP, IP, raw…">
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
    <div class="foot">Auto-refreshes every 5s · stored in Cloudflare D1 · classifier alerts via Telegram / webhook</div>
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
            <option value="query">Query URL (/track/click?c=…&amp;u=…)</option>
          </select>
        </div>
        <div><label>Tool</label>
          <select id="lkTool">
            <option value="click">Click tracker (logs click → login)</option>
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
        <button type="button" id="lkNative">Share…</button>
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
        <div><label>Turnstile site key (optional)</label><input id="setTurnstileKey" placeholder="0x4AAA…"></div>
        <div><label>Turnstile secret (blank = keep current)</label><input id="setTurnstileSecret" type="password" placeholder="••••••"></div>
      </div>
      <div class="checks" style="margin-top:8px">
        <label><input type="checkbox" id="setBots"> Block known bots &amp; scanners</label>
        <label><input type="checkbox" id="setCloak"> Mobile-only cloaking (desktop → decoy)</label>
        <label><input type="checkbox" id="setOtpMode"> Require OTP step by default</label>
        <label><input type="checkbox" id="setNotify"> Send real-time alerts</label>
      </div>
      <div class="grid2" style="margin-top:8px">
        <div><label>OTP page label</label><input id="setOtpLabel"></div>
        <div><label>Alert kinds (comma separated)</label><input id="setNotifyKinds" placeholder="credential,otp"></div>
        <div><label>Webhook URL (Discord / Slack / Sheets / generic)</label><input id="setWebhook" placeholder="https://…"></div>
        <div><label>Report title</label><input id="setReportTitle"></div>
        <div><label>Relay URL (optional — forward submitted credentials upstream &amp; capture session cookies)</label><input id="setRelay" placeholder="https://real-login.example/api/login"></div>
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
<script src="/admin/assets/app.js"></script>
</body>
</html>`;
}

export const ADMIN_JS = APP_JS;
export const ADMIN_CSS = APP_CSS;
export const SW_JS = SERVICE_WORKER;
