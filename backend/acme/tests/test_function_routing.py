"""Integration-ish tests for the top-level handler and routing behaviour."""

import json
import auth
import function


def _event(method, path, headers=None, body=None):
    return {
        "requestContext": {"http": {"method": method, "path": path}},
        "headers": headers or {},
        "body": json.dumps(body) if body is not None else "",
    }


def test_options_returns_204_cors_preflight():
    r = function.handler(_event("OPTIONS", "/health"))
    assert r["statusCode"] == 204
    assert "Access-Control-Allow-Origin" in r["headers"]


def test_health_is_public_and_returns_ok():
    r = function.handler(_event("GET", "/health"))
    assert r["statusCode"] == 200
    body = json.loads(r["body"])
    assert body["status"] == "ok"


def test_unknown_route_returns_404():
    r = function.handler(_event("GET", "/does-not-exist"))
    assert r["statusCode"] == 404


def test_protected_route_without_auth_is_401():
    r = function.handler(_event("GET", "/employees"))
    assert r["statusCode"] == 401


def test_protected_route_with_insufficient_role_is_403():
    token = auth.issue_token({"id": 3, "email": "x@y.z", "role": "employee", "employee_id": 1})
    r = function.handler(
        _event("POST", "/employees", headers={"Authorization": f"Bearer {token}"}, body={})
    )
    assert r["statusCode"] == 403


def test_proxy_prefix_is_stripped():
    # /api/acme/health should resolve to /health
    r = function.handler(_event("GET", "/api/acme/health"))
    assert r["statusCode"] == 200


def test_malformed_json_body_returns_400(jwt_secret):
    token = auth.issue_token({"id": 1, "email": "a@b.c", "role": "admin", "employee_id": None})
    r = function.handler(
        {
            "requestContext": {"http": {"method": "POST", "path": "/employees"}},
            "headers": {"Authorization": f"Bearer {token}"},
            "body": "{not json}",
        }
    )
    assert r["statusCode"] == 400
