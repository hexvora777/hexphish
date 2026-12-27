"""HexPhish command line interface.

Author: hexvora777
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import shutil
import subprocess
import threading
import time
import sys
import tempfile
from pathlib import Path
from urllib import error as urlerror
from urllib import parse as urlparse
from urllib import request as urlrequest

from . import __author__, __repo__, __version__
from .bridge import Bridge, Queue, load_config, VERSION as BRIDGE_VERSION
from .daemon import run_daemon
from .patcher import IntegrationError, integrate, revert
from .sites import SitesError, ensure_websites

BANNER = r"""
 ██╗  ██╗███████╗██╗  ██╗██████╗ ██╗  ██╗██╗███████╗██╗  ██╗
 ██║  ██║██╔════╝╚██╗██╔╝██╔══██╗██║  ██║██║██╔════╝██║  ██║
 ███████║█████╗   ╚███╔╝ ██████╔╝███████║██║███████╗███████║
 ██╔══██║██╔══╝   ██╔██╗ ██╔═══╝ ██╔══██║██║╚════██║██╔══██║
 ██║  ██║███████╗██╔╝ ██╗██║     ██║  ██║██║███████║██║  ██║
 ╚═╝  ╚═╝╚══════╝╚═╝  ╚═╝╚═╝     ╚═╝  ╚═╝╚═╝╚══════╝╚═╝  ╚═╝
"""

PKG_DIR = Path(__file__).resolve().parent
PROJECT_DIR = PKG_DIR.parent
CLOUDFLARE_DIR = PROJECT_DIR / "cloudflare"


# ---------------------------------------------------------------- output helpers


def _color_enabled() -> bool:
    return sys.stdout.isatty() and not os.environ.get("NO_COLOR")


def paint(text: str, code: str) -> str:
    if not _color_enabled():
        return text
    return f"\033[{code}m{text}\033[0m"


def info(text: str) -> None:
    print(f"{paint('[+]', '36')} {text}")


def ok(text: str) -> None:
    print(f"{paint('[✓]', '32')} {text}")


def warn(text: str) -> None:
    print(f"{paint('[!]', '33')} {text}")


def err(text: str) -> None:
    print(f"{paint('[-]', '31')} {text}", file=sys.stderr)


def print_banner() -> None:
    if _color_enabled():
        print(paint(BANNER, "35"))
    else:
        print(BANNER)
    print(f"  HexPhish v{__version__} · by {__author__} · {__repo__}\n")


# ---------------------------------------------------------------- config helpers


def find_config(explicit: str | None = None) -> str | None:
    candidates: list[Path] = []
    if explicit:
        candidates.append(Path(explicit).expanduser())
    env_path = os.environ.get("HEXPHISH_CONFIG")
    if env_path:
        candidates.append(Path(env_path).expanduser())
    candidates.extend([
        Path.cwd() / "hexphish.json",
        Path.cwd() / "cloud.json",
        Path.cwd() / "files" / "cloud.json",
        Path.home() / ".config" / "hexphish" / "config.json",
    ])
    for candidate in candidates:
        if candidate.is_file():
            return str(candidate)
    return explicit


def resolve_cfg(args) -> dict:
    return load_config(find_config(getattr(args, "config", None)))


def pick(cli_value, cfg: dict, key: str) -> str:
    if cli_value is not None and str(cli_value) != "":
        return str(cli_value)
    return str(cfg.get(key) or "")


def require_value(name: str, value: str, hint: str) -> str:
    if not value:
        raise IntegrationError(f"{name} is not set. {hint}")
    return value


# ---------------------------------------------------------------- HTTP helpers


def http_request(url: str, *, method: str = "GET", token: str | None = None,
                 json_body: dict | None = None, timeout: float = 15) -> tuple[int, bytes, dict]:
    headers = {
        "Accept": "*/*",
        "User-Agent": f"hexphish-cli/{__version__}",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    body = None
    if json_body is not None:
        body = json.dumps(json_body).encode("utf-8")
        headers["Content-Type"] = "application/json; charset=utf-8"
    req = urlrequest.Request(url, data=body, method=method, headers=headers)
    with urlrequest.urlopen(req, timeout=timeout) as resp:
        return int(resp.status), resp.read(), dict(resp.headers)


# ---------------------------------------------------------------- commands


def cmd_init(args) -> int:
    output = Path(args.output or "hexphish.json").expanduser()
    if output.exists() and not args.force:
        err(f"{output} already exists (use --force to overwrite)")
        return 1

    config = {
        "worker_url": (args.worker_url or "").strip().rstrip("/"),
        "ingest_token": (args.ingest_token or "").strip(),
        "admin_token": (args.admin_token or "").strip(),
        "campaign": (args.campaign or "").strip(),
        "target": (args.target or "").strip(),
        "source": args.source or "pyphisher",
        "enabled": True,
        "flush_interval": 15,
    }
    if config["worker_url"] and not config["worker_url"].startswith(("http://", "https://")):
        config["worker_url"] = "https://" + config["worker_url"]
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(config, indent=2) + "\n", encoding="utf-8")
    try:
        os.chmod(output, 0o600)
    except OSError:
        pass
    ok(f"Saved config: {output.resolve()}")
    if config["worker_url"]:
        info(f"Admin dashboard: {config['worker_url']}/admin?token={config['admin_token'] or '<ADMIN_TOKEN>'}")
    info("Next: hexphish integrate --pyphisher-dir ./pyphisher  (or set up the watcher daemon)")
    return 0


def build_links(base: str, campaign: str, target: str) -> dict:
    base = base.rstrip("/")
    c = urlparse.quote(campaign or "", safe="")
    u = urlparse.quote(target or "", safe="")
    query = f"c={c}&u={u}"
    return {
        "click": f"{base}/track/click?{query}",
        "login": f"{base}/login?{query}",
        "pixel": f"{base}/track/open.gif?{query}",
    }


def cmd_link(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"),
                         "Pass --worker-url https://<worker>.workers.dev or run 'hexphish init'.")
    campaign = pick(args.campaign, cfg, "campaign")
    target = pick(args.target, cfg, "target")
    links = build_links(base, campaign, target)
    print()
    info(f"Campaign : {campaign or '-'}")
    info(f"Target   : {target or '-'}")
    print()
    print(f"  {paint('Click link (share this)', '1;32')}")
    print(f"    {links['click']}")
    print()
    print(f"  {paint('Landing page', '36')}")
    print(f"    {links['login']}")
    print()
    print(f"  {paint('Tracking pixel', '36')}")
    print(f"    {links['pixel']}")
    print()
    print(f"  {paint('HTML snippet', '36')}")
    print(f'    <img src="{links["pixel"]}" width="1" height="1" alt="">')
    print()
    return 0


def cmd_targets(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"),
                         "Pass --worker-url or run 'hexphish init'.")
    campaign = pick(args.campaign, cfg, "campaign")
    source = Path(args.csv).expanduser()
    if not source.is_file():
        raise IntegrationError(f"targets file not found: {source}")
    targets: list[str] = []
    header_like = {"email", "target", "name", "user", "username"}
    with source.open("r", encoding="utf-8-sig", newline="") as handle:
        for row in csv.reader(handle):
            if not row:
                continue
            first = row[0].strip()
            if not first:
                continue
            if not targets and first.lower() in header_like:
                continue
            targets.append(first)
    if not targets:
        raise IntegrationError("no targets found in CSV (expected one email/label per row)")

    output = Path(args.output or "links.csv").expanduser()
    with output.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["target", "link"])
        for target in targets:
            writer.writerow([target, build_links(base, campaign, target)["click"]])
    ok(f"Generated {len(targets)} tracked links → {output.resolve()}")
    return 0


def cmd_daemon(args) -> int:
    cfg_path = find_config(args.config)
    result = run_daemon(
        args.pyphisher_dir,
        config_path=cfg_path,
        interval=args.interval,
        once=args.once,
        log=print,
    )
    if args.once:
        info(f"Scan complete: queued={result.get('pushed', 0)} sent={result.get('sent', 0)} failed={result.get('failed', 0)}")
    return 0


def cmd_integrate(args) -> int:
    if args.revert:
        result = revert(args.pyphisher_dir)
        ok(f"Reverted PyPhisher in {result['pyphisher_dir']} (restored={result['restored']})")
        return 0

    cfg = resolve_cfg(args)
    target_dir = Path(args.pyphisher_dir).expanduser()
    if args.clone and not (target_dir / "pyphisher.py").is_file():
        target_dir.parent.mkdir(parents=True, exist_ok=True)
        info(f"Cloning {args.repo} → {target_dir}")
        code = subprocess.call(["git", "clone", "--depth", "1", args.repo, str(target_dir)])
        if code != 0:
            raise IntegrationError("git clone failed — check the repo URL and network")
    if not (target_dir / "pyphisher.py").is_file():
        raise IntegrationError(f"pyphisher.py not found in {target_dir} (use --clone to download it)")

    worker_url = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"),
                               "Pass --worker-url https://<worker>.workers.dev or run 'hexphish init'.")
    ingest_token = require_value("ingest_token", pick(args.ingest_token, cfg, "ingest_token"),
                                 "Pass --ingest-token or set it in hexphish.json / files/cloud.json.")
    campaign = pick(args.campaign, cfg, "campaign")
    target = pick(args.target, cfg, "target")
    admin_token = pick(args.admin_token, cfg, "admin_token")

    result = integrate(
        target_dir,
        worker_url=worker_url,
        ingest_token=ingest_token,
        campaign=campaign,
        target=target,
        source=args.source or "pyphisher",
        admin_token=admin_token,
        patch=not args.no_patch,
    )
    ok(f"Bridge installed: {result['bridge']}")
    ok(f"Cloud config written: {result['config']}")
    if args.no_patch:
        info("Skipped pyphisher.py patch — use 'hexphish daemon --pyphisher-dir ...' to sync captures")
    else:
        hooks = []
        if result.get("visit_hook"):
            hooks.append("visit")
        if result.get("credential_hook"):
            hooks.append("credential")
        if result.get("patched"):
            ok(f"Patched waiter() hooks: {', '.join(hooks) or 'already present'} (backup: {result['backup']})")
        else:
            info("pyphisher.py already patched — nothing changed")
    info(f"Now run: cd {target_dir} && python3 pyphisher.py --noupdate")
    return 0


def cmd_deploy(args) -> int:
    cfg = resolve_cfg(args)
    api_token = pick(args.api_token, {"v": os.environ.get("CLOUDFLARE_API_TOKEN", "")}, "v")
    account_id = pick(args.account_id, {"v": os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")}, "v")
    admin_token = pick(args.admin_token, cfg, "admin_token")
    ingest_token = pick(args.ingest_token, cfg, "ingest_token")
    if not api_token or not account_id or not admin_token:
        raise IntegrationError(
            "Cloudflare deploy needs CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and ADMIN_TOKEN "
            "(pass --api-token/--account-id/--admin-token or export them)."
        )
    if not CLOUDFLARE_DIR.is_dir():
        raise IntegrationError(f"cloudflare directory missing: {CLOUDFLARE_DIR}")

    workdir = Path(os.environ.get("HEXPHISH_DEPLOY_DIR") or (Path.home() / ".local" / "share" / "hexphish" / "deploy")).expanduser()
    if not args.keep_local:
        workdir.mkdir(parents=True, exist_ok=True)
        for item in CLOUDFLARE_DIR.iterdir():
            if item.is_file():
                shutil.copy2(item, workdir / item.name)
    else:
        workdir = CLOUDFLARE_DIR

    env = os.environ.copy()
    env.update({
        "CLOUDFLARE_API_TOKEN": api_token,
        "CLOUDFLARE_ACCOUNT_ID": account_id,
        "ADMIN_TOKEN": admin_token,
        "INGEST_TOKEN": ingest_token,
    })
    info(f"Running Cloudflare deployment in {workdir}")
    return subprocess.call(["bash", str(workdir / "deploy.sh")], env=env)


def cmd_status(args) -> int:
    cfg = resolve_cfg(args)
    bridge = Bridge(config=cfg)
    stats = bridge.queue.stats()
    print()
    info(f"Config file : {cfg.get('_config_path') or '(none — using env/defaults)'}")
    info(f"Worker URL  : {cfg.get('worker_url') or '(not set)'}")
    info(f"Campaign    : {cfg.get('campaign') or '-'}")
    info(f"Target      : {cfg.get('target') or '-'}")
    info(f"Source      : {cfg.get('source') or '-'}")
    info(f"Queue       : {cfg.get('queue_path')}")
    info(f"Queue stats : pending={stats['pending']} sent={stats['sent']} failing={stats['failing']} total={stats['total']}")

    if cfg.get("worker_url"):
        url = cfg["worker_url"].rstrip("/") + "/healthz"
        try:
            status, body, _ = http_request(url, timeout=8)
            if status == 200 and body.strip() == b"ok":
                ok(f"Cloud worker: online ({url})")
            else:
                warn(f"Cloud worker responded HTTP {status}")
        except Exception as exc:
            warn(f"Cloud worker unreachable: {exc}")
    else:
        warn("Cloud worker URL not configured")

    if cfg.get("admin_token") and cfg.get("worker_url"):
        info(f"Dashboard   : {cfg['worker_url'].rstrip('/')}/admin?token={cfg['admin_token']}")
    return 0


def cmd_events(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
    token = require_value("admin_token", pick(args.admin_token, cfg, "admin_token"), "Set admin_token in config or pass --admin-token.")
    params = {"limit": str(args.limit)}
    if args.kind:
        params["kind"] = args.kind
    if args.campaign:
        params["campaign"] = args.campaign
    if args.source:
        params["source"] = args.source
    url = f"{base.rstrip('/')}/api/events?{urlparse.urlencode(params)}"
    status, body, _ = http_request(url, token=token, timeout=20)
    data = json.loads(body.decode("utf-8"))
    if args.json:
        print(json.dumps(data, indent=2, ensure_ascii=False))
        return 0

    stats = data.get("stats", {})
    events = data.get("events", [])
    print()
    info(
        f"Creds={stats.get('credential', 0)} OTP={stats.get('otp', 0)} Clicks={stats.get('click', 0)} "
        f"Opens={stats.get('open', 0)} Visits={stats.get('visit', 0)} Total={stats.get('total', 0)}"
    )
    if not events:
        warn("No events yet.")
        return 0

    def clip(value, width):
        text = str(value or "").replace("\n", " ").replace("\r", " ")
        return text if len(text) <= width else text[: width - 1] + "…"

    header = ("ID", "TIME", "KIND", "SOURCE", "CAMPAIGN", "USERNAME", "PASSWORD", "OTP", "IP")
    rows = [
        (
            str(e.get("id", "")),
            clip(e.get("created_at", ""), 19),
            clip(e.get("kind", ""), 10),
            clip(e.get("source") or "worker", 10),
            clip(e.get("campaign", ""), 14),
            clip(e.get("username", ""), 26),
            clip(e.get("password", ""), 24),
            clip(e.get("otp", ""), 12),
            clip(e.get("ip", ""), 15),
        )
        for e in events
    ]
    widths = [max(len(header[i]), *(len(r[i]) for r in rows)) for i in range(len(header))]
    for idx, col in enumerate(header):
        widths[idx] = min(widths[idx], 26)
    line = "  ".join(header[i].ljust(widths[i]) for i in range(len(header)))
    print(paint(line, "1"))
    print(paint("-" * len(line), "90"))
    for row in rows:
        print("  ".join(clip(row[i], widths[i]).ljust(widths[i]) for i in range(len(row))))
    print()
    return 0


def cmd_export(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
    token = require_value("admin_token", pick(args.admin_token, cfg, "admin_token"), "Set admin_token in config or pass --admin-token.")
    fmt = (args.format or "csv").lower()
    if fmt not in ("csv", "json"):
        raise IntegrationError("format must be csv or json")
    url = f"{base.rstrip('/')}/api/export?format={fmt}"
    status, body, _ = http_request(url, token=token, timeout=30)
    output = Path(args.output or f"captures.{fmt}").expanduser()
    output.write_bytes(body)
    ok(f"Saved {len(body)} bytes → {output.resolve()}")
    return 0


def cmd_clear(args) -> int:
    if not args.yes:
        raise IntegrationError("Refusing to delete events without --yes")
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
    token = require_value("admin_token", pick(args.admin_token, cfg, "admin_token"), "Set admin_token in config or pass --admin-token.")
    status, body, _ = http_request(f"{base.rstrip('/')}/api/clear", method="POST", token=token)
    ok(f"Cleared cloud log (HTTP {status})")
    return 0


def cmd_version(args) -> int:
    print(f"HexPhish {__version__} (bridge {BRIDGE_VERSION}) by {__author__}")
    return 0



# ---------------------------------------------------------------- v2 commands


class Check:
    def __init__(self, name: str, status: str, detail: str = ""):
        self.name = name
        self.status = status  # ok | warn | fail | skip
        self.detail = detail


def _probe_ingest(base: str, token: str) -> tuple[int, str]:
    """POST malformed JSON: 400 means the token was accepted, 401 means rejected."""
    req = urlrequest.Request(
        base.rstrip("/") + "/api/ingest",
        data=b"{not-json",
        method="POST",
        headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + token,
            "User-Agent": f"hexphish-cli/{__version__}",
        },
    )
    try:
        with urlrequest.urlopen(req, timeout=10) as resp:
            return int(resp.status), ""
    except urlerror.HTTPError as exc:
        code = exc.code
        try:
            exc.close()
        except Exception:
            pass
        return code, ""


def cmd_doctor(args) -> int:
    checks: list[Check] = []
    py_ok = sys.version_info >= (3, 9)
    checks.append(Check("python", "ok" if py_ok else "fail", sys.version.split()[0] + (" (>=3.9)" if py_ok else " — need Python 3.9+")))

    cfg_path = find_config(args.config)
    cfg = resolve_cfg(args)
    if cfg_path and Path(cfg_path).is_file():
        checks.append(Check("config", "ok", f"{Path(cfg_path).resolve()}"))
    else:
        checks.append(Check("config", "fail", "no hexphish.json found — run 'hexphish init'"))
    checks.append(Check("worker_url", "ok" if cfg.get("worker_url") else "fail", cfg.get("worker_url") or "not set"))
    checks.append(Check("ingest_token", "ok" if cfg.get("ingest_token") else "fail", "set" if cfg.get("ingest_token") else "not set"))
    checks.append(Check("admin_token", "ok" if cfg.get("admin_token") else "warn", "set" if cfg.get("admin_token") else "not set (cannot use events/export/campaigns CLI)"))

    if args.offline:
        checks.append(Check("worker", "skip", "offline mode"))
    elif cfg.get("worker_url"):
        base = cfg["worker_url"]
        try:
            req = urlrequest.Request(base.rstrip("/") + "/healthz", headers={"User-Agent": f"hexphish-cli/{__version__}"})
            with urlrequest.urlopen(req, timeout=8) as resp:
                body = resp.read().strip()
                checks.append(Check("worker", "ok" if body == b"ok" else "warn", f"{base} → {body.decode('utf-8', 'replace')[:40]}"))
        except Exception as exc:
            checks.append(Check("worker", "fail", f"{base} unreachable: {exc}"))
        if cfg.get("ingest_token"):
            try:
                code, _ = _probe_ingest(base, cfg["ingest_token"])
                if code == 400:
                    checks.append(Check("ingest auth", "ok", "token accepted (probe rejected as invalid JSON, no event stored)"))
                elif code == 401:
                    checks.append(Check("ingest auth", "fail", "INGEST_TOKEN rejected — check Worker secret and config"))
                else:
                    checks.append(Check("ingest auth", "warn", f"unexpected HTTP {code}"))
            except Exception as exc:
                checks.append(Check("ingest auth", "warn", f"probe failed: {exc}"))
        if cfg.get("admin_token"):
            try:
                status, _, _ = http_request(base.rstrip("/") + "/api/events?limit=1", token=cfg["admin_token"], timeout=10)
                checks.append(Check("admin auth", "ok" if status == 200 else "warn", f"HTTP {status}"))
            except urlerror.HTTPError as exc:
                checks.append(Check("admin auth", "fail" if exc.code == 401 else "warn", f"HTTP {exc.code}"))
                try:
                    exc.close()
                except Exception:
                    pass
            except Exception as exc:
                checks.append(Check("admin auth", "warn", str(exc)))
    else:
        checks.append(Check("worker", "fail", "worker_url not set"))

    for binary, level, hint in [
        ("git", "warn", "needed to clone PyPhisher"),
        ("php", "warn", "PyPhisher local PHP server needs php"),
        ("ssh", "warn", "PyPhisher SSH tunnel needs openssh"),
        ("cloudflared", "ok", "tunnel binary for PyPhisher"),
    ]:
        found = shutil.which(binary)
        checks.append(Check(binary, "ok" if found else level, found or f"not found — {hint}"))

    pyphisher_dir = Path(args.pyphisher_dir).expanduser()
    if (pyphisher_dir / "pyphisher.py").is_file():
        text = (pyphisher_dir / "pyphisher.py").read_text(encoding="utf-8", errors="replace")
        patched = "# >>> HEXPHISH BRIDGE >>>" in text
        checks.append(Check("pyphisher", "ok", f"{pyphisher_dir.resolve()} ({'patched' if patched else 'not patched — hooks off'})"))
        if not patched:
            checks.append(Check("pyphisher hooks", "warn", "run 'hexphish integrate' or use 'hexphish daemon'"))
    else:
        checks.append(Check("pyphisher", "warn", f"{pyphisher_dir} not found — run 'hexphish run' or 'hexphish integrate --clone'"))

    try:
        q = Queue(cfg["queue_path"])
        stats = q.stats()
        checks.append(Check("queue", "ok" if stats["failing"] == 0 else "warn", f"pending={stats['pending']} sent={stats['sent']} failing={stats['failing']}"))
    except Exception as exc:
        checks.append(Check("queue", "warn", f"cannot open queue: {exc}"))

    icons = {"ok": paint("✓", "32"), "warn": paint("!", "33"), "fail": paint("✗", "31"), "skip": paint("-", "90")}
    print()
    print(paint("HexPhish doctor", "1"))
    print(paint("-" * 62, "90"))
    for check in checks:
        print(f" {icons.get(check.status, '?')} {check.name:<15} {check.status.upper():<5} {check.detail}")
    print()
    failures = sum(1 for c in checks if c.status == "fail")
    warnings = sum(1 for c in checks if c.status == "warn")
    if failures:
        err(f"{failures} check(s) failed, {warnings} warning(s) — fix the items marked ✗ above.")
        return 1
    ok(f"All critical checks passed ({warnings} warning(s)).")
    return 0


def cmd_websites(args) -> int:
    target_dir = Path(args.pyphisher_dir).expanduser()
    if not (target_dir / "pyphisher.py").is_file():
        raise IntegrationError(
            f"pyphisher.py not found in {target_dir} — run 'hexphish run' or clone PyPhisher first"
        )
    try:
        result = ensure_websites(
            target_dir,
            sites_dir=args.sites_dir or None,
            log=lambda message: print(message, flush=True),
            force=args.force,
        )
    except SitesError as exc:
        raise IntegrationError(str(exc)) from exc
    if result.get("skipped"):
        ok(f"Website templates already ready: {result['templates']} templates in {result['sites_dir']}")
    else:
        ok(f"Website templates ready: {result['templates']} templates in {result['sites_dir']}")
    return 0


def cmd_run(args) -> int:
    cfg_path = find_config(args.config)
    cfg = resolve_cfg(args)
    target_dir = Path(args.pyphisher_dir).expanduser()
    worker_url = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"),
                               "Run 'hexphish init --worker-url https://<worker>.workers.dev --ingest-token <token>' first.")
    ingest_token = require_value("ingest_token", pick(args.ingest_token, cfg, "ingest_token"),
                                 "Set ingest_token in hexphish.json or pass --ingest-token.")
    plan = {
        "pyphisher_dir": str(target_dir.resolve()),
        "worker_url": worker_url,
        "campaign": pick(args.campaign, cfg, "campaign"),
        "target": pick(args.target, cfg, "target"),
        "mode": "daemon" if args.no_patch else "patched",
    }
    if args.dry_run:
        info("Dry run — nothing was started:")
        for key, value in plan.items():
            print(f"    {key}: {value or '-'}")
        return 0

    if not (target_dir / "pyphisher.py").is_file():
        target_dir.parent.mkdir(parents=True, exist_ok=True)
        info(f"Cloning {args.repo} → {target_dir}")
        if subprocess.call(["git", "clone", "--depth", "1", args.repo, str(target_dir)]) != 0:
            raise IntegrationError("git clone failed — check the repo URL and network")

    # Install/refresh the bridge and cloud config (also patches waiter() unless --no-patch).
    if not args.skip_integrate:
        info("Configuring PyPhisher integration…")
        result = integrate(
            target_dir, worker_url=worker_url, ingest_token=ingest_token,
            campaign=plan["campaign"], target=plan["target"],
            source=pick(args.source, cfg, "source") or "pyphisher",
            admin_token=pick(args.admin_token, cfg, "admin_token"),
            patch=not args.no_patch,
        )
        ok(f"Bridge ready: {result['bridge']}")
    # Prepare PyPhisher website templates (works around upstream's missing v2.1 asset).
    if not getattr(args, "skip_sites", False) and (target_dir / "files" / "version.txt").is_file():
        try:
            sites_result = ensure_websites(target_dir, log=lambda message: print(message, flush=True))
            if not sites_result.get("skipped"):
                ok(f"Website templates ready: {sites_result['templates']} templates")
        except SitesError as exc:
            warn(f"Website templates not prepared: {exc}")
            info("PyPhisher will try its own download (may fail if the upstream asset is missing).")
    cloud_cfg = target_dir / "files" / "cloud.json"
    env = os.environ.copy()
    env["HEXPHISH_CONFIG"] = str(cloud_cfg)

    stop = threading.Event()
    daemon_state: dict = {}

    def watcher() -> None:
        from .daemon import run_daemon

        def log(message: str) -> None:
            print(f"  {message}", flush=True)

        try:
            daemon_state["result"] = run_daemon(
                target_dir, config_path=str(cloud_cfg), interval=0.5, stop_event=stop, log=log
            )
        except Exception as exc:  # pragma: no cover - runtime safeguard
            daemon_state["error"] = str(exc)

    thread = None
    if args.no_patch:
        thread = threading.Thread(target=watcher, name="hexphish-watcher", daemon=True)
        thread.start()
        info("Watcher daemon started (zero-edit mode).")

    cmd = [sys.executable, "pyphisher.py", "--noupdate"]
    info(f"Starting PyPhisher in {target_dir} …")
    if not args.daemon_only:
        try:
            proc = subprocess.Popen(cmd, cwd=str(target_dir), env=env)
            code = proc.wait()
        except KeyboardInterrupt:
            stop.set()
            if thread:
                thread.join(timeout=3)
            print()
            info("Stopped by user.")
            return 130
        except FileNotFoundError as exc:
            raise IntegrationError(f"Could not start PyPhisher: {exc}")
        stop.set()
        if thread:
            thread.join(timeout=5)
        if daemon_state.get("error"):
            warn(f"Watcher error: {daemon_state['error']}")
        return int(code)
    # --daemon-only: keep the watcher alive on its own
    try:
        while thread and thread.is_alive():
            thread.join(timeout=0.5)
    except KeyboardInterrupt:
        stop.set()
        print()
        return 130
    return 0


def cmd_qr(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"),
                         "Pass --worker-url or run 'hexphish init'.")
    campaign = pick(args.campaign, cfg, "campaign")
    target = pick(args.target, cfg, "target")
    links = build_links(base, campaign, target)
    link = links["login"] if args.tool == "login" else (links["pixel"] if args.tool == "pixel" else links["click"])
    if args.pretty and campaign:
        link = base.rstrip("/") + "/c/" + urlparse.quote(campaign, safe="") + ("/" + urlparse.quote(target, safe="") if target else "")
    qr_api = "https://api.qrserver.com/v1/create-qr-code/?size=600x600&margin=12&data=" + urlparse.quote(link, safe="")
    print()
    info(f"Link : {link}")
    info(f"QR   : {qr_api}")
    if args.output:
        out = Path(args.output).expanduser()
        if out.suffix.lower() != ".png":
            out = out.with_suffix(".png")
        try:
            with urlrequest.urlopen(urlrequest.Request(qr_api, headers={"User-Agent": f"hexphish-cli/{__version__}"}), timeout=20) as resp:
                data = resp.read()
            out.write_bytes(data)
            ok(f"Saved QR image ({len(data)} bytes) → {out.resolve()}")
        except Exception as exc:
            err(f"Could not download QR image: {exc}")
            return 1
    return 0


def cmd_campaigns(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
    token = require_value("admin_token", pick(args.admin_token, cfg, "admin_token"), "Set admin_token in config or pass --admin-token.")
    action = args.action
    if action == "list":
        status, body, _ = http_request(base.rstrip("/") + "/api/campaigns", token=token, timeout=20)
        data = json.loads(body.decode("utf-8"))
        if args.json:
            print(json.dumps(data, indent=2, ensure_ascii=False))
            return 0
        campaigns = data.get("campaigns", [])
        if not campaigns:
            warn("No campaigns yet. Create one with: hexphish campaigns create --name payroll-q1")
            return 0
        for c in campaigns:
            stats = c.get("stats", {})
            print()
            print(paint(f"{c['name']}", "1;36") + ("  (paused)" if not c.get("active") else "") + ("  [expired]" if c.get("expired") else ""))
            print(f"    link   : {c.get('link') or base.rstrip('/') + '/c/' + urlparse.quote(c['name'], safe='')}")
            print(f"    targets: {c.get('targets', 0)} · opens={stats.get('open', 0)} clicks={stats.get('click', 0)} creds={stats.get('credential', 0)} otp={stats.get('otp', 0)}")
            if c.get("description"):
                print(f"    desc   : {c['description']}")
            if c.get("redirect_url"):
                print(f"    redirect: {c['redirect_url']}")
            print(f"    ingest : {c.get('ingest_token') or '-'}")
        print()
        return 0
    if action == "create":
        payload = {
            "name": args.name,
            "description": args.description or "",
            "redirect_url": args.redirect_url or "",
            "expires_at": args.expires_at or "",
            "max_clicks": args.max_clicks or 0,
            "one_time": bool(args.one_time),
            "otp_mode": bool(args.otp_mode),
            "template": args.template or "",
            "active": not args.inactive,
        }
        status, body, _ = http_request(base.rstrip("/") + "/api/campaigns", method="POST", token=token, json_body=payload, timeout=20)
        data = json.loads(body.decode("utf-8"))
        ok(f"Campaign ready: {data['campaign']['name']}")
        info(f"Link: {base.rstrip('/')}/c/{urlparse.quote(data['campaign']['name'], safe='')}")
        info(f"Per-campaign ingest token: {data['campaign'].get('ingest_token') or '-'}")
        return 0
    if action == "delete":
        name = require_value("name", args.name or "", "Pass --name <campaign>.")
        status, body, _ = http_request(base.rstrip("/") + "/api/campaigns/" + urlparse.quote(name, safe=""), method="DELETE", token=token, timeout=20)
        data = json.loads(body.decode("utf-8"))
        ok(f"Deleted campaign '{name}' (targets removed: {data.get('deleted', 0)})")
        return 0
    raise IntegrationError("unknown action; use list, create or delete")


def cmd_stats(args) -> int:
    cfg = resolve_cfg(args)
    base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
    token = require_value("admin_token", pick(args.admin_token, cfg, "admin_token"), "Set admin_token in config or pass --admin-token.")
    params = {}
    if args.campaign:
        params["campaign"] = args.campaign
    if args.days:
        params["days"] = str(args.days)
    url = base.rstrip("/") + "/api/analytics" + ("?" + urlparse.urlencode(params) if params else "")
    status, body, _ = http_request(url, token=token, timeout=20)
    data = json.loads(body.decode("utf-8"))
    if args.json:
        print(json.dumps(data, indent=2, ensure_ascii=False))
        return 0
    totals = data.get("totals", {})
    funnel = data.get("funnel", {})
    print()
    info(f"Range: {data.get('range')} · campaign: {data.get('campaign')}")
    info(f"Events: total={totals.get('total', 0)} creds={totals.get('credential', 0)} otp={totals.get('otp', 0)} clicks={totals.get('click', 0)} opens={totals.get('open', 0)} visits={totals.get('visit', 0)}")
    opens = funnel.get("opens", 0)
    conv = f"{(funnel.get('credentials', 0) / opens * 100):.1f}%" if opens else "-"
    info(f"Funnel: targets={funnel.get('targets', 0)} opens={opens} clicks={funnel.get('clicks', 0)} creds={funnel.get('credentials', 0)} otp={funnel.get('otp', 0)} · open→cred {conv}")
    for title, key, label in [("Top countries", "countries", "country"), ("Browsers", "browsers", "browser"), ("Devices", "devices", "device"), ("Variants", "variants", "variant")]:
        rows = data.get(key) or []
        if rows:
            print(f"  {paint(title, '36')}: " + ", ".join(f"{r.get(label) or '(none)'}={r.get('n')}" for r in rows[:6]))
    print()
    return 0


def cmd_telegram(args) -> int:
    bot_token = (args.bot_token or os.environ.get("TELEGRAM_BOT_TOKEN") or "").strip()
    if not bot_token:
        raise IntegrationError("Telegram bot token missing. Pass --bot-token or export TELEGRAM_BOT_TOKEN.")
    cfg = resolve_cfg(args)
    action = args.action
    if action == "info":
        status, body, _ = http_request(f"https://api.telegram.org/bot{bot_token}/getWebhookInfo", timeout=20)
        print(json.dumps(json.loads(body.decode("utf-8")), indent=2, ensure_ascii=False))
        return 0
    if action == "delete":
        status, body, _ = http_request(f"https://api.telegram.org/bot{bot_token}/deleteWebhook", method="POST", json_body={}, timeout=20)
        print(json.dumps(json.loads(body.decode("utf-8")), indent=2, ensure_ascii=False))
        return 0
    if action == "set":
        base = require_value("worker_url", pick(args.worker_url, cfg, "worker_url"), "Set worker_url in config or pass --worker-url.")
        payload = {"url": base.rstrip("/") + "/telegram/webhook", "allowed_updates": ["message", "edited_message"]}
        secret = (args.secret or os.environ.get("TELEGRAM_WEBHOOK_SECRET") or "").strip()
        if secret:
            payload["secret_token"] = secret
        status, body, _ = http_request(f"https://api.telegram.org/bot{bot_token}/setWebhook", method="POST", json_body=payload, timeout=20)
        data = json.loads(body.decode("utf-8"))
        if data.get("ok"):
            ok(f"Telegram webhook set → {payload['url']}")
            if not secret:
                warn("No TELEGRAM_WEBHOOK_SECRET provided — set it on the Worker and re-run with --secret for verified calls.")
        else:
            err(f"Telegram rejected the webhook: {data}")
            return 1
        return 0
    raise IntegrationError("unknown action; use set, info or delete")


# ---------------------------------------------------------------- parser


def build_parser() -> argparse.ArgumentParser:
    common = argparse.ArgumentParser(add_help=False)
    common.add_argument("--config", "-c", help="Path to hexphish.json / cloud.json")

    parser = argparse.ArgumentParser(
        prog="hexphish",
        description="HexPhish — cloud-connected phishing simulation framework with Cloudflare Workers + D1 and PyPhisher integration.",
        epilog=f"Docs: {__repo__}",
    )
    parser.add_argument("--version", action="version", version=f"HexPhish {__version__}")
    sub = parser.add_subparsers(dest="command")

    p = sub.add_parser("init", parents=[common], help="Create a hexphish.json config file")
    p.add_argument("--worker-url", help="https://<worker>.workers.dev")
    p.add_argument("--ingest-token", help="INGEST_TOKEN secret (write-only ingest)")
    p.add_argument("--admin-token", help="ADMIN_TOKEN secret (dashboard/export)")
    p.add_argument("--campaign", help="Default campaign label")
    p.add_argument("--target", help="Default target label")
    p.add_argument("--source", default="pyphisher", help="Source label recorded in the cloud (default: pyphisher)")
    p.add_argument("--output", "-o", help="Output config path (default: ./hexphish.json)")
    p.add_argument("--force", action="store_true", help="Overwrite an existing config")
    p.set_defaults(func=cmd_init)

    p = sub.add_parser("link", parents=[common], help="Generate tracked links for a campaign/target")
    p.add_argument("--worker-url")
    p.add_argument("--campaign")
    p.add_argument("--target", default="")
    p.set_defaults(func=cmd_link)

    p = sub.add_parser("targets", parents=[common], help="Generate per-target tracked links from a CSV of emails/labels")
    p.add_argument("csv", help="CSV file with one target per row (email or label)")
    p.add_argument("--worker-url")
    p.add_argument("--campaign")
    p.add_argument("--output", "-o", default="links.csv")
    p.set_defaults(func=cmd_targets)

    p = sub.add_parser("daemon", parents=[common], help="Watch PyPhisher capture files and sync to cloud (no patch needed)")
    p.add_argument("--pyphisher-dir", default="./pyphisher", help="PyPhisher checkout directory (default: ./pyphisher)")
    p.add_argument("--interval", type=float, default=0.5, help="Poll interval in seconds (default: 0.5)")
    p.add_argument("--once", action="store_true", help="Scan once, flush, and exit")
    p.set_defaults(func=cmd_daemon)

    p = sub.add_parser("integrate", parents=[common], help="Install the bridge + patch a PyPhisher checkout (or --revert)")
    p.add_argument("--pyphisher-dir", default="./pyphisher", help="PyPhisher checkout directory (default: ./pyphisher)")
    p.add_argument("--worker-url")
    p.add_argument("--ingest-token")
    p.add_argument("--admin-token")
    p.add_argument("--campaign")
    p.add_argument("--target")
    p.add_argument("--source", default="pyphisher")
    p.add_argument("--clone", action="store_true", help="Clone PyPhisher into --pyphisher-dir if missing")
    p.add_argument("--repo", default="https://github.com/KasRoudra2/PyPhisher.git", help="Git URL used with --clone")
    p.add_argument("--no-patch", action="store_true", help="Only install bridge/config; use the daemon for syncing")
    p.add_argument("--revert", action="store_true", help="Restore pyphisher.py from backup and remove the bridge & hooks")
    p.set_defaults(func=cmd_integrate)

    p = sub.add_parser("deploy", parents=[common], help="Deploy the Cloudflare Worker + D1 from this repo")
    p.add_argument("--api-token", help="Cloudflare API token (or CLOUDFLARE_API_TOKEN)")
    p.add_argument("--account-id", help="Cloudflare account id (or CLOUDFLARE_ACCOUNT_ID)")
    p.add_argument("--admin-token", help="Dashboard password secret")
    p.add_argument("--ingest-token", help="Ingest secret (optional)")
    p.add_argument("--keep-local", action="store_true", help="Run in the repo's cloudflare dir instead of a temp copy")
    p.set_defaults(func=cmd_deploy)

    p = sub.add_parser("status", parents=[common], help="Show config, queue stats and worker connectivity")
    p.set_defaults(func=cmd_status)

    p = sub.add_parser("events", parents=[common], help="Show latest captured events from the cloud")
    p.add_argument("--worker-url")
    p.add_argument("--admin-token")
    p.add_argument("--limit", type=int, default=50)
    p.add_argument("--kind", choices=["credential", "otp", "click", "open", "visit", "fp"])
    p.add_argument("--campaign")
    p.add_argument("--source")
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_events)

    p = sub.add_parser("export", parents=[common], help="Download captures (CSV or JSON) from the cloud")
    p.add_argument("--worker-url")
    p.add_argument("--admin-token")
    p.add_argument("--format", default="csv", choices=["csv", "json"])
    p.add_argument("--output", "-o")
    p.set_defaults(func=cmd_export)

    p = sub.add_parser("clear", parents=[common], help="Delete all cloud events (requires --yes)")
    p.add_argument("--worker-url")
    p.add_argument("--admin-token")
    p.add_argument("--yes", action="store_true")
    p.set_defaults(func=cmd_clear)

    p = sub.add_parser("version", help="Show version")
    p.set_defaults(func=cmd_version)


    p = sub.add_parser("doctor", parents=[common], help="Check config, Worker connectivity, tokens, binaries and PyPhisher setup")
    p.add_argument("--pyphisher-dir", default="./pyphisher")
    p.add_argument("--offline", action="store_true", help="Skip network probes")
    p.set_defaults(func=cmd_doctor)

    p = sub.add_parser("websites", parents=[common], help="Download/prepare PyPhisher website templates (~/.websites)")
    p.add_argument("--pyphisher-dir", default="./pyphisher")
    p.add_argument("--sites-dir", default="", help="Override template directory (default: ~/.websites)")
    p.add_argument("--force", action="store_true", help="Re-download even if templates are already present")
    p.set_defaults(func=cmd_websites)

    p = sub.add_parser("run", parents=[common], help="One command: clone/configure PyPhisher, start tunnel app and sync captures")
    p.add_argument("--pyphisher-dir", default="./pyphisher")
    p.add_argument("--worker-url")
    p.add_argument("--ingest-token")
    p.add_argument("--admin-token")
    p.add_argument("--campaign")
    p.add_argument("--target")
    p.add_argument("--source", default="pyphisher")
    p.add_argument("--repo", default="https://github.com/KasRoudra2/PyPhisher.git")
    p.add_argument("--no-patch", action="store_true", help="Do not edit pyphisher.py; run the watcher daemon instead")
    p.add_argument("--skip-integrate", action="store_true", help="Reuse existing files/cloud.json and bridge")
    p.add_argument("--skip-sites", action="store_true", help="Do not prepare PyPhisher website templates")
    p.add_argument("--daemon-only", action="store_true", help="Only run the watcher daemon (requires --no-patch)")
    p.add_argument("--dry-run", action="store_true", help="Print the plan and exit")
    p.set_defaults(func=cmd_run)

    p = sub.add_parser("qr", parents=[common], help="Generate a QR code link/image for a tracked link")
    p.add_argument("--worker-url")
    p.add_argument("--campaign")
    p.add_argument("--target", default="")
    p.add_argument("--tool", choices=["click", "login", "pixel"], default="click")
    p.add_argument("--pretty", action="store_true", help="Use /c/<campaign>/<target> pretty URL")
    p.add_argument("--output", "-o", help="Download the QR PNG to this path")
    p.set_defaults(func=cmd_qr)

    p = sub.add_parser("campaigns", parents=[common], help="Manage cloud campaigns (list/create/delete)")
    p.add_argument("action", choices=["list", "create", "delete"])
    p.add_argument("--worker-url")
    p.add_argument("--admin-token")
    p.add_argument("--name")
    p.add_argument("--description")
    p.add_argument("--redirect-url")
    p.add_argument("--expires-at", help="ISO datetime or YYYY-MM-DD")
    p.add_argument("--max-clicks", type=int, default=0)
    p.add_argument("--one-time", action="store_true")
    p.add_argument("--otp-mode", action="store_true")
    p.add_argument("--template", choices=["", "oauth", "custom"])
    p.add_argument("--inactive", action="store_true")
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_campaigns)

    p = sub.add_parser("stats", parents=[common], help="Show funnel, breakdowns and conversion from the cloud analytics API")
    p.add_argument("--worker-url")
    p.add_argument("--admin-token")
    p.add_argument("--campaign")
    p.add_argument("--days", type=int, default=0)
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_stats)

    p = sub.add_parser("telegram", parents=[common], help="Manage the Telegram bot webhook (set/info/delete)")
    p.add_argument("action", choices=["set", "info", "delete"])
    p.add_argument("--worker-url")
    p.add_argument("--bot-token")
    p.add_argument("--secret", help="TELEGRAM_WEBHOOK_SECRET value (or env)")
    p.set_defaults(func=cmd_telegram)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    if not getattr(args, "command", None):
        print_banner()
        parser.print_help()
        return 0
    try:
        return int(args.func(args) or 0)
    except IntegrationError as exc:
        err(str(exc))
        return 1
    except urlerror.HTTPError as exc:
        detail = ""
        try:
            detail = exc.read().decode("utf-8", "replace")[:300]
        except Exception:
            pass
        err(f"HTTP {exc.code} {exc.reason} {detail}".strip())
        return 1
    except urlerror.URLError as exc:
        err(f"Network error: {exc.reason}")
        return 1
    except KeyboardInterrupt:
        print()
        return 130


if __name__ == "__main__":
    raise SystemExit(main())
