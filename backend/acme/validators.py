"""Lightweight input validation helpers."""

import re
from datetime import date

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")

EMPLOYEE_STATUSES = {"active", "on_leave", "terminated"}
ATTRITION_RISKS = {"low", "medium", "high"}
REVIEW_STATUSES = {"draft", "submitted", "completed"}
PLAN_STATUSES = {"not_started", "in_progress", "completed", "on_hold"}
TRAINING_STATUSES = {"enrolled", "in_progress", "completed", "cancelled"}
ROLES = {"admin", "manager", "employee"}


class ValidationError(Exception):
    def __init__(self, message, field=None):
        super().__init__(message)
        self.field = field


def require(payload, keys):
    missing = [k for k in keys if payload.get(k) in (None, "")]
    if missing:
        raise ValidationError(f"Missing required fields: {', '.join(missing)}")


def validate_email(value):
    if not isinstance(value, str):
        raise ValidationError("Invalid email address", field="email")
    value = value.strip().lower()
    if not EMAIL_RE.match(value):
        raise ValidationError("Invalid email address", field="email")
    return value


def validate_enum(value, allowed, field):
    if value not in allowed:
        raise ValidationError(f"{field} must be one of {sorted(allowed)}", field=field)
    return value


def validate_int_range(value, lo, hi, field):
    try:
        n = int(value)
    except (TypeError, ValueError):
        raise ValidationError(f"{field} must be an integer", field=field)
    if n < lo or n > hi:
        raise ValidationError(f"{field} must be between {lo} and {hi}", field=field)
    return n


def validate_date(value, field):
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, str):
        try:
            return date.fromisoformat(value).isoformat()
        except ValueError:
            raise ValidationError(f"{field} must be YYYY-MM-DD", field=field)
    raise ValidationError(f"{field} must be a date", field=field)


def validate_password(value):
    if not isinstance(value, str) or len(value) < 6:
        raise ValidationError("Password must be at least 6 characters", field="password")
    return value
