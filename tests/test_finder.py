"""The agent that looks through a patient's papers: what it may open, and what may reach the doctor."""

import json
import time

import httpx
import pytest

from samjhe import config, finder, main
from samjhe.finder import Desk, lines_in, title_of
from tests.clinic_site import add, ask, inbox, site  # noqa: F401

BLOOD = """Example Lab

Blood test report
Date 24 Dec 2026

| Test | Result | Unit | Usual range |
|------|--------|:----:|-------------|
| eGFR | 28 | mL/min | above 90 |

**Red**: outside the usual range."""


def test_a_row_of_a_table_reads_like_a_sentence_and_keeps_its_exact_values():
    lines = lines_in(BLOOD)
    assert "eGFR 28 mL/min, usual range above 90" in lines and lines[-1] == "Red: outside the usual range."
    assert title_of(lines) == "Blood test report, 24 Dec 2026"
    assert lines_in("| Medicine | Dose | Days |\n|--|--|--|\n| Metolar 25 mg | 1-0-1 | 30 |")[1] == "Metolar 25 mg 1-0-1, days 30"
    assert title_of(["Something handwritten"]) == ""


def desk():
    return Desk({"r1": ["Prescription", "Avoid painkillers."], "r2": lines_in(BLOOD)}, [("Can I walk?", "Yes, walk slowly.")])


def test_only_lines_that_exist_on_papers_it_opened_reach_the_doctor():
    here = desk()
    assert [paper["id"] for paper in here.look("list_papers", {})["papers"]] == ["p1", "p2"]
    assert here.look("read_paper", {"paper": "p1"}) == {"1": "Prescription", "2": "Avoid painkillers."}
    for name, wanted in (("read_paper", {"paper": "p9"}), ("read_paper", {}), ("delete_everything", {"paper": "p1"})):
        assert "error" in here.look(name, wanted)
    picked = [("p1", 2), ("p1", 2), ("p1", 9), ("p1", 0), ("p1", "2"), ("p2", 1), ("p9", 1), (None, 1), ("answers", 1)]
    found = here.found({"lines": [{"paper": paper, "line": line} for paper, line in picked]}, papers=3)
    assert [(line.text, line.report) for line in found.lines] == [("Avoid painkillers.", "r1")]
    assert (found.read, found.papers) == (1, 3)


def test_an_earlier_answer_is_shown_in_the_doctors_own_words():
    here = desk()
    assert here.look("earlier_answers", {}) == {"1": "Can I walk? – Yes, walk slowly."}
    [line] = here.found({"lines": [{"paper": "answers", "line": 1}]}, papers=2).lines
    assert (line.text, line.report) == ("Yes, walk slowly.", "")


class Agent:
    """Opens every paper it is told of, then picks the line that mentions painkillers."""

    def __init__(self, fails=""):
        self.calls, self.fails, self.made, self.picks, self.step = [], fails, [], [], 0

    def __call__(self, request):
        method, path = request.method, request.url.path
        sent = json.loads(request.content) if request.content else {}
        self.calls.append((method, path, sent))
        assert request.headers["authorization"] == "Bearer test-key"
        if self.fails and self.fails in path:
            return httpx.Response(500)
        if path == "/v2/agents" and method == "GET":
            return httpx.Response(200, json={"data": self.made})
        if path == "/v2/agents":
            self.made.append({"id": "a1", "name": sent["name"], "deployState": "deployed"})
            return httpx.Response(200, json={"id": "a1"})
        if path == "/v1/conversations":
            self.step = 0
            return httpx.Response(200, json={"id": "talk1"})
        if path == "/v1/responses":
            return httpx.Response(202, json={"responseId": "t1"})
        if path.endswith("/status"):
            wants = {0: [("list_papers", {})], 1: [("read_paper", {"paper": f"p{at}"}) for at in (1, 2)]}.get(self.step)
            if not wants:
                return httpx.Response(200, json={"status": "completed"})
            actions = [{"type": "function_call", "requestId": f"q{self.step}", "toolCallId": str(at), "name": name, "arguments": more} for at, (name, more) in enumerate(wants)]
            return httpx.Response(200, json={"status": "requires_action", "requiredActions": actions})
        if path.endswith("/tool-results"):
            for at, result in enumerate(sent["results"], 1):
                self.picks += [{"paper": f"p{at}", "line": int(n)} for n, words in json.loads(result["output"]).items() if "painkillers" in str(words)]
            self.step += 1
            return httpx.Response(200, json={"responseId": "t1"})
        if path.endswith("/responses/t1"):
            return httpx.Response(200, json={"status": "completed", "structuredOutput": {"lines": self.picks}, "usage": {"inputTokens": 1000, "outputTokens": 10}})
        return httpx.Response(200, json={})


@pytest.fixture
def demo(site, monkeypatch):  # noqa: F811
    monkeypatch.setattr(finder, "LOOK_AGAIN", 0)
    finder._agents.clear()
    doctor = site.post("/api/doctor/practice", json={}).json()["doctor"]
    tries = inbox(site, doctor).json()["tries"]
    return site, doctor, {person["name"]: person["link"] for person in tries}


def card_of(site, doctor):  # noqa: F811
    for _ in range(100):
        [card] = inbox(site, doctor).json()["questions"]
        if not card["looking"]:
            return card
        time.sleep(0.02)
    raise AssertionError("it never finished")


def test_the_doctor_sees_the_line_next_to_the_question_and_nothing_stays_at_sarvam(demo):
    site, doctor, links = demo
    site.paper_agent = agent = Agent()
    spent = main.app.state.sarvam.spent
    assert ask(site, links["Lakshmi Amma"]).status_code == 200
    card = card_of(site, doctor)
    [line] = card["found"]["lines"]
    assert (line["text"], line["title"]) == ("Avoid painkillers without asking.", "Prescription, 24 Dec 2026")
    assert line["report"] == card["patient"]["reports"][0]["id"] and (card["found"]["read"], card["found"]["papers"]) == (2, 4)
    assert ("DELETE", "/v1/conversations/talk1", {}) in agent.calls and main.app.state.sarvam.spent > spent
    # The patient never learns what was found, and their name is not in the question that leaves.
    seen = site.post("/api/ask/doctor", json={"to": links["Lakshmi Amma"]}).text
    assert "found" not in seen and "painkillers" not in seen
    [asked] = [sent for _, path, sent in agent.calls if path == "/v1/responses"]
    assert "Lakshmi" not in json.dumps(asked)


def test_the_agent_is_made_once_and_can_do_nothing_but_look(demo):
    site, _, links = demo
    site.paper_agent = agent = Agent()
    for name in links:
        ask(site, links[name])
    while finder.looking:
        time.sleep(0.02)
        site.get("/")
    [made] = [sent for method, path, sent in agent.calls if (method, path) == ("POST", "/v2/agents")]
    assert not any(made["settings"]["builtin_tools"].values())
    assert [tool["name"] for tool in made["settings"]["functions"]] == ["list_papers", "read_paper", "earlier_answers"]


@pytest.mark.parametrize("fails", ["/v2/agents", "/v1/conversations", "/v1/responses", "/tool-results", "/status"])
def test_the_question_arrives_all_the_same_when_the_agent_fails(demo, fails):
    site, doctor, links = demo
    site.paper_agent = agent = Agent(fails)
    assert ask(site, links["Lakshmi Amma"]).status_code == 200
    card = card_of(site, doctor)
    assert card["found"] is None and card["said"] and len(card["patient"]["reports"]) == 4
    talked = any(path == "/v1/responses" for _, path, _ in agent.calls)
    assert talked <= any(method == "DELETE" for method, *_ in agent.calls)


def test_a_real_clinic_never_gets_it_and_it_can_be_turned_off(demo, monkeypatch):
    site, doctor, links = demo
    site.paper_agent = agent = Agent()
    ask(site, add(site).json()["link"])
    monkeypatch.setattr(config, "PAPER_AGENT", False)
    ask(site, links["Ravi Kumar"])
    assert card_of(site, doctor)["found"] is None and agent.calls == []
