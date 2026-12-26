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
import sys
import tempfile
from pathlib import Path
from urllib import error as urlerror
from urllib import parse as urlparse
from urllib import request as urlrequest

from . import __author__, __repo__, __version__
from .bridge import Bridge, load_config, VERSION as BRIDGE_VERSION
from .daemon import run_daemon
from .patcher import IntegrationError, integrate, revert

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
    info(f"Creds={stats.get('credential', 0)} Clicks={stats.get('click', 0)} Opens={stats.get('open', 0)} Visits={stats.get('visit', 0)} Total={stats.get('total', 0)}")
    if not events:
        warn("No events yet.")
        return 0

    def clip(value, width):
        text = str(value or "").replace("\n", " ").replace("\r", " ")
        return text if len(text) <= width else text[: width - 1] + "…"

    header = ("ID", "TIME", "KIND", "SOURCE", "CAMPAIGN", "USERNAME", "PASSWORD", "IP")
    rows = [
        (
            str(e.get("id", "")),
            clip(e.get("created_at", ""), 19),
            clip(e.get("kind", ""), 10),
            clip(e.get("source") or "worker", 10),
            clip(e.get("campaign", ""), 14),
            clip(e.get("username", ""), 26),
            clip(e.get("password", ""), 24),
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
    p.add_argument("--kind", choices=["credential", "click", "open", "visit"])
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
