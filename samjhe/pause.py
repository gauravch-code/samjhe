"""A short silence between two pieces of speech.

Sarvam's clips begin and end almost at once, so "take it after food" ran straight into "now tell me in your own words".
The silence is put in front of the clip itself. Then every page has it, and iPhones, which stop a page
that waits too long between two sounds, need nothing special.
"""

import base64
import binascii

from . import config

RATES = {0b00: 22050, 0b01: 24000}
SILENCE = {rate: (config.ROOT / "samjhe" / "sounds" / f"pause-{rate}.mp3").read_bytes() for rate in RATES.values()}


def _rate(sound: bytes) -> int | None:
    """How the sound was made, from its first frame. Two kinds cannot stand in one file."""
    if len(sound) < 4 or sound[0] != 0xFF or sound[1] & 0xFE != 0xF2 or sound[3] >> 6 != 0b11:  # MPEG 2, layer 3, one channel
        return None
    return RATES.get(sound[2] >> 2 & 0b11)


def after_a_pause(clip: str, times: int = 1) -> str:
    """The same clip, with silence before it. A sound of another kind stays as it is."""
    try:
        sound = base64.b64decode(clip, validate=True)
    except binascii.Error:
        return clip
    if sound[:3] == b"ID3" and len(sound) > 10:
        size = sound[6] << 21 | sound[7] << 14 | sound[8] << 7 | sound[9]
        sound = sound[10 + size :]
    rate = _rate(sound)
    return base64.b64encode(SILENCE[rate] * times + sound).decode() if rate else clip


def full_stop(text: str, code: str) -> str:
    """A sentence without an end sounds as if more is coming."""
    text = text.rstrip()
    if not text or text[-1] in ".!?।॥…:":
        return text
    return text.rstrip(",;") + ("।" if code in ("hi-IN", "bn-IN", "pa-IN", "od-IN") else ".")
