"""Swappable LLM provider wrapper (starts with Gemini REST API free tier).

Supports:
1. `stream_chat()` — Server-Sent Events (SSE) token streaming for verified DB RAG answers.
2. `web_grounded_chat()` — Gemini built-in Google Search Grounding fallback with citations.
"""

import asyncio
import base64
from collections.abc import AsyncGenerator
from dataclasses import dataclass
import json
import logging

import httpx

from app.core.config import settings

GEMINI_API_BASE = "https://generativelanguage.googleapis.com/v1beta"
logger = logging.getLogger(__name__)


def _gemini_headers() -> dict[str, str]:
    """Pass Gemini API key via HTTP header (never query string) so it cannot leak in URLs/logs."""
    return {"x-goog-api-key": settings.gemini_api_key}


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
                params={"alt": "sse"},
                headers=_gemini_headers(),
                json=payload,
            ) as res:
                if res.status_code != 200:
                    raw = await res.aread()
                    try:
                        detail = json.loads(raw).get("error", {}).get("message", "Upstream error")
                    except Exception:
                        detail = "Upstream streaming error"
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
        logger.warning("LLM streaming network error: %s", type(exc).__name__)
        raise LLMError("AI service temporarily unreachable. Please try again shortly.") from exc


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
                headers=_gemini_headers(),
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
                try:
                    detail = res.json().get("error", {}).get("message", "Upstream error")
                except Exception:
                    detail = "Upstream web-search error"
                raise LLMError(f"Gemini web-search error ({res.status_code}): {detail}")
    except LLMError:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Web-grounded LLM error: %s", type(exc).__name__)
        raise LLMError("Web-grounded AI search temporarily unreachable. Please try again.") from exc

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


async def generate_json(system_prompt: str, user_prompt: str) -> dict:
    """Call Gemini in JSON mode (`responseMimeType: application/json`) for structured agent outputs."""
    _ensure_api_key()
    url = f"{GEMINI_API_BASE}/models/{settings.gemini_model}:generateContent"
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.25,
            "responseMimeType": "application/json",
        },
    }

    data = None
    last_error = ""
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            # Retry transient Gemini 503/429 demand spikes with short backoff.
            for attempt in range(3):
                res = await client.post(
                    url,
                    headers=_gemini_headers(),
                    json=payload,
                )
                if res.status_code == 200:
                    data = res.json()
                    break
                try:
                    detail = res.json().get("error", {}).get("message", "Upstream error")
                except Exception:
                    detail = "Upstream JSON error"
                last_error = f"Gemini JSON error ({res.status_code}): {detail}"
                if res.status_code in (429, 500, 502, 503) and attempt < 2:
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue
                raise LLMError(last_error)
    except LLMError:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("LLM JSON request error: %s", type(exc).__name__)
        raise LLMError("AI planner service temporarily unreachable. Please try again.") from exc

    if data is None:
        raise LLMError(last_error or "Gemini JSON request failed after retries.")

    candidates = data.get("candidates") or []
    if not candidates:
        raise LLMError("LLM returned no candidates for structured JSON request.")
    raw_text = "".join(
        part.get("text", "") for part in candidates[0].get("content", {}).get("parts", [])
    ).strip()
    # Strip markdown code fences if a model wraps JSON inside ```json ... ```
    if raw_text.startswith("```"):
        raw_text = raw_text.strip("`")
        if raw_text.lower().startswith("json"):
            raw_text = raw_text[4:].strip()
    try:
        parsed = json.loads(raw_text)
        if not isinstance(parsed, dict):
            raise LLMError("LLM JSON response was not a JSON object.")
        return parsed
    except json.JSONDecodeError as exc:
        raise LLMError(f"LLM returned invalid JSON: {exc}") from exc


async def generate_vision_json(
    system_prompt: str,
    user_prompt: str,
    image_bytes: bytes,
    mime_type: str,
) -> dict:
    """Call Gemini Multimodal Vision (`inlineData` + text prompt) in strict JSON mode.

    Encodes raw image bytes to base64 and sends them inline to Gemini `:generateContent`
    with `responseMimeType: application/json`, retrying transient 429/503 spikes.
    """
    _ensure_api_key()
    url = f"{GEMINI_API_BASE}/models/{settings.gemini_model}:generateContent"
    encoded_image = base64.b64encode(image_bytes).decode("ascii")
    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [
            {
                "role": "user",
                "parts": [
                    {"text": user_prompt},
                    {"inlineData": {"mimeType": mime_type, "data": encoded_image}},
                ],
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    data = None
    last_error = ""
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            for attempt in range(3):
                res = await client.post(
                    url,
                    headers=_gemini_headers(),
                    json=payload,
                )
                if res.status_code == 200:
                    data = res.json()
                    break
                try:
                    detail = res.json().get("error", {}).get("message", "Upstream error")
                except Exception:
                    detail = "Upstream Vision error"
                last_error = f"Gemini Vision error ({res.status_code}): {detail}"
                if res.status_code in (429, 500, 502, 503) and attempt < 2:
                    await asyncio.sleep(1.5 * (attempt + 1))
                    continue
                raise LLMError(last_error)
    except LLMError:
        raise
    except (httpx.HTTPError, ValueError) as exc:
        logger.warning("Vision LLM request error: %s", type(exc).__name__)
        raise LLMError("AI Vision service temporarily unreachable. Please try again.") from exc

    if data is None:
        raise LLMError(last_error or "Gemini Vision request failed after retries.")

    candidates = data.get("candidates") or []
    if not candidates:
        raise LLMError("Vision LLM returned no candidates.")
    raw_text = "".join(
        part.get("text", "") for part in candidates[0].get("content", {}).get("parts", [])
    ).strip()
    if raw_text.startswith("```"):
        raw_text = raw_text.strip("`")
        if raw_text.lower().startswith("json"):
            raw_text = raw_text[4:].strip()
    try:
        parsed = json.loads(raw_text)
        if not isinstance(parsed, dict):
            raise LLMError("Vision LLM JSON response was not a JSON object.")
        return parsed
    except json.JSONDecodeError as exc:
        raise LLMError(f"Vision LLM returned invalid JSON: {exc}") from exc
