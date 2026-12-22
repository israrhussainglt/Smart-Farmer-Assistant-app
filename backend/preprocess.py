from typing import BinaryIO, Dict, List, Union
import io
import logging
import os

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter
from pypdf import PdfReader

logger = logging.getLogger(__name__)


def _extract_text(reader: PdfReader) -> str:
    return "\n".join((page.extract_text() or "") for page in reader.pages)


def parse_pdf(file_content: Union[str, bytes, BinaryIO], filename: str = "") -> str:
    """Parse PDF file content and extract text."""
    try:
        if isinstance(file_content, str):
            # A file path
            if os.path.exists(file_content):
                with open(file_content, "rb") as file:
                    return _extract_text(PdfReader(file))
            # Already text content
            return file_content
        stream = io.BytesIO(file_content) if isinstance(file_content, bytes) else file_content
        return _extract_text(PdfReader(stream))
    except Exception as e:
        logger.error(f"Error parsing PDF {filename}: {str(e)}")
        return ""


def preprocess_documents(documents: List[Union[str, bytes, BinaryIO]], metadata: List[Dict] = None) -> List[Document]:
    """Preprocess documents by cleaning and splitting into chunks."""
    try:
        text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=200)
        processed_docs = []

        for i, doc in enumerate(documents):
            meta = dict(metadata[i]) if metadata and i < len(metadata) and metadata[i] else {}
            filename = meta.get("source", f"document_{i}")
            meta.setdefault("source", filename)

            if isinstance(doc, bytes) or (isinstance(doc, str) and filename.lower().endswith(".pdf")):
                doc_text = parse_pdf(doc, filename)
            else:
                doc_text = doc

            if doc_text and doc_text.strip():
                processed_docs.append(Document(page_content=doc_text.strip(), metadata=meta))
            else:
                logger.warning(f"No text extracted from {filename}")

        chunks = text_splitter.split_documents(processed_docs)
        logger.info(f"Preprocessed {len(documents)} documents into {len(chunks)} chunks")
        return chunks
    except Exception as e:
        logger.error(f"Error preprocessing documents: {str(e)}")
        raise
