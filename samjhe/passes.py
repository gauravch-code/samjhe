"""Who is who. Nobody can sign up: everyone gets in with a link that somebody gave them.

- We make a doctor's link by hand, after checking the medical register.
- The doctor's page makes a link for their assistant, who can add patients but not answer them.
- The assistant's page makes a link for each patient, who can only ask, and one for their family,
  who are only told when the patient needs a call.

Each link says who it is for, sealed with a secret that only the server knows. Changing one letter
breaks the seal, so a patient cannot turn their own link into a doctor's.

    uv run python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345" "Example Clinic, Warangal"

Doctors given the same clinic name are colleagues: they are asked first when one of them is busy.
"""

import base64
import hashlib
import hmac
import json
import secrets
import sys
from dataclasses import astuple, dataclass, replace

from . import config


SECOND = "2"


@dataclass(frozen=True)
class Pass:
    kind: str  # doctor, assistant, person or family
    name: str  # the doctor's
    registration: str
    practice: bool  # a pretend doctor, for trying the site. Every screen says so.
    room: str  # everything of one doctor is kept under this
    patient: str = ""
    clinic: str = ""

    def about(self) -> dict:
        # A practice clinic has two pretend doctors, so that a question can go from one to the other.
        second = self.practice and self.name == SECOND
        name = "" if self.practice else self.name
        return {"name": name, "registration": self.registration, "practice": self.practice, "second": second}

    @property
    def spoken_name(self) -> str:
        return "" if self.practice else self.name

    def group(self) -> str:
        """The same for every doctor of one clinic. Practice clinics and real ones never mix."""
        return f"clinic\n{self.practice}\n{(self.clinic or self.room).casefold()}"

    def colleague(self) -> "Pass":
        """The second pretend doctor of a practice clinic."""
        return replace(self, name=SECOND, room=f"{self.room}-2")

    def for_assistant(self) -> str:
        return write(replace(self, kind="assistant", patient=""))

    def for_patient(self, patient: str) -> str:
        return write(replace(self, kind="person", patient=patient))

    def for_family(self, patient: str) -> str:
        return write(replace(self, kind="family", patient=patient))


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


def invite(name: str, registration: str, clinic: str = "") -> str:
    """A real doctor's private link."""
    return write(Pass("doctor", name, registration, False, secrets.token_urlsafe(12), clinic=" ".join(clinic.split())))


def practice() -> tuple[Pass, Pass]:
    """Two pretend doctors of one clinic. They have no names, so nobody can choose one."""
    room = secrets.token_urlsafe(12)
    first = Pass("doctor", "", "", True, room, clinic=room)
    return first, first.colleague()


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4) or not all(part.strip() for part in sys.argv[1:]):
        sys.exit('Give a name, a registration number and, if there is one, a clinic: "Dr. Asha Rao" "TSMC 12345" "Example Clinic"')
    if not config.DOCTOR_SECRET_IS_SET:
        sys.exit("Set DOCTOR_SECRET in .env first, to the same value as on the website.")
    print(f"{config.SITE_URL}/doctor#{invite(*(part.strip() for part in sys.argv[1:]))}")
