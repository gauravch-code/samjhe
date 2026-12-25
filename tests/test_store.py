"""What is kept is unreadable without the secret, leaves on time, and cannot be mixed up."""

import asyncio
import os
import time
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from cryptography.exceptions import InvalidTag

from samjhe import relay
from samjhe.store import Database, Memory, Store

DATABASE = os.getenv("TEST_DATABASE_URL", "")
SHELVES = ["memory", pytest.param("postgres", marks=pytest.mark.skipif(not DATABASE, reason="set TEST_DATABASE_URL"))]


@pytest.fixture(params=SHELVES)
def run(request):
    def run(test):
        async def inside():
            shelf = Memory() if request.param == "memory" else Database(DATABASE)
            store = Store(shelf)
            await shelf.forget(float("inf"))  # start empty
            try:
                await test(store)
            finally:
                await store.close()

        asyncio.run(inside())

    return run


def save(store, key="r1", room="room", kind="report", data=b"kidney", parent="p1", keep=100, made=None):
    return store.save(kind, room, key, data, parent=parent, made=made or time.time(), keep=keep)


def test_kept_encrypted_and_only_for_its_own_doctor(run):
    async def test(store):
        await save(store)
        assert await store.load("report", "room", "r1") == b"kidney"
        assert await store.load("report", "another room", "r1") is None
        assert await store.load("question", "room", "r1") is None
        assert b"kidney" not in (await store.shelf.get("r1")).body
        await save(store, data=b"newer")
        assert await store.all("report", "room") == [b"newer"]

    run(test)


def test_a_row_moved_to_another_patient_cannot_be_read(run):
    async def test(store):
        await save(store)
        row = await store.shelf.get("r1")
        await store.shelf.put(row._replace(key="r2", parent="p2"))
        with pytest.raises(InvalidTag):
            await store.load("report", "room", "r2")

    run(test)


def test_leaves_on_time_and_with_its_patient(run):
    async def test(store):
        await save(store, key="old", made=time.time() - 200)
        assert await store.load("report", "room", "old") is None and await store.all("report", "room") == []
        assert await store.has_room(0) and await store.shelf.get("old") is None
        await save(store, key="p1", kind="patient", parent="")
        await save(store, key="r1")
        await save(store, key="r2", parent="p2")
        await store.remove("p1")
        assert await store.shelf.get("p1") is None and await store.shelf.get("r1") is None
        assert await store.load("report", "room", "r2") == b"kidney"
        assert await store.all("report", "room", "p2") == [b"kidney"] and await store.all("report", "room", "p1") == []
        assert not await store.has_room(store.shelf.MOST_BYTES)
        most = store.shelf.MOST_BYTES * 3 // 4
        assert await store.has_room(most) and not await store.has_room(most, practice=True)

    run(test)


def test_the_site_erases_what_is_past_its_last_day_by_itself(run, monkeypatch):
    async def test(store):
        await save(store, key="old", made=time.time() - 200)
        await save(store, key="new")
        monkeypatch.setattr(relay, "EVERY_SECONDS", 0.01)
        monkeypatch.setattr(relay, "look_after", AsyncMock(return_value=0))
        watching = asyncio.create_task(relay.watch(SimpleNamespace(state=SimpleNamespace(store=store))))
        await asyncio.sleep(0.3)
        watching.cancel()
        assert await store.shelf.get("old") is None and await store.shelf.get("new")

    run(test)
