import base64
import hmac
import logging
import os
import sys
from functools import wraps
from pathlib import Path

# Allow both `python backend/main.py` and `python -m backend.main`
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from flask import Flask, jsonify, request  # noqa: E402

from backend.config import get_config  # noqa: E402  (also loads .env)
from backend.embeddings import generate_embeddings  # noqa: E402
from backend.preprocess import preprocess_documents  # noqa: E402
from backend.rag import AgroDocRAG  # noqa: E402

logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
logger = logging.getLogger(__name__)

MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "20"))
MAX_QUERY_CHARS = 1000
ADMIN_API_KEY = os.getenv("ADMIN_API_KEY")

app = Flask(__name__)
# base64 makes uploads ~33% bigger
app.config["MAX_CONTENT_LENGTH"] = int(MAX_UPLOAD_MB * 1.4 * 1024 * 1024)
rag = AgroDocRAG()


def require_admin(view):
    """Protect write endpoints with the X-API-Key header."""
    @wraps(view)
    def wrapper(*args, **kwargs):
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


@app.route("/health", methods=["GET"])
def health_check():
    """Check if the API is running."""
    return jsonify({
        "status": "healthy",
        "documents": rag.collection.count(),
        "model": get_config()["llm_model"],
    }), 200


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
        return jsonify({"message": f"Ingested {stored} document chunks"}), 200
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
        if not query:
            return jsonify({"error": "Query is required"}), 400
        if len(query) > MAX_QUERY_CHARS:
            return jsonify({"error": f"Query is too long (max {MAX_QUERY_CHARS} characters)"}), 400
        if target_lang not in get_config()["languages"]:
            return jsonify({"error": f"Unsupported language: {target_lang}"}), 400

        result = rag.process_query(query, location, target_lang)
        status = 503 if "error" in result else 200
        return jsonify(result), status
    except Exception:
        logger.exception("Error processing query")
        return jsonify({"error": "Failed to process query"}), 500


if __name__ == "__main__":
    app.run(
        host=os.getenv("HOST", "0.0.0.0"),
        port=int(os.getenv("PORT", "5000")),
        debug=os.getenv("FLASK_DEBUG", "0") == "1",
    )
