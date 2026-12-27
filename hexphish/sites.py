"""PyPhisher website template provisioning.

Upstream PyPhisher v2.1 points at a ``websites.zip`` release asset that does not
exist (the only published asset is v1.8 and it has no ``templates.json``).
This module downloads whichever release asset is actually available, extracts it
into ``~/.websites``, generates ``templates.json`` when missing and stamps
``version.txt`` with the PyPhisher version so upstream skips its broken download.

Author: hexvora777
"""
from __future__ import annotations

import json
import shutil
import tempfile
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

RELEASES_API = "https://api.github.com/repos/KasRoudra2/PyPhisher/releases?per_page=20"
RELEASES_PAGE = "https://github.com/KasRoudra2/PyPhisher/releases/download"
FALLBACK_URL = f"{RELEASES_PAGE}/v1.8/websites.zip"


class SitesError(RuntimeError):
    pass


def _version_tuple(value: str) -> tuple[int, ...]:
    parts = []
    for piece in str(value or "").strip().lstrip("vV").split("."):
        try:
            parts.append(int(piece))
        except ValueError:
            break
    return tuple(parts)


def pyphisher_version(pyphisher_dir: str | Path) -> str:
    path = Path(pyphisher_dir).expanduser() / "files" / "version.txt"
    try:
        return path.read_text(encoding="utf-8").strip()
    except OSError:
        return ""


def _valid_templates(path: Path) -> bool:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return False
    return isinstance(data, list) and any(
        isinstance(item, dict) and item.get("name") and item.get("folder") for item in data
    )


def _has_index(folder: Path) -> bool:
    return (folder / "index.php").is_file() or (folder / "index.html").is_file()


def _display_name(folder: str) -> str:
    words = []
    for word in folder.replace("-", "_").split("_"):
        if not word:
            continue
        lower = word.lower()
        if lower in {"otp", "id", "pin", "otp2"}:
            words.append(lower.upper())
        else:
            words.append(word.capitalize())
    return " ".join(words) or folder


def generate_templates(sites_dir: str | Path) -> list[dict]:
    """Build a v2.1-compatible templates.json list from template folders."""
    root = Path(sites_dir)
    folders = sorted(
        p.name for p in root.iterdir() if p.is_dir() and _has_index(p)
    ) if root.is_dir() else []
    otp_map = {name[:-4]: name for name in folders if name.endswith("_otp") and name[:-4] in folders}
    templates: list[dict] = []
    for name in folders:
        if name in otp_map.values():
            continue  # merged into its base template as otp_folder
        entry = {"name": _display_name(name), "folder": name}
        if name in otp_map:
            entry["otp_folder"] = otp_map[name]
        templates.append(entry)
    return templates


def _safe_extract(archive: zipfile.ZipFile, destination: Path) -> None:
    dest = destination.resolve()
    for member in archive.infolist():
        if member.filename.startswith("__MACOSX/"):
            continue
        target = (dest / member.filename).resolve()
        if dest != target and dest not in target.parents:
            raise SitesError(f"unsafe path in archive: {member.filename}")
        archive.extract(member, dest)


def install_zip(zip_path: str | Path, sites_dir: str | Path, py_version: str = "") -> dict:
    """Extract a websites.zip into sites_dir and ensure templates.json/version.txt."""
    zip_path = Path(zip_path)
    sites_dir = Path(sites_dir)
    if not zipfile.is_zipfile(zip_path):
        raise SitesError("downloaded file is not a zip archive")
    sites_dir.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".websites-", dir=str(sites_dir.parent)))
    try:
        with zipfile.ZipFile(zip_path) as archive:
            bad = archive.testzip()
            if bad is not None:
                raise SitesError(f"corrupt zip entry: {bad}")
            _safe_extract(archive, staging)
        root = staging
        # Some archives wrap everything in a single top-level directory.
        entries = [p for p in root.iterdir() if not p.name.startswith("__MACOSX")]
        if len(entries) == 1 and entries[0].is_dir() and not _has_index(entries[0]):
            root = entries[0]
        templates = generate_templates(root)
        if not templates:
            raise SitesError("archive does not contain any PyPhisher templates")
        templates_file = root / "templates.json"
        if not _valid_templates(templates_file):
            templates_file.write_text(json.dumps(templates, indent=2) + "\n", encoding="utf-8")
        else:
            templates = json.loads(templates_file.read_text(encoding="utf-8"))
        archive_version = ""
        try:
            archive_version = (root / "version.txt").read_text(encoding="utf-8").strip()
        except OSError:
            pass
        target_version = py_version or archive_version or "0"
        (root / "version.txt").write_text(target_version + "\n", encoding="utf-8")
        if sites_dir.exists():
            shutil.rmtree(sites_dir)
        shutil.move(str(root), str(sites_dir))
        if staging.exists():  # root was a nested subdir
            shutil.rmtree(staging, ignore_errors=True)
        return {
            "sites_dir": str(sites_dir),
            "templates": len(templates),
            "version": target_version,
            "archive_version": archive_version,
        }
    except Exception:
        shutil.rmtree(staging, ignore_errors=True)
        raise


def candidate_urls(py_version: str = "") -> list[str]:
    """Release asset URLs to try, direct version first then available releases."""
    urls: list[str] = []
    if py_version:
        urls.append(f"{RELEASES_PAGE}/v{py_version.lstrip('v')}/websites.zip")
    request = urllib.request.Request(RELEASES_API, headers={"User-Agent": "hexphish", "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(request, timeout=20) as resp:
            releases = json.loads(resp.read().decode("utf-8"))
    except Exception:
        releases = []
    if isinstance(releases, list):
        for release in releases:
            if not isinstance(release, dict):
                continue
            for asset in release.get("assets") or []:
                if asset.get("name") == "websites.zip" and asset.get("browser_download_url"):
                    url = asset["browser_download_url"]
                    if url not in urls:
                        urls.append(url)
    if FALLBACK_URL not in urls:
        urls.append(FALLBACK_URL)
    return urls


def _download(url: str, destination: Path, log, timeout: int = 60) -> int:
    request = urllib.request.Request(url, headers={"User-Agent": "hexphish"})
    with urllib.request.urlopen(request, timeout=timeout) as resp, open(destination, "wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        done = 0
        last_pct = -1
        while True:
            chunk = resp.read(64 * 1024)
            if not chunk:
                break
            out.write(chunk)
            done += len(chunk)
            if total:
                pct = int(done * 100 / total)
                if pct >= last_pct + 20 or pct == 100:
                    last_pct = pct
                    log(f"  downloading templates… {pct}% ({done // 1024} KB)")
        return done


def ensure_websites(pyphisher_dir: str | Path, sites_dir: str | Path | None = None,
                    log=print, force: bool = False) -> dict:
    """Make sure ~/.websites has valid templates for the PyPhisher checkout."""
    sites_dir = Path(sites_dir).expanduser() if sites_dir else (Path.home() / ".websites")
    version = pyphisher_version(pyphisher_dir)
    templates_file = sites_dir / "templates.json"
    installed = ""
    try:
        installed = (sites_dir / "version.txt").read_text(encoding="utf-8").strip()
    except OSError:
        pass
    if not force and _valid_templates(templates_file) and installed and (
        not version or _version_tuple(installed) >= _version_tuple(version)
    ):
        templates = json.loads(templates_file.read_text(encoding="utf-8"))
        return {"status": "ok", "skipped": True, "sites_dir": str(sites_dir),
                "templates": len(templates), "version": installed}

    errors: list[str] = []
    for url in candidate_urls(version):
        log(f"[*] Downloading PyPhisher website templates: {url}")
        tmp_dir = Path(tempfile.mkdtemp(prefix="hexphish-sites-"))
        zip_path = tmp_dir / "websites.zip"
        try:
            _download(url, zip_path, log)
            result = install_zip(zip_path, sites_dir, version)
            result["status"] = "ok"
            result["skipped"] = False
            result["source"] = url
            log(f"[✓] Website templates ready: {result['templates']} templates → {sites_dir}")
            return result
        except urllib.error.HTTPError as exc:
            errors.append(f"{url} → HTTP {exc.code}")
            log(f"  unavailable (HTTP {exc.code}), trying next source…")
        except Exception as exc:  # network errors, bad zip, etc.
            errors.append(f"{url} → {exc}")
            log(f"  failed ({exc}), trying next source…")
        finally:
            shutil.rmtree(tmp_dir, ignore_errors=True)
    raise SitesError("Could not prepare PyPhisher website templates: " + "; ".join(errors[-3:]))
