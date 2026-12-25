"""Settings, read from .env. Secrets never leave this file except as request headers."""

import os
import secrets
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parent.parent
load_dotenv(ROOT / ".env", encoding="utf-8-sig")

API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
TTS_MODEL = os.getenv("TTS_MODEL", "").strip() or "bulbul:v4-flash"
TTS_SPEAKER = os.getenv("TTS_SPEAKER", "").strip() or "ritu_hi_medical"
STT_MODEL = "saaras:v4"
CHAT_MODEL = "sarvam-105b"

# Seals doctors' invitations. Without it, invitations stop working whenever the server restarts.
DOCTOR_SECRET_IS_SET = bool(os.getenv("DOCTOR_SECRET", "").strip())
DOCTOR_SECRET = os.getenv("DOCTOR_SECRET", "").strip() or secrets.token_hex(32)
SITE_URL = os.getenv("SITE_URL", "").strip() or "https://samjhe.onrender.com"

# Limits for a site that anyone can open, in rupees. 0 means no limit.
DAILY_LIMIT = float(os.getenv("DAILY_LIMIT_RUPEES", "").strip() or 0)
VISITOR_LIMIT = float(os.getenv("VISITOR_LIMIT_RUPEES", "").strip() or 0)  # for one hour
VISITOR_HEADER = os.getenv("VISITOR_HEADER", "").strip()

# Saves replies on disk to save credits. For made-up test data only.
CACHE_TEST_DATA = os.getenv("CACHE_TEST_DATA", "0").strip() == "1"
CACHE_DIR = ROOT / ".cache"
