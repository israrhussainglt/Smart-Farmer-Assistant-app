"""Voice features: speech-to-text (Groq Whisper) and text-to-speech (gTTS)."""
import io
import logging
import re
from typing import Optional

import groq
from gtts import gTTS

from backend.config import get_config

logger = logging.getLogger(__name__)

ALLOWED_AUDIO_EXTENSIONS = {"wav", "mp3", "m4a", "ogg", "oga", "opus", "webm", "flac", "mp4", "mpeg", "mpga"}
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # ~10 minutes of compressed speech; farmers' questions are short
MAX_SPEAK_CHARS = 3000

# Markdown symbols read aloud sound bad ("star star"), so strip them before speaking
_MARKDOWN = re.compile(r"[*_#`>|]+")


def transcribe_audio(client: groq.Groq, audio: bytes, filename: str, language: Optional[str] = None) -> str:
    """Turn a voice recording into text. `language` ('ur' / 'en') makes Whisper more accurate."""
    config = get_config()
    kwargs = {"language": language} if language else {}
    result = client.audio.transcriptions.create(
        model=config.get("stt_model", "whisper-large-v3"),
        file=(filename, audio),
        temperature=0.0,
        **kwargs,
    )
    return (result.text or "").strip()


def clean_for_speech(text: str) -> str:
    text = _MARKDOWN.sub(" ", text)
    text = re.sub(r"[ \t]+", " ", text)
    return text.strip()


def synthesize_speech(text: str, language: str = "ur") -> bytes:
    """Turn text into MP3 bytes (needs internet)."""
    tts = gTTS(text=clean_for_speech(text), lang=language)
    buffer = io.BytesIO()
    tts.write_to_fp(buffer)
    return buffer.getvalue()
