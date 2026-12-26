"""End-to-end CLI tests against the mock worker."""
import contextlib
import io
import json
import os
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from hexphish import cli  # noqa: E402
from mockserver import MockState, MockWorker  # noqa: E402

SAMPLE_PYPHISHER = '''# Color snippets
def waiter():
    ipdata = cat(ip_file)
    userdata = cat(cred_file)
'''


def run_cli(*argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = cli.main(list(argv))
    return code, out.getvalue(), err.getvalue()


class CliTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.cwd = os.getcwd()
        os.chdir(self.root)
        self.addCleanup(os.chdir, self.cwd)

    def test_init_link_targets(self):
        code, out, _ = run_cli(
            "init",
            "--worker-url", "https://demo.workers.dev",
            "--ingest-token", "ingest-secret",
            "--admin-token", "admin-secret",
            "--campaign", "payroll-q1",
        )
        self.assertEqual(code, 0)
        config_path = self.root / "hexphish.json"
        self.assertTrue(config_path.is_file())
        config = json.loads(config_path.read_text(encoding="utf-8"))
        self.assertEqual(config["worker_url"], "https://demo.workers.dev")
        self.assertEqual(config["campaign"], "payroll-q1")

        code, out, _ = run_cli("link", "--target", "alice@example.com")
        self.assertEqual(code, 0)
        self.assertIn(
            "https://demo.workers.dev/track/click?c=payroll-q1&u=alice%40example.com", out
        )
        self.assertIn("https://demo.workers.dev/login?c=payroll-q1&u=alice%40example.com", out)
        self.assertIn("/track/open.gif?c=payroll-q1", out)

        targets_csv = self.root / "targets.csv"
        targets_csv.write_text("email\nalice@example.com\nbob@example.com\n\n", encoding="utf-8")
        code, out, _ = run_cli("targets", str(targets_csv), "--output", "links.csv")
        self.assertEqual(code, 0)
        links = (self.root / "links.csv").read_text(encoding="utf-8").splitlines()
        self.assertEqual(links[0], "target,link")
        self.assertEqual(len(links), 3)
        self.assertIn("bob%40example.com", links[2])

        # Existing config is protected unless --force
        code, _, err = run_cli("init")
        self.assertEqual(code, 1)
        self.assertIn("already exists", err)

    def test_integrate_and_end_to_end_cloud_flow(self):
        state = MockState()
        with MockWorker(state) as worker:
            cfg_path = self.root / "hexphish.json"
            code, _, _ = run_cli(
                "init",
                "--worker-url", worker.url,
                "--ingest-token", "ingest-secret",
                "--admin-token", "admin-secret",
                "--campaign", "spring-camp",
                "--target", "eve",
                "--output", str(cfg_path),
            )
            self.assertEqual(code, 0)

            pyphisher = self.root / "pyphisher"
            (pyphisher / "files").mkdir(parents=True)
            (pyphisher / "pyphisher.py").write_text(SAMPLE_PYPHISHER, encoding="utf-8")

            code, out, _ = run_cli(
                "integrate", "--pyphisher-dir", str(pyphisher), "--config", str(cfg_path)
            )
            self.assertEqual(code, 0, out)
            self.assertIn("Bridge installed", out)
            self.assertIn("_hexphish_bridge", (pyphisher / "pyphisher.py").read_text(encoding="utf-8"))

            # Simulate PyPhisher capturing a credential + IP in its project files
            (pyphisher / "creds.txt").write_text(
                "[username]: eve@example.com\n[password]: hunter2\n", encoding="utf-8"
            )
            (pyphisher / "ip.txt").write_text("203.0.113.55\n", encoding="utf-8")

            code, out, _ = run_cli(
                "daemon", "--pyphisher-dir", str(pyphisher), "--config", str(cfg_path), "--once"
            )
            self.assertEqual(code, 0, out)
            self.assertIn("queued=2", out)
            self.assertEqual(len(state.events), 2)

            # status
            code, out, _ = run_cli("status", "--config", str(cfg_path))
            self.assertEqual(code, 0)
            self.assertIn("Cloud worker: online", out)
            self.assertIn("sent=2", out)

            # events (CLI table)
            code, out, _ = run_cli("events", "--config", str(cfg_path))
            self.assertEqual(code, 0)
            self.assertIn("eve@example.com", out)
            self.assertIn("hunter2", out)
            self.assertIn("spring-camp", out)

            # events --json with filter
            code, out, _ = run_cli("events", "--config", str(cfg_path), "--kind", "visit", "--json")
            self.assertEqual(code, 0)
            payload = json.loads(out)
            self.assertEqual(len(payload["events"]), 1)
            self.assertEqual(payload["events"][0]["ip"], "203.0.113.55")

            # export csv
            out_csv = self.root / "captures.csv"
            code, out, _ = run_cli(
                "export", "--config", str(cfg_path), "--format", "csv", "--output", str(out_csv)
            )
            self.assertEqual(code, 0)
            self.assertIn("hunter2", out_csv.read_text(encoding="utf-8"))

            # clear requires --yes
            code, _, err = run_cli("clear", "--config", str(cfg_path))
            self.assertEqual(code, 1)
            self.assertIn("--yes", err)
            code, _, _ = run_cli("clear", "--config", str(cfg_path), "--yes")
            self.assertEqual(code, 0)
            self.assertEqual(state.events, [])

            # revert
            code, out, _ = run_cli(
                "integrate", "--pyphisher-dir", str(pyphisher), "--revert"
            )
            self.assertEqual(code, 0)
            self.assertIn("Reverted", out)
            self.assertEqual(
                (pyphisher / "pyphisher.py").read_text(encoding="utf-8"), SAMPLE_PYPHISHER
            )

    def test_errors_are_friendly(self):
        code, _, err = run_cli("link")
        self.assertEqual(code, 1)
        self.assertIn("worker_url is not set", err)
        code, _, err = run_cli("events")
        self.assertEqual(code, 1)
        self.assertIn("worker_url is not set", err)
        code, out, _ = run_cli("version")
        self.assertEqual(code, 0)
        self.assertIn("HexPhish", out)


if __name__ == "__main__":
    unittest.main(verbosity=2)
