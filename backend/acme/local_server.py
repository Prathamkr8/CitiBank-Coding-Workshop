"""Tiny local HTTP wrapper around the Lambda `function.handler`.

Usage:
    cd backend/acme
    pip install -r requirements.txt
    export POSTGRES_HOST=localhost POSTGRES_PORT=5432 \
           POSTGRES_USER=acme POSTGRES_PASS=acme POSTGRES_NAME=acme \
           JWT_SECRET=dev-secret
    python local_server.py           # listens on http://localhost:3001

The frontend's default `VITE_API_URL=http://localhost:3001` will just work.
"""

import json
import logging
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

import function

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
PORT = int(os.getenv("PORT", "3001"))


class Handler(BaseHTTPRequestHandler):
    def _dispatch(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(length).decode("utf-8") if length else ""
        event = {
            "requestContext": {
                "http": {"method": self.command, "path": parsed.path}
            },
            "rawPath": parsed.path,
            "headers": {k: v for k, v in self.headers.items()},
            "queryStringParameters": {k: v[0] for k, v in parse_qs(parsed.query).items()},
            "body": body,
        }
        result = function.handler(event)
        self.send_response(result.get("statusCode", 200))
        for k, v in (result.get("headers") or {}).items():
            self.send_header(k, v)
        self.end_headers()
        payload = result.get("body") or ""
        if payload:
            self.wfile.write(payload.encode("utf-8"))

    def do_GET(self): self._dispatch()
    def do_POST(self): self._dispatch()
    def do_PUT(self): self._dispatch()
    def do_DELETE(self): self._dispatch()
    def do_OPTIONS(self): self._dispatch()

    def log_message(self, fmt, *args):  # quieter default access logs
        logging.info("%s - %s", self.address_string(), fmt % args)


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    print(f"ACME API listening on http://localhost:{PORT}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        server.server_close()
