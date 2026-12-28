"""Settings, read from .env. Secrets never leave this file except as request headers."""

import os
import secrets
import sys
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", encoding="utf-8-sig")

# On Windows, a log file or an editor may not know "₹". A line in the log must never stop a question.
for _stream in (sys.stdout, sys.stderr):
    if hasattr(_stream, "reconfigure"):
        _stream.reconfigure(errors="replace")

API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
TTS_MODEL = os.getenv("TTS_MODEL", "").strip() or "bulbul:v4-flash"
TTS_SPEAKER = os.getenv("TTS_SPEAKER", "").strip() or "kavitha_te_narration"  # soft and calm, and clear in every language
STT_MODEL = "saaras:v4"
CHAT_MODEL = "sarvam-105b"
DECIDE_MODEL = "sarvam-prism"
CHECK_MODEL = "gemma4"  # from Token Factory: another model family, so it does not repeat the first one's mistakes

# Seals every link, encrypts what is kept and signs alerts. Without it, all of them stop working at each restart.
DOCTOR_SECRET_IS_SET = bool(os.getenv("DOCTOR_SECRET", "").strip())
DOCTOR_SECRET = os.getenv("DOCTOR_SECRET", "").strip() or secrets.token_hex(32)
SITE_URL = os.getenv("SITE_URL", "").strip() or "https://samjhe.onrender.com"

# Where patients and reports are kept. Without it they stay in memory, and a restart clears them.
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()

# Emails to doctors, sent through Brevo. Without both, no emails are sent and the site does not offer them.
MAIL_KEY = os.getenv("BREVO_API_KEY", "").strip()
MAIL_FROM = os.getenv("MAIL_FROM", "").strip()

# The voice helper that asks what a doctor needs to know: "organisation/workspace/agent", from Sarvam Voice Agents.
# Voice Agents has a key of its own. Without both, the page does not offer the helper. prompts/helper.md holds its instructions.
_agent = tuple(part.strip() for part in os.getenv("VOICE_AGENT", "").split("/"))
VOICE_AGENT = _agent if len(_agent) == 3 and all(_agent) else ()
VOICE_AGENT_KEY = os.getenv("VOICE_AGENT_KEY", "").strip()

# The agent that looks through a demo patient's papers. It needs no key of its own. "off" leaves it out.
PAPER_AGENT = os.getenv("PAPER_AGENT", "").strip().lower() != "off"

# Limits for a site that anyone can open, in rupees. 0 means no limit.
DAILY_LIMIT = float(os.getenv("DAILY_LIMIT_RUPEES", "").strip() or 0)
VISITOR_LIMIT = float(os.getenv("VISITOR_LIMIT_RUPEES", "").strip() or 0)  # for one hour
VISITOR_HEADER = os.getenv("VISITOR_HEADER", "").strip()

# Saves replies on disk to save credits. For made-up test data only.
CACHE_TEST_DATA = os.getenv("CACHE_TEST_DATA", "0").strip() == "1"
CACHE_DIR = ROOT / ".cache"
