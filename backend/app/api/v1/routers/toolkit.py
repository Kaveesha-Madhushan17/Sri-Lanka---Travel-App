"""Sprint D endpoints: Live Currency Exchange Rates & English<->Sinhala/Tamil Speech Translator."""

import time

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.llm import LLMError
from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter, weather_rate_limiter
from app.db.session import get_db
from app.schemas.toolkit import ExchangeRatesOut, TranslateRequest, TranslateResponse
from app.services import toolkit_service
from app.services.observability_service import record_ai_trace

router = APIRouter(prefix="/toolkit", tags=["toolkit"])


@router.get(
    "/rates",
    response_model=ExchangeRatesOut,
    dependencies=[Depends(weather_rate_limiter)],
)
async def get_currency_rates() -> ExchangeRatesOut:
    """Return cached live USD/LKR/EUR/GBP exchange rates with offline fallback."""
    return await toolkit_service.get_exchange_rates()


@router.post(
    "/translate",
    response_model=TranslateResponse,
    dependencies=[Depends(ai_rate_limiter)],
)
async def translate_phrase(
    body: TranslateRequest,
    db: AsyncSession = Depends(get_db),
) -> TranslateResponse:
    """AI Travel Interpreter between English, Sinhala, and Tamil with phonetics & etiquette note."""
    started = time.perf_counter()
    try:
        result = await toolkit_service.translate_travel_phrase(body)
        await record_ai_trace(
            db,
            endpoint="translate",
            model=settings.gemini_model,
            mode=f"{body.source_lang}->{body.target_lang}",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=body.text,
            output_text=result.translated_text,
            metadata={"context": body.context, "target_lang": body.target_lang},
        )
        return result
    except LLMError as exc:
        await record_ai_trace(
            db,
            endpoint="translate",
            model=settings.gemini_model,
            mode=f"{body.source_lang}->{body.target_lang}",
            status="error",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=body.text,
            error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc
