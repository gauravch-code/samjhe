"""Alerts by email, for doctors only, beside the ones on their phone.

An email can be read by others too. So it says that somebody needs help, and never who, or with what.
Brevo sends it. It learns the doctor's email address and one of our fixed sentences, and nothing about a patient.
"""

from html import escape
from typing import Annotated

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, StringConstraints

from . import config, passes
from .doctors import Doctor, Given, allowed, changing_doctor, listed_doctor
from .languages import VOICES, Language

SEND = "https://api.brevo.com/v3/smtp/email"
WAIT_SECONDS = 6
EMAIL = r"^[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+$"
Address = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200, pattern=EMAIL)]

router = APIRouter()


def ready() -> bool:
    return bool(config.MAIL_KEY and config.MAIL_FROM)


async def send(request: Request, doctor: Doctor, what: str, question: str = "") -> bool:
    """True if the email service took it. It never stops what the patient or the doctor is doing."""
    if not (ready() and doctor.email):
        return False
    words = VOICES[Language(doctor.language)].words
    title, line = getattr(words, what)
    # Like an alert on the phone: only the question's number, and the page finds its own link on that device.
    page = f"{config.SITE_URL}/doctor" + (f"#q={question}" if question else "")
    html = f'<p>{escape(line)}</p><p><a href="{escape(page)}">{escape(page)}</a></p><p>{escape(words.MAIL_END)}</p>'
    message = {
        "sender": {"name": "Samjhe?", "email": config.MAIL_FROM},
        "to": [{"email": doctor.email}],
        "subject": title,
        "htmlContent": html,
        "textContent": f"{line}\n\n{page}\n\n{words.MAIL_END}",
    }
    try:
        answer = await request.app.state.alerts.post(SEND, json=message, headers={"api-key": config.MAIL_KEY}, timeout=WAIT_SECONDS)
    except httpx.HTTPError:
        return False
    return answer.is_success


async def mail(request: Request, who: passes.Pass, what: str, question: str = "") -> bool:
    if who.kind != "doctor" or who.practice or not ready():
        return False
    doctor = await listed_doctor(request, who)
    return bool(doctor and doctor.state == "checked") and await send(request, doctor, what, question)


class SetEmail(BaseModel):
    doctor: Given
    language: Language
    email: Address | None = None  # None stops the emails


@router.post("/api/doctor/email")
async def set_email(request: Request, wanted: SetEmail):
    """A new address is kept only after its first email was taken, so a wrong one is noticed at once."""
    who = await allowed(request, wanted.doctor, "doctor")
    if who.practice:  # anybody can open a demo page, and would write to anybody
        raise HTTPException(403, ("mail_demo", "The demo sends no emails."))
    async with changing_doctor(request, who.room) as doctor:
        doctor.email, doctor.language = wanted.email or "", wanted.language
        if wanted.email and not await send(request, doctor, "ALERT_ON"):
            raise HTTPException(502, ("mail_failed", "The first email could not be sent. Check the address and try again."))
    return {}
