/** HexPhish Console SPA logic (served at /admin/assets/app.js). Author: hexvora777 */
export const APP_JS = String.raw`(function () {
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
