"""Embeddings module using Gemini's `gemini-embedding-001` (Matryoshka 768-d vectors).

Swappable: if you switch embedding providers later, only this module changes.
"""

import logging
from typing import Literal

import httpx

from app.core.config import settings

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
logger = logging.getLogger(__name__)


def _gemini_headers() -> dict[str, str]:
    """Send Gemini API key via header so it never appears in query strings or error traces."""
    return {"x-goog-api-key": settings.gemini_api_key}


class EmbeddingError(Exception):
    """Raised when generating embeddings fails or GEMINI_API_KEY is missing."""


async def embed_text(
    text: str,
    task_type: Literal["RETRIEVAL_QUERY", "RETRIEVAL_DOCUMENT"] = "RETRIEVAL_QUERY",
    dimensions: int | None = None,
) -> list[float]:
    """Generate a single embedding vector for a query or chunk."""
    if not settings.gemini_api_key:
        raise EmbeddingError(
            "GEMINI_API_KEY is not configured. Add it to .env to enable AI search and chat."
        )

    model = settings.gemini_embedding_model
    url = f"{GEMINI_API_BASE}/models/{model}:embedContent"
    payload = {
        "model": f"models/{model}",
        "content": {"parts": [{"text": text}]},
        "taskType": task_type,
        "outputDimensionality": dimensions or settings.embedding_dimensions,
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            res = await client.post(
                url,
                headers=_gemini_headers(),
                json=payload,
            )
            if res.status_code != 200:
                try:
                    detail = res.json().get("error", {}).get("message", "Upstream error")
                except Exception:
                    detail = "Upstream embedding error"
                raise EmbeddingError(f"Gemini embedding error ({res.status_code}): {detail}")
            values = res.json()["embedding"]["values"]
            return [float(v) for v in values]
    except EmbeddingError:
        raise
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        logger.warning("Embedding request error: %s", type(exc).__name__)
        raise EmbeddingError("Embedding service temporarily unreachable. Please try again.") from exc


async def embed_documents(
    texts: list[str],
    batch_size: int = 20,
    dimensions: int | None = None,
) -> list[list[float]]:
    """Batch-embed many document chunks efficiently for scripts/embed.py."""
    if not texts:
        return []
    if not settings.gemini_api_key:
        raise EmbeddingError("GEMINI_API_KEY is not configured.")

    model = settings.gemini_embedding_model
    url = f"{GEMINI_API_BASE}/models/{model}:batchEmbedContents"
    target_dims = dimensions or settings.embedding_dimensions
    all_vectors: list[list[float]] = []

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            for start in range(0, len(texts), batch_size):
                batch = texts[start : start + batch_size]
                payload = {
                    "requests": [
                        {
                            "model": f"models/{model}",
                            "content": {"parts": [{"text": t}]},
                            "taskType": "RETRIEVAL_DOCUMENT",
                            "outputDimensionality": target_dims,
                        }
                        for t in batch
                    ]
                }
                res = await client.post(
                    url,
                    headers=_gemini_headers(),
                    json=payload,
                )
                if res.status_code != 200:
                    try:
                        detail = res.json().get("error", {}).get("message", "Upstream error")
                    except Exception:
                        detail = "Upstream batch embedding error"
                    raise EmbeddingError(f"Gemini batch embed error ({res.status_code}): {detail}")
                embeddings = res.json()["embeddings"]
                all_vectors.extend([[float(v) for v in item["values"]] for item in embeddings])
    except EmbeddingError:
        raise
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        logger.warning("Batch embedding request error: %s", type(exc).__name__)
        raise EmbeddingError("Batch embedding service temporarily unreachable.") from exc

    return all_vectors
