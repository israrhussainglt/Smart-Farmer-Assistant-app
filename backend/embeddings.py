from functools import lru_cache
from typing import Dict, List, Tuple
import logging

from chromadb.utils import embedding_functions
from langchain_core.documents import Document

from backend.config import get_config

logger = logging.getLogger(__name__)


@lru_cache(maxsize=1)
def get_embedding_function():
    """Load the embedding model once and reuse it for every request."""
    model_name = get_config()["embedding_model"]
    logger.info(f"Loading embedding model: {model_name}")
    try:
        # Use the copy already on disk first: works without internet and starts faster
        return embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name=model_name, local_files_only=True
        )
    except Exception:
        logger.info("Embedding model not found locally, downloading it (first run only)...")
        return embedding_functions.SentenceTransformerEmbeddingFunction(model_name=model_name)


def generate_embeddings(documents: List[Document], metadata: List[Dict] = None) -> Tuple[List, List, List]:
    """Generate embeddings for document chunks."""
    try:
        texts = [doc.page_content for doc in documents]
        if metadata is None:
            metadata = [doc.metadata for doc in documents]
        metadatas = [meta if meta else {} for meta in metadata[:len(documents)]]
        embeddings = get_embedding_function()(texts) if texts else []

        logger.info(f"Generated embeddings for {len(texts)} document chunks")
        return embeddings, texts, metadatas
    except Exception as e:
        logger.error(f"Error generating embeddings: {str(e)}")
        raise
