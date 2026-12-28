"""Sprint D services:
1. Live Currency Exchange Rates (USD/LKR/EUR/GBP) via Open ER-API with 6-hour in-memory TTL cache
   and graceful offline fallback rates so the traveller toolkit never breaks.
2. Context-aware English <-> Sinhala / Tamil Speech Translator powered by Gemini JSON mode,
   returning natural spoken Sri Lankan translations, syllable phonetics, and etiquette tips.
"""

from datetime import UTC, datetime
import logging
import time

import httpx

from app.ai import llm
from app.core.config import settings
from app.schemas.toolkit import (
    ExchangeRatesOut,
    TranslateRequest,
    TranslateResponse,
)

logger = logging.getLogger(__name__)

EXCHANGE_RATE_API_URL = "https://open.er-api.com/v6/latest/USD"
CURRENCY_CACHE_TTL_SECONDS = 6 * 3600  # 6 hours (FX rates move slowly intraday)
SUPPORTED_CURRENCIES = ("USD", "LKR", "EUR", "GBP")

# Safe baseline rates used ONLY when upstream FX API is temporarily unreachable.
FALLBACK_USD_RATES: dict[str, float] = {
    "USD": 1.0,
    "LKR": 300.0,
    "EUR": 0.92,
    "GBP": 0.79,
}

_rates_cache: tuple[float, ExchangeRatesOut] | None = None

LANG_NAMES: dict[str, str] = {
    "auto": "Auto-detect (English, Sinhala, or Tamil)",
    "en": "English",
    "si": "Spoken Sri Lankan Sinhala (සිංහල)",
    "ta": "Spoken Sri Lankan Tamil (தமிழ்)",
}

SPEECH_LOCALES: dict[str, str] = {
    "en": "en-US",
    "si": "si-LK",
    "ta": "ta-LK",
}

TRANSLATOR_SYSTEM_PROMPT = """You are Tour Sri's Expert Sri Lankan Travel Interpreter (English, Sinhala, and Tamil).
Translate the traveller's spoken or typed phrase accurately into natural, everyday spoken Sri Lankan language.

Return ONLY a strict JSON object with these keys:
{
  "source_lang_detected": "en" | "si" | "ta",
  "translated_text": string (authentic Sinhala script, Tamil script, or natural English),
  "phonetic_pronunciation": string (clear syllable-separated Latin pronunciation guide for a foreigner, e.g. "Me-ka kee-ya-da?"),
  "polite_form": string or null (optional extra-polite phrasing when speaking to elders, monks, or hotel staff; null if already polite),
  "cultural_note": string (1 crisp sentence of practical Sri Lankan etiquette or usage context)
}

Rules:
- When translating into Sinhala (`si`), ALWAYS use natural spoken Sri Lankan Sinhala (කථන සිංහල), NOT archaic literary Sinhala.
- When translating into Tamil (`ta`), use natural Sri Lankan Tamil phrasing.
- Never invent unrelated commentary; keep `cultural_note` under 25 words."""


def clear_rates_cache() -> None:
    """Clear the cached currency rates (used in tests)."""
    global _rates_cache
    _rates_cache = None


async def _fetch_live_usd_rates() -> dict[str, float] | None:
    """Fetch live USD exchange rates from Open ER-API (no API key required)."""
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            res = await client.get(EXCHANGE_RATE_API_URL)
            res.raise_for_status()
            payload = res.json()
            raw_rates = payload.get("rates")
            if not isinstance(raw_rates, dict):
                return None
            extracted: dict[str, float] = {}
            for code in SUPPORTED_CURRENCIES:
                val = raw_rates.get(code)
                if val is None:
                    return None
                extracted[code] = round(float(val), 4)
            extracted["USD"] = 1.0
            return extracted
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        logger.warning("FX upstream fetch failed (%s); falling back to cached/baseline rates", type(exc).__name__)
        return None


async def get_exchange_rates() -> ExchangeRatesOut:
    """Return USD/LKR/EUR/GBP rates from 6h TTL cache, live API, or safe fallback."""
    global _rates_cache
    now = time.monotonic()

    if _rates_cache is not None:
        expires_at, cached_out = _rates_cache
        if now < expires_at:
            return cached_out.model_copy(update={"cached": True})

    live_rates = await _fetch_live_usd_rates()
    if live_rates is not None:
        out = ExchangeRatesOut(
            base="USD",
            rates=live_rates,
            source="live_api",
            cached=False,
            fetched_at=datetime.now(UTC),
        )
        _rates_cache = (now + CURRENCY_CACHE_TTL_SECONDS, out)
        return out

    # Graceful degradation: keep serving baseline rates (cached briefly for 5 min so we retry later).
    fallback_out = ExchangeRatesOut(
        base="USD",
        rates=dict(FALLBACK_USD_RATES),
        source="fallback",
        cached=False,
        fetched_at=datetime.now(UTC),
    )
    _rates_cache = (now + 300, fallback_out)
    return fallback_out


async def translate_travel_phrase(req: TranslateRequest) -> TranslateResponse:
    """Translate a travel phrase between English, Sinhala, and Tamil with phonetics & local tips."""
    clean_text = req.text.strip()
    user_prompt = (
        f"Source language hint: {LANG_NAMES[req.source_lang]}\n"
        f"Target language: {LANG_NAMES[req.target_lang]} (code: {req.target_lang})\n"
        f"Travel situation context: {req.context}\n"
        f"Phrase to translate: {clean_text}"
    )

    raw = await llm.generate_json(
        system_prompt=TRANSLATOR_SYSTEM_PROMPT,
        user_prompt=user_prompt,
    )

    detected = str(raw.get("source_lang_detected") or (req.source_lang if req.source_lang != "auto" else "en")).strip().lower()
    if detected not in ("en", "si", "ta"):
        detected = "en"

    translated = str(raw.get("translated_text") or clean_text).strip()
    phonetic = str(raw.get("phonetic_pronunciation") or translated).strip()
    polite_raw = raw.get("polite_form")
    polite_form = str(polite_raw).strip() if polite_raw else None
    cultural_note = str(
        raw.get("cultural_note")
        or "A warm smile and gentle tone always go a long way across Sri Lanka."
    ).strip()

    return TranslateResponse(
        source_lang_detected=detected,
        target_lang=req.target_lang,
        original_text=clean_text,
        translated_text=translated,
        phonetic_pronunciation=phonetic,
        polite_form=polite_form,
        cultural_note=cultural_note,
        speech_locale=SPEECH_LOCALES[req.target_lang],
        model=settings.gemini_model,
    )
