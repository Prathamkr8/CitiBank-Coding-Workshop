"""Unit tests for HTTP helpers."""

import base64
import json
import responses


def test_ok_includes_cors_and_json():
    r = responses.ok({"hello": "world"})
    assert r["statusCode"] == 200
    assert r["headers"]["Content-Type"] == "application/json"
    assert "Access-Control-Allow-Origin" in r["headers"]
    assert json.loads(r["body"]) == {"hello": "world"}


def test_created_returns_201_status():
    r = responses.created({"id": 1})
    assert r["statusCode"] == 201


def test_bad_request_includes_message_and_details():
    r = responses.bad_request("bad", {"field": "email"})
    body = json.loads(r["body"])
    assert r["statusCode"] == 400
    assert body["message"] == "bad"
    assert body["details"]["field"] == "email"


def test_parse_body_handles_base64_encoded_json():
    body = base64.b64encode(b'{"x": 1}').decode()
    event = {"body": body, "isBase64Encoded": True}
    assert responses.parse_body(event) == {"x": 1}


def test_parse_body_rejects_invalid_json():
    import pytest
    with pytest.raises(ValueError):
        responses.parse_body({"body": "{not json"})


def test_get_method_and_path_handle_function_url_shape():
    event = {"requestContext": {"http": {"method": "POST", "path": "/employees"}}}
    assert responses.get_method(event) == "POST"
    assert responses.get_path(event) == "/employees"


def test_get_header_is_case_insensitive():
    event = {"headers": {"Authorization": "Bearer abc"}}
    assert responses.get_header(event, "authorization") == "Bearer abc"
