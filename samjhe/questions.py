"""Carry a patient's question to a doctor, and the doctor's answer back.

The patient only asks. Their link says who they are, so the doctor sees the question next to that
patient's reports. The doctor's name comes from the sealed link, so nobody can change it.
"""

import asyncio
import secrets
import time
from contextlib import suppress
from dataclasses import replace
from typing import Annotated, Literal, NamedTuple

from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, TypeAdapter, ValidationError

from . import finder, helper, mail, passes, relay, voice
from .alerts import alert
from .aloud import written_out
from .asked import GONE, Answer, Question, changing, every, find, keep_sound, locks, save, unfinished
from .changes import differs, lost_yes_or_no
from .clinic import MADE_UP, NO_PATIENT, Patient, find_patient, keep_for, medicines_of, patients_of, show_report
from .doctors import BAD_PASS, Given, allowed, listed_doctor, still_answers
from .languages import VOICES, FullLanguage, Language, voice_for
from .models import Medicine
from .names import spelled_right
from .pause import after_a_pause
from .reasons import lost_reason
from .relay import TAKEN, Key
from .reply import dictated, recorded, say, words_from
from .sarvam import SarvamError
from .typed import two_meanings

MOST_WAITING = 5  # for one patient
MOST_QUESTIONS = 60  # for one patient, while they are kept
MAX_TEXT = 600
MOST_EVENTS = 300  # in the record of one question
SAME_MEANING = 0.5  # below this, the doctor is told that a translation may have changed the meaning
NOT_UNDERSTOOD = 0.88  # in tests, "I did not understand" got at least 0.9, and a bare "No" up to 0.86
URGENT = 0.4  # from here on, a question is treated as an emergency. See evals/urgent.py.
GO_NOW = 0.3  # from here on, an answer sends the patient to a hospital now. See evals/go_now.py.
SAME_BACK = 0.65  # the same for the translation back, in the language of the doctor, where Prism sees more
SAME_QUESTION = 0.6  # the same for the patient's words. Asking again does no harm.
TRANSLATING_SECONDS = 1  # the page shows what it has after this, and the rest when it asks again
TRY_AGAIN_SECONDS = 20  # after a translation failed because Sarvam could not be reached

NOT_HEARD = ("nothing", "Nothing was heard. Please say it again.")
BAD_DETAILS = ("details", "Please check the medicine details.")

DONE = ("done", "This question is finished.")
FULL = ("full", "Too many questions are waiting. Please call the doctor instead.")

router = APIRouter()
not_before: dict[str, float] = {}  # when a failed translation may be tried again
translating: dict[str, asyncio.Task] = {}  # they go on when the page has been answered already
comparing: dict[str, asyncio.Task] = {}  # the same for the look at what may not match
MEDICINES = TypeAdapter(Annotated[list[Medicine], Field(max_length=30)])


# ---------- The doctor's page ----------


class Opened(BaseModel):
    doctor: Given
    language: FullLanguage


class Chosen(BaseModel):
    doctor: Given
    question: Key
    draft: Key = ""


class OneReport(BaseModel):
    doctor: Given
    question: Key
    report: Key


class OneSound(BaseModel):
    doctor: Given
    question: Key
    part: Literal["asked", "back"]


# What the first made-up patient asks, so that a visitor who tries the doctor's page finds a question there.
# Its translations are written here, so opening the demo costs nothing.
FIRST_QUESTION = {
    Language.TELUGU: "డాక్టర్ గారూ, నా మోకాళ్ళు నొప్పిగా ఉన్నాయి. నా దగ్గర ఐబుప్రొఫెన్ మాత్ర ఉంది. అది వేసుకోవచ్చా?",
    Language.HINDI: "डॉक्टर साहब, मेरे घुटनों में दर्द है। मेरे पास आइबुप्रोफेन की गोली है। क्या मैं ले लूँ?",
    Language.ENGLISH: "Doctor, my knees hurt. I have an ibuprofen tablet. Can I take it?",
}


class Practice(BaseModel):
    asked: bool = False


@router.post("/api/doctor/practice")
async def practice_doctor(request: Request, wanted: Practice | None = None):
    first, _ = passes.practice()
    if wanted and wanted.asked:
        name, _, language, _ = MADE_UP[0]
        patient = next(patient for patient in await patients_of(request, first) if patient.name == name)
        ends = patient.made + keep_for(first)
        question = Question(patient=patient.id, medicines=[], language=language, said=FIRST_QUESTION[language], shown=FIRST_QUESTION, shared=True, specialty=first.specialty, ends=ends)
        question.note("asked", text=question.said, language=language, shown=FIRST_QUESTION)
        await save(request, first, question)
        finder.begin(request, first, question)
    return {"doctor": passes.write(first)}


async def _may_mean_something_else(request: Request, said: str, written: str, shown: str) -> bool:
    """Typed words are compared as they were typed too: a mistake in writing them in Telugu is seen only there."""
    sarvam = request.app.state.sarvam
    try:
        return min(await asyncio.gather(*(sarvam.same_question(words, shown) for words in {said, written or said}))) < SAME_QUESTION
    except SarvamError:
        return False  # the doctor always sees the patient's own words too


def _missing(question: Question, language: Language) -> list[tuple[str, str]]:
    """What still has to be translated, each as it was said and in its own script."""
    texts = ((question.said, question.written, question.shown), (question.back, question.back_written, question.back_shown))
    return [(text, written) for text, written, ready in texts if text and language not in ready]


async def _in_language(request: Request, found: list[tuple[passes.Pass, Question]], language: Language) -> tuple[list[Question], set[str]]:
    """Every question as it is now, and which of them are still being translated.

    A slow translation must not keep the whole page closed. So this waits only a moment for it.
    """
    started = {}
    for owner, question in found:
        name = f"{question.id} {language}"
        if not _missing(question, language) or time.monotonic() < not_before.get(name, 0):
            continue
        if name not in translating or translating[name].done():
            translating[name] = task = asyncio.create_task(_translate(request, owner, question, language))
            task.add_done_callback(lambda task: task.cancelled() or task.exception())  # the page tries again by itself
        started[question.id] = translating[name]
    if not started:
        return [question for _, question in found], set()
    await asyncio.wait(started.values(), timeout=TRANSLATING_SECONDS)
    now = []
    for owner, question in found:
        if question.id in started:
            with suppress(HTTPException):  # removed in the meantime
                question = await find(request, owner, question.id)
        now.append(question)
    return now, {key for key, task in started.items() if not task.done()}


def _compare_soon(request: Request, owner: passes.Pass, question: Question, language: Language) -> None:
    """Look for words of the reply that may not match the answer. The page never waits for it."""
    back, name = question.back_shown.get(language, ""), f"{question.id} {language} compare"
    # Only two texts in one language can be compared word for word.
    fits = question.state == "said_back" and question.answer and question.answer.language == language
    if not back or not fits or question.back_lost or language in question.to_check:
        return
    if name in comparing or time.monotonic() < not_before.get(name, 0):
        return
    comparing[name] = task = asyncio.create_task(_compare(request, owner, question, language, back, name))
    task.add_done_callback(lambda task: task.cancelled() or task.exception())


async def _compare(request: Request, owner: passes.Pass, asked: Question, language: Language, back: str, name: str) -> None:
    try:
        marks = await request.app.state.sarvam.compare(asked.answer.said, back)
        async with changing(request, owner, asked.id) as question:
            # They may have said it again, or the doctor explained again, in the meantime.
            if question.state == "said_back" and question.answer == asked.answer and question.back_shown.get(language) == back:
                question.to_check[language] = marks
        not_before.pop(name, None)
    except SarvamError as error:
        print(f"[sarvam] the reply was not compared: {error.code}")
        not_before[name] = time.monotonic() + TRY_AGAIN_SECONDS  # the doctor compares the two, as always
    except HTTPException:
        pass  # removed in the meantime
    finally:
        comparing.pop(name, None)


async def _translate(request: Request, owner: passes.Pass, question: Question, language: Language) -> None:
    """Each text is translated once, however often the page asks."""
    name = f"{question.id} {language}"
    # Not `changing`: translating takes seconds, and in that time the clinic may remove the patient.
    lock = locks.setdefault(name, asyncio.Lock())
    async with lock:
        ready, unsure = {}, set()
        try:
            question = await find(request, owner, question.id)
            for text, written in _missing(question, language):
                try:
                    typed = text if written else ""
                    ready[text] = await request.app.state.sarvam.pass_on(written or text, question.language, language, typed)
                    if two_meanings(text, written):  # another translation would not help
                        unsure.add(text)
                    elif await _may_mean_something_else(request, text, written, ready[text]):
                        unsure.add(text)
                        with suppress(SarvamError):  # the first translation and its warning stay
                            other = await request.app.state.sarvam.pass_on_again(written or text, question.language, language)
                            if not await _may_mean_something_else(request, text, written, other):
                                ready[text] = other
                                unsure.discard(text)
                except SarvamError as error:
                    # The doctor sees the patient's own words, and is told.
                    if error.code == "translate":
                        ready[text] = ""
                    elif error.code not in ("today", "visitor"):  # asking about a limit costs nothing
                        not_before[name] = time.monotonic() + TRY_AGAIN_SECONDS
            if ready:
                not_before.pop(name, None)
                async with changing(request, owner, question.id) as question:
                    both = ((question.said, question.shown, question.unsure), (question.back, question.back_shown, question.back_unsure))
                    for text, shown, doubts in both:
                        if text in ready:
                            shown[language] = ready[text]
                            if text in unsure:
                                doubts.append(language)
                    # The record shows what a doctor could read, also after newer words have replaced these.
                    for event in question.log:
                        if event.what in ("asked", "said_back") and ready.get(event.text):
                            event.shown.setdefault(language, ready[event.text])
        except HTTPException:
            pass  # removed in the meantime
        finally:
            translating.pop(name, None)


async def _noticed(request: Request, who: passes.Pass, key: str) -> None:
    """The doctor has opened the page, so they get the whole time that they chose."""
    with suppress(HTTPException):
        async with changing(request, who, key) as question:
            question.reached = True


@router.post("/api/doctor/inbox")
async def inbox(request: Request, opened: Opened):
    who, language = await allowed(request, opened.doctor, "doctor"), opened.language
    relay.seen(who)
    own = {patient.id: patient for patient in await patients_of(request, who)}
    mine = [(who, question) for question in await every(request, who) if question.patient in own]
    for _, question in mine:
        if question.state == "waiting" and question.stage == "own" and not question.reached:
            await _noticed(request, who, question.id)
    others, patients = [], {}
    for owner, question in await relay.taken(request, who):
        # Her papers can be gone already. Then this doctor's part is over too.
        if patient := await find_patient(request, owner.room, question.patient):
            others.append((owner, question))
            patients[question.patient] = patient
    texts, unready = await _in_language(request, mine + others, language)
    for (owner, _), question in zip(mine + others, texts, strict=True):
        _compare_soon(request, owner, question, language)

    async def card(owner: passes.Pass, question: Question) -> dict:
        ours = owner.room == who.room
        patient = (own if ours else patients)[question.patient]
        about = patient.model_dump(include={"id", "name", "note", "reports"})
        if not ours and question.state == "understood":
            about.update(note="", reports=[])  # this doctor's part is over
        found = question.found if about["reports"] else None
        if found and not ours:  # they agreed that another doctor sees their papers, not what was said before
            found = found.model_copy(update={"lines": [line for line in found.lines if line.report]})
        answered = question.answer and (question.answer.by or owner)
        return {
            "id": question.id,
            "state": question.state,
            "stage": question.stage,
            "unseen": ours and question.unseen,
            "told": question.told,
            "minutes": int((time.time() - question.made) / 60),
            "patient": about,
            "medicines": question.medicines,
            "found": found,
            "looking": question.id in finder.looking,
            "language": question.language,
            "said": question.said,
            "talked": question.talked,
            "recorded": question.recorded and (ours or question.state != "understood"),
            "back_recorded": question.back_recorded and (ours or question.state != "understood"),
            "urgent": question.urgent,
            "shown": question.shown.get(language, ""),
            "translating": question.id in unready,
            "said_differs": _lost(question.written or question.said, question.shown.get(language, ""), question.language, language),
            "said_unsure": language in question.unsure,
            "answer": question.answer.said if question.answer else "",
            "emergency": question.emergency,
            "heard": next((event.what for event in reversed(question.log) if event.what in ("answered", "heard")), "") == "heard",
            "back": question.back,
            "back_shown": question.back_shown.get(language, ""),
            "back_differs": _lost(question.back_written or question.back, question.back_shown.get(language, ""), question.language, language),
            "back_unsure": language in question.back_unsure,
            "back_lost": question.back_lost,
            "to_check": question.to_check.get(language, []) if question.state == "said_back" else [],
            "of": None if ours else owner.about(),  # whose patient this really is
            "by": question.helper.about() if ours and question.helper else None,  # who is answering instead
            "answered_by": answered.about() if answered and answered.room != who.room else None,
        }

    cards = [await card(owner, question) for (owner, _), question in zip(mine + others, texts, strict=True)]
    chosen, elsewhere = await relay.settings(request, who), await relay.elsewhere(request, who)
    # Before accepting, a doctor learns only that somebody needs help, in which language, and since when.
    offers = [
        {"id": q.id, "language": q.language, "specialty": q.specialty, "urgent": q.urgent, "minutes": int((time.time() - q.made) / 60)}
        for owner, q in await unfinished(request)
        if relay.offered(owner, q, who) and (chosen.colleagues if owner.group() == who.group() else elsewhere)
    ]
    answer = {**who.about(), "questions": cards, "offers": offers, "colleagues": chosen.colleagues, "elsewhere": elsewhere, "wait": chosen.wait}
    answer |= {"speaks": chosen.speaks, "voice": chosen.voice, "voice_words": VOICES[language].words.MY_VOICE}
    if mail.ready() and not who.practice:
        answer["email"] = (await listed_doctor(request, who)).email
    if who.name == passes.SECOND and who.practice:
        return {**answer, "assistant": "", "tries": [], "second_link": ""}
    # Only a practice doctor may open a patient's or a colleague's page, to see every side.
    people = sorted(own.values(), key=lambda patient: -patient.made) if who.practice else []
    tries = [{"name": p.name, "link": who.for_patient(p.id)} for p in people]
    second = passes.write(who.colleague()) if who.practice else ""
    return {**answer, "assistant": who.for_assistant(), "tries": tries, "second_link": second}


async def _open_to(request: Request, doctor: str, key: str) -> tuple[passes.Pass, passes.Pass, Question]:
    """May this doctor see what belongs to a question? Whoever helps may, until it is finished."""
    who = await allowed(request, doctor, "doctor")
    owner = await relay.owner_of(request, who, key)
    question = await find(request, owner, key)
    if owner.room != who.room and (question.state == "understood" or not question.helper or question.helper.room != who.room):
        raise HTTPException(403, TAKEN)
    return who, owner, question


@router.post("/api/doctor/sound")
async def hear_patient(request: Request, wanted: OneSound):
    """The patient's own voice, for a doctor who may answer them."""
    _, owner, question = await _open_to(request, wanted.doctor, wanted.question)
    whole = await request.app.state.store.load("sound", owner.room, f"{wanted.part}-{question.id}")
    if not whole:
        raise HTTPException(404, GONE)
    kind, _, sound = whole.partition(b"\n")
    return Response(sound, media_type=kind.decode(), headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"})


@router.post("/api/doctor/report")
async def give_report(request: Request, wanted: OneReport):
    """A report opens only through a question that this doctor may answer."""
    who, owner, question = await _open_to(request, wanted.doctor, wanted.question)
    patient = await find_patient(request, owner.room, question.patient)
    if not patient or wanted.report not in [report.id for report in patient.reports]:
        raise HTTPException(404, GONE)

    def noted(question: Question) -> bool:
        return any(event.what == "papers" and event.by and event.by.room == who.room for event in question.log)

    if not noted(question):
        async with changing(request, owner, question.id) as question:
            if not noted(question):
                question.note("papers", by=who)
    return await show_report(request, owner.room, wanted.report)


# ---------- The patient's record ----------


class OfPatient(BaseModel):
    doctor: Given
    patient: Key


class OneQuestion(BaseModel):
    doctor: Given
    question: Key


class Note(OneQuestion):
    language: FullLanguage
    text: Annotated[str, Field(min_length=1, max_length=MAX_TEXT)]


@router.post("/api/doctor/record")
async def record(request: Request, wanted: OfPatient):
    """Everything that happened, newest first. Only for the patient's own doctor."""
    who = await allowed(request, wanted.doctor, "doctor")
    if not (patient := await find_patient(request, who.room, wanted.patient)):
        raise HTTPException(404, NO_PATIENT)
    questions = await every(request, who, patient.id)
    events = sorted((event for question in questions for event in question.log), key=lambda event: event.at)[::-1]
    lines = [{**event.model_dump(exclude={"by"}), "by": event.by.about() if event.by else None} for event in events]
    return {"name": patient.name, "added": patient.made, "events": lines}


@router.post("/api/doctor/seen")
async def seen(request: Request, about: OneQuestion):
    """The patient's own doctor has read what another doctor did."""
    who = await allowed(request, about.doctor, "doctor")
    async with changing(request, who, about.question) as question:
        if question.unseen:
            question.unseen = False
            question.note("seen", by=who)
    return {}


@router.post("/api/doctor/note")
async def write_note(request: Request, given: Note):
    """A doctor adds a line in their own name, such as what the patient says they have taken."""
    who = await allowed(request, given.doctor, "doctor")
    owner = await relay.owner_of(request, who, given.question)
    if not (text := given.text.strip()):
        raise HTTPException(422, NOT_HEARD)
    async with changing(request, owner, given.question) as question:
        if owner.room != who.room:
            _answering(question, owner, who)
            question.unseen = True
        if len(question.log) >= MOST_EVENTS:
            raise HTTPException(429, FULL)
        question.note("note", by=who, text=text, language=given.language)
    return {}


def _answering(question: Question, owner: passes.Pass, who: passes.Pass) -> None:
    """Only one doctor answers: the one who accepted, or else the patient's own. And only until it is finished."""
    if (question.helper or owner).room != who.room:
        raise HTTPException(409, TAKEN)
    if question.state == "understood":
        raise HTTPException(409, DONE)


def _lost(said: str, shown: str, speaks: Language, reads: Language) -> bool:
    """The same check for what a patient said, so that the doctor does not trust a translation that lost something."""
    return bool(said and shown) and differs(said, shown, speaks, reads)


async def _meaning(request: Request, said: str, answer: str) -> str:
    """Did the translation lose a "not", or turn "stop" into "go on"? Plain code cannot see that, so Prism is asked."""
    try:
        sure = await request.app.state.sarvam.same_meaning(said, answer)
    except SarvamError:
        return "unchecked"  # the doctor can still answer, but is told
    return "same" if sure >= SAME_MEANING else "changed"


async def _changed_on_the_way_back(request: Request, said: str, back: str) -> bool:
    """Only one of the two translations may be wrong, but the doctor must look at both anyway."""
    try:
        return await request.app.state.sarvam.same_meaning(said, back) < SAME_BACK
    except SarvamError:
        return False  # the first check has its own say


class Checked(NamedTuple):
    answer: str
    back: str
    second: bool  # another model translated it back
    meaning: str
    changed: bool  # a number, a time, or "before" or "after"


async def _checked(request: Request, said: str, answer: str, language: Language, theirs: Language, again: bool = False) -> Checked:
    """One translation of an answer, with everything that the app can find out about it."""
    sarvam = request.app.state.sarvam
    answer = spelled_right(said, language, answer, theirs)
    # Whoever translates it back never sees what the doctor said, only what the patient would hear.
    if again:
        going_back = sarvam.pass_on(answer, theirs, language)
    else:
        going_back = sarvam.pass_back(answer, theirs, language)
    back, meaning = await asyncio.gather(going_back, _meaning(request, said, answer))
    back, second = (back, True) if again else back
    # "Unless" that became "until" looks right to Prism in Kannada, but not in the language of the doctor.
    # Prism also lets a lost "no" pass, and a lost reason.
    if await _changed_on_the_way_back(request, said, back) or lost_yes_or_no(said, answer, language, theirs) or lost_reason(said, answer, language, theirs):
        meaning = "changed"
    # Either translation can slip. If only the one back did, the doctor must still look twice.
    return Checked(answer, back, second, meaning, differs(said, answer, language, theirs) or differs(said, back))


async def _better(request: Request, first: Checked, said: str, language: Language, theirs: Language) -> Checked:
    """If a translation looks wrong, let the second model try. It is only taken if fewer things look wrong with it."""
    if first.meaning != "changed" and not first.changed:
        return first
    try:
        other = await request.app.state.sarvam.pass_on_again(said, language, theirs)
        other = await _checked(request, said, other, language, theirs, again=True)
    except SarvamError:
        return first  # the doctor is warned about it, as before
    # A changed meaning weighs more than a number, which plain code often only fails to recognise.
    return min(first, other, key=lambda one: (one.meaning != "same", one.changed))


@router.post("/api/doctor/draft")
async def draft(
    request: Request,
    doctor: Annotated[str, Form(max_length=2_000)],
    question: Annotated[str, Form(max_length=60)],
    language: Annotated[FullLanguage, Form()],
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    """Translate the doctor's answer, and back again, so the doctor can check it before sending."""
    who = await allowed(request, doctor, "doctor")
    owner = await relay.owner_of(request, who, question)
    asked = await find(request, owner, question)
    _answering(asked, owner, who)
    names = await medicines_of(request, owner.room, asked.patient, [m.name for m in asked.medicines]) if audio else []
    said, fixes = await dictated(request, language, text, audio, seconds, names)
    said = said[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    sarvam = request.app.state.sarvam
    typed, said = said, await sarvam.in_script(said, language)
    plain = written_out(said)
    answer = await sarvam.pass_on(plain, language, asked.language, typed if typed != said else "")
    first, go_now = await asyncio.gather(_checked(request, plain, answer, language, asked.language), _go_now(request, plain))
    answer, back, second, meaning, changed = await _better(request, first, plain, language, asked.language)
    key = secrets.token_urlsafe(9)
    async with changing(request, owner, question) as asked:
        _answering(asked, owner, who)
        asked.since = time.time()  # nobody else is asked while this doctor is writing
        asked.drafts = {key: Answer(said=plain, language=language, answer=answer, go_now=go_now)}  # only the newest can be sent
    return {"draft": key, "said": said, "answer": answer, "back": back, "differs": changed, "meaning": meaning, "second": second, "fixes": fixes}


@router.post("/api/doctor/send")
async def send(request: Request, chosen: Chosen):
    """Only a draft the doctor has seen can be sent."""
    who = await allowed(request, chosen.doctor, "doctor")
    owner = await relay.owner_of(request, who, chosen.question)
    async with changing(request, owner, chosen.question) as asked:
        _answering(asked, owner, who)
        if chosen.draft not in asked.drafts:
            raise HTTPException(409, GONE)
        asked.answer = asked.drafts.pop(chosen.draft).model_copy(update={"by": asked.helper})
        asked.state, asked.back, asked.back_written, asked.back_shown, asked.back_unsure = "answered", "", "", {}, []
        asked.to_check = {}
        # Somebody with chest pain has to go, and not to repeat what the doctor said.
        asked.emergency = asked.urgent or asked.answer.go_now
        # Nobody has to call any more.
        asked.stage, asked.since, asked.told, asked.called, asked.urgent = "own", time.time(), [], False, False
        asked.note("answered", by=who, text=asked.answer.answer, language=asked.language, shown={asked.answer.language: asked.answer.said})
        asked.unseen = asked.unseen or bool(asked.helper)
    # Only now is the answer saved, so only now can the alert open it.
    await alert(request, replace(owner, kind="person", patient=asked.patient), "ALERT_ANSWER", asked.id)
    if asked.helper:
        await alert(request, owner, "ALERT_HELPED", asked.id)
    return {"state": asked.state}


@router.post("/api/doctor/agree")
async def agree(request: Request, chosen: Chosen):
    """The doctor says that the patient understood."""
    who = await allowed(request, chosen.doctor, "doctor")
    owner = await relay.owner_of(request, who, chosen.question)
    async with changing(request, owner, chosen.question) as asked:
        _answering(asked, owner, who)
        if asked.state != "said_back":
            raise HTTPException(409, GONE)
        asked.state = "understood"
        asked.note("agreed", by=who)
    return {"state": asked.state}


# ---------- The patient's page ----------


class To(BaseModel):
    to: Given


class Mine(To):
    question: Key
    voice: Literal["", "woman", "man"] = ""  # what this patient likes to hear. Otherwise as the doctor chose.
    warning: bool = False  # only what the page says about an emergency


async def _asking(request: Request, to: str) -> tuple[passes.Pass, Patient]:
    who = await allowed(request, to, "person")
    if not (patient := await find_patient(request, who.room, who.patient)):
        raise HTTPException(403, BAD_PASS)  # the clinic removed them, or their time is over
    return who, patient


async def _written(request: Request, said: str, speaks: Language) -> str:
    """Their words in their own script, if they typed them in English letters. Both kinds are kept."""
    written = await request.app.state.sarvam.in_script(said, speaks)
    return written if written != said else ""


def _seen(question: Question, who: passes.Pass) -> dict:
    """A question as the patient sees it."""
    own = "here" if relay.here(replace(who, kind="doctor")) else "alerted" if question.alerted else "away"
    reach = "taken" if question.helper else {"own": own, "nobody": "nobody"}.get(question.stage, "looking")
    by = question.answer.by if question.answer else question.helper
    return {**question.model_dump(include={"id", "state", "language", "said", "answer", "back", "back_lost", "urgent", "emergency", "told"}), "reach": reach, "by": by.about() if by else None}


@router.post("/api/ask/doctor")
async def which_doctor(request: Request, to: To):
    """Who this link is for, and what they asked before. Never their note or reports."""
    who, patient = await _asking(request, to.to)
    mine = [_seen(q, who) for q in await every(request, who, patient.id)]
    phone = (await relay.settings(request, who)).phone
    return {**who.about(), "patient": patient.name, "language": patient.language, "phone": phone, "helper": helper.offered(who), "questions": mine}


@router.post("/api/ask")
async def ask(
    request: Request,
    to: Annotated[str, Form(max_length=2_000)],
    language: Annotated[Language, Form()],
    medicines: Annotated[str, Form(max_length=20_000)] = "[]",
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
    talked: Annotated[bool, Form()] = False,
    urgent: Annotated[bool, Form()] = False,  # the voice helper has noticed it already
):
    who, patient = await _asking(request, to)
    try:
        taking = MEDICINES.validate_json(medicines)
    except ValidationError:
        raise HTTPException(422, BAD_DETAILS) from None
    before = await every(request, who, patient.id)
    if len(before) >= MOST_QUESTIONS or sum(q.state == "waiting" for q in before) >= MOST_WAITING:
        raise HTTPException(429, FULL)
    await still_answers(request, who)
    said = (await words_from(request, language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    ends = patient.made + keep_for(who)
    written = await _written(request, said, language)
    urgent = urgent or await _urgent(request, written or said)
    who, patient = await _asking(request, to)  # hearing them took a while, and the clinic may have changed something
    question = Question(
        patient=patient.id, medicines=taking, language=language, said=said, written=written,
        shared=patient.share, specialty=who.specialty, ends=ends, talked=talked, urgent=urgent,
    )  # fmt: skip
    question.note("asked", text=said, language=language)
    if urgent:
        question.note("urgent")
    question.recorded = await keep_sound(request, who, question, "asked", *await recorded(audio))
    await save(request, who, question)
    finder.begin(request, who, question)
    doctor = replace(who, kind="doctor", patient="")
    alerted = await alert(request, doctor, "ALERT_URGENT" if urgent else "ALERT_QUESTION", question.id)
    if alerted or relay.here(doctor):
        async with changing(request, who, question.id) as question:
            question.reached, question.alerted = True, alerted
            if alerted:
                question.note("alerted")
    return _seen(question, who)


@router.post("/api/ask/hear")
async def hear(request: Request, mine: Mine):
    """Read the doctor's answer aloud, always saying who it is from. Or say that nobody is free yet.

    The app listens to the answer first. If its own voice got a number wrong, the patient does not hear it.
    If the doctor chose that, the answer comes in their own voice, and the patient is told that a computer speaks.
    """
    who = await allowed(request, mine.to, "person")
    question = await find(request, who, mine.question)
    doctor = (question.answer and question.answer.by) or replace(who, kind="doctor", patient="")
    speaks, sarvam = voice_for(question.language, mine.voice or (await relay.settings(request, doctor)).speaks), request.app.state.sarvam
    words, name = speaks.words, doctor.spoken_name
    if mine.warning:  # somebody who cannot read must hear this
        return say(request, question.language, {}, words.URGENT, clips=sarvam.speak(speaks, words.URGENT))
    if not question.answer and question.stage == "nobody":
        told = words.nobody(question.told)
        return say(request, question.language, {}, told, clips=sarvam.speak(speaks, told))
    if not question.answer:
        raise HTTPException(404, GONE)
    answer = question.answer.answer
    # A patient who chose a voice for themself gets that one, and not a copy of the doctor's.
    sample = None if mine.voice else await voice.sample_of(request, doctor)
    texts = [words.doctor_says(name), answer] + ([words.SAY_BACK] if question.state == "answered" and not question.emergency else [])

    async def noted(what: str) -> None:
        """Once for each answer. The record must never stop the voice."""
        with suppress(HTTPException):
            async with changing(request, who, question.id) as now:
                if now.answer and now.answer.answer == answer:
                    latest = next((event.what for event in reversed(now.log) if event.what in ("answered", "heard", "garbled")), "")
                    if latest != what:
                        now.note(what)

    async def in_own_voice() -> list[str]:
        """The answer in the doctor's own voice, after a sentence that says so. If that fails, in the usual one."""
        if sample:
            with suppress(SarvamError):
                told, own = await asyncio.gather(sarvam.speak_checked(speaks, words.OWN_VOICE), sarvam.speak_like(speaks, answer, sample))
                return told + own
        return await sarvam.speak_checked(speaks, answer)

    async def clips():
        # Both start now, so that the patient hears who is speaking while the answer is still being checked.
        checked = asyncio.create_task(in_own_voice())
        try:
            async for clip in sarvam.speak(speaks, texts[0], printed=[name] if name else None):
                yield clip
            try:
                for clip in await checked:
                    yield clip
            except SarvamError as error:
                if error.code == "garbled":  # somebody who cannot read must hear this too
                    await noted("garbled")
                    async for clip in sarvam.speak(speaks, words.NOT_SAID_WELL):
                        yield clip
                raise
            await noted("heard")
        finally:
            checked.cancel()
        async for clip in sarvam.speak(speaks, *texts[2:]):
            yield after_a_pause(clip)  # a longer silence, because now the patient is asked something

    return say(request, question.language, {}, *texts, clips=clips())


async def _urgent(request: Request, said: str) -> bool:
    """Does it sound like an emergency? It can miss one, so every page has the button for 112 as well."""
    try:
        return await request.app.state.sarvam.urgent(said) >= URGENT
    except SarvamError:
        return False


async def _go_now(request: Request, said: str) -> bool:
    """Does the doctor send them to a hospital now? It is asked for every answer, because the check of the question can miss an emergency."""
    try:
        return await request.app.state.sarvam.go_now(said) >= GO_NOW
    except SarvamError:
        return False


async def _not_understood(request: Request, said: str) -> bool:
    """Did they only say "I did not understand"? Then the doctor is asked to explain again, and to nothing else."""
    try:
        return await request.app.state.sarvam.not_understood(said) > NOT_UNDERSTOOD
    except SarvamError:
        return False  # the doctor reads the words anyway


def _may_say_back(question: Question) -> bool:
    return question.state in ("answered", "said_back")


@router.post("/api/ask/back")
async def say_back(
    request: Request,
    to: Annotated[str, Form(max_length=2_000)],
    question: Annotated[str, Form(max_length=60)],
    seconds: Annotated[float, Form(ge=0, le=60)] = 10,
    text: Annotated[str, Form(max_length=MAX_TEXT)] = "",
    audio: Annotated[UploadFile | None, File()] = None,
):
    """What the patient understood. The doctor judges it, not the app."""
    who = await allowed(request, to, "person")
    asked = await find(request, who, question)
    if not asked.answer or not _may_say_back(asked):
        raise HTTPException(409, GONE)
    said = (await words_from(request, asked.language, text, audio, seconds))[:MAX_TEXT]
    if not said:
        raise HTTPException(422, NOT_HEARD)
    written = await _written(request, said, asked.language)
    kept = await keep_sound(request, who, asked, "back", *await recorded(audio))
    lost, urgent = await asyncio.gather(_not_understood(request, written or said), _urgent(request, written or said))
    async with changing(request, who, question) as asked:
        if not _may_say_back(asked):
            raise HTTPException(409, GONE)
        if len(asked.log) >= MOST_EVENTS:
            raise HTTPException(429, FULL)
        first = asked.state == "answered"
        asked.note("said_back", text=said, language=asked.language)
        asked.back, asked.back_written, asked.back_shown, asked.back_unsure, asked.state = said, written, {}, [], "said_back"
        asked.back_lost, asked.back_recorded, asked.to_check = lost, kept, {}
        worse, asked.urgent = urgent and not asked.urgent, urgent
        if worse:
            asked.note("urgent")
        if first:
            asked.since = time.time()
    if not first and not worse:
        return _seen(asked, who)  # the doctor was alerted already, and sees the newest words
    await alert(request, asked.helper or replace(who, kind="doctor", patient=""), "ALERT_URGENT" if urgent else "ALERT_BACK", question)
    return _seen(asked, who)
