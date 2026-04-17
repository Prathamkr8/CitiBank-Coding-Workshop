"""Unit tests for password hashing and JWT token issuance."""

import auth


def test_hash_and_verify_password_roundtrip():
    stored = auth.hash_password("SuperSecret!1")
    assert auth.verify_password("SuperSecret!1", stored)
    assert not auth.verify_password("wrong-password", stored)


def test_verify_rejects_malformed_stored_value():
    assert not auth.verify_password("anything", "not-a-real-hash")


def test_issue_and_decode_token_roundtrip():
    user = {"id": 42, "email": "bob@acme.com", "role": "manager", "employee_id": 7}
    token = auth.issue_token(user)
    decoded = auth.decode_token(token)
    assert decoded["sub"] == "42"
    assert decoded["email"] == "bob@acme.com"
    assert decoded["role"] == "manager"
    assert decoded["employee_id"] == 7
    assert decoded["exp"] > decoded["iat"]
