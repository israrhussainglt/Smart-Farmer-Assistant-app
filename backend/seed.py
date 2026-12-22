"""Load every file in data/raw/ into the knowledge base.

Usage:  python -m backend.seed
Safe to run more than once: identical chunks are not duplicated.
"""
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from backend.config import ROOT_DIR  # noqa: E402
from backend.embeddings import generate_embeddings  # noqa: E402
from backend.preprocess import preprocess_documents  # noqa: E402
from backend.rag import AgroDocRAG  # noqa: E402

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


def seed(raw_dir: Path = ROOT_DIR / "data" / "raw") -> int:
    rag = AgroDocRAG()
    total = 0
    for path in sorted(raw_dir.iterdir()):
        if path.suffix.lower() == ".pdf":
            doc = path.read_bytes()
        elif path.suffix.lower() == ".txt":
            doc = path.read_text(encoding="utf-8")
        else:
            continue
        chunks = preprocess_documents([doc], [{"source": path.name}])
        embeddings, texts, metadatas = generate_embeddings(chunks)
        total += rag.store_documents(texts, embeddings, metadatas)
        logger.info(f"{path.name}: {len(texts)} chunks")
    logger.info(f"Done. Collection now has {rag.collection.count()} chunks")
    return total


if __name__ == "__main__":
    seed()
