"""Keeps patients, reports, questions and alert addresses, for as long as they are allowed to stay.

Everything is encrypted before it is written, with a key made from DOCTOR_SECRET, so a copy of the
database alone is unreadable. Each piece is locked to its own place: swapping two patients' rows in
the database makes both unreadable, rather than showing one patient's report as another's.

With DATABASE_URL set, this uses Postgres. Without it, everything is in memory and a restart clears it.
"""

import asyncio
import hashlib
import hmac
import secrets
import time
from contextlib import suppress
from typing import NamedTuple

import asyncpg
from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from . import config

DAY = 24 * 3600
KEEP = 30 * DAY
KEEP_PRACTICE = DAY


class Row(NamedTuple):
    key: str
    kind: str
    room: str
    parent: str  # the patient that a report or question belongs to
    made: float
    until: float
    body: bytes


class Memory:
    MOST_BYTES = 80_000_000

    def __init__(self):
        self.rows: dict[str, Row] = {}

    async def put(self, row: Row) -> None:
        self.rows[row.key] = row

    async def replace(self, row: Row, old: bytes) -> bool:
        if row.key not in self.rows or self.rows[row.key].body != old:
            return False
        self.rows[row.key] = row
        return True

    async def get(self, key: str) -> Row | None:
        return self.rows.get(key)

    async def find(self, kind: str, room: str, parent: str) -> list[Row]:
        found = (r for r in self.rows.values() if (r.kind, r.room) == (kind, room) and parent in ("", r.parent))
        return sorted(found, key=lambda r: r.made)

    async def remove(self, key: str) -> None:
        self.rows = {k: r for k, r in self.rows.items() if k != key and r.parent != key}

    async def forget(self, now: float) -> None:
        self.rows = {k: r for k, r in self.rows.items() if r.until > now}

    async def size(self) -> int:
        return sum(len(r.body) for r in self.rows.values())

    async def close(self) -> None:
        pass


class Database:
    MOST_BYTES = 700_000_000  # the free database holds 1 GB
    TABLE = """
        create table if not exists kept (
            key text primary key, kind text not null, room text not null, parent text not null,
            made double precision not null, until double precision not null, body bytea not null);
        create index if not exists kept_room on kept (room, kind);
        create index if not exists kept_parent on kept (parent);
        create index if not exists kept_until on kept (until);
    """

    def __init__(self, url: str):
        self.url = url
        self.connecting = asyncio.Lock()
        self.pool: asyncpg.Pool | None = None

    async def _open(self) -> asyncpg.Pool:
        """Connects when first needed. If the database is away, explaining medicines still works."""
        async with self.connecting:
            if not self.pool:
                pool = await asyncpg.create_pool(self.url, min_size=1, max_size=5, timeout=10, command_timeout=20)
                try:
                    await pool.execute(self.TABLE)
                except BaseException:
                    pool.terminate()
                    raise
                self.pool = pool
        return self.pool

    async def put(self, row: Row) -> None:
        await (await self._open()).execute(
            """insert into kept values ($1, $2, $3, $4, $5, $6, $7)
               on conflict (key) do update set body = excluded.body, until = excluded.until""",
            *row,
        )

    async def replace(self, row: Row, old: bytes) -> bool:
        wanted = "update kept set body = $2, until = $3 where key = $1 and body = $4"
        return await (await self._open()).execute(wanted, row.key, row.body, row.until, old) == "UPDATE 1"

    async def get(self, key: str) -> Row | None:
        found = await (await self._open()).fetchrow("select * from kept where key = $1", key)
        return Row(*found) if found else None

    async def find(self, kind: str, room: str, parent: str) -> list[Row]:
        wanted = "select * from kept where room = $1 and kind = $2 and $3 in ('', parent) order by made"
        found = await (await self._open()).fetch(wanted, room, kind, parent)
        return [Row(*row) for row in found]

    async def remove(self, key: str) -> None:
        await (await self._open()).execute("delete from kept where key = $1 or parent = $1", key)

    async def forget(self, now: float) -> None:
        await (await self._open()).execute("delete from kept where until <= $1", now)

    async def size(self) -> int:
        return int(await (await self._open()).fetchval("select coalesce(sum(length(body)), 0) from kept"))

    async def close(self) -> None:
        if self.pool:
            await self.pool.close()


class Store:
    def __init__(self, shelf: Memory | Database):
        self.shelf = shelf
        key = hmac.new(config.DOCTOR_SECRET.encode(), b"samjhe: what is kept", hashlib.sha256).digest()
        self.box = AESGCM(key)

    @classmethod
    def new(cls) -> "Store":
        return cls(Database(config.DATABASE_URL) if config.DATABASE_URL else Memory())

    @staticmethod
    def _place(key: str, kind: str, room: str, parent: str) -> bytes:
        return "\n".join((key, kind, room, parent)).encode()

    async def save(
        self, kind: str, room: str, key: str, data: bytes, *, parent: str = "", made: float, keep: float, old: bytes | None = None
    ) -> bool:
        """With `old`, save only if nothing has changed since `look` gave it. False if it did, or if it was removed."""
        lock = secrets.token_bytes(12)
        body = lock + self.box.encrypt(lock, data, self._place(key, kind, room, parent))
        row = Row(key, kind, room, parent, made, made + keep, body)
        if old is not None:
            return await self.shelf.replace(row, old)
        await self.shelf.put(row)
        return True

    def _open(self, row: Row) -> bytes:
        return self.box.decrypt(row.body[:12], row.body[12:], self._place(row.key, row.kind, row.room, row.parent))

    async def look(self, kind: str, room: str, key: str) -> tuple[bytes, bytes] | None:
        """What is kept, and how it is written now, for `save`."""
        row = await self.shelf.get(key)
        if not row or (row.kind, row.room) != (kind, room) or row.until <= time.time():
            return None
        return self._open(row), row.body

    async def load(self, kind: str, room: str, key: str) -> bytes | None:
        """Gives None for something that is gone, or that belongs to another doctor."""
        found = await self.look(kind, room, key)
        return found[0] if found else None

    async def all(self, kind: str, room: str, parent: str = "") -> list[bytes]:
        """Everything of one kind for one doctor, or only what belongs to one patient.

        What was written with another DOCTOR_SECRET is left out: one such row must not close a whole page.
        """
        found = []
        for row in await self.shelf.find(kind, room, parent):
            if row.until > time.time():
                with suppress(InvalidTag):
                    found.append(self._open(row))
        return found

    async def remove(self, key: str) -> None:
        """Remove something, and everything that belongs to it."""
        await self.shelf.remove(key)

    async def forget_old(self) -> None:
        """Erase what is past its last day. Nobody could open it any more, but it was still there."""
        await self.shelf.forget(time.time())

    async def has_room(self, more: int, practice: bool = False) -> bool:
        """Anyone can open a practice clinic, so those may fill only half of the space."""
        await self.forget_old()
        return await self.shelf.size() + more <= self.shelf.MOST_BYTES // (2 if practice else 1)

    async def close(self) -> None:
        await self.shelf.close()
