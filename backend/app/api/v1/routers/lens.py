"""Sprint B endpoints: AI Photo Lens (Gemini Multimodal Vision + PostgreSQL grounding)."""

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
from app.db.session import get_db
from app.schemas.lens import LensAnalysisOut, LensMode, LensStatusOut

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


@router.post("/analyze", response_model=LensAnalysisOut)
async def analyze_lens_photo(
    file: UploadFile = File(..., description="JPEG, PNG, or WebP photo (max 8 MB)"),
    mode: LensMode = Form("auto"),
    question: str | None = Form(None),
    db: AsyncSession = Depends(get_db),
) -> LensAnalysisOut:
    """Identify a Sri Lankan landmark, dish, wildlife species, or Sinhala/Tamil signboard."""
    image_bytes = await file.read()
    try:
        return await analyze_photo(
            image_bytes=image_bytes,
            declared_mime=file.content_type,
            mode=mode,
            question=question,
            db=db,
        )
    except LensValidationError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
