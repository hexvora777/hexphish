"""In-memory mock of the HexPhish Cloud Worker for tests (stdlib only)."""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse


class MockState:
    def __init__(self):
        self.lock = threading.Lock()
        self.reset()

    def reset(self):
        with self.lock:
            self.events = []
            self.next_id = 1
            self.ingest_token = "ingest-secret"
            self.admin_token = "admin-secret"
            self.fail_next = 0
            self.ingest_requests = []
            self.campaigns = {}

    def add_event(self, payload):
        with self.lock:
            event = {
                "id": self.next_id,
                "created_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
                "kind": payload.get("kind", "credential"),
                "campaign": payload.get("campaign", ""),
                "target": payload.get("target", ""),
                "username": payload.get("username", ""),
                "password": payload.get("password", ""),
                "ip": payload.get("ip", ""),
                "country": "",
                "city": "",
                "user_agent": "hexphish-test",
                "referer": "",
                "source": payload.get("source", "api"),
                "raw": payload.get("raw", ""),
                "otp": payload.get("otp", ""),
                "variant": payload.get("variant", ""),
                "fp": payload.get("fp", ""),
                "meta": json.dumps(payload.get("meta") or {}),
                "encrypted": 0,
            }
            self.next_id += 1
            self.events.append(event)
            return event


class MockHandler(BaseHTTPRequestHandler):
    state: MockState = None  # type: ignore[assignment]

    def log_message(self, format, *args):  # noqa: A002
        return

    def _send(self, status, body, ctype="application/json"):
        if isinstance(body, bytes):
            data = body
        elif isinstance(body, str):
            data = body.encode("utf-8")
        else:
            data = json.dumps(body).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def _token(self, query=None):
        auth = self.headers.get("Authorization", "")
        if auth.lower().startswith("bearer "):
            return auth[7:].strip()
        if self.headers.get("X-Ingest-Token"):
            return self.headers.get("X-Ingest-Token")
        if query and "token" in query:
            return query["token"][0]
        return ""

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        state = self.state

        if path == "/healthz":
            return self._send(200, b"ok", "text/plain")

        if path == "/api/events":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            with state.lock:
                events = list(reversed(state.events))
            if "kind" in query:
                events = [e for e in events if e["kind"] == query["kind"][0]]
            if "campaign" in query:
                events = [e for e in events if e["campaign"] == query["campaign"][0]]
            if "source" in query:
                events = [e for e in events if e["source"] == query["source"][0]]
            limit = int(query.get("limit", ["300"])[0])
            events = events[:limit]
            stats = {"credential": 0, "click": 0, "open": 0, "visit": 0, "total": 0}
            for event in state.events:
                stats[event["kind"]] = stats.get(event["kind"], 0) + 1
                stats["total"] += 1
            campaigns = sorted({e["campaign"] for e in state.events if e["campaign"]})
            return self._send(200, {"events": events, "stats": stats, "campaigns": campaigns})

        if path == "/api/campaigns":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            with state.lock:
                campaigns = list(state.campaigns.values())
            return self._send(200, {"campaigns": campaigns, "role": "admin"})

        if path == "/api/analytics":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            stats = {"credential": 0, "otp": 0, "click": 0, "open": 0, "visit": 0, "fp": 0, "total": 0}
            for e in state.events:
                stats[e["kind"]] = stats.get(e["kind"], 0) + 1
                stats["total"] += 1
            return self._send(200, {
                "range": "all time", "campaign": query.get("campaign", ["all"])[0], "totals": stats,
                "funnel": {"targets": 0, "opens": stats["open"], "clicks": stats["click"], "credentials": stats["credential"], "otp": stats["otp"], "visits": stats["visit"]},
                "daily": [], "countries": [{"country": "IN", "n": 1}], "browsers": [{"browser": "Chrome", "n": 2}],
                "oses": [], "devices": [], "variants": [], "sources": [], "campaigns": [],
            })

        if path == "/api/export":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            fmt = query.get("format", ["json"])[0]
            with state.lock:
                events = list(reversed(state.events))
            if fmt == "csv":
                cols = ["id", "created_at", "kind", "campaign", "target", "username", "password", "ip", "source", "raw"]
                lines = [",".join(cols)]
                for event in events:
                    lines.append(",".join(json.dumps(str(event.get(c, "")), ensure_ascii=False) for c in cols))
                return self._send(200, "\r\n".join(lines).encode("utf-8"), "text/csv; charset=utf-8")
            return self._send(200, {"exported_at": "now", "events": events})

        return self._send(404, {"error": "not found"})

    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        state = self.state
        if path.startswith("/api/campaigns/"):
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            from urllib.parse import unquote
            name = unquote(path[len("/api/campaigns/"):])
            with state.lock:
                removed = 1 if state.campaigns.pop(name, None) is not None else 0
            return self._send(200, {"ok": True, "deleted": removed})
        return self._send(404, {"error": "not found"})

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        state = self.state
        length = int(self.headers.get("Content-Length") or 0)
        raw_body = self.rfile.read(length) if length else b""

        if path == "/api/ingest":
            with state.lock:
                state.ingest_requests.append({
                    "authorization": self.headers.get("Authorization", ""),
                    "body": raw_body.decode("utf-8", "replace"),
                })
                if state.fail_next > 0:
                    state.fail_next -= 1
                    fail = True
                else:
                    fail = False
            if fail:
                return self._send(500, {"error": "temporary failure"})
            if self._token() != state.ingest_token:
                return self._send(401, {"error": "unauthorized"})
            try:
                payload = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                return self._send(400, {"error": "invalid json"})
            event = state.add_event(payload)
            return self._send(201, {"ok": True, "kind": event["kind"]})

        if path == "/api/campaigns":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            try:
                payload = json.loads(raw_body.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                return self._send(400, {"error": "invalid json"})
            name = str(payload.get("name") or "").strip()
            if not name:
                return self._send(400, {"error": "campaign name is required"})
            with state.lock:
                existing = state.campaigns.get(name, {})
                campaign = {
                    "name": name, "description": payload.get("description", existing.get("description", "")),
                    "redirect_url": payload.get("redirect_url", existing.get("redirect_url", "")),
                    "expires_at": payload.get("expires_at", existing.get("expires_at", "")),
                    "max_clicks": int(payload.get("max_clicks", existing.get("max_clicks", 0)) or 0),
                    "one_time": 1 if payload.get("one_time", False) else 0,
                    "otp_mode": 1 if payload.get("otp_mode", False) else 0,
                    "template": payload.get("template", existing.get("template", "")),
                    "ingest_token": existing.get("ingest_token") or "camp-token-1234567890",
                    "active": 1 if payload.get("active", True) else 0,
                    "stats": {}, "targets": 0, "expired": False,
                    "link": "https://worker.test/c/" + name,
                }
                state.campaigns[name] = campaign
            return self._send(200, {"ok": True, "campaign": campaign})

        if path == "/api/clear":
            if self._token() != state.admin_token:
                return self._send(401, {"error": "unauthorized"})
            with state.lock:
                state.events.clear()
            return self._send(200, {"ok": True})

        return self._send(404, {"error": "not found"})


class MockWorker:
    """Context manager: runs the mock worker on 127.0.0.1:<random port>."""

    def __init__(self, state: MockState | None = None):
        self.state = state or MockState()
        handler = type("BoundMockHandler", (MockHandler,), {"state": self.state})
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    @property
    def url(self) -> str:
        host, port = self.server.server_address[:2]
        return f"http://{host}:{port}"

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *exc):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join(timeout=5)
