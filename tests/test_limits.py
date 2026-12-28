"""Strangers must not be able to use up the credits."""

import os
import subprocess
import sys
from datetime import datetime, timedelta

import pytest

from samjhe import limits
from tests.test_app import FACTS, answer, merge, server  # noqa: F401

START = datetime(2026, 12, 25, 23, 30, tzinfo=limits.INDIA)


@pytest.fixture
def clock(monkeypatch):
    time = [START]
    monkeypatch.setattr(limits, "now", lambda: time[0])
    return time


def test_day_and_hour_start_again(clock):
    limit = limits.Limits(per_day=10, per_visitor=4)
    limits.visitor.set("a")
    limit.add(5)
    assert limit.reached() == "visitor"
    limits.visitor.set("b")
    assert limit.reached() is None
    limit.add(5)
    assert limit.reached() == "today"
    clock[0] += timedelta(hours=1)  # past midnight in India
    assert limit.reached() is None and not limit.visitors
    limits.visitor.set("")


def test_no_limits_unless_set(clock):
    limit = limits.Limits(per_day=0, per_visitor=0)
    limit.add(1_000)
    assert limit.reached() is None


def test_nothing_is_sent_once_the_day_is_used_up(server):  # noqa: F811
    from samjhe.main import app

    app.state.sarvam.limits = limits.Limits(per_day=1, per_visitor=0)
    app.state.sarvam.limits.add(1)
    reply = answer(server)
    assert reply.status_code == 429 and reply.json()["code"] == "today"
    assert not server.calls


def test_one_visitor_cannot_block_another(server):  # noqa: F811
    from samjhe.main import app

    app.state.sarvam.limits = limits.Limits(per_day=0, per_visitor=0.01)
    app.middleware_stack = None  # rebuild with the header switched on
    before = app.user_middleware[0].kwargs["header"]
    app.user_middleware[0].kwargs["header"] = "cf-connecting-ip"
    try:
        def ask(who):
            headers = {"cf-connecting-ip": who, "content-type": "application/json"}
            return merge(server.client.post("/api/explain", content=FACTS, headers=headers))

        assert ask("1.1.1.1")["audio"]
        assert ask("1.1.1.1")["code"] == "visitor"
        assert ask("2.2.2.2")["audio"]
    finally:
        app.user_middleware[0].kwargs["header"] = before
        app.middleware_stack = None


def test_files_are_counted_before_they_are_read(server):  # noqa: F811
    from samjhe.main import app

    server.status = {"/doc-ai/v1/job/parse": 500}  # sent, but never finished
    app.state.sarvam.limits = limits.Limits(per_day=10, per_visitor=0)
    pdf = {"photo": ("a.pdf", b"%PDF", "application/pdf")}
    assert server.client.post("/api/read", files=pdf).json()["code"] == "down"
    assert server.client.post("/api/read", files=pdf).json()["code"] == "today"


def test_a_log_that_does_not_know_the_rupee_sign_stops_nothing():
    code = "from samjhe import config; print('about \\u20b91')"
    done = subprocess.run([sys.executable, "-c", code], capture_output=True, env={**os.environ, "PYTHONIOENCODING": "cp1252", "PYTHONUTF8": "0"})
    assert done.returncode == 0, done.stderr.decode()
