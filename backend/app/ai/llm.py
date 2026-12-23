"""Swappable LLM provider wrapper (starts with Gemini REST API free tier).

Supports:
1. `stream_chat()` — Server-Sent Events (SSE) token streaming for verified DB RAG answers.
2. `web_grounded_chat()` — Gemini built-in Google Search Grounding fallback with citations.
"""

from collections.abc import AsyncGenerator
from dataclasses import dataclass
import json

import httpx

from app.core.config import settings

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"


class LLMError(Exception):
    """Raised when the upstream LLM request fails or API key is missing."""


@dataclass
class WebSource:
    title: str
    url: str


def _ensure_api_key() -> None:
    if not settings.gemini_api_key:
        raise LLMError(
            "GEMINI_API_KEY is not configured. Add a free Gemini API key to .env to use Ask AI."
        )


async def stream_chat(
    system_prompt: str,
    user_prompt: str,
) -> AsyncGenerator[str, None]:
    """Stream text tokens live from Gemini `:streamGenerateContent?alt=sse`."""
    _ensure_api_key()
    url = f"{GEMINI_API_BASE}/models/{settings.gemini_model}:streamGenerateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {"temperature": 0.2},
    }

    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            async with client.stream(
                "POST",
                url,
                params={"alt": "sse", "key": settings.gemini_api_key},
                json=payload,
            ) as res:
                if res.status_code != 200:
                    raw = await res.aread()
                    try:
                        detail = json.loads(raw).get("error", {}).get("message", raw.decode())
                    except Exception:
                        detail = raw.decode(errors="replace")
                    raise LLMError(f"Gemini stream error ({res.status_code}): {detail}")

                async for line in res.aiter_lines():
                    if not line.startswith("data:"):
                        continue
                    raw_data = line[5:].strip()
                    if not raw_data or raw_data == "[DONE]":
                        continue
                    try:
                        chunk = json.loads(raw_data)
                    except json.JSONDecodeError:
                        continue
                    for cand in chunk.get("candidates", []):
                        for part in cand.get("content", {}).get("parts", []):
                            text = part.get("text")
                            if text:
                                yield text
    except LLMError:
        raise
    except httpx.HTTPError as exc:
        raise LLMError(f"LLM streaming failed: {exc}") from exc


async def _free_wikipedia_search(query: str, limit: int = 3) -> list[tuple[str, str, str]]:
    """Zero-cost fallback search using Wikipedia's public REST API (no API key or billing)."""
    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            headers={"User-Agent": "TourSriApp/0.1 (Sri Lanka Travel Education Project)"},
        ) as client:
            res = await client.get(
                "https://en.wikipedia.org/w/api.php",
                params={
                    "action": "query",
                    "list": "search",
                    "srsearch": f"Sri Lanka {query}",
                    "srlimit": limit,
                    "format": "json",
                    "utf8": 1,
                },
            )
            if res.status_code != 200:
                return []
            items = res.json().get("query", {}).get("search", [])
            results: list[tuple[str, str, str]] = []
            for item in items:
                title = str(item.get("title", ""))
                # Strip simple HTML highlight spans from Wikipedia snippets
                snippet = (
                    str(item.get("snippet", ""))
                    .replace('<span class="searchmatch">', "")
                    .replace("</span>", "")
                )
                url = f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}"
                results.append((title, url, snippet))
            return results
    except (httpx.HTTPError, ValueError):
        return []


async def web_grounded_chat(
    system_prompt: str,
    user_prompt: str,
) -> tuple[str, list[WebSource]]:
    """Try Gemini Google Search Grounding; on Free Tier quota (429), fall back to Wikipedia + Gemini."""
    _ensure_api_key()
    url = f"{GEMINI_API_BASE}/models/{settings.gemini_model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "tools": [{"google_search": {}}],
        "generationConfig": {"temperature": 0.2},
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            res = await client.post(
                url,
                params={"key": settings.gemini_api_key},
                json=payload,
            )
            if res.status_code == 200:
                data = res.json()
                candidates = data.get("candidates") or []
                if candidates:
                    cand = candidates[0]
                    parts = cand.get("content", {}).get("parts", [])
                    answer = "".join(p.get("text", "") for p in parts).strip()
                    sources: list[WebSource] = []
                    seen_urls: set[str] = set()
                    grounding = cand.get("groundingMetadata") or {}
                    for g_chunk in grounding.get("groundingChunks") or []:
                        web = g_chunk.get("web") or {}
                        uri = web.get("uri")
                        title = web.get("title") or uri
                        if uri and uri not in seen_urls:
                            seen_urls.add(uri)
                            sources.append(WebSource(title=str(title), url=str(uri)))
                    return answer, sources
            elif res.status_code != 429:
                detail = res.json().get("error", {}).get("message", res.text)
                raise LLMError(f"Gemini web-search error ({res.status_code}): {detail}")
    except LLMError:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        raise LLMError(f"Web-grounded LLM call failed: {exc}") from exc

    # Free-tier fallback when Google Search Grounding quota is unavailable (HTTP 429):
    # retrieve free public Wikipedia snippets and synthesize with standard Gemini chat.
    wiki_hits = await _free_wikipedia_search(user_prompt)
    sources = [WebSource(title=title, url=wurl) for title, wurl, _ in wiki_hits]
    snippets = "\n".join(f"- {title}: {snip}" for title, _, snip in wiki_hits) or "No snippets."
    fallback_prompt = (
        f"Public web search snippets:\n{snippets}\n\n"
        f"Traveller question: {user_prompt}\n"
        "Answer briefly if this is about Sri Lanka travel (and advise double-checking live schedules/prices). "
        "If it is NOT about Sri Lanka travel, politely refuse in one sentence."
    )
    chunks: list[str] = []
    async for token in stream_chat(system_prompt, fallback_prompt):
        chunks.append(token)
    return "".join(chunks).strip(), sources
