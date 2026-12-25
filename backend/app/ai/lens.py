"""AI Photo Lens service — Gemini Multimodal Vision grounded in Tour Sri's PostgreSQL catalog.

Security & grounding steps:
1. Validate MIME type + file magic bytes (prevents spoofed non-image uploads) and max size (8 MB).
2. Load concise slugs/names of published Places and Foods from PostgreSQL so Gemini can map
   recognized landmarks or dishes directly to verified Tour Sri records.
3. Call `generate_vision_json()` for structured multimodal recognition / Sinhala-Tamil OCR.
4. Post-LLM Grounding: look up any matched slug (or name fallback) in PostgreSQL and attach
   real entry fees, spice levels, and internal guide links — never trusting LLM-invented fees!
"""

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.llm import generate_vision_json
from app.core.config import settings
from app.models import Food, Image, Place
from app.schemas.lens import (
    LensAnalysisOut,
    LensCategory,
    LensConfidence,
    LensMode,
    MatchedFoodInfo,
    MatchedPlaceInfo,
)

MAX_LENS_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
SUPPORTED_MIME_TYPES = ("image/jpeg", "image/png", "image/webp")

VALID_CATEGORIES: set[str] = {
    "landmark",
    "food",
    "signboard",
    "wildlife",
    "culture",
    "nature",
    "other",
}
VALID_CONFIDENCES: set[str] = {"high", "medium", "low"}


class LensValidationError(Exception):
    """Raised when an uploaded file fails MIME, magic-byte, or size validation."""

    def __init__(self, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.status_code = status_code


def detect_verified_mime(image_bytes: bytes, declared_mime: str | None) -> str:
    """Verify image binary magic bytes rather than blindly trusting Content-Type."""
    if not image_bytes:
        raise LensValidationError("Uploaded image file is empty.", status_code=400)
    if len(image_bytes) > MAX_LENS_IMAGE_BYTES:
        raise LensValidationError(
            "Image exceeds the 8 MB limit. Please upload a smaller photo.",
            status_code=413,
        )

    # Check actual binary file header signatures (magic bytes):
    # - JPEG starts with FF D8 FF
    # - PNG starts with 89 50 4E 47 0D 0A 1A 0A
    # - WebP starts with RIFF....WEBP
    if image_bytes.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if image_bytes.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(image_bytes) >= 12 and image_bytes[:4] == b"RIFF" and image_bytes[8:12] == b"WEBP":
        return "image/webp"

    raise LensValidationError(
        f"Unsupported or invalid image format ({declared_mime or 'unknown'}). "
        "Please upload a valid JPEG, PNG, or WebP photo.",
        status_code=400,
    )


def _first_cover(images: list[Image]) -> str | None:
    if not images:
        return None
    ordered = sorted(images, key=lambda img: (img.sort_order, img.id))
    return ordered[0].url


async def _fetch_cover_urls(
    db: AsyncSession,
    owner_type: str,
    owner_ids: list[int],
) -> dict[int, str]:
    if not owner_ids:
        return {}
    rows = list(
        await db.scalars(
            select(Image)
            .where(Image.owner_type == owner_type, Image.owner_id.in_(owner_ids))
            .order_by(Image.sort_order, Image.id)
        )
    )
    covers: dict[int, str] = {}
    for img in rows:
        covers.setdefault(img.owner_id, img.url)
    return covers


async def analyze_photo(
    image_bytes: bytes,
    declared_mime: str | None,
    mode: LensMode,
    question: str | None,
    db: AsyncSession,
) -> LensAnalysisOut:
    """Validate uploaded photo, run Gemini Vision JSON analysis, and ground matches in PostgreSQL."""
    verified_mime = detect_verified_mime(image_bytes, declared_mime)

    # Load verified catalog slugs so Vision can ground recognized places & dishes directly.
    places = list(
        await db.scalars(
            select(Place)
            .where(Place.is_published.is_(True))
            .options(selectinload(Place.region))
            .order_by(Place.name)
        )
    )
    foods = list(await db.scalars(select(Food).order_by(Food.name)))

    places_by_slug = {p.slug: p for p in places}
    foods_by_slug = {f.slug: f for f in foods}

    place_catalog = ", ".join(f"{p.slug} ({p.name})" for p in places)
    food_catalog = ", ".join(f"{f.slug} ({f.name})" for f in foods)

    system_prompt = (
        "You are Tour Sri's Visual Travel Concierge & Multimodal AI Lens for Sri Lanka.\n"
        "Analyze the user's photo carefully and return ONLY a strict JSON object with these keys:\n"
        "{\n"
        '  "is_sri_lanka_related": boolean,\n'
        '  "category": "landmark" | "food" | "signboard" | "wildlife" | "culture" | "nature" | "other",\n'
        '  "title": string (concise identified name, e.g. "Sigiriya Rock Fortress", "Kottu Roti", "Sinhala Temple Notice"),\n'
        '  "sinhala_name": string or null (natural Sinhala script name when relevant, e.g. "සීගිරිය", "කොත්තු රොටී", else null),\n'
        '  "confidence": "high" | "medium" | "low",\n'
        '  "summary": string (2-3 crisp, informative sentences explaining what is in the photo),\n'
        '  "cultural_context": string (1-3 sentences on Sri Lankan history, etiquette, culinary background, or ecological note),\n'
        '  "practical_tips": string[] (3 short, actionable tips for a traveller right there),\n'
        '  "translated_text": string or null (if the image contains Sinhala/Tamil signage, menu text, or inscriptions, transcribe & translate clearly to English; otherwise null),\n'
        '  "matched_place_slug": string or null (pick ONLY from the Verified Places Catalog if it clearly matches; else null),\n'
        '  "matched_food_slug": string or null (pick ONLY from the Verified Foods Catalog if it clearly matches; else null)\n'
        "}\n"
        "Rules:\n"
        "- Never invent ticket prices or opening hours in summary; our backend attaches verified DB fees.\n"
        "- If the image is clearly unrelated to Sri Lanka (e.g. a laptop keyboard or Eiffel Tower), set is_sri_lanka_related=false, explain politely what you see, and keep matched slugs null.\n"
        "- Keep practical_tips concise (under 20 words each)."
    )

    mode_hint = {
        "auto": "Auto-detect whether this photo shows a Sri Lankan landmark, food dish, Sinhala/Tamil signboard/menu, wildlife, or cultural scene.",
        "landmark": "Focus on identifying the Sri Lankan landmark, temple, beach, bridge, or viewpoint.",
        "food": "Focus on identifying the Sri Lankan dish, street snack, or drink, its ingredients, and typical spice level.",
        "signboard": "Focus on OCR reading and translating any Sinhala, Tamil, or local signboard, menu, or temple notice into clear English.",
        "wildlife": "Focus on identifying the Sri Lankan wildlife species, habitat, and ethical viewing/safari tips.",
    }[mode]

    user_prompt = (
        f"Mode hint: {mode_hint}\n"
        f"Traveller question: {question.strip() if question and question.strip() else 'Identify this photo and share useful Sri Lanka traveller context.'}\n\n"
        f"Verified Places Catalog (slug (Name)): {place_catalog or 'none'}\n"
        f"Verified Foods Catalog (slug (Name)): {food_catalog or 'none'}"
    )

    raw = await generate_vision_json(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        image_bytes=image_bytes,
        mime_type=verified_mime,
    )

    # Normalize & validate LLM fields safely
    raw_category = str(raw.get("category", "other")).strip().lower()
    category: LensCategory = raw_category if raw_category in VALID_CATEGORIES else "other"  # type: ignore[assignment]

    raw_conf = str(raw.get("confidence", "medium")).strip().lower()
    confidence: LensConfidence = raw_conf if raw_conf in VALID_CONFIDENCES else "medium"  # type: ignore[assignment]

    title = str(raw.get("title") or "Sri Lanka Photo Analysis").strip()
    sinhala_name = raw.get("sinhala_name")
    sinhala_name = str(sinhala_name).strip() if sinhala_name else None

    summary = str(raw.get("summary") or "Analyzed your photo with Tour Sri AI Lens.").strip()
    cultural_context = str(
        raw.get("cultural_context")
        or "Verify local opening hours and customs on-site when travelling around Sri Lanka."
    ).strip()

    raw_tips = raw.get("practical_tips")
    practical_tips = (
        [str(t).strip() for t in raw_tips if str(t).strip()][:5]
        if isinstance(raw_tips, list)
        else []
    )

    translated_text = raw.get("translated_text")
    translated_text = str(translated_text).strip() if translated_text else None

    is_sl = bool(raw.get("is_sri_lanka_related", True))

    # Post-LLM PostgreSQL Grounding (Places)
    matched_place_obj: Place | None = None
    raw_place_slug = str(raw.get("matched_place_slug") or "").strip().lower()
    if raw_place_slug and raw_place_slug in places_by_slug:
        matched_place_obj = places_by_slug[raw_place_slug]
    elif is_sl:
        # Lightweight exact/substring name fallback in case Vision gave the name without the slug
        title_l = title.lower()
        for p in places:
            if p.name.lower() in title_l or title_l in p.name.lower():
                matched_place_obj = p
                break

    matched_place: MatchedPlaceInfo | None = None
    if matched_place_obj is not None:
        place_covers = await _fetch_cover_urls(db, "place", [matched_place_obj.id])
        matched_place = MatchedPlaceInfo(
            slug=matched_place_obj.slug,
            name=matched_place_obj.name,
            region_name=matched_place_obj.region.name,
            entry_fee_foreign_usd=(
                float(matched_place_obj.entry_fee_foreign_usd)
                if matched_place_obj.entry_fee_foreign_usd is not None
                else None
            ),
            entry_fee_local_lkr=matched_place_obj.entry_fee_local_lkr,
            best_time_to_visit=matched_place_obj.best_time_to_visit,
            recommended_duration_hours=(
                float(matched_place_obj.recommended_duration_hours)
                if matched_place_obj.recommended_duration_hours is not None
                else None
            ),
            cover_image_url=place_covers.get(matched_place_obj.id),
            url=f"/destinations/{matched_place_obj.slug}",
        )

    # Post-LLM PostgreSQL Grounding (Foods)
    matched_food_obj: Food | None = None
    raw_food_slug = str(raw.get("matched_food_slug") or "").strip().lower()
    if raw_food_slug and raw_food_slug in foods_by_slug:
        matched_food_obj = foods_by_slug[raw_food_slug]
    elif is_sl and category == "food":
        title_l = title.lower()
        for f in foods:
            if f.name.lower() in title_l or title_l in f.name.lower():
                matched_food_obj = f
                break

    matched_food: MatchedFoodInfo | None = None
    if matched_food_obj is not None:
        food_covers = await _fetch_cover_urls(db, "food", [matched_food_obj.id])
        matched_food = MatchedFoodInfo(
            slug=matched_food_obj.slug,
            name=matched_food_obj.name,
            spice_level=matched_food_obj.spice_level,
            where_to_try=matched_food_obj.where_to_try,
            cover_image_url=food_covers.get(matched_food_obj.id),
            url="/food",
        )

    return LensAnalysisOut(
        is_sri_lanka_related=is_sl,
        category=category,
        title=title,
        sinhala_name=sinhala_name,
        confidence=confidence,
        summary=summary,
        cultural_context=cultural_context,
        practical_tips=practical_tips,
        translated_text=translated_text,
        matched_place=matched_place,
        matched_food=matched_food,
        model=settings.gemini_model,
    )
