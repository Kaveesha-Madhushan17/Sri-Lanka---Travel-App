"""Pydantic schemas for Sprint D: Live Currency Rates & English<->Sinhala/Tamil AI Translator."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

SupportedCurrency = Literal["USD", "LKR", "EUR", "GBP"]
TranslateSourceLang = Literal["auto", "en", "si", "ta"]
TranslateTargetLang = Literal["en", "si", "ta"]
TranslateContext = Literal["general", "tuktuk", "food", "temple", "shopping", "emergency"]


class ExchangeRatesOut(BaseModel):
    base: Literal["USD"] = "USD"
    rates: dict[str, float]
    source: Literal["live_api", "fallback"]
    cached: bool
    fetched_at: datetime


class TranslateRequest(BaseModel):
    text: str = Field(
        min_length=1,
        max_length=600,
        description="Phrase or spoken transcript to translate",
    )
    source_lang: TranslateSourceLang = "auto"
    target_lang: TranslateTargetLang = "si"
    context: TranslateContext = "general"


class TranslateResponse(BaseModel):
    source_lang_detected: str
    target_lang: TranslateTargetLang
    original_text: str
    translated_text: str
    phonetic_pronunciation: str
    polite_form: str | None = None
    cultural_note: str
    speech_locale: str
    model: str
