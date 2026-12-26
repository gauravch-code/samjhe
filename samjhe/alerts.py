"""Alerts through the phone's own notification service (Web Push).

Doctors, the clinic, a patient's family and the patient can each turn them on for their own page.
A locked phone shows an alert to anyone nearby, so it never has a name, a question or an answer.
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
from .clinic import find_patient, keep_for
from .doctors import BAD_PASS, Given, allowed
from .languages import VOICES, Language
from .mail import mail
from .store import DAY

# The notification services of Chrome, Firefox, Safari and Edge. Nothing is sent anywhere else.
SERVICES = ("fcm.googleapis.com", ".push.services.mozilla.com", ".push.apple.com", ".notify.windows.com")
MOST_PHONES = 5  # for one page
WAIT_SECONDS = 6
# Google's service sometimes says "gone" about a new address that works a second later (seen on 24 Dec 2026).
GONE, TRY_AGAIN_AFTER = (404, 410), (0.4, 1, 2)  # seconds
NEW = DAY  # so a new address is never forgotten because of that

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


EVERYONE = ("doctor", "assistant", "person", "family")


def place(who: passes.Pass) -> str:
    """Whose alerts these are: the doctor's, the clinic's, or those of one patient or their family."""
    return who.room if who.kind == "doctor" else f"{who.room}\n{who.kind}\n{who.patient}"


class TurnOn(BaseModel):
    link: Given
    language: Language
    phone: Phone


class TurnOff(BaseModel):
    link: Given
    endpoint: Annotated[str, Field(max_length=1_000)]


class Kept(BaseModel):
    phone: Phone
    language: Language
    made: float = 0


def _name(where: str, endpoint: str) -> str:
    return "alert-" + hashlib.sha256(f"{where}\n{endpoint}".encode()).hexdigest()


def _is_a_service(endpoint: str) -> bool:
    try:
        parts = urlsplit(endpoint)
        port = parts.port
    except ValueError:  # a port that cannot exist
        return False
    host = parts.hostname or ""
    return parts.scheme == "https" and port in (None, 443) and any(
        host.endswith(known) if known.startswith(".") else host == known for known in SERVICES
    )


async def _send(client: httpx.AsyncClient, kept: Kept, what: str, question: str, practice: bool) -> int:
    for seconds in TRY_AGAIN_AFTER:
        if (status := await _send_once(client, kept, what, question, practice)) not in GONE:
            return status
        await asyncio.sleep(seconds)
    return await _send_once(client, kept, what, question, practice)


async def _send_once(client: httpx.AsyncClient, kept: Kept, what: str, question: str, practice: bool) -> int:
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
    """Alert every phone that this page turned on, and email a doctor. True if at least one service took it."""
    where = place(who)
    store = request.app.state.store
    phones = [Kept.model_validate_json(data) for data in await store.all("alert", where)]
    mailed, *answers = await asyncio.gather(
        mail(request, who, what, question),
        *(_send(request.app.state.alerts, kept, what, question, who.practice) for kept in phones),
    )
    for kept, status in zip(phones, answers, strict=True):
        if status in GONE and time.time() - kept.made > NEW:  # turned off in the phone's settings
            await store.remove(_name(where, kept.phone.endpoint))
    return mailed or any(200 <= status < 300 for status in answers)


async def forget_phones(request: Request, who: passes.Pass) -> None:
    """After a new link, the lost phone must not get alerts any more."""
    store, where = request.app.state.store, place(who)
    for data in await store.all("alert", where):
        await store.remove(_name(where, Kept.model_validate_json(data).phone.endpoint))


@router.get("/api/alerts/key")
async def key():
    return {"key": _text(_point(_signing_key().public_key()))}


@router.post("/api/alerts/on")
async def turn_on(request: Request, wanted: TurnOn):
    who, store = await allowed(request, wanted.link, *EVERYONE), request.app.state.store
    where = place(who)
    if who.patient and not await find_patient(request, who.room, who.patient):
        raise HTTPException(403, BAD_PASS)
    endpoint = wanted.phone.endpoint
    if not _is_a_service(endpoint):
        raise HTTPException(422, ("alerts", "This browser cannot receive alerts. Try Chrome, or Safari on an iPhone."))
    known, name = await store.all("alert", where), _name(where, endpoint)
    if len(known) >= MOST_PHONES and not await store.load("alert", where, name):
        raise HTTPException(422, ("phones", "Alerts are already on for 5 devices. Turn one off first."))
    kept = Kept(phone=wanted.phone, language=wanted.language, made=time.time())
    try:
        status = await _send(request.app.state.alerts, kept, "ALERT_ON", "", who.practice)
    except (ValueError, http_ece.ECEException):  # not a real address
        status = 0
    if not 200 <= status < 300:
        raise HTTPException(502, ("alerts_failed", "The first alert did not arrive. Please try again."))
    # Alerts at a clinic must not stop by themselves after a month, so they stay on for a year.
    keep = keep_for(who) if who.practice or who.patient else 365 * DAY
    await store.save("alert", where, name, kept.model_dump_json().encode(), parent=who.patient, made=time.time(), keep=keep)
    return {}


@router.post("/api/alerts/off")
async def turn_off(request: Request, wanted: TurnOff):
    who = await allowed(request, wanted.link, *EVERYONE)
    await request.app.state.store.remove(_name(place(who), wanted.endpoint))
    return {}
