"""HTTP helpers for building Lambda responses and parsing requests."""

import base64
import json
from decimal import Decimal
from datetime import date, datetime

CORS_HEADERS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
}


class _JSONEncoder(json.JSONEncoder):
    def default(self, obj):
        if isinstance(obj, (date, datetime)):
            return obj.isoformat()
        if isinstance(obj, Decimal):
            return float(obj)
        return super().default(obj)


def json_response(status, body):
    return {
        "statusCode": status,
        "headers": {"Content-Type": "application/json", **CORS_HEADERS},
        "body": json.dumps(body, cls=_JSONEncoder),
    }


def ok(body=None):
    return json_response(200, body if body is not None else {})


def created(body):
    return json_response(201, body)


def no_content():
    return {"statusCode": 204, "headers": CORS_HEADERS, "body": ""}


def bad_request(msg, details=None):
    payload = {"error": "bad_request", "message": msg}
    if details:
        payload["details"] = details
    return json_response(400, payload)


def unauthorized(msg="Authentication required"):
    return json_response(401, {"error": "unauthorized", "message": msg})


def forbidden(msg="Not allowed"):
    return json_response(403, {"error": "forbidden", "message": msg})


def not_found(msg="Not found"):
    return json_response(404, {"error": "not_found", "message": msg})


def conflict(msg):
    return json_response(409, {"error": "conflict", "message": msg})


def server_error(msg="Internal server error"):
    return json_response(500, {"error": "server_error", "message": msg})


def parse_body(event):
    raw = event.get("body") or ""
    if not raw:
        return {}
    if event.get("isBase64Encoded"):
        raw = base64.b64decode(raw).decode("utf-8")
    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        raise ValueError(f"Invalid JSON body: {e}")


def parse_query(event):
    return event.get("queryStringParameters") or {}


def get_path(event):
    """Return the request path regardless of API Gateway or Function URL shape."""
    return (
        event.get("rawPath")
        or event.get("path")
        or (event.get("requestContext", {}).get("http", {}) or {}).get("path")
        or "/"
    )


def get_method(event):
    return (
        event.get("httpMethod")
        or (event.get("requestContext", {}).get("http", {}) or {}).get("method")
        or "GET"
    ).upper()


def get_header(event, name):
    headers = event.get("headers") or {}
    lower = {k.lower(): v for k, v in headers.items()}
    return lower.get(name.lower())
