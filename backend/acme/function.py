"""Lambda entry point. Routes REST requests for the ACME performance platform."""

import logging
import re
import traceback

import auth
import db
import handlers
from responses import (
    bad_request,
    forbidden,
    get_header,
    get_method,
    get_path,
    no_content,
    not_found,
    parse_body,
    parse_query,
    server_error,
    unauthorized,
)
from validators import ValidationError

logger = logging.getLogger()
logger.setLevel(logging.INFO)


# ---------------------------------------------------------------------------
# Routing table: list of (method, regex, handler, auth_required, allowed_roles)
# ---------------------------------------------------------------------------

def _route(method, pattern, fn, auth_required=True, roles=None):
    return method, re.compile("^" + pattern + "$"), fn, auth_required, roles


ROUTES = [
    _route("GET", r"/health", handlers.health, auth_required=False),
    _route("POST", r"/auth/login", handlers.login, auth_required=False),
    _route("POST", r"/auth/register", handlers.register, auth_required=False),
    _route("GET", r"/auth/me", handlers.me),

    _route("GET", r"/dashboard", handlers.dashboard_summary),

    _route("GET", r"/employees", handlers.list_employees),
    _route("POST", r"/employees", handlers.create_employee, roles={"admin", "manager"}),
    _route("GET", r"/employees/(?P<eid>\d+)", handlers.get_employee),
    _route("PUT", r"/employees/(?P<eid>\d+)", handlers.update_employee, roles={"admin", "manager"}),
    _route("DELETE", r"/employees/(?P<eid>\d+)", handlers.delete_employee, roles={"admin"}),

    _route("GET", r"/competencies", handlers.list_competencies),
    _route("POST", r"/competencies", handlers.create_competency, roles={"admin", "manager"}),
    _route("PUT", r"/competencies/(?P<cid>\d+)", handlers.update_competency, roles={"admin", "manager"}),
    _route("DELETE", r"/competencies/(?P<cid>\d+)", handlers.delete_competency, roles={"admin"}),

    _route("GET", r"/employees/(?P<eid>\d+)/competencies", handlers.list_employee_competencies),
    _route("POST", r"/employees/(?P<eid>\d+)/competencies", handlers.upsert_employee_competency, roles={"admin", "manager"}),
    _route("DELETE", r"/employee-competencies/(?P<ecid>\d+)", handlers.delete_employee_competency, roles={"admin", "manager"}),
    _route("GET", r"/skill-gaps", handlers.skill_gaps),

    _route("GET", r"/reviews", handlers.list_reviews),
    _route("POST", r"/reviews", handlers.create_review, roles={"admin", "manager"}),
    _route("GET", r"/reviews/(?P<rid>\d+)", handlers.get_review),
    _route("PUT", r"/reviews/(?P<rid>\d+)", handlers.update_review, roles={"admin", "manager"}),
    _route("DELETE", r"/reviews/(?P<rid>\d+)", handlers.delete_review, roles={"admin", "manager"}),

    _route("GET", r"/development-plans", handlers.list_plans),
    _route("POST", r"/development-plans", handlers.create_plan),
    _route("GET", r"/development-plans/(?P<pid>\d+)", handlers.get_plan),
    _route("PUT", r"/development-plans/(?P<pid>\d+)", handlers.update_plan),
    _route("DELETE", r"/development-plans/(?P<pid>\d+)", handlers.delete_plan, roles={"admin", "manager"}),

    _route("GET", r"/training", handlers.list_training),
    _route("POST", r"/training", handlers.create_training),
    _route("GET", r"/training/(?P<tid>\d+)", handlers.get_training),
    _route("PUT", r"/training/(?P<tid>\d+)", handlers.update_training),
    _route("DELETE", r"/training/(?P<tid>\d+)", handlers.delete_training, roles={"admin", "manager"}),
]


def _strip_prefix(path):
    """Remove Lambda function or proxy prefixes so routes match cleanly."""
    if not path:
        return "/"
    # strip a leading /api/{service}/ prefix
    m = re.match(r"^/api/[^/]+(/.*)?$", path)
    if m:
        return m.group(1) or "/"
    # strip function-url style prefix "/<funcname>/..."
    m = re.match(r"^/api(/.*)?$", path)
    if m:
        return m.group(1) or "/"
    return path


def _authenticate(event):
    header = get_header(event, "authorization") or ""
    if not header.lower().startswith("bearer "):
        return None
    token = header.split(" ", 1)[1].strip()
    try:
        return auth.decode_token(token)
    except Exception:
        return None


def handler(event=None, context=None):
    event = event or {}
    method = get_method(event)
    path = _strip_prefix(get_path(event))

    if method == "OPTIONS":
        return no_content()

    try:
        db.ensure_schema()
    except Exception as e:
        logger.error("Schema bootstrap failed: %s", e)
        return server_error("Database unavailable")

    for route_method, pattern, fn, auth_required, roles in ROUTES:
        if route_method != method:
            continue
        m = pattern.match(path)
        if not m:
            continue

        principal = _authenticate(event)
        if auth_required and not principal:
            return unauthorized()
        if roles and (not principal or principal.get("role") not in roles):
            return forbidden("Insufficient role")

        try:
            body = parse_body(event) if method in ("POST", "PUT") else {}
        except ValueError as e:
            return bad_request(str(e))

        ctx = {
            "user": principal,
            "body": body,
            "query": parse_query(event),
            "params": m.groupdict(),
        }
        try:
            return fn(ctx)
        except ValidationError as e:
            return bad_request(str(e), {"field": e.field} if e.field else None)
        except PermissionError as e:
            return forbidden(str(e))
        except LookupError as e:
            return not_found(str(e))
        except Exception as e:
            logger.error("Handler error on %s %s: %s\n%s", method, path, e, traceback.format_exc())
            return server_error(str(e))

    return not_found(f"No route for {method} {path}")


if __name__ == "__main__":
    print(handler({"rawPath": "/health", "requestContext": {"http": {"method": "GET", "path": "/health"}}}))
