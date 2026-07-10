#!/usr/bin/env python3
"""
Hardened localhost static server for Circle Admin Secure desktop.
Serves the bundled AdminApp export with security headers and SPA fallback.
Bind to 127.0.0.1 only — not exposed to the network.
"""
from __future__ import annotations

import argparse
import os
import sys
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from typing import Optional

DEFAULT_PORT = 7841
HOST = "127.0.0.1"

SECURITY_HEADERS = {
    "X-Frame-Options": "DENY",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://fonts.googleapis.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data: blob: https:; "
        "connect-src 'self' https: wss:; "
        "frame-ancestors 'none'; "
        "base-uri 'self'"
    ),
}


class SecureAdminHandler(SimpleHTTPRequestHandler):
    """Static file handler with SPA fallback and security headers."""

    def __init__(self, *args, directory: Optional[str] = None, **kwargs):
        super().__init__(*args, directory=directory, **kwargs)

    def log_message(self, fmt: str, *args) -> None:
        if os.environ.get("CIRCLE_ADMIN_SECURE_QUIET") == "1":
            return
        super().log_message(fmt, *args)

    def end_headers(self) -> None:
        for key, value in SECURITY_HEADERS.items():
            self.send_header(key, value)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_GET(self) -> None:
        if self.path.startswith("/__secure/health"):
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"ok")
            return

        rel = self.path.split("?", 1)[0]
        disk = Path(self.translate_path(rel))
        if not disk.is_file():
            self.path = "/index.html"
        super().do_GET()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Circle Admin Secure static server")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--root", type=str, required=True, help="Path to bundled web export")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    root = Path(args.root).resolve()
    if not (root / "index.html").is_file():
        print(f"[admin-secure-server] missing index.html under {root}", file=sys.stderr)
        return 1

    os.chdir(root)
    handler = lambda *a, **kw: SecureAdminHandler(*a, directory=str(root), **kw)
    server = ThreadingHTTPServer((HOST, args.port), handler)
    print(f"[admin-secure-server] listening on http://{HOST}:{args.port}/", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
