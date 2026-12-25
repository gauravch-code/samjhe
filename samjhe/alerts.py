"""Alerts on the doctor's phone, through the phone's own notification service (Web Push).

The alert says only that a patient needs help. A locked phone shows it to anyone nearby, so it has
no name and no question. Tapping it opens the question, with that patient's reports.
"""

import asyncio
import base64
import hashlib
import hmac
import json
import time
from typing import Annotated
from urllib.parse import urlsplit

import http_ece
import httpx
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from fastapi import APIRouter, HTTPException, Request
from py_vapid import Vapid02
from pydantic import BaseModel, Field

from . import config, passes
from .clinic import Given, allowed
from .languages import VOICES, Language
from .store import DAY, KEEP_PRACTICE

# The notification services of Chrome, Firefox, Safari and Edge. Nothing is sent anywhere else.
SERVICES = ("fcm.googleapis.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com")
MOST_PHONES = 5  # for one doctor
WAIT_SECONDS = 6

router = APIRouter()


def _signing_key() -> ec.EllipticCurvePrivateKey:
    """Phones trust alerts signed by one key. It comes from the secret, so there is no second secret to look after."""
    order = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
    seed = hmac.new(config.DOCTOR_SECRET.encode(), b"samjhe: alerts", hashlib.sha512).digest()
    return ec.derive_private_key(int.from_bytes(seed) % (order - 1) + 1, ec.SECP256R1())


def _point(key: ec.EllipticCurvePublicKey) -> bytes:
    return key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)


def _text(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).decode().rstrip("=")


def _bytes(text: str) -> bytes:
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


class Keys(BaseModel):
    p256dh: str = Field(max_length=200)
    auth: str = Field(max_length=100)


class Phone(BaseModel):
    endpoint: str = Field(max_length=1_000)
    keys: Keys


class TurnOn(BaseModel):
    doctor: Given
    language: Language
    phone: Phone


class TurnOff(BaseModel):
    doctor: Given
    endpoint: Annotated[str, Field(max_length=1_000)]


class Kept(BaseModel):
    phone: Phone
    language: Language


def _name(room: str, endpoint: str) -> str:
    return "alert-" + hashlib.sha256(f"{room}\n{endpoint}".encode()).hexdigest()


def _is_a_service(endpoint: str) -> bool:
    parts = urlsplit(endpoint)
    host = parts.hostname or ""
    return parts.scheme == "https" and parts.port in (None, 443) and any(
        host.endswith(known) if known.startswith(".") else host == known for known in SERVICES
    )


async def _send(client: httpx.AsyncClient, kept: Kept, what: str, question: str, practice: bool) -> int:
    """Gives back the service's answer, or 0 if it could not be reached."""
    title, body = getattr(VOICES[kept.language].words, what)
    words = json.dumps({"title": title, "body": body, "question": question, "practice": practice}, ensure_ascii=False)
    phone, parts = kept.phone, urlsplit(kept.phone.endpoint)
    sealed = http_ece.encrypt(
        words.encode(),
        private_key=ec.generate_private_key(ec.SECP256R1()),
        dh=_bytes(phone.keys.p256dh),
        auth_secret=_bytes(phone.keys.auth),
        version="aes128gcm",
    )
    claims = {"sub": config.SITE_URL, "aud": f"https://{parts.netloc}", "exp": int(time.time()) + 12 * 3600}
    headers = {
        **Vapid02(private_key=_signing_key()).sign(claims),
        "Content-Encoding": "aes128gcm",
        "Content-Type": "application/octet-stream",
        "TTL": str(24 * 3600),
        "Urgency": "high",
    }
    try:
        return (await client.post(phone.endpoint, content=sealed, headers=headers, timeout=WAIT_SECONDS)).status_code
    except httpx.HTTPError:
        return 0


async def alert(request: Request, who: passes.Pass, what: str, question: str = "") -> bool:
    """Alert every phone of this doctor. True if at least one service took it."""
    store = request.app.state.store
    phones = [Kept.model_validate_json(data) for data in await store.all("alert", who.room)]
    answers = await asyncio.gather(*(_send(request.app.state.alerts, kept, what, question, who.practice) for kept in phones))
    for kept, status in zip(phones, answers, strict=True):
        if status in (404, 410):  # the doctor turned alerts off in the phone's settings
            await store.remove(_name(who.room, kept.phone.endpoint))
    return any(200 <= status < 300 for status in answers)


@router.get("/api/alerts/key")
async def key():
    return {"key": _text(_point(_signing_key().public_key()))}


@router.post("/api/alerts/on")
async def turn_on(request: Request, wanted: TurnOn):
    who, store = allowed(wanted.doctor, "doctor"), request.app.state.store
    endpoint = wanted.phone.endpoint
    if not _is_a_service(endpoint):
        raise HTTPException(422, ("alerts", "This browser cannot receive alerts. Try Chrome, or Safari on an iPhone."))
    known, name = await store.all("alert", who.room), _name(who.room, endpoint)
    if len(known) >= MOST_PHONES and not await store.load("alert", who.room, name):
        raise HTTPException(422, ("phones", "Alerts are already on for 5 devices. Turn one off first."))
    kept = Kept(phone=wanted.phone, language=wanted.language)
    try:
        status = await _send(request.app.state.alerts, kept, "ALERT_ON", "", who.practice)
    except (ValueError, http_ece.ECEException):  # not a real address
        status = 0
    if not 200 <= status < 300:
        raise HTTPException(502, ("alerts_failed", "The first alert did not arrive. Please try again."))
    # Alerts must not stop by themselves after a month, so a real doctor's stay on for a year.
    keep = KEEP_PRACTICE if who.practice else 365 * DAY
    await store.save("alert", who.room, name, kept.model_dump_json().encode(), made=time.time(), keep=keep)
    return {}


@router.post("/api/alerts/off")
async def turn_off(request: Request, wanted: TurnOff):
    who = allowed(wanted.doctor, "doctor")
    await request.app.state.store.remove(_name(who.room, wanted.endpoint))
    return {}
