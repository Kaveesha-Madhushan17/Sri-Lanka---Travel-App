"""Phase 6 & Sprint C endpoints: accommodations, LangGraph multi-agent /plan,
Event-Driven single-day /plan/replan-day, saved /itineraries, proactive weather checks,
and public read-only /itineraries/shared/{share_token}.
"""

import secrets
import time

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.agents.trip_planner import (
    check_itinerary_live_weather,
    replan_single_day,
    run_trip_planner,
)
from app.ai.llm import LLMError
from app.api.deps import get_current_user
from app.core.config import settings
from app.core.rate_limit import ai_rate_limiter
from app.db.session import get_db
from app.models import Accommodation, Itinerary, Region, User
from app.services.observability_service import record_ai_trace
from app.schemas.planning import (
    AccommodationOut,
    BudgetTier,
    ItineraryWeatherCheckOut,
    ReplanDayRequest,
    SavedItineraryOut,
    SaveItineraryIn,
    SharedItineraryOut,
    TripPlanRequest,
    TripPlanResponse,
    UpdateItineraryIn,
)

router = APIRouter()


@router.get("/accommodations", response_model=list[AccommodationOut], tags=["accommodations"])
async def list_accommodations(
    region: str | None = Query(None, description="Filter by region slug"),
    budget_tier: BudgetTier | None = Query(None, description="low, medium, or luxury"),
    town: str | None = Query(None, description="Filter by town name"),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Accommodation)
        .where(Accommodation.is_published.is_(True))
        .options(selectinload(Accommodation.region))
    )
    if region:
        stmt = stmt.where(Accommodation.region.has(Region.slug == region))
    if budget_tier:
        stmt = stmt.where(Accommodation.budget_tier == budget_tier)
    if town:
        stmt = stmt.where(Accommodation.town.ilike(town.strip()))
    return list(
        await db.scalars(
            stmt.order_by(Accommodation.price_per_night_usd, Accommodation.name)
        )
    )


@router.post(
    "/plan",
    response_model=TripPlanResponse,
    tags=["ai"],
    dependencies=[Depends(ai_rate_limiter)],
)
async def generate_trip_plan(
    body: TripPlanRequest,
    db: AsyncSession = Depends(get_db),
) -> TripPlanResponse:
    """Run the 4-agent LangGraph Trip Planner workflow."""
    started = time.perf_counter()
    input_summary = f"{body.days}d {body.budget} month={body.month} from {body.start_city} ({','.join(body.interests)})"
    try:
        result = await run_trip_planner(body, db)
        await record_ai_trace(
            db,
            endpoint="plan",
            model=settings.gemini_model,
            mode="langgraph_4agent",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=input_summary,
            output_text=result.model_dump_json(),
            metadata={"days": body.days, "budget": body.budget, "revisions": result.revisions},
        )
        return result
    except LLMError as exc:
        await record_ai_trace(
            db,
            endpoint="plan",
            model=settings.gemini_model,
            mode="langgraph_4agent",
            status="error",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=input_summary,
            error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post(
    "/plan/replan-day",
    response_model=TripPlanResponse,
    tags=["ai"],
    dependencies=[Depends(ai_rate_limiter)],
)
async def replan_itinerary_day(
    body: ReplanDayRequest,
    db: AsyncSession = Depends(get_db),
) -> TripPlanResponse:
    """Event-Driven Re-Planner: adapt a single day (e.g. rain/fatigue/budget) & recalculate costs."""
    started = time.perf_counter()
    input_summary = f"Day {body.day_number}: {body.reason}"
    try:
        result = await replan_single_day(body, db)
        await record_ai_trace(
            db,
            endpoint="replan_day",
            model=settings.gemini_model,
            mode="replan",
            status="ok",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=input_summary,
            output_text=result.model_dump_json(),
            metadata={"day_number": body.day_number, "revisions": result.revisions},
        )
        return result
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMError as exc:
        await record_ai_trace(
            db,
            endpoint="replan_day",
            model=settings.gemini_model,
            mode="replan",
            status="error",
            latency_ms=int((time.perf_counter() - started) * 1000),
            input_text=input_summary,
            error_message=str(exc),
        )
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.get("/itineraries", response_model=list[SavedItineraryOut], tags=["itineraries"])
async def list_my_itineraries(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Itinerary)
        .where(Itinerary.user_id == current_user.id)
        .order_by(Itinerary.created_at.desc())
    )
    return list(await db.scalars(stmt))


@router.get(
    "/itineraries/shared/{share_token}",
    response_model=SharedItineraryOut,
    tags=["itineraries"],
)
async def get_shared_itinerary(
    share_token: str,
    db: AsyncSession = Depends(get_db),
) -> SharedItineraryOut:
    """Public read-only view of a shared itinerary using its unguessable share_token."""
    row = (
        await db.execute(
            select(Itinerary, User.display_name)
            .join(User, User.id == Itinerary.user_id)
            .where(Itinerary.share_token == share_token.strip())
        )
    ).first()
    if row is None:
        raise HTTPException(status_code=404, detail="Shared itinerary not found")
    itinerary, owner_name = row
    return SharedItineraryOut(
        title=itinerary.title,
        days=itinerary.days,
        share_token=itinerary.share_token,
        created_at=itinerary.created_at,
        owner_name=owner_name,
        plan=TripPlanResponse.model_validate(itinerary.data),
    )


@router.post(
    "/itineraries",
    response_model=SavedItineraryOut,
    status_code=201,
    tags=["itineraries"],
)
async def save_itinerary(
    body: SaveItineraryIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    itinerary = Itinerary(
        user_id=current_user.id,
        title=body.title.strip(),
        days=body.plan.days,
        preferences=body.preferences.model_dump(mode="json"),
        data=body.plan.model_dump(mode="json"),
        share_token=secrets.token_urlsafe(16),
    )
    db.add(itinerary)
    await db.commit()
    await db.refresh(itinerary)
    return itinerary


@router.put(
    "/itineraries/{itinerary_id}",
    response_model=SavedItineraryOut,
    tags=["itineraries"],
)
async def update_itinerary(
    itinerary_id: int,
    body: UpdateItineraryIn,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Persist an updated (e.g. AI re-planned) itinerary owned by the current user."""
    itinerary = await db.scalar(
        select(Itinerary).where(
            Itinerary.id == itinerary_id,
            Itinerary.user_id == current_user.id,
        )
    )
    if itinerary is None:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    if body.title:
        itinerary.title = body.title.strip()
    itinerary.days = body.plan.days
    itinerary.data = body.plan.model_dump(mode="json")
    await db.commit()
    await db.refresh(itinerary)
    return itinerary


@router.get(
    "/itineraries/{itinerary_id}/weather-alerts",
    response_model=ItineraryWeatherCheckOut,
    tags=["itineraries"],
)
async def check_saved_itinerary_weather(
    itinerary_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> ItineraryWeatherCheckOut:
    """Proactive Weather Guardian: check live Open-Meteo conditions for every day of a saved trip."""
    itinerary = await db.scalar(
        select(Itinerary).where(
            Itinerary.id == itinerary_id,
            Itinerary.user_id == current_user.id,
        )
    )
    if itinerary is None:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    plan = TripPlanResponse.model_validate(itinerary.data)
    return await check_itinerary_live_weather(itinerary.id, plan)


@router.delete("/itineraries/{itinerary_id}", tags=["itineraries"])
async def delete_itinerary(
    itinerary_id: int,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, int | str]:
    itinerary = await db.scalar(
        select(Itinerary).where(
            Itinerary.id == itinerary_id,
            Itinerary.user_id == current_user.id,
        )
    )
    if itinerary is None:
        raise HTTPException(status_code=404, detail="Itinerary not found")
    await db.delete(itinerary)
    await db.commit()
    return {"status": "deleted", "id": itinerary_id}
