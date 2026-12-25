"""Who is a doctor here. Nobody can sign up: a doctor gets in only with an invitation we made.

An invitation is a link with the doctor's name and registration number inside, sealed with a secret
that only the server knows. Changing one letter breaks the seal, so a patient cannot turn their own
link into a doctor's. There is no list of doctors to store or to leak.

Make one after checking the person against the medical register:

    uv run python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345"
"""

import base64
import hashlib
import hmac
import json
import secrets
import sys
from dataclasses import dataclass

from . import config


@dataclass(frozen=True)
class Doctor:
    name: str
    registration: str
    practice: bool  # a pretend doctor, for trying the site. Every screen says so.
    key: str  # makes each invitation different, and names the doctor's room

    @property
    def room(self) -> str:
        return hashlib.sha256(self.key.encode()).hexdigest()


def _seal(body: str) -> str:
    seal = hmac.new(config.DOCTOR_SECRET.encode(), body.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(seal).decode().rstrip("=")


def _write(kind: str, doctor: Doctor, key: str) -> str:
    facts = json.dumps([kind, doctor.name, doctor.registration, doctor.practice, key], ensure_ascii=False)
    body = base64.urlsafe_b64encode(facts.encode()).decode().rstrip("=")
    return f"{body}.{_seal(body)}"


def _read(kind: str, given: str) -> list | None:
    body, _, seal = given.partition(".")
    if not hmac.compare_digest(seal.encode(), _seal(body).encode()):
        return None
    facts = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
    return facts[1:] if facts[0] == kind else None


def invite(name: str, registration: str) -> str:
    """A real doctor's private pass."""
    return _write("doctor", doctor := Doctor(name, registration, False, secrets.token_urlsafe(12)), doctor.key)


def practice() -> str:
    """A pass for a pretend doctor. It has no name, so nobody can choose one."""
    return _write("doctor", doctor := Doctor("", "", True, secrets.token_urlsafe(12)), doctor.key)


def doctor_from(given: str) -> Doctor | None:
    facts = _read("doctor", given)
    return Doctor(*facts) if facts else None


def patient_pass(doctor: Doctor) -> str:
    """What the doctor's patients get. It can ask questions, but cannot open the doctor's page."""
    return _write("patient", doctor, doctor.room)


def asked_doctor(given: str) -> tuple[Doctor, str] | None:
    """Which doctor a patient's link belongs to, and their room."""
    facts = _read("patient", given)
    return (Doctor(*facts[:3], ""), facts[3]) if facts else None


if __name__ == "__main__":
    if len(sys.argv) != 3 or not all(part.strip() for part in sys.argv[1:]):
        sys.exit('Give a name and a registration number: python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345"')
    if not config.DOCTOR_SECRET_IS_SET:
        sys.exit("Set DOCTOR_SECRET in .env first, to the same value as on the website.")
    print(f"{config.SITE_URL}/doctor#{invite(*(part.strip() for part in sys.argv[1:]))}")
