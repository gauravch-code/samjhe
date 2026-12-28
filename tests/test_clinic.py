"""What a clinic can do with a patient: write down what they agreed to, correct them, and stop other doctors."""

import asyncio
import re
import time

import httpx

from samjhe import clinic, main, passes, questions
from samjhe.config import ROOT
from tests.clinic_site import ASSISTANT, DOCTOR, add, ask, draft, inbox, report, site  # noqa: F401

MATE = passes.invite("Dr. Mate", "TSMC 777", specialty="kidneys")


def correct(site, patient, **new):
    details = {"name": patient["name"], "phone": patient["phone"], "language": patient["language"], "note": patient["note"], **new}
    return site.post("/api/clinic/correct", json={"clinic": ASSISTANT, "patient": patient["id"], **details})


def share(site, patient, on, clinic=ASSISTANT):
    return site.post("/api/clinic/share", json={"clinic": clinic, "patient": patient["id"], "on": on, "words": "said so"})


def reopened(site):
    return site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()["patients"][0]


def test_what_the_patient_agreed_to_is_kept_word_for_word(site):
    before = time.time()
    add(site, words="Keep my papers.", share="true", share_words="Another doctor may answer.")
    kept = reopened(site)["history"]
    assert [(entry["what"], entry["words"], entry["page"]) for entry in kept] == [
        ("agreed", "Keep my papers.", "assistant"),
        ("shares", "Another doctor may answer.", "assistant"),
    ]
    assert before <= kept[0]["at"] <= time.time()


def test_who_did_not_agree_to_other_doctors_has_no_such_line(site):
    assert [entry["what"] for entry in add(site).json()["history"]] == ["agreed"]


def test_a_correction_keeps_the_questions_the_papers_and_the_link(site):
    patient = add(site, name="Lakshmi Ama").json()
    ask(site, patient["link"])
    fixed = correct(site, patient, name="  Lakshmi   Amma ", phone="+91 90000 00000", language="hi").json()
    assert (fixed["name"], fixed["phone"], fixed["language"], fixed["note"]) == ("Lakshmi Amma", "+91 90000 00000", "hi", "Weak kidneys")
    assert (fixed["link"], fixed["reports"]) == (patient["link"], patient["reports"])
    assert fixed["history"][-1]["before"] == {"name": "Lakshmi Ama", "phone": "", "language": "te"}
    seen = inbox(site).json()["questions"]
    assert len(seen) == 1 and seen[0]["patient"]["name"] == "Lakshmi Amma"
    assert site.post("/api/ask/doctor", json={"to": patient["link"]}).json()["patient"] == "Lakshmi Amma"


def test_nothing_changed_adds_no_line(site):
    patient = add(site).json()
    assert len(correct(site, patient).json()["history"]) == len(patient["history"])


def test_a_correction_must_make_sense(site):
    patient = add(site).json()
    assert correct(site, patient, name="   ").status_code == 422
    assert correct(site, patient, phone="call me").status_code == 422
    assert reopened(site)["name"] == patient["name"]


def test_only_their_own_clinic_can_correct_or_change_sharing(site):
    patient = add(site).json()
    stranger = passes.read(MATE, "doctor").for_assistant()
    for link, status in ((stranger, 404), (patient["link"], 403)):
        details = {"clinic": link, "patient": patient["id"], "name": "X", "phone": "", "language": "te", "note": ""}
        assert site.post("/api/clinic/correct", json=details).status_code == status
        assert share(site, patient, True, link).status_code == status


def test_a_removed_patient_cannot_come_back_through_a_correction(site):
    patient = add(site).json()
    site.post("/api/clinic/remove", json={"clinic": ASSISTANT, "patient": patient["id"]})
    assert correct(site, patient, name="Ghost").status_code == 404
    assert site.post("/api/clinic/open", json={"clinic": ASSISTANT}).json()["patients"] == []


def helped(site):
    """A question that another doctor has accepted."""
    site.post("/api/doctor/helps", json={"doctor": MATE, "whose": "elsewhere", "on": True})
    inbox(site), inbox(site, MATE)
    patient = add(site, share="true").json()
    question = ask(site, patient["link"]).json()["id"]
    site.post("/api/doctor/busy", json={"doctor": DOCTOR, "question": question})
    assert site.post("/api/doctor/accept", json={"doctor": MATE, "question": question}).status_code == 200
    return patient, question


def test_whoever_stops_agreeing_gets_their_own_doctor_back_at_once(site):
    patient, question = helped(site)
    paper = patient["reports"][0]["id"]
    assert report(site, MATE, question, paper).status_code == 200
    assert not share(site, patient, False).json()["share"]
    assert report(site, MATE, question, paper).status_code in (403, 404)
    assert draft(site, question, MATE).status_code in (404, 409)
    assert inbox(site, MATE).json()["questions"] == inbox(site, MATE).json()["offers"] == []
    mine = inbox(site).json()["questions"][0]
    assert (mine["stage"], mine["by"]) == ("own", None)
    lines = site.post("/api/doctor/record", json={"doctor": DOCTOR, "patient": patient["id"]}).json()["events"]
    assert "unshared" in [line["what"] for line in lines]


def test_after_that_no_other_doctor_is_asked_until_they_agree_again(site):
    patient, question = helped(site)
    share(site, patient, False)
    second = ask(site, patient["link"]).json()["id"]
    site.post("/api/doctor/busy", json={"doctor": DOCTOR, "question": second})
    assert inbox(site, MATE).json()["offers"] == []
    share(site, patient, True)
    assert second in [offer["id"] for offer in inbox(site, MATE).json()["offers"]]
    assert [entry["what"] for entry in reopened(site)["history"]] == ["agreed", "shares", "shares_not", "shares"]


def slow(site, seconds, only=lambda request: True):
    """Sarvam as before, but late."""
    sarvam = main.app.state.sarvam
    quick = sarvam.http._transport.handler

    async def late(request):
        if only(request):
            await asyncio.sleep(seconds)
        return quick(request)

    sarvam.http = httpx.AsyncClient(transport=httpx.MockTransport(late), base_url="https://sarvam.test")


def test_the_doctors_page_opens_before_a_slow_translation_is_ready(site, monkeypatch):
    monkeypatch.setattr(questions, "TRANSLATING_SECONDS", 0.05)
    ask(site, add(site, files=()).json()["link"])
    slow(site, 0.6)
    first = inbox(site).json()["questions"][0]
    assert first["translating"] and first["shown"] == "" and first["said"]
    assert inbox(site).json()["questions"][0]["translating"]
    until = time.time() + 5
    while (now := inbox(site).json()["questions"][0])["translating"] and time.time() < until:
        time.sleep(0.1)
    assert now["shown"] == "Can I take it with milk?" and not now["translating"]
    assert len(site.passed_on) == 1  # asked several times, translated once


def test_many_papers_do_not_keep_a_question_waiting(site):
    site.sure = {}
    slow(site, 0.3, lambda request: request.url.path.startswith("/doc-ai"))
    for _ in range(3):
        add(site, files=(PAPER,) * 8)
    link = add(site, files=()).json()["link"]
    started = time.time()
    ask(site, link)
    question = next(q for q in inbox(site).json()["questions"])
    assert question["shown"] and time.time() - started < 0.9


PAPER = b"\x89PNG\r\n\x1a\n paper"


def test_every_page_and_answer_carries_the_safety_headers(site):
    pages = ["/", "/app", "/ask", "/doctor", "/clinic", "/team", "/try", "/home", "/privacy", "/static/style.css", "/nothing"]
    for reply in [*map(site.get, pages), inbox(site), site.post("/api/ask", data={})]:
        assert "script-src" not in reply.headers["content-security-policy"]  # so scripts follow the rule for everything: only our own
        assert reply.headers["content-security-policy"].startswith("default-src 'self';")
        assert reply.headers["x-content-type-options"] == "nosniff" and reply.headers["referrer-policy"] == "no-referrer"
        assert reply.headers["x-frame-options"] == "SAMEORIGIN" and "max-age" in reply.headers["strict-transport-security"]
    assert inbox(site).headers["cache-control"] == "no-store"


def test_no_page_has_a_script_inside_it():
    """The browser would refuse to run it."""
    for page in (ROOT / "samjhe" / "static").glob("*.html"):
        text = page.read_text(encoding="utf-8")
        assert not re.search(r"<script(?![^>]*\bsrc=)|\son\w+=", text), page.name


def test_an_address_without_a_page_gets_a_page_that_says_so(site):
    for path in ("/nothing", "/demo", "/ask/more"):
        reply = site.get(path)
        assert reply.status_code == 404 and "missTitle" in reply.text and "Not Found" not in reply.text
    # Programs and files still get a short answer.
    for reply in (site.get("/api/nothing"), site.get("/static/nothing.js"), site.post("/nothing")):
        assert reply.status_code in (404, 405) and reply.json()["error"]


def test_the_made_up_patients_have_words_in_every_language():
    words = (ROOT / "samjhe" / "static" / "words.js").read_text(encoding="utf-8")
    for name, note, *_ in clinic.MADE_UP:
        assert f'"{name}", "{note}"' in words
