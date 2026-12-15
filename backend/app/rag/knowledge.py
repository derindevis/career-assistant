"""Local MiniLM + ChromaDB knowledge retrieval with source metadata."""

from __future__ import annotations

import hashlib
from functools import lru_cache
from pathlib import Path
from threading import Lock

import chromadb
from sentence_transformers import SentenceTransformer

from backend.app.settings import get_settings


PROJECT_ROOT = Path(__file__).resolve().parents[3]
KNOWLEDGE_DIRECTORY = PROJECT_ROOT / "knowledge_base"
CHROMA_DIRECTORY = get_settings().data_directory / "chroma"
COLLECTION_NAME = "career_knowledge"
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
CHUNK_SIZE = 700
CHUNK_OVERLAP = 100
_index_lock = Lock()
_index_signature_path = CHROMA_DIRECTORY / "index.sha256"


class KnowledgeBaseError(RuntimeError):
    """Raised when the local embedding model or knowledge store is unavailable."""


@lru_cache(maxsize=1)
def _embedding_model() -> SentenceTransformer:
    try:
        # The image preloads MiniLM. Offline loading prevents resume text or queries
        # from causing background requests to Hugging Face at runtime.
        return SentenceTransformer(EMBEDDING_MODEL, device="cpu", local_files_only=True)
    except Exception as error:
        raise KnowledgeBaseError("The local MiniLM embedding model could not be loaded.") from error


@lru_cache(maxsize=1)
def _collection():
    CHROMA_DIRECTORY.mkdir(parents=True, exist_ok=True)
    client = chromadb.PersistentClient(path=str(CHROMA_DIRECTORY))
    return client.get_or_create_collection(name=COLLECTION_NAME, metadata={"hnsw:space": "cosine"})


def retrieve(query: str, top_k: int = 3) -> list[dict[str, str]]:
    """Retrieve local chunks and their source titles without using a hosted API."""
    if not query.strip():
        raise ValueError("Enter a career-related question.")
    collection = _collection()
    _sync_documents(collection)
    embeddings = _embedding_model().encode([query], normalize_embeddings=True).tolist()
    result = collection.query(query_embeddings=embeddings, n_results=top_k, include=["documents", "metadatas", "distances"])
    documents = result.get("documents", [[]])[0]
    metadatas = result.get("metadatas", [[]])[0]
    distances = result.get("distances", [[]])[0]
    retrieved: list[dict[str, str]] = []
    for document, metadata, distance in zip(documents, metadatas, distances):
        if distance > 0.9:
            continue
        retrieved.append({"content": document, "title": metadata["title"], "topic": metadata["topic"]})
    return retrieved


def _sync_documents(collection) -> None:
    """Re-index whenever the local knowledge notes change so edits are never stale."""
    documents, metadatas, ids = _build_documents()
    signature = hashlib.sha256(
        "\x1f".join(f"{identifier}:{document}" for identifier, document in zip(ids, documents)).encode("utf-8")
    ).hexdigest()
    with _index_lock:
        existing_ids = list(collection.get(include=["metadatas"])["ids"]) if collection.count() else []
        stored_signature = _index_signature_path.read_text(encoding="utf-8") if _index_signature_path.is_file() else ""
        if stored_signature == signature and set(existing_ids) == set(ids):
            return
        if existing_ids:
            collection.delete(ids=existing_ids)
        embeddings = _embedding_model().encode(documents, normalize_embeddings=True).tolist()
        collection.add(ids=ids, documents=documents, metadatas=metadatas, embeddings=embeddings)
        _index_signature_path.write_text(signature, encoding="utf-8")


def _build_documents() -> tuple[list[str], list[dict[str, str]], list[str]]:
    documents: list[str] = []
    metadatas: list[dict[str, str]] = []
    ids: list[str] = []
    for source_path in sorted(KNOWLEDGE_DIRECTORY.glob("*.md")):
        content = source_path.read_text(encoding="utf-8").strip()
        title = content.splitlines()[0].removeprefix("# ").strip()
        for index, chunk in enumerate(_chunk_text(content)):
            documents.append(chunk)
            metadatas.append({"title": title, "topic": source_path.stem.replace("_", " ")})
            ids.append(f"{source_path.stem}-{index}")
    if not documents:
        raise KnowledgeBaseError("No local knowledge documents are available to index.")
    return documents, metadatas, ids


def _chunk_text(text: str) -> list[str]:
    chunks: list[str] = []
    start = 0
    while start < len(text):
        end = min(len(text), start + CHUNK_SIZE)
        chunks.append(text[start:end])
        if end == len(text):
            break
        start = end - CHUNK_OVERLAP
    return chunks
