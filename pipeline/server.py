"""Private edition. Only the bundle and curated JSON responses are served on loopback."""

import json
import mimetypes
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock, Thread
from urllib.parse import urlsplit

from .config import LOCAL, PERSONAL, PUBLIC, ROOT, Settings
from .engine import sync
from .models import Config
from .storage import write

HOST = "127.0.0.1:17836"
BUILD = ROOT / "web/dist"
lock = Lock()


def update():
    try:
        sync(Settings(True))
    finally:
        lock.release()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, body, kind="application/json", code=200):
        if isinstance(body, dict):
            body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = urlsplit(self.path).path
        if self.headers.get("Host") != HOST:
            return self.send_error(403)
        if path == "/local/session":
            if self.headers.get("X-SummerDay") != "1":
                return self.send_error(403)
            return self.reply(
                {
                    "busy": lock.locked(),
                    **Settings(True).subscriptions().model_dump(mode="json"),
                }
            )
        if re.fullmatch(
            r"/data/(feed|sync-status|archive/(index|[0-9]{4}-[0-9]{2}))\.json", path
        ):
            target = LOCAL / path[6:]
            if not target.exists():
                target = PUBLIC / path[6:]
        elif path in ("/", "/index.html", "/sun.svg") or re.fullmatch(
            r"/assets/[a-zA-Z0-9._-]+", path
        ):
            target = BUILD / (path[1:] or "index.html")
        else:
            return self.send_error(404)
        if not target.is_file():
            return self.send_error(404)
        kind = (
            "text/javascript"
            if target.suffix == ".js"
            else mimetypes.guess_type(target)[0] or "application/octet-stream"
        )
        return self.reply(target.read_bytes(), kind)

    def do_POST(self):
        if (
            self.headers.get("Host") != HOST
            or self.headers.get("Origin") != "http://" + HOST
            or self.headers.get("X-SummerDay") != "1"
            or self.path not in ("/local/sync", "/local/subscriptions")
        ):
            return self.send_error(403)
        if not lock.acquire(blocking=False):
            return self.reply({"busy": True}, code=409)
        try:
            if self.path == "/local/subscriptions":
                size = int(self.headers["Content-Length"])
                if not 0 < size < 1024 * 1024:
                    raise ValueError()
                write(PERSONAL, Config.model_validate_json(self.rfile.read(size)))
            Thread(target=update, daemon=True).start()
        except Exception:
            lock.release()
            return self.send_error(400)
        self.reply({"busy": True}, code=202)


def serve(open_browser=False):
    if not (BUILD / "index.html").exists():
        raise ValueError("Build the site first")
    if open_browser:
        import webbrowser
        from urllib.request import urlopen
        from urllib.error import URLError

        url = "http://" + HOST + "/"
        try:
            with urlopen(url, timeout=2) as page:
                if b"SummerDay" in page.read():
                    webbrowser.open(url)
                    return
        except URLError:
            pass
    server = ThreadingHTTPServer(("127.0.0.1", 17836), Handler)
    if open_browser:
        webbrowser.open(url)
    server.serve_forever()
