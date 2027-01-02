"""Sprint B endpoints: AI Photo Lens (Gemini Multimodal Vision + PostgreSQL grounding)."""

import time

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.lens import (
    MAX_LENS_IMAGE_BYTES,
    SUPPORTED_MIME_TYPES,
    LensValidationError,
    analyze_photo,
)
from app.ai.llm import LLMError
from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter
from app.db.session import get_db
from app.schemas.lens import LensAnalysisOut, LensMode, LensStatusOut
from app.services.observability_service import record_ai_trace

router = APIRouter(prefix="/lens", tags=["ai"])


@router.get("/status", response_model=LensStatusOut)
async def lens_status() -> LensStatusOut:
    """Report whether Gemini Vision is configured and what upload limits apply."""
    return LensStatusOut(
        ai_configured=settings.ai_configured,
        model=settings.gemini_model,
        max_file_mb=MAX_LENS_IMAGE_BYTES // (1024 * 1024),
        supported_types=list(SUPPORTED_MIME_TYPES),
    )


@router.post(
    "/analyze",
    response_model=LensAnalysisOut,
    dependencies=[Depends(ai_rate_limiter)],
)
async def analyze_lens_photo(
    file: UploadFile = File(..., description="JPEG, PNG, or WebP photo (max 8 MB)"),
    mode: LensMode = Form("auto"),
    question: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
) -> LensAnalysisOut:
    """Identify a Sri Lankan landmark, dish, wildlife species, or Sinhala/Tamil signboard."""
    # Bounded read prevents an oversized upload from exhausting server RAM (OOM DoS).
    image_bytes = await file.read(MAX_LENS_IMAGE_BYTES + 1)
    if len(image_bytes) > MAX_LENS_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 8 MB limit. Please upload a smaller photo.",
        )
    started = time.perf_counter()
    try:
        result = await analyze_photo(
            image_bytes=image_bytes,
            declared_mime=file.content_type,
            mode=mode,
            question=question,
            db=db,
        )
        await record_ai_trace(
            db,
            endpoint="lens",
            model=settings.gemini_model,
            mode=f"vision:{mode}",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=question or f"[{mode}] {file.filename or 'photo'}",
            output_text=result.summary,
            metadata={
                "category": result.category,
                "matched_place": result.matched_place.slug if result.matched_place else None,
                "matched_food": result.matched_food.slug if result.matched_food else None,
            },
        )
        return result
    except LensValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except LLMError as exc:
        await record_ai_trace(
            db,
            endpoint="lens",
            model=settings.gemini_model,
            mode=f"vision:{mode}",
            status="error",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=question or f"[{mode}] {file.filename or 'photo'}",
            error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc
