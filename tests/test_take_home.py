"""The voice note and the reminders must say what was confirmed, and never more."""

import json
import shutil
import subprocess
from urllib.parse import parse_qs, urlsplit

import pytest

from samjhe import config, take_home
from samjhe.languages import VOICES, Language
from samjhe.models import TakeHome
from tests.test_check import medicine

A = medicine(name="Med A", times=["night"], days=5)
B = medicine(name="Med B", times=["morning", "night"], food=None, days=None)


@pytest.mark.parametrize("language", list(Language))
def test_message_covers_every_medicine_at_its_own_time(language):
    words = VOICES[language].words
    text = take_home.message(words, TakeHome(medicines=[A, B], in_person=["Med C"]))
    morning, night = text.split(words.HEADINGS["night"])
    assert "Med A" not in morning and "Med B" in morning
    assert "Med A" in night and "Med B" in night
    assert words.as_told("Med C") in text and text.endswith(words.IF_UNSURE)
    assert words.HEADINGS["evening"] not in text and "None" not in text


def test_reminder_speaks_only_about_its_time():
    words = VOICES[Language.ENGLISH].words
    text = take_home.message(words, TakeHome(medicines=[A, B], only="morning"))
    assert text == (
        "Medicines to take in the morning. Med B: one tablet. If you are unsure, ask your doctor or pharmacist."
    )


def test_nothing_to_say_is_refused():
    for bad in ({"medicines": []}, {"medicines": [A], "only": "morning"}):
        with pytest.raises(ValueError):
            TakeHome(**bad)


@pytest.fixture(scope="module")
def run():
    if not shutil.which("node"):
        pytest.skip("Node.js is needed to run calendar.js")

    def run(code):
        script = (config.ROOT / "samjhe/static/calendar.js").read_text(encoding="utf-8")
        script += f"\nconst meds = {json.dumps([A.model_dump(mode='json'), B.model_dump(mode='json')])};\n"
        script += f"console.log(JSON.stringify({code}));"
        done = subprocess.run(["node", "-"], input=script.encode(), capture_output=True)
        assert not done.returncode, done.stderr.decode()
        return json.loads(done.stdout)

    return run


def test_reminders_drop_each_medicine_when_its_days_are_over(run):
    night = run("stretches(meds, 'night').map((s) => [s.from, s.count, s.medicines.map((m) => m.name)])")
    assert night == [[0, 5, ["Med A", "Med B"]], [5, 25, ["Med B"]]]
    assert run("stretches(meds, 'evening')") == []


def test_link_survives_the_trip_and_bad_links_are_refused(run):
    trip = "openLink(packLink({ language: 'te', medicines: meds, inPerson: ['मेड'], only: 'night' }))"
    opened = run(trip)
    assert opened["medicines"][0] == {**A.model_dump(mode="json")}
    assert opened["inPerson"] == ["मेड"] and opened["only"] == "night" and opened["language"] == "te"
    assert run("[openLink(''), openLink('abc'), openLink('#' + btoa('{\"m\":[[1,2]]}'))]") == [None] * 3


def test_calendar_file(run):
    text = run(
        "calendarFile([{ start: new Date(Date.UTC(2026, 11, 25, 15, 30)), count: 5,"
        " title: 'दवा; रात, ' + 'ब'.repeat(60), text: 'एक\\nदो', url: 'https://x.test/home#a' }],"
        " new Date(0))"
    )
    lines = text.split("\r\n")
    assert all(len(line.encode()) <= 75 for line in lines)
    whole = text.replace("\r\n ", "")
    assert "DTSTART:20261225T153000Z" in whole and "RRULE:FREQ=DAILY;COUNT=5" in whole
    assert "SUMMARY:दवा\\; रात\\, " in whole and "DESCRIPTION:एक\\nदो" in whole
    assert whole.count("BEGIN:VALARM") == 1


def test_first_reminder_is_never_in_the_past(run):
    code = "[firstTime('21:00', 0, now), firstTime('08:00', 0, now), firstTime('08:00', 5, now)]"
    times = run(f"((now) => {code}.map((d) => [d.getDate(), d.getHours()]))(new Date(2026, 11, 25, 20, 0))")
    assert times == [[25, 21], [26, 8], [31, 8]]


def test_android_link_fills_in_google_calendar(run):
    link = run(
        "googleLink({ start: new Date(2026, 11, 25, 21, 0), count: 5, title: 'रात', text: 'a & b\\nhttps://x.test/home#a=b' })"
    )
    parts = {key: value for key, (value,) in parse_qs(urlsplit(link).query).items()}
    assert parts["dates"] == "20261225T210000/20261225T211000" and parts["ctz"]
    assert parts["recur"] == "RRULE:FREQ=DAILY;COUNT=5" and parts["text"] == "रात"
    assert parts["details"].endswith("https://x.test/home#a=b")
