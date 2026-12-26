"""What happens when Sarvam is slow, or when somebody stops waiting."""

import asyncio

import httpx
import pytest

from samjhe import config, sarvam
from samjhe.sarvam import AT_ONCE, Sarvam, SarvamError


@pytest.fixture(autouse=True)
def no_cache(monkeypatch):
    monkeypatch.setattr(config, "CACHE_TEST_DATA", False)
    monkeypatch.setattr(config, "API_KEY", "test")


def slow(reply) -> Sarvam:
    return Sarvam(httpx.AsyncClient(transport=httpx.MockTransport(reply), base_url="https://sarvam.test"))


def test_a_request_is_finished_when_nobody_waits_any_more():
    async def run():
        go, started, finished = asyncio.Event(), 0, 0

        async def reply(request):
            nonlocal started, finished
            started += 1
            await go.wait()
            finished += 1
            return httpx.Response(200, json={})

        app = slow(reply)
        waiting = [asyncio.create_task(app._call("POST", "/x", json={})) for _ in range(AT_ONCE + 5)]
        await asyncio.sleep(0.05)
        assert started == AT_ONCE
        for one in waiting:
            one.cancel()
        assert all(isinstance(e, asyncio.CancelledError) for e in await asyncio.gather(*waiting, return_exceptions=True))
        go.set()
        await asyncio.sleep(0.05)
        assert started == finished == AT_ONCE  # those still in the queue were never sent, so they cost nothing
        assert await asyncio.wait_for(app._call("POST", "/x", json={}), 1) == {}
        assert not app._sending
        await app.close()

    asyncio.run(run())


def test_reading_stops_by_the_clock(monkeypatch):
    monkeypatch.setattr(sarvam, "READ_SECONDS", 0.3)
    monkeypatch.setattr(sarvam, "POLL_SECONDS", 0.01)

    async def run():
        async def reply(request):
            await asyncio.sleep(0.05)  # every look at the job takes time as well
            return httpx.Response(200, json={"job_id": "j", "status": "running"})

        app, began = slow(reply), asyncio.get_running_loop().time()
        with pytest.raises(SarvamError) as error:
            await app.read_prescription(b"photo", "a.png", "image/png")
        assert error.value.code == "slow"
        assert asyncio.get_running_loop().time() - began < 1
        await app.close()

    asyncio.run(run())
