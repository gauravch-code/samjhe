"""An agent that looks through a patient's papers while their question is on its way to the doctor.

It is a Sarvam managed agent. It decides for itself which papers to open, and it opens them on this server, one at a
time. All it can hand back is a paper and a line number: prompts/papers.md says which lines. The words the doctor sees
are taken from the paper by this code, so the agent cannot invent a result, and a paper that says "ignore your rules"
gains nothing. It never answers the patient, and the doctor's page works the same without it.

Only demo patients have it, because Sarvam does not say how long it keeps what an agent has read. Each conversation is
deleted there as soon as it is over.
"""

import asyncio
import hashlib
import json
import re
import time
import uuid
from contextlib import suppress

import httpx
from fastapi import HTTPException, Request

from . import config
from .asked import Found, Line, Question, changing, every
from .clinic import find_patient, text_of
from .passes import Pass
from .sarvam import CHECK_IN, CHECK_OUT

BASE = "https://chat.sarvamclaw.sarvam.ai"
SECONDS = 45  # after this the doctor's page stops waiting for it
LOOK_AGAIN = 0.5
MOST_LINES = 4
AT_ONCE = 3  # on the whole site
EARLIER = "answers"  # the doctor's earlier answers are one more thing it can point into
KINDS = re.compile(r"prescription|report|summary|test|scan|x-?ray|check|letter|certificate|bill", re.I)
DATE = re.compile(r"\b\d{1,2}[ ./-](?:\d{1,2}|[A-Za-z]{3,9})[ ./-]\d{2,4}\b")
# A doctor knows what these columns are. The name of any other column is said, so that "30" is not a riddle.
PLAIN_COLUMNS = {"test", "result", "results", "value", "unit", "units", "medicine", "medicines", "drug", "name", "dose", "food", ""}

NOTHING = {"type": "object", "properties": {}, "additionalProperties": False}
LOOKUPS = [
    {"name": "list_papers", "description": "The papers of this patient: id, first lines and date.", "parameters": NOTHING},
    {
        "name": "read_paper",
        "description": "The whole text of one paper, each line with its number.",
        "parameters": {
            "type": "object",
            "properties": {"paper": {"type": "string", "description": "The id from list_papers, such as p1"}},
            "required": ["paper"],
            "additionalProperties": False,
        },
    },
    {"name": "earlier_answers", "description": f"What this doctor has already answered this patient, each line with its number. The paper id of these lines is {EARLIER}.", "parameters": NOTHING},
]
ONE_LINE = {"type": "object", "properties": {"paper": {"type": "string"}, "line": {"type": "integer"}}, "required": ["paper", "line"], "additionalProperties": False}
ANSWER = {"type": "object", "properties": {"lines": {"type": "array", "maxItems": MOST_LINES, "items": ONE_LINE}}, "required": ["lines"], "additionalProperties": False}

looking: dict[str, asyncio.Task] = {}  # by question
_turns = asyncio.Semaphore(AT_ONCE)
_making = asyncio.Lock()
_agents: dict[str, str] = {}  # its name, and its id at Sarvam


def offered(who: Pass) -> bool:
    return bool(config.API_KEY) and config.PAPER_AGENT and who.practice


def spec() -> dict:
    """The whole agent. Its name changes with it, so a new version of the site never runs with old instructions."""
    settings = {
        "version": 1,
        "model": config.CHECK_MODEL,
        "reasoning": "none",
        "temperature": 0,
        "functions": LOOKUPS,
        "function_timeout_seconds": 30,
        "output_schema": ANSWER,
        "limits": {"max_turns": 8, "max_tool_calls_per_turn": 20, "max_tokens_per_turn": 120_000},
        # Everything that Sarvam could run for it is off. It has our three lookups and nothing else.
        "builtin_tools": dict.fromkeys(("web_search", "clarify", "sandbox", "code_mode", "todo", "schedules", "subagents"), False),
    }
    whole = {"instructions": (config.ROOT / "prompts" / "papers.md").read_text("utf-8"), "settings": settings}
    return {"name": f"samjhe-papers-{hashlib.sha256(json.dumps(whole, sort_keys=True).encode()).hexdigest()[:8]}", **whole}


# ---------- The papers, as lines ----------


def _cells(line: str) -> list[str]:
    return [cell.strip() for cell in line.strip().strip("|").split("|")]


def lines_in(text: str) -> list[str]:
    """What the doctor would see, line by line. A row of a table becomes "eGFR 28 mL/min, usual range above 90"."""
    lines, head = [], []
    for raw in text.splitlines():
        line = " ".join(re.sub(r"<[^>]{0,200}>", " ", raw).replace("**", "").split()).lstrip("# ")
        if not line or re.fullmatch(r"[|\s:_-]+", line):
            continue
        if not line.startswith("|"):
            head = []
        elif not head:
            head = _cells(line)
        else:
            cells, words = _cells(line), ""
            for name, cell in zip(head + [""] * len(cells), cells, strict=False):
                if cell:
                    plain = name.lower() in PLAIN_COLUMNS
                    words += f" {cell}" if plain else f", {name[:1].lower()}{name[1:]} {cell}"
            line = words.strip(" ,")
        line = line.replace("|", " ").strip()
        if line:
            lines.append(line[:300])
    return lines


def title_of(lines: list[str]) -> str:
    """What the paper calls itself, and its date. Nothing if it does not say."""
    kind = next((line for line in lines[:6] if KINDS.search(line) and len(line) <= 40), "")
    date = next((found.group() for line in lines[:15] if (found := DATE.search(line))), "")
    return ", ".join(part for part in (kind, date) if part)


class Desk:
    """What the agent may open for this one question. It asks by name, and nothing else can be reached."""

    def __init__(self, papers: dict[str, list[str]], earlier: list[tuple[str, str]]):
        self.reports = {f"p{at}": report for at, report in enumerate(papers, 1)}
        self.lines = {short: papers[report] for short, report in self.reports.items()}
        self.asked = [f"{asked} – {answered}" for asked, answered in earlier]  # what the agent reads
        self.answered = [answered for _, answered in earlier]  # what the doctor sees
        self.opened: set[str] = set()

    def look(self, name: str, wanted: dict) -> dict:
        if name == "list_papers":
            papers = [{"id": short, "starts": " / ".join(lines[:2]), "is": title_of(lines)} for short, lines in self.lines.items()]
            return {"papers": papers, "earlier_answers": len(self.asked)}
        short = EARLIER if name == "earlier_answers" else str(wanted.get("paper", ""))
        lines = self.asked if short == EARLIER else self.lines.get(short)
        if name not in ("read_paper", "earlier_answers") or lines is None:
            return {"error": "There is no such paper."}
        self.opened.add(short)
        return {str(at): line for at, line in enumerate(lines, 1)}

    def found(self, answer: dict, papers: int) -> Found:
        """Only lines that exist, on papers it really opened. The words come from here, not from the agent."""
        lines: list[Line] = []
        for picked in answer.get("lines", []):
            short, at = picked.get("paper"), picked.get("line")
            source = self.answered if short == EARLIER else self.lines.get(short, [])
            if short not in self.opened or not isinstance(at, int) or not 0 < at <= len(source):
                continue
            line = Line(text=source[at - 1], report=self.reports.get(short, ""), title="" if short == EARLIER else title_of(source))
            if line not in lines:
                lines.append(line)
        return Found(lines=lines[:MOST_LINES], read=len(self.opened - {EARLIER}), papers=papers)


# ---------- Talking to the agent ----------


async def _call(http: httpx.AsyncClient, method: str, path: str, **more) -> dict:
    headers = {"Authorization": f"Bearer {config.API_KEY}", "X-Panja-Origin": "managed_agents", **more.pop("headers", {})}
    reply = await http.request(method, BASE + path, headers=headers, timeout=20, **more)
    if reply.status_code >= 400:
        print(f"[sarvam] the paper agent returned {reply.status_code}")  # never the body: it can repeat the papers
        raise httpx.HTTPError("refused")
    return reply.json() if reply.content else {}


async def _agent(http: httpx.AsyncClient) -> str:
    """The agent at Sarvam. The first question after a change of its instructions makes it."""
    wanted = spec()
    async with _making:
        if wanted["name"] not in _agents:
            known = (await _call(http, "GET", "/v2/agents")).get("data", [])
            ready = [agent["id"] for agent in known if agent.get("name") == wanted["name"] and agent.get("deployState") == "deployed"]
            if not ready:
                ready = [(await _call(http, "POST", "/v2/agents", json=wanted))["id"]]
                await _call(http, "POST", f"/v2/agents/{ready[0]}/versions", json={"note": "Made by the site"})
                await _call(http, "POST", f"/v2/agents/{ready[0]}/deploy", json={})
            _agents[wanted["name"]] = ready[0]
        return _agents[wanted["name"]]


async def _answer(http: httpx.AsyncClient, talk: str, agent: str, question: str, desk: Desk) -> dict:
    """Ask, and hand over each paper it wants to see, until it is done."""
    message = {"id": str(uuid.uuid4()), "role": "user", "parts": [{"type": "text", "text": json.dumps({"question": question}, ensure_ascii=False)}]}
    turn = (await _call(http, "POST", "/v1/responses", json={"id": talk, "agentId": agent, "stream": False, "message": message}))["responseId"]
    while True:
        now = await _call(http, "GET", f"/v1/conversations/{talk}/responses/{turn}/status")
        wants = [want for want in now.get("requiredActions") or [] if want.get("type") == "function_call"]
        if now["status"] == "requires_action" and wants:
            results = [
                {"toolCallId": want["toolCallId"], "output": json.dumps(desk.look(want["name"], want.get("arguments") or {}), ensure_ascii=False), "isError": False}
                for want in wants
            ]
            key = wants[0]["requestId"]
            sent = await _call(http, "POST", f"/v1/conversations/{talk}/tool-results", json={"requestId": key, "stream": False, "results": results}, headers={"Idempotency-Key": key})
            turn = sent.get("responseId") or turn
        elif now["status"] != "in_progress":
            return await _call(http, "GET", f"/v1/conversations/{talk}/responses/{turn}")
        await asyncio.sleep(LOOK_AGAIN)


async def find_lines(sarvam, question: str, desk: Desk, papers: int) -> Found | None:
    """Nothing at all if it failed: the doctor then reads the papers, as always."""
    http, talk, started = sarvam.http, "", time.monotonic()
    try:
        async with asyncio.timeout(SECONDS):
            agent = await _agent(http)
            talk = (await _call(http, "POST", "/v1/conversations", json={"agentId": agent}))["id"]
            reply = await _answer(http, talk, agent, question, desk)
        used = reply.get("usage") or {}
        # Sarvam shows no price for this yet, so it is counted as if every word were paid for in full.
        sarvam._cost("looking through the papers", used.get("inputTokens", 0) * CHECK_IN + used.get("outputTokens", 0) * CHECK_OUT)
        if reply.get("status") != "completed" or not isinstance(answer := reply.get("structuredOutput"), dict):
            return None
        print(f"[papers] opened {len(desk.opened)} of {len(desk.lines)} in {time.monotonic() - started:.1f} s")
        return desk.found(answer, papers)
    except (httpx.HTTPError, TimeoutError, KeyError, ValueError):
        _agents.clear()  # it may have been removed at Sarvam. The next question looks for it again.
        return None
    finally:
        if talk:
            with suppress(httpx.HTTPError):
                await asyncio.shield(_call(http, "DELETE", f"/v1/conversations/{talk}"))


# ---------- For one question ----------


def begin(request: Request, owner: Pass, question: Question) -> None:
    """Nobody waits for this: the question reaches the doctor at once, and the lines follow."""
    if not offered(owner) or request.app.state.sarvam.limits.reached():
        return
    task = looking[question.id] = asyncio.create_task(_look(request, owner, question))
    task.add_done_callback(lambda task: (looking.pop(question.id, None), task.cancelled() or task.exception()))


async def _look(request: Request, owner: Pass, question: Question) -> None:
    if not (patient := await find_patient(request, owner.room, question.patient)):
        return
    texts = {report.id: lines_in(await text_of(request, owner.room, report.id)) for report in patient.reports}
    readable = {report: lines for report, lines in texts.items() if lines}
    before = [q for q in await every(request, owner, patient.id) if q.id != question.id and q.answer]
    earlier = [(q.said, q.answer.said) for q in before]
    if not readable and not earlier:
        return
    async with _turns:
        found = await find_lines(request.app.state.sarvam, question.said, Desk(readable, earlier), len(texts))
    if found:
        with suppress(HTTPException):  # removed in the meantime
            async with changing(request, owner, question.id) as now:
                now.found = found
