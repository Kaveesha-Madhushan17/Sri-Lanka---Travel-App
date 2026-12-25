"""Phase 6 — 4-Agent LangGraph Multi-Agent Trip Planner (`StateGraph`).

Graph topology:
  START
    -> route_scout          (DB tool-calling: places, details, travel_routes, accommodations)
    -> weather_guard        (Live Open-Meteo weather tool + monsoon analysis)
    -> itinerary_architect  (Gemini structured JSON synthesis grounded in tool outputs)
    -> budget_critic        (Exact USD/LKR cost audit + feasibility checks)
    -> conditional edge:
         if needs_revision and revision_count < MAX_REVISIONS -> itinerary_architect
         else -> END
"""

import asyncio
import json
from typing import Any, TypedDict

from langgraph.graph import END, START, StateGraph
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai import llm
from app.ai.tools import planner_tools
from app.schemas.planning import (
    AgentTraceStep,
    BudgetBreakdown,
    BudgetTier,
    DayActivity,
    DayStay,
    DayWeatherAlert,
    ItineraryDay,
    ItineraryWeatherCheckOut,
    ReplanDayRequest,
    TripPlanRequest,
    TripPlanResponse,
)

MAX_REVISIONS = 1
LKR_PER_USD = 300
DAILY_MEALS_MISC_USD = {"low": 15.0, "medium": 35.0, "luxury": 85.0}

MONTH_NAMES = {
    1: "January",
    2: "February",
    3: "March",
    4: "April",
    5: "May",
    6: "June",
    7: "July",
    8: "August",
    9: "September",
    10: "October",
    11: "November",
    12: "December",
}

ARCHITECT_SYSTEM_PROMPT = """You are the Itinerary Architect Agent for Tour Sri (Sri Lanka travel planner).
Build a realistic, geographically logical day-by-day Sri Lanka itinerary using ONLY the verified places,
travel routes, accommodations, and weather context provided to you.

Return ONLY valid JSON matching this exact structure:
{
  "title": "Short catchy itinerary title",
  "summary": "2-sentence overview of the route and why it fits the month and budget",
  "itinerary": [
    {
      "day": 1,
      "title": "Day title",
      "base_town": "Town where the traveller finishes the day",
      "region_name": "Region name from candidate_places",
      "travel_note": "e.g. Morning scenic train from Colombo to Kandy (2h 45m)",
      "travel_minutes": 165,
      "travel_cost_lkr": 1500,
      "activities": [
        {
          "time_of_day": "Morning",
          "place_slug": "exact slug from candidate_places (or null for arrival/departure)",
          "place_name": "Exact place name",
          "summary": "1-2 practical sentences mentioning highlights or timing",
          "duration_hours": 2.5
        }
      ],
      "stay_name": "Exact accommodation name from candidate_stays (null on final departure day if multi-day)",
      "food_suggestion": "Specific Sri Lankan dish to try today",
      "culture_tip": "Short respectful local tip relevant to today's stops",
      "rainy_day_backup": "Indoor or sheltered backup idea if it rains"
    }
  ]
}

Strict rules:
- Produce EXACTLY the requested number of days (`day` 1 through `days`).
- Prefer places where `best_in_month` is true and avoid crisscrossing the island back and forth.
- Use exact `place_slug` values from `candidate_places` and exact `stay_name` values from `candidate_stays`.
- Match transport mode to budget: `low` prefers train/bus, `medium` mixes scenic trains + car/bus, `luxury` uses private car/driver or 1st-class train.
- Keep daily travel time under 420 minutes (7 hours) whenever possible.
- Assign a stay from `candidate_stays` for every overnight night (days 1 to days-1; or day 1 if days==1)."""


class TripPlanState(TypedDict, total=False):
    request: TripPlanRequest
    candidate_places: list[dict[str, Any]]
    travel_legs: list[dict[str, Any]]
    candidate_stays: list[dict[str, Any]]
    sample_foods: list[str]
    season_summary: str
    weather_report: list[dict[str, Any]]
    weather_alerts: list[str]
    plan_title: str
    plan_summary: str
    itinerary: list[ItineraryDay]
    budget_breakdown: BudgetBreakdown | None
    critic_feedback: str
    needs_revision: bool
    revision_count: int
    agent_trace: list[AgentTraceStep]


def compute_budget_breakdown(
    days_list: list[ItineraryDay],
    total_days: int,
    budget: BudgetTier,
) -> BudgetBreakdown:
    """100% deterministic USD/LKR budget audit shared by the 4-Agent Planner and Single-Day Re-Planner."""
    accommodation_usd = sum(d.stay.price_per_night_usd for d in days_list if d.stay is not None)
    nights = sum(1 for d in days_list if d.stay is not None)
    entry_fees_usd = sum(act.entry_fee_usd for d in days_list for act in d.activities)
    total_transport_lkr = sum(d.travel_cost_lkr for d in days_list)
    transport_usd = round(total_transport_lkr / LKR_PER_USD, 2)
    meals_and_misc_usd = round(total_days * DAILY_MEALS_MISC_USD[budget], 2)
    total_usd = round(
        accommodation_usd + entry_fees_usd + transport_usd + meals_and_misc_usd, 2
    )
    total_lkr = int(round(total_usd * LKR_PER_USD))

    return BudgetBreakdown(
        budget_tier=budget,
        exchange_rate_lkr_per_usd=LKR_PER_USD,
        accommodation_usd=round(accommodation_usd, 2),
        entry_fees_usd=round(entry_fees_usd, 2),
        transport_usd=transport_usd,
        meals_and_misc_usd=meals_and_misc_usd,
        total_usd=total_usd,
        total_lkr=total_lkr,
        nights=nights,
        notes=(
            f"Estimated for 1 traveller ({budget} tier) using Tour Sri DB entry fees, "
            f"real stay nightly averages ({nights} night{'s' if nights != 1 else ''}), "
            f"intercity transport, and ~${int(DAILY_MEALS_MISC_USD[budget])}/day meals & tuk-tuks."
        ),
    )


def _monsoon_summary(month: int) -> str:
    m_name = MONTH_NAMES.get(month, str(month))
    if 5 <= month <= 9:
        return (
            f"{m_name} is South-West ('Yala') monsoon season: the East Coast (Trincomalee, Arugam Bay), "
            "Jaffna and the Cultural Triangle are dry and sunny; expect afternoon showers in the South/West and hills."
        )
    if month in (10, 11):
        return (
            f"{m_name} is an inter-monsoon transition month: short, heavy tropical showers can occur island-wide, "
            "so plan outdoor climbs and safaris early in the morning."
        )
    return (
        f"{m_name} is peak dry season for the South Coast, West Coast, and Hill Country — calm seas for "
        "beaches and whale watching plus clear mountain views."
    )


def build_trip_planner_graph(db: AsyncSession):
    """Compile a 4-agent LangGraph StateGraph bound to the request's AsyncSession."""

    # -------------------- Agent 1: Route Scout --------------------
    async def route_scout_agent(state: TripPlanState) -> dict[str, Any]:
        req = state["request"]
        tools_used: list[str] = []

        places = await planner_tools.search_places(
            db,
            month=req.month,
            interests=req.interests,
            limit=16,
        )
        tools_used.append(f"search_places(month={req.month}, interests={req.interests})")

        # Fetch full verified details for the top 3 places so fees & tips are rich
        for p in places[:3]:
            details = await planner_tools.get_place_details(db, p["slug"])
            if details:
                p["tips"] = details["tips"][:3]
                tools_used.append(f"get_place_details('{p['slug']}')")

        # Identify distinct regions & towns represented in candidates
        region_slugs = list(dict.fromkeys(p["region_slug"] for p in places))

        # Check travel legs from start_city to major hub cities for those regions
        region_hubs = {
            "cultural-triangle": "Anuradhapura",
            "hill-country": "Kandy",
            "south-coast": "Galle",
            "east-coast": "Trincomalee",
            "north": "Jaffna",
            "colombo-west-coast": "Colombo",
        }
        hubs = [region_hubs[r] for r in region_slugs if r in region_hubs][:3]
        if "hill-country" in region_slugs and "Ella" not in hubs:
            hubs.append("Ella")

        travel_legs: list[dict[str, Any]] = []
        for hub in hubs:
            if hub.lower() != req.start_city.lower():
                leg = await planner_tools.get_travel_time(db, req.start_city, hub)
                travel_legs.append(leg)
                tools_used.append(f"get_travel_time('{req.start_city}', '{hub}')")
        if "Kandy" in hubs and "Ella" in hubs:
            leg = await planner_tools.get_travel_time(db, "Kandy", "Ella")
            travel_legs.append(leg)
            tools_used.append("get_travel_time('Kandy', 'Ella')")

        # Find real Sri Lanka stays matching user's budget tier (DB + Overpass fallback)
        first_place = places[0] if places else None
        fallback_town = (
            (first_place["region_name"], first_place["latitude"], first_place["longitude"])
            if first_place
            else None
        )
        stays = await planner_tools.search_accommodations(
            db,
            region_slugs=region_slugs,
            budget_tier=req.budget,
            fallback_town=fallback_town,
        )
        tools_used.append(f"search_accommodations(regions={len(region_slugs)}, tier='{req.budget}')")

        foods = await planner_tools.list_sample_foods(db)

        trace = list(state.get("agent_trace", []))
        trace.append(
            AgentTraceStep(
                agent="Route Scout Agent",
                action="Researched places, intercity travel routes, and stays",
                summary=(
                    f"Found {len(places)} candidate places across {len(region_slugs)} regions, "
                    f"{len(travel_legs)} travel corridors, and {len(stays)} '{req.budget}'-tier stays."
                ),
                tools_called=tools_used,
            )
        )
        return {
            "candidate_places": places,
            "travel_legs": travel_legs,
            "candidate_stays": stays,
            "sample_foods": foods,
            "agent_trace": trace,
        }

    # -------------------- Agent 2: Weather & Season Guard --------------------
    async def weather_guard_agent(state: TripPlanState) -> dict[str, Any]:
        req = state["request"]
        places = state.get("candidate_places", [])
        season_summary = _monsoon_summary(req.month)

        # Pick 1 representative place per region (up to 3) and check live Open-Meteo weather in parallel
        samples: list[dict[str, Any]] = []
        seen_regions: set[str] = set()
        for p in places:
            if p["region_slug"] not in seen_regions:
                seen_regions.add(p["region_slug"])
                samples.append(p)
            if len(samples) >= 3:
                break

        weather_results = await asyncio.gather(
            *[planner_tools.get_weather_for_stop(p["latitude"], p["longitude"]) for p in samples]
        )

        weather_report: list[dict[str, Any]] = []
        alerts: list[str] = []
        tools_used: list[str] = []

        for place, w in zip(samples, weather_results, strict=True):
            tools_used.append(
                f"get_weather({round(place['latitude'], 2)}, {round(place['longitude'], 2)})"
            )
            entry = {
                "region": place["region_name"],
                "place": place["name"],
                **w,
            }
            weather_report.append(entry)
            if w.get("available"):
                if w.get("rain_risk"):
                    alerts.append(
                        f"Current rain/showers near {place['name']} ({w['condition']}, {round(w['temperature_c'])}°C) — pack rain gear and schedule indoor backups."
                    )
                elif w.get("temperature_c", 0) >= 32:
                    alerts.append(
                        f"Hot conditions near {place['name']} ({round(w['temperature_c'])}°C) — start outdoor climbs before 8:00 AM."
                    )

        if req.month in (10, 11):
            alerts.append(
                "Inter-monsoon month: brief afternoon showers are likely across Sri Lanka; keep mornings for outdoor sights."
            )
        if not alerts:
            alerts.append(
                f"Favourable travel conditions for {MONTH_NAMES[req.month]} in your selected regions."
            )

        trace = list(state.get("agent_trace", []))
        trace.append(
            AgentTraceStep(
                agent="Weather & Season Guard Agent",
                action="Audited monsoon seasons & live Open-Meteo weather",
                summary=f"Checked live weather for {len(samples)} key regions; produced {len(alerts)} advisory note(s).",
                tools_called=tools_used,
            )
        )
        return {
            "season_summary": season_summary,
            "weather_report": weather_report,
            "weather_alerts": alerts,
            "agent_trace": trace,
        }

    # -------------------- Agent 3: Itinerary Architect --------------------
    async def itinerary_architect_agent(state: TripPlanState) -> dict[str, Any]:
        req = state["request"]
        places = state.get("candidate_places", [])
        stays = state.get("candidate_stays", [])
        travel_legs = state.get("travel_legs", [])
        weather_alerts = state.get("weather_alerts", [])
        feedback = state.get("critic_feedback", "")
        revision_num = state.get("revision_count", 0)

        places_by_slug = {p["slug"]: p for p in places}
        stays_by_name = {s["name"].lower(): s for s in stays}
        default_stay = stays[0] if stays else None

        prompt_payload = {
            "request": {
                "days": req.days,
                "interests": req.interests,
                "budget": req.budget,
                "start_city": req.start_city,
                "month": MONTH_NAMES[req.month],
            },
            "season_summary": state.get("season_summary", ""),
            "weather_alerts": weather_alerts,
            "candidate_places": places,
            "travel_routes": travel_legs,
            "candidate_stays": stays,
            "sample_foods": state.get("sample_foods", []),
        }
        user_prompt = f"Trip Planning Data:\n{json.dumps(prompt_payload, ensure_ascii=False)}"
        if feedback:
            user_prompt += (
                f"\n\nIMPORTANT CRITIC FEEDBACK (Revision #{revision_num}) — fix these issues:\n"
                f"{feedback}"
            )

        raw = await llm.generate_json(ARCHITECT_SYSTEM_PROMPT, user_prompt)

        # Normalize & ground every activity and stay back to verified DB fees & coordinates
        built_days: list[ItineraryDay] = []
        raw_days = raw.get("itinerary") or []
        for idx, d in enumerate(raw_days, start=1):
            activities: list[DayActivity] = []
            for act in d.get("activities") or []:
                slug = act.get("place_slug")
                db_place = places_by_slug.get(slug) if isinstance(slug, str) else None
                activities.append(
                    DayActivity(
                        time_of_day=str(act.get("time_of_day") or "Morning"),
                        place_slug=db_place["slug"] if db_place else None,
                        place_name=db_place["name"] if db_place else str(act.get("place_name", "Explore")),
                        summary=str(act.get("summary") or (db_place["short_description"] if db_place else "")),
                        entry_fee_usd=float(db_place["entry_fee_foreign_usd"]) if db_place else 0.0,
                        duration_hours=float(
                            act.get("duration_hours")
                            or (db_place["recommended_duration_hours"] if db_place else 2.0)
                        ),
                        latitude=db_place["latitude"] if db_place else None,
                        longitude=db_place["longitude"] if db_place else None,
                    )
                )

            # Match overnight stay from candidate_stays (for days 1..days-1, or day 1 if 1-day trip)
            day_num = int(d.get("day") or idx)
            needs_stay = (req.days == 1) or (day_num < req.days)
            stay_obj: DayStay | None = None
            raw_stay_name = d.get("stay_name")
            matched_stay = (
                stays_by_name.get(str(raw_stay_name).lower())
                if isinstance(raw_stay_name, str) and raw_stay_name.strip()
                else None
            )
            if matched_stay is None and needs_stay and default_stay is not None:
                # Try matching a stay in the day's region or town before falling back to default
                base_lower = str(d.get("base_town", "")).lower()
                region_lower = str(d.get("region_name", "")).lower()
                matched_stay = next(
                    (
                        s
                        for s in stays
                        if s["town"].lower() == base_lower
                        or s.get("region_name", "").lower() == region_lower
                    ),
                    default_stay,
                )
            if matched_stay and needs_stay:
                stay_obj = DayStay(
                    name=matched_stay["name"],
                    town=matched_stay["town"],
                    stay_type=matched_stay["stay_type"],
                    budget_tier=matched_stay["budget_tier"],
                    price_per_night_usd=float(matched_stay["price_per_night_usd"]),
                    source=matched_stay.get("source", "tour_sri_db"),
                    latitude=matched_stay.get("latitude"),
                    longitude=matched_stay.get("longitude"),
                    check_live_prices_url=matched_stay["check_live_prices_url"],
                )

            built_days.append(
                ItineraryDay(
                    day=day_num,
                    title=str(d.get("title") or f"Day {day_num}"),
                    base_town=str(d.get("base_town") or req.start_city),
                    region_name=str(d.get("region_name") or "Sri Lanka"),
                    travel_note=str(d.get("travel_note") or ""),
                    travel_minutes=max(0, int(d.get("travel_minutes") or 0)),
                    travel_cost_lkr=max(0, int(d.get("travel_cost_lkr") or 0)),
                    activities=activities,
                    stay=stay_obj,
                    food_suggestion=str(d.get("food_suggestion") or "Sri Lankan Rice & Curry"),
                    culture_tip=str(d.get("culture_tip") or "Carry a shawl for temple visits."),
                    rainy_day_backup=str(
                        d.get("rainy_day_backup") or "Visit a local tea factory, museum, or café."
                    ),
                )
            )

        trace = list(state.get("agent_trace", []))
        action_label = (
            f"Revised itinerary (Revision #{revision_num})"
            if revision_num > 0
            else "Designed structured day-by-day itinerary"
        )
        trace.append(
            AgentTraceStep(
                agent="Itinerary Architect Agent",
                action=action_label,
                summary=f"Generated {len(built_days)}-day structured plan grounded in verified DB places & stays.",
                tools_called=["generate_json(gemini)"],
            )
        )
        return {
            "plan_title": str(raw.get("title") or f"{req.days}-Day Sri Lanka Trip"),
            "plan_summary": str(raw.get("summary") or state.get("season_summary", "")),
            "itinerary": built_days,
            "agent_trace": trace,
        }

    # -------------------- Agent 4: Budget & Feasibility Critic --------------------
    async def budget_critic_agent(state: TripPlanState) -> dict[str, Any]:
        req = state["request"]
        days_list = state.get("itinerary", [])
        revision_count = state.get("revision_count", 0)

        breakdown = compute_budget_breakdown(days_list, req.days, req.budget)
        total_usd = breakdown.total_usd
        total_lkr = breakdown.total_lkr
        nights = breakdown.nights

        # Feasibility critique checks
        issues: list[str] = []
        if len(days_list) != req.days:
            issues.append(f"Expected exactly {req.days} days, but got {len(days_list)} days.")
        for d in days_list:
            if not d.activities:
                issues.append(f"Day {d.day} has no activities.")
            if d.travel_minutes > 540:
                issues.append(
                    f"Day {d.day} has {d.travel_minutes} minutes of travel (> 9h); split into shorter hops."
                )

        needs_revision = bool(issues) and revision_count < MAX_REVISIONS
        next_revision_count = revision_count + 1 if needs_revision else revision_count

        trace = list(state.get("agent_trace", []))
        if needs_revision:
            critic_summary = (
                f"Flagged {len(issues)} issue(s) ({'; '.join(issues)}). "
                f"Routing back to Itinerary Architect for Revision #{next_revision_count}."
            )
        else:
            critic_summary = (
                f"Approved plan! Total estimate: ${total_usd:,.0f} USD (~LKR {total_lkr:,}) "
                f"across {nights} night(s) & {len(days_list)} day(s)."
            )

        trace.append(
            AgentTraceStep(
                agent="Budget & Feasibility Critic Agent",
                action="Audited costs & route feasibility",
                summary=critic_summary,
                tools_called=["calculate_budget_breakdown", "audit_feasibility"],
            )
        )
        return {
            "budget_breakdown": breakdown,
            "critic_feedback": "; ".join(issues),
            "needs_revision": needs_revision,
            "revision_count": next_revision_count,
            "agent_trace": trace,
        }

    def route_after_critic(state: TripPlanState) -> str:
        return "itinerary_architect" if state.get("needs_revision") else END

    # Assemble the LangGraph StateGraph
    graph = StateGraph(TripPlanState)
    graph.add_node("route_scout", route_scout_agent)
    graph.add_node("weather_guard", weather_guard_agent)
    graph.add_node("itinerary_architect", itinerary_architect_agent)
    graph.add_node("budget_critic", budget_critic_agent)

    graph.add_edge(START, "route_scout")
    graph.add_edge("route_scout", "weather_guard")
    graph.add_edge("weather_guard", "itinerary_architect")
    graph.add_edge("itinerary_architect", "budget_critic")
    graph.add_conditional_edges(
        "budget_critic",
        route_after_critic,
        {"itinerary_architect": "itinerary_architect", END: END},
    )
    return graph.compile()


async def run_trip_planner(request: TripPlanRequest, db: AsyncSession) -> TripPlanResponse:
    """Execute the compiled 4-agent LangGraph workflow and return a validated TripPlanResponse."""
    compiled = build_trip_planner_graph(db)
    final_state: TripPlanState = await compiled.ainvoke(
        {
            "request": request,
            "revision_count": 0,
            "needs_revision": False,
            "critic_feedback": "",
            "agent_trace": [],
        }
    )

    return TripPlanResponse(
        title=final_state["plan_title"],
        summary=final_state["plan_summary"],
        days=request.days,
        month=request.month,
        start_city=request.start_city,
        budget=request.budget,
        season_summary=final_state["season_summary"],
        weather_alerts=final_state["weather_alerts"],
        itinerary=final_state["itinerary"],
        budget_breakdown=final_state["budget_breakdown"],
        agent_trace=final_state["agent_trace"],
        revisions=final_state.get("revision_count", 0),
    )


REPLAN_DAY_SYSTEM_PROMPT = """You are the Event-Driven Re-Planner Agent for Tour Sri (Sri Lanka).
Re-design ONLY the single requested day of an existing Sri Lanka itinerary in response to a live event
(such as rain, fatigue, budget adjustment, or custom preference) while keeping the rest of the trip coherent.

Return ONLY valid JSON matching this exact structure for that ONE day:
{
  "day": 3,
  "title": "Updated day title",
  "base_town": "Same or nearby base town so next day's travel stays realistic",
  "region_name": "Region name",
  "travel_note": "Updated local or intercity transfer note",
  "travel_minutes": 60,
  "travel_cost_lkr": 3000,
  "activities": [
    {
      "time_of_day": "Morning",
      "place_slug": "exact slug from candidate_places or null for indoor cafe/tea factory/museum/spa",
      "place_name": "Place or sheltered activity name",
      "summary": "1-2 practical sentences tailored specifically to the re-plan reason",
      "duration_hours": 2.5
    }
  ],
  "stay_name": "Exact stay name from candidate_stays (or keep current stay_name; null only if final departure day)",
  "food_suggestion": "Specific Sri Lankan dish fitting the updated mood/weather",
  "culture_tip": "Short respectful local tip",
  "rainy_day_backup": "Secondary backup idea"
}

Rules:
- Keep `day` equal to the requested `day_number`.
- Directly address the user's `reason` (e.g., if rain/weather, replace steep exposed hikes or boat trips with museums, temples, tea factories, spice gardens, or heritage cafes).
- Use exact `place_slug` values from `candidate_places` whenever referencing a DB destination."""


def _day_coordinates(day: ItineraryDay) -> tuple[float, float] | None:
    for act in day.activities:
        if act.latitude is not None and act.longitude is not None:
            return act.latitude, act.longitude
    if day.stay and day.stay.latitude is not None and day.stay.longitude is not None:
        return day.stay.latitude, day.stay.longitude
    return None


async def replan_single_day(
    req: ReplanDayRequest,
    db: AsyncSession,
) -> TripPlanResponse:
    """Re-plan a single day of an existing itinerary, ground DB fees/stays, and recalculate budget."""
    plan = req.plan
    target_idx = next(
        (idx for idx, d in enumerate(plan.itinerary) if d.day == req.day_number),
        None,
    )
    if target_idx is None:
        raise ValueError(f"Day {req.day_number} not found in itinerary.")

    target_day = plan.itinerary[target_idx]
    prev_day = plan.itinerary[target_idx - 1] if target_idx > 0 else None
    next_day = (
        plan.itinerary[target_idx + 1] if target_idx + 1 < len(plan.itinerary) else None
    )

    tools_used: list[str] = []

    # 1. Check live weather at the day's current coordinates if available
    live_weather: dict[str, Any] | None = None
    coords = _day_coordinates(target_day)
    if coords:
        live_weather = await planner_tools.get_weather_for_stop(coords[0], coords[1])
        tools_used.append(f"get_weather({round(coords[0], 2)}, {round(coords[1], 2)})")

    # 2. Load candidate verified places & stays so the re-planned day stays grounded in PostgreSQL
    places = await planner_tools.search_places(
        db,
        month=plan.month,
        interests=[],
        limit=25,
    )
    tools_used.append(f"search_places(month={plan.month}, limit=25)")

    region_slugs = list(dict.fromkeys(p["region_slug"] for p in places))
    stays = await planner_tools.search_accommodations(
        db,
        region_slugs=region_slugs,
        budget_tier=plan.budget,
    )
    tools_used.append(f"search_accommodations(tier='{plan.budget}')")

    places_by_slug = {p["slug"]: p for p in places}
    stays_by_name = {s["name"].lower(): s for s in stays}

    prompt_payload = {
        "day_number": req.day_number,
        "reason": req.reason,
        "trip_budget": plan.budget,
        "month": MONTH_NAMES.get(plan.month, str(plan.month)),
        "current_day": target_day.model_dump(mode="json"),
        "previous_day_town": prev_day.base_town if prev_day else plan.start_city,
        "next_day_town": next_day.base_town if next_day else None,
        "live_weather": live_weather,
        "candidate_places": places,
        "candidate_stays": stays,
    }
    raw = await llm.generate_json(
        REPLAN_DAY_SYSTEM_PROMPT,
        f"Re-plan Context:\n{json.dumps(prompt_payload, ensure_ascii=False)}",
    )
    tools_used.append("generate_json(gemini_replan)")

    # 3. Ground updated activities back to PostgreSQL fees & coordinates
    activities: list[DayActivity] = []
    for act in raw.get("activities") or []:
        slug = act.get("place_slug")
        db_place = places_by_slug.get(slug) if isinstance(slug, str) else None
        activities.append(
            DayActivity(
                time_of_day=str(act.get("time_of_day") or "Morning"),
                place_slug=db_place["slug"] if db_place else None,
                place_name=db_place["name"] if db_place else str(act.get("place_name", "Local Experience")),
                summary=str(act.get("summary") or (db_place["short_description"] if db_place else "")),
                entry_fee_usd=float(db_place["entry_fee_foreign_usd"]) if db_place else 0.0,
                duration_hours=float(
                    act.get("duration_hours")
                    or (db_place["recommended_duration_hours"] if db_place else 2.0)
                ),
                latitude=db_place["latitude"] if db_place else (coords[0] if coords else None),
                longitude=db_place["longitude"] if db_place else (coords[1] if coords else None),
            )
        )
    if not activities:
        activities = list(target_day.activities)

    # 4. Preserve or re-match overnight stay
    needs_stay = (plan.days == 1) or (req.day_number < plan.days)
    stay_obj: DayStay | None = target_day.stay if needs_stay else None
    raw_stay_name = raw.get("stay_name")
    if needs_stay and isinstance(raw_stay_name, str) and raw_stay_name.strip():
        matched = stays_by_name.get(raw_stay_name.strip().lower())
        if matched:
            stay_obj = DayStay(
                name=matched["name"],
                town=matched["town"],
                stay_type=matched["stay_type"],
                budget_tier=matched["budget_tier"],
                price_per_night_usd=float(matched["price_per_night_usd"]),
                source=matched.get("source", "tour_sri_db"),
                latitude=matched.get("latitude"),
                longitude=matched.get("longitude"),
                check_live_prices_url=matched["check_live_prices_url"],
            )

    updated_day = ItineraryDay(
        day=req.day_number,
        title=str(raw.get("title") or target_day.title),
        base_town=str(raw.get("base_town") or target_day.base_town),
        region_name=str(raw.get("region_name") or target_day.region_name),
        travel_note=str(raw.get("travel_note") or target_day.travel_note),
        travel_minutes=max(0, int(raw.get("travel_minutes", target_day.travel_minutes) or 0)),
        travel_cost_lkr=max(0, int(raw.get("travel_cost_lkr", target_day.travel_cost_lkr) or 0)),
        activities=activities,
        stay=stay_obj,
        food_suggestion=str(raw.get("food_suggestion") or target_day.food_suggestion),
        culture_tip=str(raw.get("culture_tip") or target_day.culture_tip),
        rainy_day_backup=str(raw.get("rainy_day_backup") or target_day.rainy_day_backup),
    )

    new_itinerary = list(plan.itinerary)
    new_itinerary[target_idx] = updated_day

    # 5. Deterministic budget recalculation + observability trace entry
    new_budget = compute_budget_breakdown(new_itinerary, plan.days, plan.budget)
    tools_used.append("compute_budget_breakdown")

    new_trace = list(plan.agent_trace)
    new_trace.append(
        AgentTraceStep(
            agent="Event-Driven Re-Planner Agent",
            action=f"Re-planned Day {req.day_number} ({updated_day.base_town})",
            summary=(
                f"Adapted Day {req.day_number} for '{req.reason}'. "
                f"Updated total estimate: ${new_budget.total_usd:,.0f} USD (~LKR {new_budget.total_lkr:,})."
            ),
            tools_called=tools_used,
        )
    )

    return plan.model_copy(
        update={
            "itinerary": new_itinerary,
            "budget_breakdown": new_budget,
            "agent_trace": new_trace,
            "revisions": plan.revisions + 1,
        }
    )


async def check_itinerary_live_weather(
    itinerary_id: int,
    plan: TripPlanResponse,
) -> ItineraryWeatherCheckOut:
    """Proactively inspect live Open-Meteo weather across every day of a saved itinerary."""
    day_coords: list[tuple[ItineraryDay, tuple[float, float] | None]] = [
        (d, _day_coordinates(d)) for d in plan.itinerary
    ]

    async def _fetch(day: ItineraryDay, coords: tuple[float, float] | None) -> DayWeatherAlert:
        if coords is None:
            return DayWeatherAlert(
                day=day.day,
                base_town=day.base_town,
                region_name=day.region_name,
                available=False,
                rain_risk=False,
                alert_message="No GPS coordinates available for this day.",
            )
        w = await planner_tools.get_weather_for_stop(coords[0], coords[1])
        if not w.get("available"):
            return DayWeatherAlert(
                day=day.day,
                base_town=day.base_town,
                region_name=day.region_name,
                available=False,
                rain_risk=False,
                alert_message="Live weather temporarily unavailable.",
            )

        temp = float(w["temperature_c"])
        condition = str(w["condition"])
        rain_risk = bool(w.get("rain_risk"))
        if rain_risk:
            msg = f"Rain alert in {day.base_town}: {condition}, {round(temp)}°C."
            action = (
                f"Rain detected ({condition}, {round(temp)}°C) in {day.base_town} — "
                "swap outdoor climbs or safaris for sheltered cultural sites, tea factories, or museums."
            )
        elif temp >= 32:
            msg = f"Hot weather in {day.base_town}: {condition}, {round(temp)}°C — schedule outdoor stops early."
            action = None
        else:
            msg = f"Good travel conditions in {day.base_town}: {condition}, {round(temp)}°C."
            action = None

        return DayWeatherAlert(
            day=day.day,
            base_town=day.base_town,
            region_name=day.region_name,
            available=True,
            temperature_c=temp,
            condition=condition,
            rain_risk=rain_risk,
            alert_message=msg,
            recommended_action=action,
        )

    day_alerts = await asyncio.gather(*[_fetch(d, c) for d, c in day_coords])
    rain_count = sum(1 for item in day_alerts if item.rain_risk)
    return ItineraryWeatherCheckOut(
        itinerary_id=itinerary_id,
        checked_days=len(day_alerts),
        rain_alert_count=rain_count,
        days=list(day_alerts),
    )
