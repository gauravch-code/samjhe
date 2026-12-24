import json

import httpx
import pytest
from fastapi.testclient import TestClient

from samjhe import config, listening, main, speech_en, speech_hi, speech_ta, speech_te
from samjhe.models import Part
from samjhe.sarvam import Sarvam, split_speech
from tests.test_check import SAID, heard, medicine
from tests.test_prescription import PAGE_TEXT, found

FACTS = medicine().model_dump_json()


@pytest.fixture
def server(monkeypatch):
    """The real app and client, with Sarvam's side of the network faked."""
    monkeypatch.setattr(config, "API_KEY", "test-key")
    monkeypatch.setattr(config, "CACHE_TEST_DATA", False)

    class Fake:
        heard, transcript, status, calls, names = heard(), SAID, {}, [], {}

        def reply(self, request):
            path = request.url.path
            self.calls.append((path, request.content))
            if path in self.status:
                return httpx.Response(self.status[path], json={"error": "SECRET BODY"})
            if path == "/transliterate":
                asked = json.loads(request.content)
                word = self.names.get(asked["input"], asked["input"])
                return httpx.Response(200, json={"transliterated_text": word})
            if path == "/text-to-speech":
                return httpx.Response(200, json={"audios": ["UklGRg=="]})
            if path == "/speech-to-text":
                return httpx.Response(200, json={"transcript": self.transcript})
            if path.endswith("/parse"):
                return httpx.Response(201, json={"job_id": "j1", "status": "pending"})
            if path.endswith("/status"):
                return httpx.Response(200, json={"status": self.job})
            if path.endswith("/results"):
                pages = [{"blocks": [{"text": PAGE_TEXT, "reading_order": 1}]}]
                return httpx.Response(200, json={"documents": [{"pages": pages}]})
            if b"copy medicines" in request.content:
                message = {"content": json.dumps({"medicines": [found()]})}
                return httpx.Response(200, json={"choices": [{"message": message}]})
            message = {"content": self.heard.model_dump_json()}
            return httpx.Response(200, json={"choices": [{"message": message}], "usage": {}})

    fake = Fake()
    fake.status, fake.calls, fake.job = {}, [], "completed"
    with TestClient(main.app) as client:
        transport = httpx.MockTransport(fake.reply)
        main.app.state.sarvam = Sarvam(
            httpx.AsyncClient(transport=transport, base_url="https://sarvam.test")
        )
        fake.client = client
        yield fake


def merge(response):
    """Join the streamed lines into one answer."""
    first, *rest = [json.loads(line) for line in response.text.splitlines()]
    first["audio"] = [line["clip"] for line in rest if "clip" in line]
    return first | next((line for line in rest if "voice_error" in line), {})


def answer(server, **changes):
    return server.client.post("/api/check", data={"medicine": FACTS, "text": SAID, **changes})


def test_right_answer_finishes(server):
    assert merge(answer(server))["next"] == "done"


def test_wrong_answer_is_explained_then_goes_to_helper(server):
    server.heard = heard(days=dict(value=7))
    first = merge(answer(server))
    assert first["next"] == "retry" and "पाँच दिन तक" in first["text"]
    assert "पाँच" not in first["ask"]  # shown while answering, so it must not give the answer
    assert merge(answer(server, attempt=2))["next"] == "helper"


def test_question_goes_to_a_person_even_if_all_correct(server):
    server.heard = server.heard.model_copy(update={"needs_help": True})
    body = merge(answer(server))
    assert body["next"] == "helper" and body["text"] == speech_hi.ASK_A_PERSON


def test_model_is_never_shown_the_right_answer(server):
    secret = medicine(name="Zzyx", days=93).model_dump_json()
    answer(server, medicine=secret)
    sent = next(body for path, body in server.calls if "chat" in path)
    user = json.loads(json.loads(sent)["messages"][1]["content"])
    assert set(user) == {"asked_about", "patient_said"}
    assert b"Zzyx" not in sent and b"93" not in sent


def test_silence_does_not_use_a_try(server):
    server.transcript = ""
    files = {"audio": ("a.webm", b"x", "audio/webm;codecs=opus")}
    body = merge(server.client.post("/api/check", data={"medicine": FACTS}, files=files))
    assert body["next"] == "again"
    assert not any("chat" in path for path, _ in server.calls)


def test_no_credits_is_friendly_and_leaks_nothing(server, capsys):
    server.status = {"/v2/chat/completions": 402}
    response = answer(server)
    assert response.status_code == 502 and "credits" in response.json()["error"]
    printed = capsys.readouterr().out
    assert SAID not in printed and "SECRET BODY" not in response.text + printed


def test_answer_is_sent_before_the_voice(server):
    lines = server.client.post("/api/explain", json=json.loads(FACTS)).text.splitlines()
    assert "facts" in json.loads(lines[0]) and all("clip" in json.loads(line) for line in lines[1:])
    assert len(lines) == 3


def test_text_still_works_when_voice_fails(server):
    server.status = {"/text-to-speech": 422}
    body = merge(server.client.post("/api/explain", json=json.loads(FACTS)))
    assert body["audio"] == [] and "एक गोली" in body["text"]


def test_english_patient_gets_english_words_and_voice(server):
    server.heard = heard(days=dict(value=7))
    url = "/api/explain?language=en"
    body = merge(server.client.post(url, json=json.loads(FACTS)))
    assert "Take one tablet each time." in body["text"] and body["facts"][1]["value"] == "at night"
    files = {"audio": ("a.webm", b"x", "audio/webm")}
    url = "/api/check?language=en"
    body = merge(server.client.post(url, data={"medicine": FACTS}, files=files))
    assert "I heard: seven days." in body["text"] and "five" not in body["ask"]
    spoken = [json.loads(sent) for path, sent in server.calls if path == "/text-to-speech"]
    assert {sent["language_code"] for sent in spoken} == {"en-IN"}
    assert any(b"en-IN" in sent for path, sent in server.calls if path == "/speech-to-text")


def test_unknown_language_is_refused(server):
    assert server.client.post("/api/explain?language=xx", json=json.loads(FACTS)).status_code == 422


@pytest.mark.parametrize("words", [speech_hi, speech_en, speech_te, speech_ta])
def test_every_medicine_can_be_said_without_gaps(words):
    for amount in (0.5, 1, 1.5, 2, 2.5, 7.5, 15):
        for unit in ("tablet", "capsule", "ml", "drop"):
            text = words.explain(medicine(amount=amount, unit=unit, days=1, times=["morning", "night"]))
            assert "None" not in text and "  " not in text and " ," not in text
    assert "half a tablet" in speech_en.explain(medicine(amount=0.5))
    assert "for one day." in speech_en.explain(medicine(days=1))


def test_errors_carry_a_code_the_page_can_translate(server):
    server.status = {"/v2/chat/completions": 402}
    assert answer(server).json()["code"] == "credits"


def test_bad_input_is_not_repeated_back(server):
    response = server.client.post("/api/explain", json={"name": "PRIVATE"})
    assert response.status_code == 422 and "PRIVATE" not in response.text


def test_long_speech_is_split_without_losing_words():
    text = speech_hi.explain(medicine()) + " " + speech_hi.ask(list(Part))
    pieces = split_speech(text * 4, 200)
    assert all(len(piece) <= 200 for piece in pieces)
    assert "".join(pieces).replace(" ", "") == (text * 4).replace(" ", "")


def test_photo_becomes_drafts_without_passing_on_the_file_name(server):
    files = {"photo": ("ramesh-kumar.png", b"x", "image/png")}
    body = server.client.post("/api/read", files=files).json()
    assert body["drafts"][0]["times"] == ["morning", "night"]
    assert not any(b"ramesh" in sent for _, sent in server.calls)


def test_unreadable_photo_and_wrong_file_type_are_friendly(server):
    server.job = "failed"
    files = {"photo": ("a.png", b"x", "image/png")}
    assert "bright light" in server.client.post("/api/read", files=files).json()["error"]
    files = {"photo": ("a.txt", b"x", "text/plain")}
    assert server.client.post("/api/read", files=files).status_code == 415


def test_take_home_note_is_one_mp3_message(server):
    body = {"medicines": [json.loads(FACTS)], "in_person": ["Test B"]}
    reply = merge(server.client.post("/api/note?language=te", json=body))
    assert reply["audio"] and "Test A" in reply["text"] and "Test B" in reply["text"]
    sent = [json.loads(content) for path, content in server.calls if path == "/text-to-speech"]
    assert {(item["output_audio_codec"], item["language_code"]) for item in sent} == {("mp3", "te-IN")}


def test_empty_note_is_refused(server):
    assert server.client.post("/api/note", json={"medicines": []}).status_code == 422
    assert not server.calls


@pytest.mark.parametrize("words", [speech_hi, speech_en, speech_te, speech_ta])
def test_listening_page_has_every_sentence_once(words):
    lines = listening.spoken(words)
    assert len(lines) == len(set(lines)) == len(listening.spoken(speech_en))
    assert not any("None" in line for line in lines)


@pytest.mark.parametrize("back, said", [("Metformin", "మెట్ఫార్మిన్"), ("Metaformal", "Metformin")])
def test_name_is_rewritten_for_the_voice_only_if_it_comes_back_the_same(server, back, said):
    server.names = {"Metformin": "మెట్ఫార్మిన్", "మెట్ఫార్మిన్": back}
    facts = json.loads(FACTS) | {"name": "Metformin 500 mg"}
    body = merge(server.client.post("/api/explain?language=te", json=facts))
    assert "Metformin 500 mg" in body["text"]  # the screen always shows what is printed
    sent = " ".join(json.loads(content)["text"] for path, content in server.calls if path == "/text-to-speech")
    assert f"{said} 500 మిల్లీగ్రాములు" in sent


def test_voice_still_speaks_if_names_cannot_be_rewritten(server):
    server.status = {"/transliterate": 500}
    assert merge(server.client.post("/api/explain?language=te", json=json.loads(FACTS)))["audio"]


def test_screen_can_be_written_in_another_language_than_the_voice(server):
    body = merge(server.client.post("/api/explain?language=te&reading=en", json=json.loads(FACTS)))
    assert "Take one tablet each time." in body["text"] and body["facts"][1]["value"] == "at night"
    assert body["ask"].startswith("I want to check")
    server.heard = heard(days=dict(status="said", value=7, quote="पाँच दिन"))
    url = "/api/check?language=te&reading=en"
    body = merge(server.client.post(url, data={"medicine": FACTS, "text": SAID}))
    assert body["next"] == "retry" and "I heard: seven days." in body["text"]
    assert body["text"].endswith(body["ask"])
    sent = [json.loads(content)["text"] for path, content in server.calls if path == "/text-to-speech"]
    assert sent and not any("Take" in text or "I heard" in text for text in sent)


def test_an_empty_form_for_a_full_answer_is_asked_once_more(server):
    nothing = {"status": "not_said", "quote": ""}
    blank = {part: {**getattr(server.heard, part).model_dump(), **nothing} for part in ("amount", "times", "food", "days")}
    full, server.heard = server.heard, type(server.heard)(**blank, needs_help=False)
    before = len(server.calls)
    assert merge(answer(server))["next"] != "done"
    chats = [call for call in server.calls[before:] if "chat" in str(call)]
    assert len(chats) == 2
    server.heard = full
