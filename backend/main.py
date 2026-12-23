import base64
import hmac
import logging
import mimetypes
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from functools import wraps
from pathlib import Path

# Allow both `python backend/main.py` and `python -m backend.main`
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from flask import Flask, Response, jsonify, request, send_from_directory  # noqa: E402

from backend.config import ROOT_DIR, get_config  # noqa: E402  (also loads .env)
from backend.embeddings import generate_embeddings  # noqa: E402
from backend.preprocess import preprocess_documents  # noqa: E402
from backend.rag import AgroDocRAG  # noqa: E402
from backend.voice import (  # noqa: E402
    ALLOWED_AUDIO_EXTENSIONS,
    MAX_AUDIO_BYTES,
    MAX_SPEAK_CHARS,
    synthesize_speech,
    transcribe_audio,
)

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "20"))
MAX_QUERY_CHARS = 1000
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY")
# Off by default so anyone using the app can upload. Turn on (1) before putting the app on the public internet.
UPLOAD_REQUIRES_KEY = os.getenv("UPLOAD_REQUIRES_KEY", "0") == "1"

# The website is served by this same server: one process instead of two.
# Prefer the React build (frontend/react/dist, made by `npm run build`); fall back to the plain-JS page.
REACT_DIST = ROOT_DIR / "frontend" / "react" / "dist"
WEB_DIR = REACT_DIST if (REACT_DIST / "index.html").exists() else ROOT_DIR / "frontend" / "web"
mimetypes.add_type("application/javascript", ".js")

app = Flask(__name__, static_folder=str(WEB_DIR), static_url_path="")
logger.info(f"Serving the website from {WEB_DIR}")
# base64 makes uploads ~33% bigger
app.config["MAX_CONTENT_LENGTH"] = int(MAX_UPLOAD_MB * 1.4 * 1024 * 1024)
rag = AgroDocRAG()
# Prepares the spoken answer in the background right after each answer, so "Listen" is usually instant
_speech_warmer = ThreadPoolExecutor(max_workers=2)


def _prepare_speech(text: str, lang: str) -> None:
    try:
        synthesize_speech(text, lang)
    except Exception as e:
        logger.info(f"Background speech preparation skipped: {e}")


def require_admin(view):
    """Protect write endpoints with the X-API-Key header (only when UPLOAD_REQUIRES_KEY=1)."""
    @wraps(view)
    def wrapper(*args, **kwargs):
        if not UPLOAD_REQUIRES_KEY:
            return view(*args, **kwargs)
        if not ADMIN_API_KEY:
            return jsonify({"error": "Document upload is disabled: ADMIN_API_KEY is not set on the server"}), 503
        provided = request.headers.get("X-API-Key", "")
        if not hmac.compare_digest(provided, ADMIN_API_KEY):
            return jsonify({"error": "Unauthorized"}), 401
        return view(*args, **kwargs)
    return wrapper


@app.errorhandler(413)
def too_large(_):
    return jsonify({"error": f"File too large (max {MAX_UPLOAD_MB} MB)"}), 413


@app.route("/", methods=["GET"])
def web_app():
    """The AgroDoc website."""
    return send_from_directory(WEB_DIR, "index.html")


@app.after_request
def no_stale_app(response):
    # Always check for a fresh page, so users get updates right away
    if request.path == "/" or request.path.startswith("/assets/"):
        response.headers["Cache-Control"] = "no-cache"
    return response


@app.route("/weather", methods=["GET"])
def weather():
    """Current weather for a city, for the dashboard's weather panel. Query: ?city=Lahore"""
    city = (request.args.get("city") or "").strip()
    if not city:
        return jsonify({"error": "city is required"}), 400
    if not rag.weather_api_key:
        return jsonify({"error": "Weather is not set up: add WEATHER_API_KEY to .env"}), 503
    data = rag.fetch_weather_data(city)
    if "error" in data:
        return jsonify({"error": "Weather unavailable. Check the city name and the WEATHER_API_KEY."}), 502
    main = data.get("main", {})
    return jsonify({
        "city": data.get("name", city),
        "description": (data.get("weather") or [{}])[0].get("description", ""),
        "icon": (data.get("weather") or [{}])[0].get("icon", ""),
        "temp": main.get("temp"),
        "feels_like": main.get("feels_like"),
        "humidity": main.get("humidity"),
        "wind": (data.get("wind") or {}).get("speed"),
    }), 200


@app.route("/forecast", methods=["GET"])
def forecast():
    """5-day forecast per day with farming alert codes (rain, heat, frost, wind). Query: ?city=Lahore"""
    city = (request.args.get("city") or "").strip()
    if not city:
        return jsonify({"error": "city is required"}), 400
    if not rag.weather_api_key:
        return jsonify({"error": "Weather is not set up: add WEATHER_API_KEY to .env"}), 503
    data = rag.fetch_forecast(city)
    if "error" in data:
        return jsonify({"error": "Forecast unavailable. Check the city name and the WEATHER_API_KEY."}), 502
    return jsonify(data), 200


@app.route("/health", methods=["GET"])
def health_check():
    """Check if the API is running."""
    return jsonify({
        "status": "healthy",
        "documents": rag.collection.count(),
        "model": get_config()["llm_model"],
        "upload_requires_key": UPLOAD_REQUIRES_KEY,
    }), 200


@app.route("/documents", methods=["GET"])
def list_documents():
    """List uploaded documents (by source name) with their number of chunks."""
    try:
        return jsonify({"documents": rag.list_sources()}), 200
    except Exception:
        logger.exception("Error listing documents")
        return jsonify({"error": "Could not list documents"}), 500


@app.route("/documents/delete", methods=["POST"])
@require_admin
def delete_document():
    """Remove every chunk of one document. JSON: {"source": "file name"}."""
    source = ((request.get_json(silent=True) or {}).get("source") or "").strip()
    if not source:
        return jsonify({"error": "source is required"}), 400
    try:
        removed = rag.delete_source(source)
    except Exception:
        logger.exception("Error deleting document")
        return jsonify({"error": "Could not delete the document"}), 500
    if removed == 0:
        return jsonify({"error": f"No document named {source}"}), 404
    return jsonify({"message": f"Removed {source} ({removed} chunks)"}), 200


@app.route("/ingest", methods=["POST"])
@require_admin
def ingest_documents():
    """Ingest agricultural documents into ChromaDB."""
    try:
        data = request.get_json(silent=True) or {}
        documents = data.get("documents", [])
        if not documents or not isinstance(documents, list):
            return jsonify({"error": "No documents provided"}), 400
        metadata = data.get("metadata") or [{} for _ in documents]

        processed_documents = []
        for i, doc in enumerate(documents):
            meta = metadata[i] if i < len(metadata) else {}
            if meta.get("type") == "pdf":
                try:
                    processed_documents.append(base64.b64decode(doc))
                except Exception as pdf_error:
                    logger.error(f"Error decoding PDF: {pdf_error}")
                    return jsonify({"error": "Invalid PDF data"}), 400
            else:
                processed_documents.append(doc)

        chunks = preprocess_documents(processed_documents, metadata)
        if not chunks:
            return jsonify({"error": "No readable text found in the document (scanned PDFs are not supported yet)"}), 400
        embeddings, texts, metadatas = generate_embeddings(chunks)
        stored = rag.store_documents(texts, embeddings, metadatas)
        sources = sorted({m.get("source", "unknown") for m in metadatas})
        return jsonify({"message": f"Ingested {stored} document chunks", "sources": sources}), 200
    except Exception:
        logger.exception("Error ingesting documents")
        return jsonify({"error": "Failed to ingest documents"}), 500


@app.route("/query", methods=["POST"])
def process_query():
    """Process a farmer's query and return an answer."""
    try:
        data = request.get_json(silent=True) or {}
        query = (data.get("query") or "").strip()
        location = (data.get("location") or "").strip() or None
        target_lang = data.get("target_lang", "ur")
        source = (data.get("source") or "").strip() or None  # answer only from this document
        if not query:
            return jsonify({"error": "Query is required"}), 400
        if len(query) > MAX_QUERY_CHARS:
            return jsonify({"error": f"Query is too long (max {MAX_QUERY_CHARS} characters)"}), 400
        if target_lang not in get_config()["languages"]:
            return jsonify({"error": f"Unsupported language: {target_lang}"}), 400

        result = rag.process_query(query, location, target_lang, source=source)
        if "error" not in result:
            spoken = result["translated_answer"] if target_lang != "en" else result["answer"]
            if spoken and len(spoken) <= MAX_SPEAK_CHARS:
                _speech_warmer.submit(_prepare_speech, spoken, target_lang)
        status = 503 if "error" in result else 200
        return jsonify(result), status
    except Exception:
        logger.exception("Error processing query")
        return jsonify({"error": "Failed to process query"}), 500


@app.route("/transcribe", methods=["POST"])
def transcribe():
    """Speech-to-text. Multipart form: `audio` file, optional `language` (ur/en)."""
    audio_file = request.files.get("audio")
    if audio_file is None:
        return jsonify({"error": "No audio file provided"}), 400
    filename = audio_file.filename or "recording.wav"
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if extension not in ALLOWED_AUDIO_EXTENSIONS:
        return jsonify({"error": f"Unsupported audio format: .{extension}"}), 400
    audio = audio_file.read()
    if not audio:
        return jsonify({"error": "The recording is empty"}), 400
    if len(audio) > MAX_AUDIO_BYTES:
        return jsonify({"error": "Recording is too long. Please keep it under a few minutes."}), 413
    language = request.form.get("language") or None
    if language and language not in get_config()["languages"]:
        return jsonify({"error": f"Unsupported language: {language}"}), 400
    try:
        text = transcribe_audio(rag.groq_client, audio, filename, language)
    except Exception:
        logger.exception("Error transcribing audio")
        return jsonify({"error": "Could not understand the recording. Please try again or type your question."}), 503
    if not text:
        return jsonify({"error": "No speech was heard. Please speak closer to the microphone."}), 422
    return jsonify({"text": text}), 200


@app.route("/speak", methods=["POST"])
def speak():
    """Text-to-speech. JSON: {"text": "...", "lang": "ur"|"en"} -> MP3 audio."""
    data = request.get_json(silent=True) or {}
    text = (data.get("text") or "").strip()
    lang = data.get("lang", "ur")
    if not text:
        return jsonify({"error": "Text is required"}), 400
    if len(text) > MAX_SPEAK_CHARS:
        return jsonify({"error": f"Text is too long (max {MAX_SPEAK_CHARS} characters)"}), 400
    if lang not in get_config()["languages"]:
        return jsonify({"error": f"Unsupported language: {lang}"}), 400
    try:
        audio = synthesize_speech(text, lang)
    except Exception:
        logger.exception("Error generating speech")
        return jsonify({"error": "Could not create audio right now. Please check the internet connection."}), 503
    return Response(audio, mimetype="audio/mpeg")


if __name__ == "__main__":
    app.run(
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1",
    )
