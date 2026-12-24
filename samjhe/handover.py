"""Hand a calendar file to the phone's calendar app.

An iPhone opens its calendar only for a file that comes from a website. A file made inside
the page is just saved. So the page sends the file here, and the phone fetches it back from
an address nobody can guess. It is kept in memory for ten minutes, and never saved.
"""

import secrets
import time

from fastapi import APIRouter, HTTPException, Request, Response

KEEP_SECONDS = 600
MAX_BYTES = 100_000
MAX_FILES = 200

router = APIRouter()
waiting: dict[str, tuple[float, bytes]] = {}


def _forget_old() -> None:
    for key in [key for key, (made, _) in waiting.items() if time.monotonic() - made > KEEP_SECONDS]:
        del waiting[key]


@router.post("/api/calendar")
async def keep(request: Request):
    data = b""
    async for piece in request.stream():
        data += piece
        if len(data) > MAX_BYTES:
            raise HTTPException(413, ("details", "Please check the medicine details."))
    if not data.startswith(b"BEGIN:VCALENDAR\r\n"):
        raise HTTPException(422, ("details", "Please check the medicine details."))
    _forget_old()
    while len(waiting) >= MAX_FILES:
        del waiting[next(iter(waiting))]
    key = secrets.token_urlsafe(24)
    waiting[key] = (time.monotonic(), data)
    return {"url": f"/calendar/{key}/medicines.ics"}


@router.get("/calendar/{key}/medicines.ics")
async def give(key: str):
    _forget_old()
    if key not in waiting:
        raise HTTPException(404, "This calendar link has expired. Go back and add the reminders again.")
    headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    return Response(waiting[key][1], media_type="text/calendar; charset=utf-8", headers=headers)
