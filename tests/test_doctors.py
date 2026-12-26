"""Only checked doctors get in, a question goes only to the same kind of doctor, and nothing that happens is lost."""

import json
from dataclasses import replace

import pytest

from samjhe import passes, team
from tests.clinic_site import DOCTOR, IN_TELUGU, OTHER, add, ask, draft, inbox, phone, report, site, turn_on  # noqa: F401
from tests.test_relay import COLLEAGUE, FAR, OWN, SHARED, asked, later, mine, on_call, post

TEAM = passes.team("Meena")
JOINING = {
    "name": "Dr. Leela Iyer", "registration": "KMC 77", "council": "Karnataka Medical Council",
    "specialty": "cardiology", "clinic": "Example Clinic, Warangal", "city": "Warangal", "phone": "+91 99999 11111",
    "email": "leela@example.com",
}  # fmt: skip


@pytest.fixture(autouse=True)
def nobody_has_asked_today():
    team.asked_today.clear()


def staff(site, url, given=TEAM, **more):
    return site.post(f"/api/team/{url}", json={"team": given, **more})


def join(site, **more):
    return site.post("/api/team/join", json={**JOINING, **more})


def listed(site, name="Dr. Leela Iyer", given=TEAM):
    return next((doctor for doctor in staff(site, "open", given).json()["doctors"] if doctor["name"] == name), None)


def let_in(site, **more):
    link = join(site, **more).json()["doctor"]
    doctor = listed(site, more.get("name", JOINING["name"]))
    done = staff(site, "check", room=doctor["room"], specialty=doctor["specialty"], in_register=True, is_them=True)
    assert done.status_code == 200
    return link, doctor["room"]


def record(site, patient, doctor=OWN):
    return site.post("/api/doctor/record", json={"doctor": doctor, "patient": patient["id"]})


def what(site, patient, doctor=OWN):
    """What the record says, oldest first."""
    return [event["what"] for event in reversed(record(site, patient, doctor).json()["events"])]


# ---------- Who gets in ----------


def test_a_link_opens_nothing_until_somebody_has_checked_the_doctor(site):
    link = join(site).json()["doctor"]
    assistant = passes.read(link, "doctor").for_assistant()
    assert inbox(site, link).json()["code"] == "not_checked"
    assert add(site, clinic=assistant).json()["code"] == "not_checked"
    assert post(site, "helps", link, whose="colleagues", on=True).status_code == 403
    doctor = listed(site)
    for half in ({"in_register": True, "is_them": False}, {"in_register": False, "is_them": True}):
        assert staff(site, "check", room=doctor["room"], specialty="cardiology", **half).json()["code"] == "both"
    assert inbox(site, link).status_code == 403
    staff(site, "check", room=doctor["room"], specialty="cardiology", in_register=True, is_them=True)
    seen = inbox(site, link).json()
    assert (seen["name"], seen["registration"], seen["specialty"]) == ("Dr. Leela Iyer", "KMC 77", "cardiology")
    assert [(change["what"], change["by"]) for change in listed(site)["history"]] == [("asked", ""), ("checked", "Meena")]


def test_a_refused_doctor_never_gets_in(site):
    link = join(site).json()["doctor"]
    assert staff(site, "refuse", room=listed(site)["room"]).status_code == 200
    assert inbox(site, link).json()["code"] == "pass" and listed(site) is None
    assert inbox(site, link).json()["code"] == "pass"  # and trying does not put them on the list


def test_nobody_else_can_let_a_doctor_in(site):
    link = join(site).json()["doctor"]
    room = listed(site)["room"]
    patient = add(site).json()
    raised = passes.write(replace(passes.read(link, "doctor"), kind="team"))
    forged = raised.split(".")[0] + "." + link.split(".")[1]
    practice = site.post("/api/team/practice").json()["team"]
    for given in (link, DOCTOR, patient["link"], forged):
        assert staff(site, "open", given).status_code == 403
        assert staff(site, "check", given, room=room, specialty="cardiology", in_register=True, is_them=True).status_code == 403
    assert staff(site, "check", practice, room=room, specialty="cardiology", in_register=True, is_them=True).status_code == 404
    assert "Leela" not in staff(site, "open", practice).text and inbox(site, link).status_code == 403


def test_the_link_of_the_team_does_not_last(site, monkeypatch):
    late = passes.write(replace(passes.read(TEAM, "team"), until=1.0))
    assert staff(site, "open", late).json()["code"] == "pass"


def test_a_new_link_stops_the_old_ones_and_keeps_the_patients(site, phone):  # noqa: F811
    link, room = let_in(site)
    assistant = passes.read(link, "doctor").for_assistant()
    patient = add(site, clinic=assistant).json()
    ask(site, patient["link"])
    turn_on(site, phone[0], link)
    new = staff(site, "link", room=room).json()["link"]
    for old in (link, assistant):
        assert site.post("/api/clinic/open", json={"clinic": old}).json()["code"] == "pass"
    assert inbox(site, link).status_code == 403
    assert [card["patient"]["name"] for card in inbox(site, new).json()["questions"]] == ["Test Patient"]
    site.sent.clear()
    assert ask(site, patient["link"]).status_code == 200  # the patient's own link still works
    assert not site.sent  # and the lost phone gets no more alerts


def test_when_a_doctor_leaves_their_patients_are_not_left_alone(site):
    link, room = let_in(site, specialty="kidneys")
    on_call(site, COLLEAGUE)
    patient = add(site, clinic=link, **SHARED).json()
    ask(site, patient["link"])
    assert staff(site, "stop", room=room).status_code == 200
    assert inbox(site, link).json()["code"] == "stopped"
    assert mine(site, patient["link"])["reach"] == "looking" and len(inbox(site, COLLEAGUE).json()["offers"]) == 1
    assert ask(site, patient["link"]).json()["code"] == "away"  # nobody asks a doctor who has left
    clinic = passes.read(link, "doctor").for_assistant()
    assert site.post("/api/clinic/calls", json={"clinic": clinic}).status_code == 200
    assert add(site, clinic=clinic).json()["code"] == "away"
    staff(site, "start", room=room)
    assert inbox(site, link).status_code == ask(site, patient["link"]).status_code == 200


def test_a_doctor_who_left_does_not_keep_somebody_elses_question(site):
    link, room = let_in(site, specialty="kidneys")
    on_call(site, link, COLLEAGUE)
    patient, question = asked(site)
    post(site, "busy", OWN, question=question)
    assert post(site, "accept", link, question=question).status_code == 200
    staff(site, "stop", room=room)
    assert mine(site, patient["link"])["reach"] == "looking"
    assert post(site, "accept", COLLEAGUE, question=question).status_code == 200


def test_what_a_patient_says_back_to_a_doctor_who_left_reaches_the_clinic(site):
    link, room = let_in(site, specialty="kidneys")
    patient = add(site, clinic=link, **SHARED).json()
    question = ask(site, patient["link"]).json()["id"]
    sent = draft(site, question, link).json()
    assert site.post("/api/doctor/send", json={"doctor": link, "question": question, "draft": sent["draft"]}).status_code == 200
    staff(site, "stop", room=room)
    said = {"to": patient["link"], "question": question, "language": "te", "text": "పాలతో వేసుకుంటాను"}
    assert site.post("/api/ask/back", data=said).status_code == 200
    later(site, 1)
    clinic = passes.read(link, "doctor").for_assistant()
    assert [call["name"] for call in site.post("/api/clinic/calls", json={"clinic": clinic}).json()["calls"]] == ["Test Patient"]


def test_a_specialty_that_is_corrected_later_counts_for_open_questions(site):
    heart, room = let_in(site)
    patient = add(site, clinic=heart, **SHARED).json()
    question = ask(site, patient["link"]).json()["id"]
    on_call(site, COLLEAGUE)  # a kidney doctor
    staff(site, "check", room=room, specialty="kidneys", in_register=True, is_them=True)
    post(site, "busy", heart, question=question)
    assert [offer["id"] for offer in inbox(site, COLLEAGUE).json()["offers"]] == [question]


def test_joining_has_limits(site, monkeypatch):
    assert [join(site).status_code for _ in range(team.MOST_A_DAY)] == [200] * team.MOST_A_DAY
    token = team.visitor.set("")
    team.visitor.reset(token)
    monkeypatch.setattr(team, "MOST_WAITING", team.MOST_A_DAY)
    assert join(site).json()["code"] == "joins"
    assert join(site, specialty="magic").status_code == join(site, phone="call me").status_code == join(site, name=" ").status_code == 422


def test_links_made_by_hand_still_work_and_are_on_the_list(site):
    """They were made only after we had checked the register ourselves."""
    old = passes.write(replace(passes.read(OTHER, "doctor"), specialty=""))
    assert inbox(site, old).status_code == 200
    doctor = listed(site, "Dr. Asha Rao")
    assert doctor["state"] == "checked" and doctor["specialty"] is None
    staff(site, "stop", room=doctor["room"])
    assert inbox(site, old).json()["code"] == "stopped"


def test_the_practice_list_is_made_up(site):
    practice = site.post("/api/team/practice").json()["team"]
    seen = staff(site, "open", practice).json()
    assert seen["practice"] and len(seen["doctors"]) == 3 and all("made up" in doctor["name"] for doctor in seen["doctors"])
    first = seen["doctors"][0]
    assert first["state"] == "waiting"
    assert staff(site, "check", practice, room=first["room"], specialty="cardiology", in_register=True, is_them=True).status_code == 200
    assert staff(site, "link", practice, room=first["room"]).json() == {"link": ""}
    assert staff(site, "open").json()["doctors"] == []


# ---------- The same kind of doctor ----------


def test_a_question_goes_only_to_the_same_kind_of_doctor(site):
    heart, _ = let_in(site)  # the same clinic, but a heart doctor
    on_call(site, heart, FAR)
    patient, question = asked(site)  # for a kidney doctor
    assert post(site, "busy", OWN, question=question).json() == {"stage": "all"}  # the clinic has no other kidney doctor
    assert inbox(site, heart).json()["offers"] == []
    assert post(site, "accept", heart, question=question).json()["code"] == "taken"
    assert inbox(site, FAR).json()["offers"][0]["specialty"] == "kidneys"


def test_without_another_of_the_same_kind_a_person_calls(site):
    heart, _ = let_in(site)
    on_call(site, heart)
    patient, question = asked(site)
    assert post(site, "busy", OWN, question=question).json() == {"stage": "nobody"}
    later(site, 60)
    assert inbox(site, heart).json()["offers"] == [] and mine(site, patient["link"])["reach"] == "nobody"


def test_two_doctors_without_a_known_specialty_are_not_the_same_kind(site):
    unknown = [passes.invite(f"Dr. {name}", "X 1", "One Clinic") for name in "AB"]
    on_call(site, unknown[1])
    patient = add(site, clinic=unknown[0], **SHARED).json()
    question = ask(site, patient["link"]).json()["id"]
    assert post(site, "busy", unknown[0], question=question).json() == {"stage": "nobody"}
    assert inbox(site, unknown[1]).json()["offers"] == []


def test_a_corrected_specialty_counts_at_once(site):
    link, room = let_in(site)
    on_call(site, link)
    staff(site, "check", room=room, specialty="kidneys", in_register=True, is_them=True)
    _, question = asked(site)
    assert post(site, "busy", OWN, question=question).json() == {"stage": "clinic"}
    assert post(site, "accept", link, question=question).status_code == 200


def test_the_city_and_the_wish_to_help_count_from_the_first_day(site):
    link, room = let_in(site, specialty="kidneys", city=" Hyd ", elsewhere=True)
    seen = inbox(site, link).json()
    assert seen["colleagues"] and seen["elsewhere"]
    here = passes.invite("Dr. Nila Das", "TSMC 4", "City Kidney Care", "kidneys", "Hyderabad")
    question = ask(site, add(site, clinic=here, **SHARED).json()["link"]).json()["id"]
    assert post(site, "busy", here, question=question).json() == {"stage": "city"}


def test_the_team_can_correct_a_city(site):
    link, room = let_in(site, city="Hyderbad")
    staff(site, "check", room=room, specialty="kidneys", city="Hyderabad ", in_register=True, is_them=True)
    listed = [doctor for doctor in staff(site, "open").json()["doctors"] if doctor["room"] == room]
    assert listed[0]["city"] == "Hyderabad"
    staff(site, "check", room=room, specialty="kidneys", in_register=True, is_them=True)
    assert next(doctor for doctor in staff(site, "open").json()["doctors"] if doctor["room"] == room)["city"] == "Hyderabad"


# ---------- The record ----------


def helped(site):
    on_call(site, COLLEAGUE)
    patient, question = asked(site)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    report(site, COLLEAGUE, question, patient["reports"][0]["id"])
    report(site, COLLEAGUE, question, patient["reports"][0]["id"])
    ready = draft(site, question, COLLEAGUE).json()
    post(site, "send", COLLEAGUE, question=question, draft=ready["draft"])
    return patient, question


def test_the_own_doctor_can_read_everything_another_doctor_did(site):
    patient, question = helped(site)
    site.hears = [IN_TELUGU] * 4  # the app checks its own voice
    site.post("/api/ask/hear", json={"to": patient["link"], "question": question})
    site.post("/api/ask/hear", json={"to": patient["link"], "question": question})
    site.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": "సరే"})
    inbox(site, COLLEAGUE)
    post(site, "agree", COLLEAGUE, question=question)
    assert what(site, patient) == ["asked", "busy", "passed", "accepted", "papers", "answered", "heard", "said_back", "agreed"]
    events = {event["what"]: event for event in record(site, patient).json()["events"]}
    assert events["busy"]["by"]["name"] == "Dr. Asha Rao" and events["passed"]["to"] == ["clinic"]
    for step in ("accepted", "papers", "answered", "agreed"):
        assert (events[step]["by"]["name"], events[step]["by"]["registration"]) == ("Dr. Imran Khan", "TSMC 2")
    assert events["answered"]["text"] == IN_TELUGU and events["answered"]["shown"]["en"].startswith("Don't take it with milk")
    assert events["said_back"]["text"] == "సరే" and events["said_back"]["shown"]["en"]  # as the other doctor read it
    assert all("room" not in (event["by"] or {}) for event in events.values())

    card = inbox(site, OWN).json()["questions"][0]
    assert card["unseen"]
    assert post(site, "seen", OWN, question=question).status_code == post(site, "seen", OWN, question=question).status_code == 200
    assert not inbox(site, OWN).json()["questions"][0]["unseen"]
    assert what(site, patient)[-2:] == ["agreed", "seen"]


def test_the_own_doctor_is_alerted_that_somebody_helped(site, phone):  # noqa: F811
    turn_on(site, phone[0], OWN)
    site.sent.clear()
    patient, _ = helped(site)
    titles = [phone[1](request)["title"] for request in site.sent]
    assert len(titles) == 2 and "Imran" not in str(titles)  # the question, and then that somebody helped


def test_an_explanation_does_not_replace_the_first_answer(site):
    patient, question = asked(site)
    for _ in range(2):
        ready = draft(site, question, OWN).json()
        post(site, "send", OWN, question=question, draft=ready["draft"])
        site.post("/api/ask/back", data={"to": patient["link"], "question": question, "text": "సరే"})
    assert what(site, patient) == ["asked", "answered", "said_back", "answered", "said_back"]
    assert not inbox(site, OWN).json()["questions"][0]["unseen"]  # they did it themselves


def test_a_doctor_can_write_down_what_the_patient_says(site):
    patient, question = asked(site)
    text = "Patient says: took one ibuprofen 400 mg at 8 PM."
    assert post(site, "note", OWN, question=question, language="en", text=text).status_code == 200
    line = record(site, patient).json()["events"][0]
    assert (line["what"], line["text"], line["by"]["registration"]) == ("note", text, "TSMC 1")
    assert post(site, "note", OWN, question=question, language="en", text="  ").status_code == 422
    assert post(site, "note", COLLEAGUE, question=question, language="en", text=text).status_code == 404
    on_call(site, COLLEAGUE)
    post(site, "busy", OWN, question=question)
    post(site, "accept", COLLEAGUE, question=question)
    assert post(site, "note", COLLEAGUE, question=question, language="en", text=text).status_code == 200
    assert inbox(site, OWN).json()["questions"][0]["unseen"]


def test_only_the_own_doctor_reads_the_record(site):
    patient, question = helped(site)
    clinic = passes.read(OWN, "doctor").for_assistant()
    assert record(site, patient, COLLEAGUE).status_code == record(site, patient, FAR).status_code == 404
    for link in (clinic, patient["link"]):
        assert record(site, patient, link).status_code == 403
        assert post(site, "seen", link, question=question).status_code == 403
    assert post(site, "seen", COLLEAGUE, question=question).status_code == 404


def test_the_record_says_who_was_told_when_nobody_was_free(site):
    patient, question = asked(site)
    clinic = passes.read(OWN, "doctor").for_assistant()
    inbox(site, OWN)
    site.post("/api/clinic/calls", json={"clinic": clinic})
    later(site, 11)
    site.post("/api/clinic/called", json={"clinic": clinic, "question": question})
    site.post("/api/clinic/called", json={"clinic": clinic, "question": question})
    assert what(site, patient) == ["asked", "silent", "passed", "told", "called"]


def test_the_record_leaves_with_the_patient_and_is_unreadable_in_the_database(site):
    patient, _ = helped(site)
    clinic = passes.read(OWN, "doctor").for_assistant()

    async def bodies():
        return [row.body for row in await site.app.state.store.shelf.find("question", passes.read(OWN, "doctor").room, "")]

    assert b"Imran" not in b"".join(site.portal.call(bodies))
    site.post("/api/clinic/remove", json={"clinic": clinic, "patient": patient["id"]})
    assert record(site, patient).status_code == 404 and site.portal.call(bodies) == []


def test_a_doctor_can_be_the_patient_of_another_doctor(site):
    """Two links, and neither opens what belongs to the other."""
    as_patient = add(site, clinic=OWN, name="Dr. Imran Khan").json()["link"]
    ask(site, as_patient)
    assert inbox(site, COLLEAGUE).json()["questions"] == [] and inbox(site, as_patient).status_code == 403
    assert site.post("/api/ask/doctor", json={"to": COLLEAGUE}).status_code == 403
    assert "questions" in json.loads(site.post("/api/ask/doctor", json={"to": as_patient}).text)
