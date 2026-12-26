"""Tests for hexphish.bridge (parser, queue, flush, offline retry)."""
import json
import os
import sqlite3
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from hexphish.bridge import (  # noqa: E402
    Bridge,
    Queue,
    flush,
    load_config,
    parse_credential,
    parse_ip,
)
from mockserver import MockState, MockWorker  # noqa: E402


class ParserTests(unittest.TestCase):
    def test_bracketed_labels(self):
        raw = "[username]: alice@example.com\n[password]: S3cret!Pass"
        parsed = parse_credential(raw)
        self.assertEqual(parsed["username"], "alice@example.com")
        self.assertEqual(parsed["password"], "S3cret!Pass")

    def test_spaced_labels_and_otp(self):
        raw = "[Email] : bob@example.com\n[Password] : hunter2\n[OTP] : 123456"
        parsed = parse_credential(raw)
        self.assertEqual(parsed["username"], "bob@example.com")
        self.assertEqual(parsed["password"], "hunter2")
        self.assertEqual(parsed["extra"].get("otp"), "123456")

    def test_plain_two_lines(self):
        parsed = parse_credential("carol@example.com\npass word 123")
        self.assertEqual(parsed["username"], "carol@example.com")
        self.assertEqual(parsed["password"], "pass word 123")

    def test_phone_username(self):
        parsed = parse_credential("[Phone]: +91 98765 43210\n[Password]: 0000")
        self.assertEqual(parsed["username"], "+91 98765 43210")
        self.assertEqual(parsed["password"], "0000")

    def test_garbage_does_not_crash(self):
        parsed = parse_credential("")
        self.assertEqual(parsed["username"], "")
        self.assertEqual(parsed["password"], "")
        parsed = parse_credential("random text without colon")
        self.assertEqual(parsed["username"], "random text without colon")

    def test_parse_ip(self):
        self.assertEqual(parse_ip("203.0.113.10"), "203.0.113.10")
        self.assertEqual(parse_ip("[ip]: 198.51.100.7\nsome ua"), "198.51.100.7")
        self.assertEqual(parse_ip("2001:db8::1"), "2001:db8::1")
        self.assertEqual(parse_ip("[ip]: 192.0.2.44"), "192.0.2.44")
        self.assertEqual(parse_ip("not an ip line\n[ip]: 192.0.2.1"), "192.0.2.1")


class QueueTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.db = Path(self.tmp.name) / "queue.db"

    def test_dedupe_and_stats(self):
        q = Queue(self.db)
        self.assertTrue(q.enqueue({"kind": "credential", "username": "a", "password": "b"}))
        self.assertFalse(q.enqueue({"kind": "credential", "username": "a", "password": "b"}))
        self.assertTrue(q.enqueue({"kind": "visit", "ip": "192.0.2.1"}))
        stats = q.stats()
        self.assertEqual(stats["pending"], 2)
        self.assertEqual(stats["total"], 2)

    def test_persistence_across_instances(self):
        q = Queue(self.db)
        q.enqueue({"kind": "credential", "username": "a", "password": "b"})
        q2 = Queue(self.db)
        self.assertEqual(len(q2.due()), 1)


class FlushTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.queue_path = Path(self.tmp.name) / "queue.db"
        self.state = MockState()

    def _cfg(self, url, **extra):
        cfg = {
            "worker_url": url,
            "ingest_token": "ingest-secret",
            "campaign": "camp-1",
            "target": "alice",
            "source": "pyphisher",
            "enabled": True,
            "queue_path": str(self.queue_path),
            "flush_interval": 2,
            "timeout": 5,
        }
        cfg.update(extra)
        return cfg

    def test_push_and_flush(self):
        with MockWorker(self.state) as worker:
            bridge = Bridge(config=self._cfg(worker.url))
            self.assertTrue(bridge.push_credential("[username]: alice@example.com\n[password]: pw1"))
            self.assertTrue(bridge.push_visit("203.0.113.10"))
            self.assertFalse(bridge.push_credential("[username]: alice@example.com\n[password]: pw1"))

            result = bridge.flush()
            self.assertEqual(result["sent"], 2)
            self.assertEqual(result["failed"], 0)

            events = self.state.events
            self.assertEqual(len(events), 2)
            kinds = {e["kind"] for e in events}
            self.assertEqual(kinds, {"credential", "visit"})
            cred = next(e for e in events if e["kind"] == "credential")
            self.assertEqual(cred["username"], "alice@example.com")
            self.assertEqual(cred["password"], "pw1")
            self.assertEqual(cred["campaign"], "camp-1")
            self.assertEqual(cred["target"], "alice")
            self.assertEqual(cred["source"], "pyphisher")
            visit = next(e for e in events if e["kind"] == "visit")
            self.assertEqual(visit["ip"], "203.0.113.10")

            # Auth header and payload shape
            req = self.state.ingest_requests[0]
            self.assertEqual(req["authorization"], "Bearer ingest-secret")
            body = json.loads(req["body"])
            for key in ("kind", "campaign", "target", "username", "password", "ip", "raw", "source"):
                self.assertIn(key, body)

            # Second flush: nothing left
            self.assertEqual(bridge.flush()["sent"], 0)
            self.assertEqual(bridge.queue.stats()["sent"], 2)

    def test_retry_after_http_failure(self):
        with MockWorker(self.state) as worker:
            cfg = self._cfg(worker.url)
            bridge = Bridge(config=cfg)
            bridge.push_credential("[username]: bob\n[password]: pw")
            self.state.fail_next = 1

            result = bridge.flush()
            self.assertEqual(result["failed"], 1)
            stats = bridge.queue.stats()
            self.assertEqual(stats["pending"], 1)
            self.assertEqual(stats["failing"], 1)

            # Backoff scheduled in the future → not due immediately
            self.assertEqual(bridge.queue.due(), [])

            # Fast-forward backoff
            conn = sqlite3.connect(self.queue_path)
            conn.execute("UPDATE queue SET next_attempt_at = 0")
            conn.commit()
            conn.close()

            result = bridge.flush()
            self.assertEqual(result["sent"], 1)
            self.assertEqual(len(self.state.events), 1)
            self.assertEqual(self.state.events[0]["source"], "pyphisher")

    def test_auth_failure_keeps_event_queued(self):
        with MockWorker(self.state) as worker:
            cfg = self._cfg(worker.url, ingest_token="wrong-token")
            bridge = Bridge(config=cfg)
            bridge.push_visit("198.51.100.7")
            result = bridge.flush()
            self.assertEqual(result["sent"], 0)
            self.assertEqual(result["failed"], 1)
            self.assertEqual(bridge.queue.stats()["pending"], 1)
            self.assertEqual(self.state.events, [])

    def test_offline_worker_keeps_event_queued(self):
        # Port 9 on localhost is closed → connection error
        cfg = self._cfg("http://127.0.0.1:9", timeout=1)
        bridge = Bridge(config=cfg)
        bridge.push_credential("[username]: offline\n[password]: pw")
        result = bridge.flush()
        self.assertEqual(result["sent"], 0)
        self.assertEqual(result["failed"], 1)
        self.assertEqual(bridge.queue.stats()["pending"], 1)

    def test_missing_config_skips_flush(self):
        q = Queue(self.queue_path)
        q.enqueue({"kind": "visit", "ip": "192.0.2.1"})
        result = flush({"enabled": True, "worker_url": "", "ingest_token": ""}, q)
        self.assertTrue(result["skipped"])

    def test_disabled_bridge_skips_flush(self):
        q = Queue(self.queue_path)
        q.enqueue({"kind": "visit", "ip": "192.0.2.1"})
        result = flush({"enabled": False, "worker_url": "https://x", "ingest_token": "t"}, q)
        self.assertTrue(result["skipped"])


class ConfigTests(unittest.TestCase):
    def test_load_config_file_and_env_override(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "cloud.json"
            path.write_text(json.dumps({
                "worker_url": "lab.example.workers.dev/",
                "ingest_token": "file-token",
                "campaign": "file-camp",
                "target": "file-target",
            }), encoding="utf-8")
            cfg = load_config(path)
            self.assertEqual(cfg["worker_url"], "https://lab.example.workers.dev")
            self.assertEqual(cfg["ingest_token"], "file-token")
            self.assertEqual(cfg["campaign"], "file-camp")
            self.assertEqual(cfg["queue_path"], str(Path(tmp) / "hexphish_queue.db"))
            self.assertTrue(cfg["enabled"])

            old = os.environ.get("HEXPHISH_CAMPAIGN")
            os.environ["HEXPHISH_CAMPAIGN"] = "env-camp"
            try:
                cfg2 = load_config(path)
                self.assertEqual(cfg2["campaign"], "env-camp")
            finally:
                if old is None:
                    os.environ.pop("HEXPHISH_CAMPAIGN", None)
                else:
                    os.environ["HEXPHISH_CAMPAIGN"] = old


if __name__ == "__main__":
    unittest.main(verbosity=2)
