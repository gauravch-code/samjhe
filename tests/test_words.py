"""Every language must have every word, or someone sees a blank button."""

import json
import re
import shutil
import subprocess

import pytest

from samjhe import config, sarvam
from samjhe.languages import FOR_PATIENTS, Language
from samjhe.spoken import CODES, written

STATIC = config.ROOT / "samjhe" / "static"
SHAPE = """
const shape = (o, at = "") => Object.entries(o).flatMap(([key, value]) =>
  value && typeof value === "object" ? shape(value, `${at}${key}.`) : [`${at}${key}:${typeof value}`]);
console.log(JSON.stringify(Object.fromEntries(Object.entries(WORDS).map(([code, words]) => [code, shape(words)]))));
"""


@pytest.fixture(scope="module")
def words():
    if not shutil.which("node"):
        pytest.skip("Node.js is needed to read words.js")
    patients = json.dumps({code: written(code)["screen"] for code in CODES})
    script = f"const PATIENT_WORDS = {patients};\n" + (STATIC / "words.js").read_text(encoding="utf-8") + SHAPE
    done = subprocess.run(["node", "-"], input=script.encode(), capture_output=True, check=True)
    return json.loads(done.stdout)


def test_page_and_server_know_the_same_languages(words):
    assert set(words) == {language.value for language in Language}


def test_no_language_is_missing_a_word(words):
    def screen(code):
        return {word for word in words[code] if not word.startswith(("errors.", "byMachine"))}

    for code in words:
        assert screen(code) == screen("en"), code


def test_every_word_the_page_asks_for_exists(words):
    page = "".join((STATIC / name).read_text(encoding="utf-8") for name in ("index.html", "home.html", "doctor.html", "clinic.html", "ask.html", "try.html", "team.html", "clinics.html", "app.html", "privacy.html", "missing.html"))
    known = {word.split(":")[0].split(".")[0] for word in words["en"]}
    assert set(re.findall(r'data-(?:t|p|t-label|t-hint)="(\w+)"', page)) <= known


def test_every_error_is_translated(words):
    server = "".join((STATIC.parent / f"{name}.py").read_text(encoding="utf-8") for name in ("main", "clinic", "asked", "relay", "questions", "alerts", "reply", "doctors", "team", "mail", "clinics", "desk"))
    sent = {code for code, _ in sarvam.FRIENDLY.values()} | set(re.findall(r'\([45]\d\d, \("(\w+)"', server))
    sent |= set(re.findall(r'^[A-Z_]+ = \("(\w+)", "[A-Z]', server, re.M)) | set(re.findall(r'"code": "(\w+)"', server))
    sent |= set(re.findall(r'SarvamError\(\s*"(\w+)"', (STATIC.parent / "sarvam.py").read_text(encoding="utf-8")))
    assert {"pass", "gone", "store", "phones", "no_space", "credits", "kind", "unreachable"} <= sent
    for code in set(words) - {"en", *FOR_PATIENTS}:  # the server already writes English
        assert {f"errors.{name}:string" for name in sent} <= set(words[code]), code


def test_every_line_of_the_record_has_words(words):
    from typing import get_args

    from samjhe.asked import Event

    kinds = set(get_args(Event.model_fields["what"].annotation)) - {"passed", "told"}
    kinds |= {f"passed_{stage}" for stage in ("own", "clinic", "city", "all", "nobody")} | {"told_clinic"}
    for code in words:
        assert {f"record.{kind}:string" for kind in kinds} <= set(words[code])


def test_every_specialty_has_a_name(words):
    from samjhe.doctors import Specialty

    for code in words:
        assert {f"specialties.{specialty}:string" for specialty in Specialty} == {word for word in words[code] if word.startswith("specialties.")}


def test_a_language_nobody_has_checked_is_not_offered(words):
    """Doctors and clinics are not offered these. Patients are, and the page says that no person checked them."""
    by_machine = {code for code in words if "byMachine:boolean" in words[code]}
    assert by_machine == {"ta", *CODES} == {code for code in words if "byMachineNote:string" in words[code]}


@pytest.mark.parametrize("name", ["index.html", "home.html", "doctor.html", "clinic.html", "ask.html", "try.html", "team.html", "clinics.html", "app.html", "listening.html", "privacy.html"])
def test_no_two_parts_of_a_page_share_a_name(name):
    ids = re.findall(r'\bid="([^"]+)"', (STATIC / name).read_text(encoding="utf-8"))
    assert len(ids) == len(set(ids))
