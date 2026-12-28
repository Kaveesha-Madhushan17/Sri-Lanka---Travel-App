"""Sprint D endpoints: Live Currency Exchange Rates & English<->Sinhala/Tamil Speech Translator."""

from fastapi import APIRouter, Depends, HTTPException

from app.ai.llm import LLMError
from app.core.rate_limit import ai_rate_limiter, weather_rate_limiter
from app.schemas.toolkit import ExchangeRatesOut, TranslateRequest, TranslateResponse
from app.services import toolkit_service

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
async def translate_phrase(body: TranslateRequest) -> TranslateResponse:
    """AI Travel Interpreter between English, Sinhala, and Tamil with phonetics & etiquette note."""
    try:
        return await toolkit_service.translate_travel_phrase(body)
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
