"""Who is who. Everyone gets in with a private link, and the link decides which page it opens.

- A doctor asks to join. Their link opens nothing until a person has checked them (team.py).
- A clinic can sign up too, and then invites its own doctors and confirms them (desk.py).
- The doctor's page makes a link for their assistant, who can add patients but not answer them.
- The assistant's page makes a link for each patient, who can only ask.

Each link says who it is for, sealed with a secret that only the server knows. Changing one letter
breaks the seal, so a patient cannot turn their own link into a doctor's. A doctor who is somebody's
patient has two links, and neither shows anything of the other.

The page for checking doctors opens with a link that only this command makes:

    uv run python -m samjhe.passes team "Your name"

It can also make a doctor's link directly, after you have checked them yourself:

    uv run python -m samjhe.passes "Dr. Asha Rao" "TSMC 12345" "Example Clinic, Warangal" cardiology

Doctors given the same clinic name are colleagues: they are asked first when one of them is busy.
The city can follow the specialty. Then doctors of the same city are asked before others.
"""

import base64
import hashlib
import hmac
import json
import secrets
import sys
import time
from dataclasses import astuple, dataclass, replace

from . import config


SECOND = "2"
TEAM_DAYS = 90  # the link that lets doctors in is the most powerful one, so it does not last


@dataclass(frozen=True)
class Pass:
    kind: str  # doctor, assistant, person, desk or invite (a clinic that signed up), or team: whoever checks them
    name: str  # the doctor's
    registration: str
    practice: bool  # a pretend doctor, for trying the site. Every screen says so.
    room: str  # everything of one doctor is kept under this
    patient: str = ""
    clinic: str = ""
    # New parts come last and have a default, so that older links still open.
    specialty: str = ""
    turn: int = 0  # which of the doctor's links this is. Only the newest works.
    listed: bool = False  # opens nothing unless this doctor is on the list
    until: float = 0
    city: str = ""  # as the doctor wrote it
    house: str = ""  # the clinic that signed up and vouched for this doctor (clinics.py)
    house_turn: int = 0  # on a link that the clinic made for its staff: ends with the clinic's own link

    def about(self) -> dict:
        # A practice clinic has two pretend doctors, so that a question can go from one to the other.
        second = self.practice and self.name == SECOND
        name = "" if self.practice else self.name
        return {"name": name, "registration": self.registration, "specialty": self.specialty, "practice": self.practice, "second": second}

    @property
    def spoken_name(self) -> str:
        return "" if self.practice else self.name

    def group(self) -> str:
        """The same for every doctor of one clinic. Practice clinics and real ones never mix."""
        # A clinic that was checked has its own number here, so nobody becomes a colleague by typing its name.
        return f"clinic\n{self.practice}\n{self.house or (self.clinic or self.room).casefold()}"

    def colleague(self) -> "Pass":
        """The second pretend doctor of a practice clinic."""
        return replace(self, name=SECOND, room=f"{self.room}-2")

    def for_assistant(self) -> str:
        return write(replace(self, kind="assistant", patient=""))

    def for_patient(self, patient: str) -> str:
        return write(replace(self, kind="person", patient=patient))


def seal(body: str) -> str:
    made = hmac.new(config.DOCTOR_SECRET.encode(), body.encode(), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(made).decode().rstrip("=")


def write(given: Pass) -> str:
    body = base64.urlsafe_b64encode(json.dumps(astuple(given), ensure_ascii=False).encode()).decode().rstrip("=")
    return f"{body}.{seal(body)}"


def read(text: str, *kinds: str) -> Pass | None:
    body, _, given = text.partition(".")
    if not hmac.compare_digest(given.encode(), seal(body).encode()):
        return None
    found = Pass(*json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4))))
    return found if found.kind in kinds and not 0 < found.until < time.time() else None


def invite(name: str, registration: str, clinic: str = "", specialty: str = "", city: str = "") -> str:
    """The private link of a real doctor whom we have checked ourselves."""
    return write(Pass("doctor", name, registration, False, secrets.token_urlsafe(12), clinic=" ".join(clinic.split()), specialty=specialty, city=" ".join(city.split())))


def team(name: str, practice: bool = False) -> str:
    """For whoever checks the doctors. A practice one sees only made-up doctors."""
    return write(Pass("team", name, "", practice, secrets.token_urlsafe(12), until=time.time() + TEAM_DAYS * 24 * 3600))


def practice() -> tuple[Pass, Pass]:
    """Two pretend doctors of one clinic. They have no names, so nobody can choose one."""
    room = secrets.token_urlsafe(12)
    first = Pass("doctor", "", "", True, room, clinic=room, specialty="general")
    return first, first.colleague()


if __name__ == "__main__":
    from .doctors import Specialty

    given = [part.strip() for part in sys.argv[1:]]
    if not config.DOCTOR_SECRET_IS_SET:
        sys.exit("Set DOCTOR_SECRET in .env first, to the same value as on the website.")
    if len(given) == 2 and given[0] == "team" and given[1]:
        print(f"{config.SITE_URL}/team#{team(given[1])}")
    elif len(given) in (4, 5) and all(given) and given[3] in set(Specialty):
        print(f"{config.SITE_URL}/doctor#{invite(*given)}")
    else:
        sys.exit(f"""Give either of these:
  team "Your name"
  "Dr. Asha Rao" "TSMC 12345" "Example Clinic" cardiology "Hyderabad"
The city is optional: with it, doctors of the same city are asked before others.
The specialty is one of: {", ".join(Specialty)}""")
