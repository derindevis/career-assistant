"""Local MiniLM + ChromaDB knowledge retrieval with source metadata."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import chromadb
from sentence_transformers import SentenceTransformer


PROJECT_ROOT = Path(__file__).resolve().parents[3]
KNOWLEDGE_DIRECTORY = PROJECT_ROOT / "knowledge_base"
CHROMA_DIRECTORY = PROJECT_ROOT / "data" / "chroma"
COLLECTION_NAME = "career_knowledge"
EMBEDDING_MODEL = "sentence-transformers/all-MiniLM-L6-v2"
CHUNK_SIZE = 700
CHUNK_OVERLAP = 100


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
    collection = client.get_or_create_collection(name=COLLECTION_NAME, metadata={"hnsw:space": "cosine"})
    if collection.count() == 0:
        _index_documents(collection)
    return collection


def retrieve(query: str, top_k: int = 3) -> list[dict[str, str]]:
    """Retrieve local chunks and their source titles without using a hosted API."""
    if not query.strip():
        raise ValueError("Enter a career-related question.")
    embeddings = _embedding_model().encode([query], normalize_embeddings=True).tolist()
    result = _collection().query(query_embeddings=embeddings, n_results=top_k, include=["documents", "metadatas", "distances"])
    documents = result.get("documents", [[]])[0]
    metadatas = result.get("metadatas", [[]])[0]
    distances = result.get("distances", [[]])[0]
    retrieved: list[dict[str, str]] = []
    for document, metadata, distance in zip(documents, metadatas, distances):
        if distance > 0.9:
            continue
        retrieved.append({"content": document, "title": metadata["title"], "topic": metadata["topic"]})
    return retrieved


def _index_documents(collection) -> None:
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
    embeddings = _embedding_model().encode(documents, normalize_embeddings=True).tolist()
    collection.add(ids=ids, documents=documents, metadatas=metadatas, embeddings=embeddings)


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
