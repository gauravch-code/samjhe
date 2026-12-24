"""The calendar file is handed back once asked for, then forgotten."""

import pytest
from fastapi.testclient import TestClient

from samjhe import handover, main

FILE = "BEGIN:VCALENDAR\r\nSUMMARY:दवा\r\nEND:VCALENDAR\r\n".encode()


@pytest.fixture
def client(monkeypatch):
    monkeypatch.setattr(handover, "waiting", {})
    return TestClient(main.app)


def test_phone_gets_the_same_file_back(client):
    reply = client.get(client.post("/api/calendar", content=FILE).json()["url"])
    assert reply.content == FILE
    assert reply.headers["content-type"] == "text/calendar; charset=utf-8"
    assert "content-disposition" not in reply.headers  # that would save it instead of opening it


def test_file_is_forgotten_after_ten_minutes(client, monkeypatch):
    url = client.post("/api/calendar", content=FILE).json()["url"]
    later = handover.time.monotonic() + handover.KEEP_SECONDS + 1
    monkeypatch.setattr(handover.time, "monotonic", lambda: later)
    assert client.get(url).status_code == 404 and not handover.waiting


def test_only_small_calendar_files_are_taken(client, monkeypatch):
    assert client.post("/api/calendar", content=b"<html>").status_code == 422
    assert client.post("/api/calendar", content=FILE + b"x" * handover.MAX_BYTES).status_code == 413
    monkeypatch.setattr(handover, "MAX_FILES", 2)
    for _ in range(3):
        client.post("/api/calendar", content=FILE)
    assert len(handover.waiting) == 2
