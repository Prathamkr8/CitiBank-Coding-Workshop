"""Unit tests for the validators module."""

import pytest
from validators import (
    EMPLOYEE_STATUSES,
    ValidationError,
    require,
    validate_date,
    validate_email,
    validate_enum,
    validate_int_range,
    validate_password,
)


def test_require_detects_missing_fields():
    with pytest.raises(ValidationError) as exc:
        require({"a": 1}, ["a", "b", "c"])
    assert "b" in str(exc.value)
    assert "c" in str(exc.value)


def test_validate_email_lowercases_and_trims():
    assert validate_email("  Foo@Example.COM ") == "foo@example.com"


@pytest.mark.parametrize("bad", ["", "not-an-email", "missing@dot", "@nouser.com"])
def test_validate_email_rejects_invalid(bad):
    with pytest.raises(ValidationError):
        validate_email(bad)


def test_validate_enum_accepts_and_rejects():
    assert validate_enum("active", EMPLOYEE_STATUSES, "status") == "active"
    with pytest.raises(ValidationError):
        validate_enum("nope", EMPLOYEE_STATUSES, "status")


def test_validate_int_range_clamps_type_and_range():
    assert validate_int_range("3", 1, 5, "rating") == 3
    with pytest.raises(ValidationError):
        validate_int_range(9, 1, 5, "rating")
    with pytest.raises(ValidationError):
        validate_int_range("abc", 1, 5, "rating")


def test_validate_date_formats_and_rejects():
    assert validate_date("2026-04-17", "d") == "2026-04-17"
    with pytest.raises(ValidationError):
        validate_date("17-04-2026", "d")


def test_validate_password_min_length():
    validate_password("strong-enough")
    with pytest.raises(ValidationError):
        validate_password("abc")
