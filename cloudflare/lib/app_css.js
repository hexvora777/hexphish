/** HexPhish Console styles (inlined into /admin). Author: hexvora777 */
export const APP_CSS = `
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
