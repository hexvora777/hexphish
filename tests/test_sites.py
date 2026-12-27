"""Tests for PyPhisher website template provisioning."""
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from hexphish.sites import (  # noqa: E402
    SitesError,
    ensure_websites,
    generate_templates,
    install_zip,
)


def make_zip(path: Path, files: dict[str, str], wrap: str = "") -> Path:
    with zipfile.ZipFile(path, "w") as zf:
        prefix = wrap.rstrip("/") + "/" if wrap else ""
        for name, content in files.items():
            zf.writestr(prefix + name, content)
    return path


class SitesTests(unittest.TestCase):
    def test_generate_templates_groups_otp_folders(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for folder in ("amazon", "amazon_otp", "foo-bar", "lonely_otp", "notes_dir"):
                (root / folder).mkdir()
            (root / "amazon" / "index.php").write_text("<html>")
            (root / "amazon_otp" / "index.php").write_text("<html>")
            (root / "foo-bar" / "index.html").write_text("<html>")
            (root / "lonely_otp" / "index.php").write_text("<html>")
            (root / "notes_dir" / "readme.txt").write_text("no index")
            templates = generate_templates(root)
            by_folder = {t["folder"]: t for t in templates}
            self.assertEqual(set(by_folder), {"amazon", "foo-bar", "lonely_otp"})
            self.assertEqual(by_folder["amazon"]["otp_folder"], "amazon_otp")
            self.assertEqual(by_folder["amazon"]["name"], "Amazon")
            self.assertEqual(by_folder["lonely_otp"]["name"], "Lonely OTP")
            self.assertNotIn("otp_folder", by_folder["lonely_otp"])

    def test_install_zip_generates_missing_templates_json(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            archive = make_zip(
                tmp_path / "websites.zip",
                {
                    "version.txt": "1.8",
                    "amazon/index.php": "<html>a</html>",
                    "amazon_otp/index.php": "<html>otp</html>",
                    "github/index.html": "<html>g</html>",
                },
            )
            sites_dir = tmp_path / "sites"
            sites_dir.mkdir()
            (sites_dir / "stale.txt").write_text("old")
            result = install_zip(archive, sites_dir, py_version="2.1")
            self.assertEqual(result["templates"], 2)
            self.assertEqual(result["version"], "2.1")
            self.assertEqual(result["archive_version"], "1.8")
            self.assertFalse((sites_dir / "stale.txt").exists())
            self.assertEqual((sites_dir / "version.txt").read_text().strip(), "2.1")
            data = json.loads((sites_dir / "templates.json").read_text())
            amazon = next(t for t in data if t["folder"] == "amazon")
            self.assertEqual(amazon["otp_folder"], "amazon_otp")

    def test_install_zip_handles_wrapped_root(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            archive = make_zip(
                tmp_path / "websites.zip",
                {"amazon/index.php": "<html>a</html>", "version.txt": "1.8"},
                wrap="websites",
            )
            sites_dir = tmp_path / "sites"
            result = install_zip(archive, sites_dir, py_version="2.1")
            self.assertEqual(result["templates"], 1)
            self.assertTrue((sites_dir / "amazon" / "index.php").is_file())

    def test_install_zip_rejects_bad_archives(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            bad = tmp_path / "bad.zip"
            bad.write_text("Not Found")
            with self.assertRaises(SitesError):
                install_zip(bad, tmp_path / "sites")
            empty = make_zip(tmp_path / "empty.zip", {"readme.txt": "nothing"})
            with self.assertRaises(SitesError):
                install_zip(empty, tmp_path / "sites")

    def test_ensure_websites_skips_when_current(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            pp = tmp_path / "pyphisher"
            (pp / "files").mkdir(parents=True)
            (pp / "files" / "version.txt").write_text("2.1\n")
            sites = tmp_path / "sites"
            archive = make_zip(
                tmp_path / "websites.zip",
                {"amazon/index.php": "<html>a</html>", "version.txt": "1.8"},
            )
            install_zip(archive, sites, py_version="2.1")
            result = ensure_websites(pp, sites_dir=sites, log=lambda _m: None)
            self.assertTrue(result["skipped"])
            self.assertEqual(result["templates"], 1)
            self.assertEqual(result["version"], "2.1")


if __name__ == "__main__":
    unittest.main()
