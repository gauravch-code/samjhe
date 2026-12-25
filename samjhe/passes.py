"""Who is who. Nobody can sign up: everyone gets in with a link that somebody gave them.

- We make a doctor's link by hand, after checking the medical register.
- The doctor's page makes a link for their assistant, who can add patients but not answer them.
- The assistant's page makes a link for each patient, who can only ask.

Each link says who it is for, sealed with a secret that only the server knows. Changing one letter
breaks the seal, so a patient cannot turn their own link into a doctor's.

    uv run python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345"
"""

import base64
import hashlib
import hmac
import json
import secrets
import sys
from dataclasses import astuple, dataclass, replace

from . import config


@dataclass(frozen=True)
class Pass:
    kind: str  # doctor, assistant or person
    name: str  # the doctor's
    registration: str
    practice: bool  # a pretend doctor, for trying the site. Every screen says so.
    room: str  # everything of one doctor is kept under this
    patient: str = ""

    def about(self) -> dict:
        return {"name": self.name, "registration": self.registration, "practice": self.practice}

    def for_assistant(self) -> str:
        return write(replace(self, kind="assistant", patient=""))

    def for_patient(self, patient: str) -> str:
        return write(replace(self, kind="person", patient=patient))


def _seal(body: str) -> str:
    seal = hmac.new(config.DOCTOR_SECRET.encode(), body.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(seal).decode().rstrip("=")


def write(given: Pass) -> str:
    body = base64.urlsafe_b64encode(json.dumps(astuple(given), ensure_ascii=False).encode()).decode().rstrip("=")
    return f"{body}.{_seal(body)}"


def read(text: str, *kinds: str) -> Pass | None:
    body, _, seal = text.partition(".")
    if not hmac.compare_digest(seal.encode(), _seal(body).encode()):
        return None
    found = Pass(*json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))))
    return found if found.kind in kinds else None


def invite(name: str, registration: str) -> str:
    """A real doctor's private link."""
    return write(Pass("doctor", name, registration, False, secrets.token_urlsafe(12)))


def practice() -> str:
    """A pretend doctor. They have no name, so nobody can choose one."""
    return write(Pass("doctor", "", "", True, secrets.token_urlsafe(12)))


if __name__ == "__main__":
    if len(sys.argv) != 3 or not all(part.strip() for part in sys.argv[1:]):
        sys.exit('Give a name and a registration number: python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345"')
    if not config.DOCTOR_SECRET_IS_SET:
        sys.exit("Set DOCTOR_SECRET in .env first, to the same value as on the website.")
    print(f"{config.SITE_URL}/doctor#{invite(*(part.strip() for part in sys.argv[1:]))}")
