"""Problems that a careful review found on 24 Dec 2026, so that none comes back."""

import asyncio
import json
import time
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient

from samjhe import alerts, asked, clinic, config, main, passes, questions, relay, sarvam, store
from samjhe.languages import Language
from tests.clinic_site import ASSISTANT, DOCTOR, PNG, add, ask, draft, inbox, phone, report, site, turn_on  # noqa: F401
from tests.test_relay import COLLEAGUE, FAR, OWN, SHARED, asked as asked_question, later, mine, on_call, post  # noqa: F401

DAY = 24 * 3600


@pytest.fixture
def web(site):  # noqa: F811
    """The same site, but a crash is seen the way a browser sees it: as status 500."""
    site._transport.raise_server_exceptions = False
    return site


def at(monkeypatch, seconds):
    """Move the clock of the whole site."""
    real = time.time
    monkeypatch.setattr(time, "time", lambda: real() + seconds)


def added_days_ago(site, clinic_link, patient, days):  # noqa: F811
    """As if the clinic had added this patient some days ago."""

    async def age():
        who, request = passes.read(clinic_link, "doctor"), SimpleNamespace(app=main.app)
        found = await clinic.find_patient(request, who.room, patient["id"])
        found.made -= days * DAY
        await clinic.save_patient(request, who, found)

    site.portal.call(age)


def test_a_doctor_who_once_helped_can_still_open_their_page_after_the_patients_30_days(web, monkeypatch):
    post(web, "helps", COLLEAGUE, on=True)
    patient = add(web, clinic=OWN, **SHARED).json()
    added_days_ago(web, OWN, patient, 20)
    question = ask(web, patient["link"]).json()["id"]  # on day 20, and it is finished the same day
    post(web, "busy", OWN, question=question)
    assert post(web, "accept", COLLEAGUE, question=question).status_code == 200
    ready = draft(web, question, COLLEAGUE).json()
    post(web, "send", COLLEAGUE, question=question, draft=ready["draft"])
    web.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": "సరే"})
    assert post(web, "agree", COLLEAGUE, question=question).status_code == 200
    assert inbox(web, COLLEAGUE).status_code == 200
    at(monkeypatch, 11 * DAY)  # day 31: her papers are deleted, but the question is kept until day 50
    assert inbox(web, COLLEAGUE).status_code == 200


def test_a_lab_value_with_a_small_raised_number_does_not_close_the_doctors_page(web):
    first, second = add(web).json()["link"], add(web, name="Someone Else").json()["link"]
    assert ask(web, first).status_code == 200
    assert inbox(web).status_code == 200
    assert ask(web, second, text="My report says platelets 150 x10³/µL. Is that low?").status_code == 200
    assert inbox(web).status_code == 200  # neither patient can be answered from the page now


def test_the_doctor_can_write_a_lab_value_with_a_small_raised_number(web):
    question = ask(web, add(web).json()["link"]).json()["id"]
    assert draft(web, question, text="Your platelets are 150 x10³/µL. That is fine.").status_code == 200


def test_a_changed_secret_does_not_stop_the_background_task_for_good(site, monkeypatch):
    """The README says that a leaked link is cancelled by changing DOCTOR_SECRET."""
    asked_question(site)
    monkeypatch.setattr(config, "DOCTOR_SECRET", "a new secret after a leaked link")
    main.app.state.store = store.Store(main.app.state.store.shelf)  # what a restart does
    monkeypatch.setattr(relay, "EVERY_SECONDS", 0.01)

    async def watch_for_a_moment():
        task = asyncio.create_task(relay.watch(main.app))
        await asyncio.sleep(0.3)
        ended = task.done() and repr(task.exception())
        task.cancel()
        return ended

    assert not site.portal.call(watch_for_a_moment)


# ---------- Stuck, lost or never told ----------


def finish(site, patient, question, doctor):  # noqa: F811
    ready = draft(site, question, doctor).json()
    assert post(site, "send", doctor, question=question, draft=ready["draft"]).status_code == 200
    back(site, patient, question)
    assert post(site, "agree", doctor, question=question).status_code == 200


def back(site, patient, question, text="సరే"):  # noqa: F811
    return site.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": text})


def staff(link=OWN):
    return passes.read(link, "doctor").for_assistant()


def test_a_patient_who_did_not_understand_is_not_left_alone_when_the_helper_is_gone(site, monkeypatch):
    post(site, "helps", COLLEAGUE, on=True)
    patient, question = asked_question(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    ready = draft(site, question, COLLEAGUE).json()
    post(site, "send", COLLEAGUE, question=question, draft=ready["draft"])
    back(site, patient, question, "నాకు అర్థం కాలేదు")  # "I did not understand"
    at(monkeypatch, 7 * DAY)  # Dr. Khan never opens the page again
    for _ in range(3):
        later(site, 0)
    own_doctor_can_answer = draft(site, question, OWN).status_code == 200
    clinic_is_told = site.post("/api/clinic/calls", json={"clinic": staff()}).json()["calls"]
    assert own_doctor_can_answer or clinic_is_told


def test_a_question_that_came_after_the_days_limit_is_translated_the_next_day(site):
    from samjhe.limits import Limits

    link = add(site).json()["link"]
    main.app.state.sarvam.limits = Limits(per_day=150, per_visitor=0)
    main.app.state.sarvam.limits.add(150)
    ask(site, link)
    assert inbox(site).json()["questions"][0]["shown"] == ""  # the doctor cannot read it today
    main.app.state.sarvam.limits = Limits(per_day=150, per_visitor=0)  # midnight
    assert inbox(site).json()["questions"][0]["shown"]


def test_five_answered_questions_do_not_stop_a_patient_from_asking(site):
    patient = add(site, clinic=OWN).json()
    for _ in range(5):
        question = ask(site, patient["link"]).json()["id"]
        ready = draft(site, question, OWN).json()
        post(site, "send", OWN, question=question, draft=ready["draft"])
        back(site, patient, question)  # she says it back; the doctor just never presses "Yes, that is right"
    assert ask(site, patient["link"]).status_code == 200


def test_the_clinic_is_alerted_even_if_the_site_restarts_at_that_moment(site, phone, monkeypatch):  # noqa: F811
    patient, question = asked_question(site)
    assert turn_on(site, phone[0], staff()).status_code == 200
    monkeypatch.setattr(alerts, "TRY_AGAIN_AFTER", (0.2, 0.2, 0.2))
    site.sent.clear()
    site.phone_says = 410  # Google's mistake with new addresses: the second try would work

    async def tick_and_restart():
        tick = asyncio.create_task(relay.look_after(SimpleNamespace(app=main.app), time.time() + 240))
        await asyncio.sleep(0.1)
        tick.cancel()  # what main.py does when the site stops
        await asyncio.gather(tick, return_exceptions=True)

    site.portal.call(tick_and_restart)
    site.phone_says = 201
    site.sent.clear()
    for minutes in (4, 10, 60, 600):
        later(site, minutes)
    assert mine(site, patient["link"])["reach"] == "nobody"
    assert site.sent, "the clinic never hears that somebody has to call her"


def test_when_one_helper_gives_it_back_the_other_helpers_are_asked(site):
    second = passes.invite("Dr. Meera Nair", "KMC 4", "Third Clinic", "kidneys")
    on_call(site, FAR, second)
    patient, question = asked_question(site)
    assert post(site, "busy", OWN, question=question).json() == {"stage": "all"}
    post(site, "accept", FAR, question=question)
    post(site, "busy", FAR, question=question)  # "not my field"
    assert mine(site, patient["link"])["reach"] == "looking"  # Dr. Nair never said no


# ---------- What the patient is told ----------


def test_a_patient_is_not_told_that_doctors_are_asked_when_none_was_reached(site):
    post(site, "helps", COLLEAGUE, on=True)  # weeks ago: no alerts, and the page is closed
    patient, question = asked_question(site)
    post(site, "busy", OWN, question=question)
    assert not site.sent and not relay.here(passes.read(COLLEAGUE, "doctor"))
    assert mine(site, patient["link"])["reach"] != "looking"


def test_a_patient_is_not_told_of_an_alert_that_was_never_sent(site, monkeypatch):
    inbox(site, OWN)  # the page is open, but this doctor has no alerts
    patient, _ = asked_question(site)
    assert mine(site, patient["link"])["reach"] == "here"
    monkeypatch.setattr(relay, "HERE_SECONDS", 0)  # the doctor closes the page
    assert not site.sent
    assert mine(site, patient["link"])["reach"] != "alerted"


def test_a_doctor_who_opens_the_page_keeps_the_time_they_chose(site):
    post(site, "helps", COLLEAGUE, on=True)
    post(site, "wait", OWN, minutes=30)
    asked_question(site)
    inbox(site, OWN)  # opens the page a minute later, and starts to read
    later(site, 4)
    assert inbox(site, COLLEAGUE).json()["offers"] == []


# ---------- Removed, deleted, finished ----------


def app_page():
    """Another person's browser, usable while a request is running."""
    return httpx.AsyncClient(transport=httpx.ASGITransport(main.app), base_url="http://site.test")


def sarvam_that(first):
    """Pretend Sarvam that does something else first, as real time passes while it translates."""

    done = []

    async def reply(request):
        if not done:
            done.append(True)
            await first()
        message = {"content": json.dumps({"english": "", "answer": "Can I take it with milk?"})}
        return httpx.Response(200, json={"choices": [{"message": message}], "usage": {}})

    main.app.state.sarvam = sarvam.Sarvam(httpx.AsyncClient(transport=httpx.MockTransport(reply), base_url="https://sarvam.test"))


def test_a_patient_removed_while_their_question_is_translated_stays_removed(site):
    patient, _ = asked_question(site)

    async def clinic_removes_her():
        async with app_page() as page:
            assert (await page.post("/api/clinic/remove", json={"clinic": staff(), "patient": patient["id"]})).status_code == 200

    sarvam_that(clinic_removes_her)
    inbox(site, OWN)
    assert site.kept() == 0


def test_a_finished_question_stays_closed_to_the_doctor_who_helped(site):
    post(site, "helps", COLLEAGUE, on=True)
    patient, question = asked_question(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    finish(site, patient, question, COLLEAGUE)
    key = patient["reports"][0]["id"]
    assert report(site, COLLEAGUE, question, key).status_code == 403
    ready = draft(site, question, COLLEAGUE).json()
    post(site, "send", COLLEAGUE, question=question, draft=ready.get("draft", ""))
    assert report(site, COLLEAGUE, question, key).status_code == 403


def test_a_patients_link_cannot_ring_a_doctors_phone_again_and_again(site, phone):  # noqa: F811
    turn_on(site, phone[0], OWN)
    patient, question = asked_question(site)
    ready = draft(site, question, OWN).json()
    post(site, "send", OWN, question=question, draft=ready["draft"])
    site.sent.clear()
    for _ in range(40):
        back(site, patient, question)
    assert len(site.sent) <= 5


# ---------- Two things at once ----------


def test_a_doctor_who_accepts_during_a_tick_keeps_the_question(site, phone):  # noqa: F811
    on_call(site, COLLEAGUE)
    turn_on(site, phone[0], staff())
    first, second = asked_question(site)[1], asked_question(site)[1]
    for question in (first, second):
        post(site, "busy", OWN, question=question)
    accepted = []

    async def phones(request):  # while the clinic is alerted about one question, Dr. Khan accepts the other
        if not accepted:
            async with app_page() as page:
                accepted.append((await page.post("/api/doctor/accept", json={"doctor": COLLEAGUE, "question": second})).status_code)
        return httpx.Response(201)

    main.app.state.alerts = httpx.AsyncClient(transport=httpx.MockTransport(phones))
    later(site, 4)
    assert accepted == [200]
    assert [q["id"] for q in inbox(site, COLLEAGUE).json()["questions"]] == [second]


class NotShared(dict):
    """Two processes: each has its own locks, so one never waits for the other."""

    def setdefault(self, key, new):
        return new


def test_only_one_doctor_can_accept_while_two_versions_of_the_site_run(site, monkeypatch):
    """During a deploy the old and the new process use one database."""
    second = passes.invite("Dr. Meera Nair", "TSMC 4", "Example Clinic, Warangal", "kidneys")
    for doctor in (COLLEAGUE, second):
        post(site, "helps", doctor, on=True)
    _, question = asked_question(site)
    post(site, "busy", OWN, question=question)
    shelf = main.app.state.store.shelf
    get = shelf.get

    async def as_slow_as_a_database(key):
        found = await get(key)
        await asyncio.sleep(0)
        return found

    monkeypatch.setattr(shelf, "get", as_slow_as_a_database)
    monkeypatch.setattr(asked, "locks", NotShared())

    async def both():
        async with app_page() as page:
            wanted = [page.post("/api/doctor/accept", json={"doctor": d, "question": question}) for d in (COLLEAGUE, second)]
            return sorted(reply.status_code for reply in await asyncio.gather(*wanted))

    assert site.portal.call(both) == [200, 409]


def test_the_clinic_is_told_again_if_the_alert_failed_the_first_time(site, phone):  # noqa: F811
    patient, question = asked_question(site)
    turn_on(site, phone[0], staff())
    site.phone_says = 503  # the push service is down for a moment
    post(site, "busy", OWN, question=question)
    assert mine(site, patient["link"])["told"] == []
    site.phone_says = 201
    site.sent.clear()
    for minutes in (1, 5, 60, 600):
        later(site, minutes)
    assert site.sent, "nobody at the clinic hears that she has to be called"


# ---------- Words and numbers ----------


def test_a_hindi_patient_does_not_get_an_english_answer(site):
    """The doctor's page is in Hindi, like the patient's, but doctors type in English."""
    site.replies["Hindi"] = "मेटफॉर्मिन तुरंत बंद कर दीजिए।"
    link = add(site, language="hi").json()["link"]
    question = site.post("/api/ask", data={"to": link, "language": "hi", "text": "मुझे उल्टी हो रही है।"}).json()["id"]
    said = {"doctor": DOCTOR, "question": question, "language": "hi", "text": "Stop metformin immediately."}
    ready = site.post("/api/doctor/draft", data=said).json()
    assert ready["answer"] != "Stop metformin immediately." or ready["differs"]


def test_telugu_in_english_letters_is_translated_for_the_doctor(site):
    said = "BP tablet morning vesukoledu, night vesukovacha"  # "I did NOT take it in the morning. May I at night?"
    ask(site, add(site).json()["link"], text=said)
    card = inbox(site).json()["questions"][0]
    assert card["shown"] != said or card["said_differs"]


# ---------- Costs, logs and wrong answers ----------


def test_a_long_recording_is_not_counted_as_one_second(site):
    replies = httpx.MockTransport(lambda request: httpx.Response(200, json={"transcript": "పాలతో వేసుకోవచ్చా?"}))
    main.app.state.sarvam = sarvam.Sarvam(httpx.AsyncClient(transport=replies, base_url="https://sarvam.test"))
    data = {"to": add(site).json()["link"], "language": "te", "seconds": "0"}  # the browser says how long it was
    assert site.post("/api/ask", data=data, files={"audio": ("a.webm", b"x" * 400_000, "audio/webm")}).status_code == 200
    assert main.app.state.sarvam.limits.today > 0.2  # 30 seconds cost 0.245 rupees


def test_an_error_does_not_repeat_what_the_patient_wrote(site):
    ask(site, add(site).json()["link"], text="My platelets are 150 x10³/lakh_words_of_the_patient")
    try:
        inbox(site)
    except ValueError as error:  # uvicorn writes this to the log
        assert "words_of_the_patient" not in str(error)


def test_a_wrong_alert_address_is_refused(web, phone):  # noqa: F811
    wrong = {**phone[0], "endpoint": "https://fcm.googleapis.com:99999/x"}
    assert turn_on(web, wrong).status_code == 422


# ---------- What the fixes must also do ----------


def answered_by_helper(site):
    on_call(site, COLLEAGUE)
    patient, question = asked_question(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    written = draft(site, question, COLLEAGUE).json()
    post(site, "send", COLLEAGUE, question=question, draft=written["draft"])
    return patient, question


def test_the_answer_keeps_the_name_of_who_gave_it_after_that_doctor_is_gone(site):
    patient, question = answered_by_helper(site)
    back(site, patient, question, "నాకు అర్థం కాలేదు")
    later(site, 11)
    card = inbox(site, OWN).json()["questions"][0]
    assert card["by"] is None and card["answered_by"]["name"] == "Dr. Imran Khan"  # hers again, but not her answer
    assert mine(site, patient["link"])["by"]["name"] == "Dr. Imran Khan"
    heard = site.post("/api/ask/hear", json={"to": patient["link"], "question": question}).text
    assert "Dr. Imran Khan" in heard and "Dr. Asha Rao" not in heard


def test_the_clinic_calls_if_nobody_looks_at_what_the_patient_understood(site):
    patient, question = answered_by_helper(site)
    back(site, patient, question, "నాకు అర్థం కాలేదు")
    calls = lambda: site.post("/api/clinic/calls", json={"clinic": staff()}).json()["calls"]  # noqa: E731
    later(site, 11)  # back to her own doctor, who is not there
    assert [call["question"] for call in calls()] == [question]
    assert post(site, "agree", OWN, question=question).status_code == 200
    assert calls() == []


def test_the_clinic_need_not_call_because_a_doctor_forgot_to_press_a_button(site):
    patient, question = asked_question(site)
    written = draft(site, question, OWN).json()
    post(site, "send", OWN, question=question, draft=written["draft"])
    back(site, patient, question)
    later(site, 600)
    assert site.post("/api/clinic/calls", json={"clinic": staff()}).json()["calls"] == []


def test_a_finished_question_cannot_be_opened_again(site):
    patient, question = asked_question(site)
    finish(site, patient, question, OWN)
    assert back(site, patient, question).status_code == 409
    assert draft(site, question, OWN).json()["code"] == "done"


def test_the_clinic_is_not_alerted_for_ever(site, phone):  # noqa: F811
    patient, question = asked_question(site)
    turn_on(site, phone[0], staff())
    site.phone_says = 503
    post(site, "busy", OWN, question=question)
    for _ in range(30):
        later(site, 60 * 24)
    site.sent.clear()
    later(site, 60 * 24)
    assert not site.sent


def test_a_question_leaves_with_its_patient(site, monkeypatch):
    patient = add(site, clinic=OWN, files=()).json()
    added_days_ago(site, OWN, patient, 20)
    ask(site, patient["link"])
    at(monkeypatch, 11 * DAY)
    site.portal.call(main.app.state.store.forget_old)
    assert site.kept() == 0


def test_one_broken_question_does_not_stop_the_others(site, monkeypatch, capsys):
    first, second = asked_question(site), asked_question(site)
    real = relay.pass_on

    async def sometimes(request, owner, key, **more):
        if key == first[1]:
            raise ValueError("words_of_the_patient")
        return await real(request, owner, key, **more)

    monkeypatch.setattr(relay, "pass_on", sometimes)
    later(site, 5)
    assert mine(site, second[0]["link"])["reach"] == "nobody"
    assert "words_of_the_patient" not in capsys.readouterr().out


def test_an_answer_the_doctor_cannot_read_is_not_translated_again_and_again(site):
    ask(site, add(site).json()["link"])
    asked_for = []

    def down(request):
        asked_for.append(1)
        return httpx.Response(500, json={})

    main.app.state.sarvam = sarvam.Sarvam(httpx.AsyncClient(transport=httpx.MockTransport(down), base_url="https://sarvam.test"))
    for _ in range(5):
        assert inbox(site).json()["questions"][0]["shown"] == ""
    assert len(asked_for) == 1


@pytest.mark.parametrize(
    ("answer", "said", "right"),
    [
        ("I will not take ibuprofen. I will will take one tablet after food.", "వేసుకోను. భోజనం తర్వాత ఒక మాత్ర వేసుకుంటాను.",
         "I will not take ibuprofen. I will take one tablet after food."),
        ("I read your reports. Do not take it. It can harm you. Do not take it. It can harm you. Take 1 tablet.",
         "రిపోర్టులు చదివాను. అది తీసుకోకండి. హాని చేయవచ్చు. 1 మాత్ర తీసుకోండి.",
         "I read your reports. Do not take it. It can harm you. Take 1 tablet."),
        ("Take one tablet. Wait an hour. Take one tablet.", "एक गोली लीजिए। एक घंटा रुकिए। एक गोली लीजिए।", None),  # they did say it twice
        ("Take 1 1 tablet. It is very very important.", "ఒక మాత్ర. చాలా చాలా ముఖ్యం.", None),  # never touch a number
        ("Yes. Yes. Take it.", "అవును. తీసుకోండి.", None),
    ],
)
def test_a_translation_does_not_stutter(answer, said, right):
    from samjhe.sarvam import said_once

    assert said_once(answer, said) == (right or answer)
