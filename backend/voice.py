"""Voice features: speech-to-text (Groq Whisper) and text-to-speech (gTTS)."""
import hashlib
import io
import logging
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import List, Optional

import groq
from gtts import gTTS

from backend.config import CACHE_FILE, get_config

logger = logging.getLogger(__name__)

ALLOWED_AUDIO_EXTENSIONS = {"wav", "mp3", "m4a", "ogg", "oga", "opus", "webm", "flac", "mp4", "mpeg", "mpga"}
MAX_AUDIO_BYTES = 10 * 1024 * 1024  # ~10 minutes of compressed speech; farmers' questions are short
MAX_SPEAK_CHARS = 3000

# Markdown symbols read aloud sound bad ("star star"), so strip them before speaking
_MARKDOWN = re.compile(r"[*_#`>|]+")

# Google TTS accepts at most 100 characters per request. gTTS on its own also splits at every comma,
# which turned one Urdu answer into 54 slow requests made one after another (~146 s).
# We make fewer, fuller pieces and request them all at the same time.
TTS_MAX_CHARS = 100
TTS_PARALLEL_REQUESTS = 16
TTS_CACHE_DIR = CACHE_FILE.parent / "tts"
# One lock per text, so "Listen" waits for audio already being prepared instead of making it twice
_inflight_locks: dict = {}
_inflight_guard = threading.Lock()
_SENTENCE_END = re.compile(r"(?<=[۔.!?؟\n])\s+")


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


def split_for_speech(text: str, max_chars: int = TTS_MAX_CHARS) -> List[str]:
    """Split text into pieces of at most `max_chars`, preferring sentence ends, then spaces."""
    pieces: List[str] = []
    for sentence in _SENTENCE_END.split(text):
        sentence = sentence.strip()
        if not sentence:
            continue
        current = ""
        for word in sentence.split():
            while len(word) > max_chars:  # a single very long "word": hard cut
                if current:
                    pieces.append(current)
                    current = ""
                pieces.append(word[:max_chars])
                word = word[max_chars:]
            candidate = f"{current} {word}" if current else word
            if len(candidate) <= max_chars:
                current = candidate
            else:
                pieces.append(current)
                current = word
        if current:
            pieces.append(current)
    # Merge short neighbours (e.g. short sentences) to keep the number of requests low
    merged: List[str] = []
    for piece in pieces:
        if merged and len(merged[-1]) + 1 + len(piece) <= max_chars:
            merged[-1] = f"{merged[-1]} {piece}"
        else:
            merged.append(piece)
    return merged


def _speak_piece(piece: str, language: str) -> bytes:
    for attempt in range(2):  # one retry for flaky connections
        try:
            buffer = io.BytesIO()
            gTTS(text=piece, lang=language).write_to_fp(buffer)
            return buffer.getvalue()
        except Exception:
            if attempt == 1:
                raise
    return b""


def synthesize_speech(text: str, language: str = "ur") -> bytes:
    """Turn text into MP3 bytes (needs internet). Pieces are fetched in parallel and cached on disk."""
    text = clean_for_speech(text)
    key = hashlib.sha256(f"{language}::{text}".encode("utf-8")).hexdigest()
    cache_path = TTS_CACHE_DIR / f"{key}.mp3"
    with _inflight_guard:
        lock = _inflight_locks.setdefault(key, threading.Lock())
    try:
        with lock:
            if cache_path.exists():
                return cache_path.read_bytes()

            pieces = split_for_speech(text)
            with ThreadPoolExecutor(max_workers=TTS_PARALLEL_REQUESTS) as pool:
                # map() keeps the original order; MP3 frames can simply be joined end to end
                audio = b"".join(pool.map(lambda piece: _speak_piece(piece, language), pieces))

            try:
                TTS_CACHE_DIR.mkdir(parents=True, exist_ok=True)
                cache_path.write_bytes(audio)
            except Exception as e:
                logger.warning(f"Could not cache speech audio: {e}")
    finally:
        with _inflight_guard:
            _inflight_locks.pop(key, None)
    return audio
