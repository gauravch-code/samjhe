"""A clinic signs up by itself and brings its doctors. Whoever only copied its number gets nowhere."""

from dataclasses import replace

import pytest

from samjhe import clinics, desk as desk_routes, passes, team
from tests.clinic_site import add, ask, inbox, site  # noqa: F401
from tests.test_doctors import TEAM, join, listed, staff
from tests.test_relay import SHARED

CLINIC = {"name": "Lotus Clinic", "kind": "facility", "number": "IN0123456789", "address": "12 Tank Road", "city": "Hyderabad", "person": "Meera, manager"}
DOCTOR = {"name": "Dr. Leela Iyer", "registration": "KMC 77", "council": "Karnataka Medical Council", "specialty": "cardiology"}


@pytest.fixture(autouse=True)
def nobody_has_asked_today():
    team.asked_today.clear()


def desk(site, url, given, **more):
    return site.post(f"/api/clinics/{url}", json={"desk": given, **more})


def sign_up(site, **more):
    return site.post("/api/clinics/join", json={**CLINIC, **more})


def on_list(site, name="Lotus Clinic", given=TEAM):
    return next((clinic for clinic in staff(site, "clinics", given).json()["clinics"] if clinic["name"] == name), None)


def call(site, name="Lotus Clinic", given=TEAM, **more):
    return staff(site, "clinics/code", given, room=on_list(site, name, given)["room"], **{"in_record": True, "said_yes": True, **more})


def opened(site, **more):
    """A clinic that did everything right."""
    link = sign_up(site, **more).json()["desk"]
    assert desk(site, "code", link, code=call(site, more.get("name", CLINIC["name"])).json()["code"]).status_code == 200
    return link


def apply(site, link, **more):
    invite = desk(site, "invite", link).json()["invite"]
    return site.post("/api/clinics/doctor", json={"invite": invite, **DOCTOR, **more})


def brought(site, link, **more):
    doctor = apply(site, link, **more).json()["doctor"]
    room = passes.read(doctor, "doctor").room
    assert desk(site, "vouch", link, room=room, ours=True).status_code == 200
    assert staff(site, "check", room=room, specialty="cardiology", in_register=True).status_code == 200
    return doctor, room


def patients_link(site, link):
    return next(doctor["patients"] for doctor in desk(site, "open", link).json()["doctors"] if doctor["patients"])


# ---------- Somebody who copied a clinic's number ----------


def test_a_copied_number_opens_nothing(site):
    link = sign_up(site).json()["desk"]
    assert desk(site, "open", link).json() == {**{key: CLINIC[key] for key in CLINIC if key != "person"}, "state": "waiting", "doctors": []}
    assert desk(site, "invite", link).json()["code"] == "clinic_waiting"
    assert desk(site, "code", link, code="000000").json()["code"] == "code_over"  # nobody phoned yet
    assert desk(site, "invite", link).status_code == 403


def test_the_code_is_made_only_after_both_checks_and_never_shown_to_the_clinic(site):
    link = sign_up(site).json()["desk"]
    for half in ({"in_record": False}, {"said_yes": False}):
        assert call(site, **half).json()["code"] == "both"
    code = call(site).json()["code"]
    assert len(code) == 6 and code.isdigit()
    assert code not in desk(site, "open", link).text and code not in staff(site, "clinics").text
    assert not {"code", "turn"} & set(on_list(site))


def test_guessing_the_code_stops_after_five_tries(site):
    link = sign_up(site).json()["desk"]
    code = call(site).json()["code"]
    wrong = "111111" if code != "111111" else "222222"
    said = [desk(site, "code", link, code=wrong).json()["code"] for _ in range(6)]
    assert said == ["code_wrong"] * 4 + ["code_over"] * 2
    assert desk(site, "code", link, code=code).json()["code"] == "code_over"  # even the right one is dead now
    assert desk(site, "code", link, code=call(site).json()["code"]).status_code == 200


def test_a_code_works_for_one_hour_and_for_one_clinic(site, monkeypatch):
    link = sign_up(site).json()["desk"]
    other = sign_up(site, name="Other Clinic", number="IN9999999999").json()["desk"]
    code = call(site).json()["code"]
    call(site, "Other Clinic")
    if desk(site, "code", other, code=code).status_code == 200:  # one time in a million both codes are the same
        pytest.skip("the same code twice")
    now = clinics.time.time()
    monkeypatch.setattr(clinics.time, "time", lambda: now + 3601)
    assert desk(site, "code", link, code=code).json()["code"] == "code_over"


def test_a_clinic_is_not_asked_for_a_phone_number(site):
    """Whoever pretends to be a clinic would give their own."""
    assert "phone" not in clinics.Clinic.model_fields
    sign_up(site, phone="+91 99999 22222")
    assert "22222" not in staff(site, "clinics").text


def test_a_second_clinic_with_the_same_number_is_pointed_out_and_gets_no_code(site):
    opened(site)
    sign_up(site, name="Lotus Clinic Two", number="in 0123-456789")
    assert on_list(site, "Lotus Clinic Two")["used"] and not on_list(site)["used"]
    assert call(site, "Lotus Clinic Two").json()["code"] == "clinic_twice"


def test_a_facility_id_has_its_own_form(site):
    for wrong in ("12345", "IN12", "IN01234567890", "XX0123456789"):
        assert sign_up(site, number=wrong).json()["code"] == "facility"
    assert sign_up(site, kind="state", number="TS/HYD/2024/118").status_code == 200


def test_signing_up_has_limits(site, monkeypatch):
    monkeypatch.setattr(team, "MOST_WAITING", 3)
    assert [sign_up(site, name=f"Clinic {n}").status_code for n in range(4)] == [200] * 3 + [429]


def test_a_whole_clinic_can_join_from_one_address_but_not_without_end(site, monkeypatch):
    monkeypatch.setattr(desk_routes, "MOST_INVITED", 8)
    link = opened(site)
    assert [apply(site, link, name=f"Dr. {n:02}").status_code for n in range(9)] == [200] * 8 + [429]


def test_a_refused_clinic_is_forgotten(site):
    link = sign_up(site).json()["desk"]
    assert staff(site, "clinics/refuse", room=on_list(site)["room"]).status_code == 200
    assert on_list(site) is None and desk(site, "open", link).json()["code"] == "pass"


def test_nobody_else_can_let_a_clinic_in(site):
    link = opened(site)
    doctor, _ = brought(site, link)
    waiting = sign_up(site, name="Waiting Clinic", number="IN9999999999").json()["desk"]
    room = on_list(site, "Waiting Clinic")["room"]
    practice = site.post("/api/team/practice").json()["team"]
    for given in (link, doctor, waiting, patients_link(site, link)):
        assert staff(site, "clinics", given).status_code == 403
        assert staff(site, "clinics/code", given, room=room, in_record=True, said_yes=True).status_code == 403
    assert staff(site, "clinics/code", practice, room=room, in_record=True, said_yes=True).status_code == 404
    assert "Lotus" not in staff(site, "clinics", practice).text and on_list(site, "Example Eye Clinic (made up)", practice)


# ---------- The clinic's doctors ----------


def test_a_doctor_needs_both_the_clinic_and_the_register(site):
    link = opened(site)
    doctor = apply(site, link).json()["doctor"]
    room = passes.read(doctor, "doctor").room
    for ticks in ({"in_register": True}, {"in_register": True, "is_them": True}):  # nobody can skip the clinic
        assert staff(site, "check", room=room, specialty="cardiology", **ticks).json()["code"] == "not_vouched"
    desk(site, "vouch", link, room=room, ours=True)
    assert inbox(site, doctor).json()["code"] == "not_checked"  # the clinic's word alone is not enough
    assert staff(site, "check", room=room, specialty="cardiology", in_register=False, is_them=True).json()["code"] == "both"
    assert staff(site, "check", room=room, specialty="cardiology", in_register=True).status_code == 200
    seen = inbox(site, doctor).json()
    assert seen["name"] == "Dr. Leela Iyer"
    assert [(change["what"], change["by"]) for change in listed(site)["history"]] == [("asked", ""), ("vouched", "Lotus Clinic"), ("checked", "Meena")]


def test_a_doctor_who_comes_alone_still_needs_the_phone_call(site):
    join(site, clinic="Lotus Clinic")
    room = listed(site)["room"]
    assert staff(site, "check", room=room, specialty="cardiology", in_register=True).json()["code"] == "both"


def test_a_clinic_can_say_no(site):
    link = opened(site)
    doctor = apply(site, link).json()["doctor"]
    assert desk(site, "vouch", link, room=passes.read(doctor, "doctor").room, ours=False).status_code == 200
    assert listed(site) is None and inbox(site, doctor).json()["code"] == "pass"


def test_a_clinic_reaches_only_its_own_doctors(site):
    link = opened(site)
    other = opened(site, name="Other Clinic", number="IN9999999999")
    doctor, room = brought(site, link)
    waiting = passes.read(apply(site, link, name="Dr. New").json()["doctor"], "doctor").room
    assert desk(site, "open", other).json()["doctors"] == []
    assert desk(site, "vouch", other, room=waiting, ours=True).status_code == 404
    assert desk(site, "vouch", other, room=waiting, ours=False).status_code == 404 and listed(site, "Dr. New")
    assert desk(site, "leave", other, room=room).status_code == 404 and inbox(site, doctor).status_code == 200


def test_typing_a_clinics_name_does_not_make_a_colleague(site):
    doctor, room = brought(site, opened(site))
    alone = join(site, name="Dr. Stranger", clinic="Lotus Clinic", city="Hyderabad").json()["doctor"]
    ours, stranger = (site.portal.call(_today, site, link) for link in (doctor, alone))
    assert ours.group() != stranger.group()


async def _today(site, link):
    from types import SimpleNamespace

    from samjhe.doctors import listed_doctor

    return (await listed_doctor(SimpleNamespace(app=site.app), passes.read(link, "doctor"))).today()


def test_an_invite_ends_and_opens_nothing_else(site):
    link = opened(site)
    invite = desk(site, "invite", link).json()["invite"]
    assert site.post("/api/clinics/invited", json={"invite": invite}).json() == {"clinic": "Lotus Clinic", "city": "Hyderabad"}
    assert desk(site, "open", invite).status_code == inbox(site, invite).status_code == 403
    late = passes.write(replace(passes.read(invite, "invite"), until=1.0))
    for wrong in (late, link):
        assert site.post("/api/clinics/doctor", json={"invite": wrong, **DOCTOR}).json()["code"] == "pass"


# ---------- The clinic looks after its doctors' patients ----------


def test_the_clinic_adds_patients_for_its_doctor(site):
    link = opened(site)
    doctor, _ = brought(site, link)
    patient = add(site, clinic=patients_link(site, link)).json()
    assert ask(site, patient["link"]).status_code == 200
    assert [card["patient"]["name"] for card in inbox(site, doctor).json()["questions"]] == ["Test Patient"]
    assert inbox(site, patients_link(site, link)).status_code == 403  # it cannot answer them


def test_a_new_link_for_the_clinic_ends_the_old_one_with_its_way_to_the_patients(site):
    link = opened(site)
    doctor, _ = brought(site, link)
    old, invite = patients_link(site, link), desk(site, "invite", link).json()["invite"]
    own = inbox(site, doctor).json()["assistant"]
    new = staff(site, "clinics/link", room=on_list(site)["room"]).json()["link"]
    assert desk(site, "open", link).status_code == 403
    assert site.post("/api/clinics/doctor", json={"invite": invite, **DOCTOR}).status_code == 403
    assert site.post("/api/clinic/open", json={"clinic": old}).status_code == 403
    assert site.post("/api/clinic/open", json={"clinic": patients_link(site, new)}).status_code == 200
    assert site.post("/api/clinic/open", json={"clinic": own}).status_code == 200 and inbox(site, doctor).status_code == 200


def test_closing_a_clinic_closes_the_doctors_it_vouched_for(site):
    link = opened(site)
    doctor, room = brought(site, link)
    waiting = apply(site, link, name="Dr. New").json()["doctor"]
    patients, own = patients_link(site, link), inbox(site, doctor).json()["assistant"]
    patient = add(site, clinic=patients, **SHARED).json()
    ask(site, patient["link"])
    clinic = on_list(site)["room"]
    assert staff(site, "clinics/stop", room=clinic).status_code == 200
    assert desk(site, "open", link).json()["code"] == "clinic_closed"
    for given in (patients, own):
        assert site.post("/api/clinic/open", json={"clinic": given}).status_code == 403
    assert inbox(site, doctor).status_code == inbox(site, waiting).status_code == 403
    assert listed(site)["state"] == "stopped" and listed(site, "Dr. New") is None
    new = staff(site, "clinics/start", room=clinic).json()["link"]
    assert desk(site, "open", new).status_code == 200 and inbox(site, doctor).status_code == 403  # not by itself


def test_a_doctor_who_leaves_the_clinic(site):
    link = opened(site)
    doctor, room = brought(site, link)
    assert desk(site, "leave", link, room=room).status_code == 200
    assert inbox(site, doctor).json()["code"] == "stopped"
    assert desk(site, "open", link).json()["doctors"][0]["patients"] == ""
