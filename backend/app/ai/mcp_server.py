"""Tour Sri MCP Server — Model Context Protocol (JSON-RPC 2.0) over BOTH stdio and HTTP.

Exposes Tour Sri's verified PostgreSQL Sri Lanka travel knowledge, live Open-Meteo weather,
and Tuk-Tuk fare estimator as standard MCP Tools & Resources so any MCP-compatible AI host
(Claude Desktop, Cursor, Antigravity, VS Code) can query verified Sri Lanka data directly!

Run as a standard stdio MCP server:
    python -m app.ai.mcp_server
Or via Docker from any local MCP client:
    docker compose exec -i backend python -m app.ai.mcp_server
"""

import asyncio
import json
import sys
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.session import SessionLocal
from app.models import Accommodation, Region
from app.services import content_service, practical_service, weather_service
from app.services.observability_service import record_ai_trace

MCP_PROTOCOL_VERSION = "2025-03-26"
MCP_SERVER_INFO = {
    "name": "tour-sri-mcp",
    "version": "1.0.0",
    "description": "Verified Sri Lanka tourism data, live weather, routes, stays & fare tools",
}

MCP_TOOLS: list[dict[str, Any]] = [
    {
        "name": "search_sri_lanka_places",
        "description": (
            "Search verified Sri Lanka destinations using PostgreSQL full-text search and "
            "optional category, region, or monsoon travel month (1-12) filters."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "q": {"type": "string", "description": "Search keywords (e.g. whales, surf, unesco)"},
                "category": {"type": "string", "description": "Category slug (beach, nature, wildlife, culture-heritage, hiking, city)"},
                "region": {"type": "string", "description": "Region slug (south-coast, east-coast, hill-country, cultural-triangle, west-coast, north)"},
                "month": {"type": "integer", "minimum": 1, "maximum": 12, "description": "Travel month 1-12 for monsoon filtering"},
                "limit": {"type": "integer", "minimum": 1, "maximum": 20, "default": 6},
            },
        },
    },
    {
        "name": "get_place_guide",
        "description": (
            "Fetch full verified details for a Sri Lanka destination by slug: exact foreign USD & "
            "local LKR entry fees, best time to visit, GPS coordinates, and traveller tips."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "slug": {"type": "string", "description": "Place slug, e.g. 'sigiriya', 'ella', 'galle-fort'"},
            },
            "required": ["slug"],
        },
    },
    {
        "name": "get_live_weather",
        "description": "Get live cached Open-Meteo weather conditions for Sri Lanka GPS coordinates.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "latitude": {"type": "number", "minimum": -90, "maximum": 90},
                "longitude": {"type": "number", "minimum": -180, "maximum": 180},
            },
            "required": ["latitude", "longitude"],
        },
    },
    {
        "name": "find_travel_routes",
        "description": "Look up verified intercity Sri Lanka transport routes (train, bus, car, tuk) with duration and LKR fares.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "from_location": {"type": "string", "description": "Origin city (e.g. Colombo, Kandy)"},
                "to_location": {"type": "string", "description": "Destination city (e.g. Ella, Galle)"},
                "mode": {"type": "string", "enum": ["train", "bus", "car", "tuk"]},
            },
        },
    },
    {
        "name": "find_accommodations",
        "description": "Find verified real Sri Lanka hotels, hostels, eco-lodges and boutiques by region, town, or budget tier.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "region": {"type": "string", "description": "Region slug"},
                "town": {"type": "string", "description": "Town name (e.g. Ella, Sigiriya, Galle)"},
                "budget_tier": {"type": "string", "enum": ["low", "medium", "luxury"]},
            },
        },
    },
    {
        "name": "estimate_tuktuk_fare",
        "description": "Estimate a fair Sri Lankan tuk-tuk fare range in LKR & USD to help travellers avoid overcharging.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "distance_km": {"type": "number", "minimum": 0.5, "maximum": 100},
                "waiting_minutes": {"type": "integer", "minimum": 0, "maximum": 120, "default": 0},
                "ride_style": {"type": "string", "enum": ["metered", "street", "hill"], "default": "metered"},
                "night_ride": {"type": "boolean", "default": False},
            },
            "required": ["distance_km"],
        },
    },
]

MCP_RESOURCES: list[dict[str, str]] = [
    {
        "uri": "toursri://regions",
        "name": "Sri Lanka Monsoon & Region Guide",
        "description": "All Sri Lanka travel regions with best monsoon-dry months and GPS coordinates.",
        "mimeType": "application/json",
    },
    {
        "uri": "toursri://emergency-contacts",
        "name": "Sri Lanka Traveller Emergency Contacts",
        "description": "Official Sri Lanka Police, Suwa Seriya free ambulance, and Tourist Police numbers.",
        "mimeType": "application/json",
    },
]


def _jsonrpc_result(req_id: Any, result: dict[str, Any]) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "result": result}


def _jsonrpc_error(req_id: Any, code: int, message: str) -> dict[str, Any]:
    return {"jsonrpc": "2.0", "id": req_id, "error": {"code": code, "message": message}}


async def execute_mcp_tool(
    name: str,
    arguments: dict[str, Any],
    db: AsyncSession,
) -> dict[str, Any]:
    """Execute one verified Tour Sri MCP tool and return structured JSON output."""
    if name == "search_sri_lanka_places":
        limit = max(1, min(int(arguments.get("limit", 6)), 20))
        month_raw = arguments.get("month")
        month = int(month_raw) if month_raw is not None else None
        places, total = await content_service.list_places(
            db,
            q=arguments.get("q"),
            category=arguments.get("category"),
            region=arguments.get("region"),
            month=month,
            limit=limit,
            offset=0,
        )
        return {
            "total_matches": total,
            "places": [
                {
                    "slug": p.slug,
                    "name": p.name,
                    "region": p.region.name,
                    "short_description": p.short_description,
                    "entry_fee_foreign_usd": (
                        float(p.entry_fee_foreign_usd)
                        if p.entry_fee_foreign_usd is not None
                        else None
                    ),
                    "best_time_to_visit": p.best_time_to_visit,
                    "url": f"/destinations/{p.slug}",
                }
                for p in places
            ],
        }

    if name == "get_place_guide":
        slug = str(arguments.get("slug", "")).strip()
        if not slug:
            raise ValueError("Missing required argument: slug")
        place = await content_service.get_place_by_slug(db, slug)
        if place is None:
            raise ValueError(f"Place '{slug}' not found in Tour Sri database")
        return {
            "slug": place.slug,
            "name": place.name,
            "region": place.region.name,
            "best_months": place.region.best_months,
            "short_description": place.short_description,
            "description": place.description,
            "entry_fee_foreign_usd": (
                float(place.entry_fee_foreign_usd)
                if place.entry_fee_foreign_usd is not None
                else None
            ),
            "entry_fee_local_lkr": place.entry_fee_local_lkr,
            "best_time_to_visit": place.best_time_to_visit,
            "recommended_duration_hours": (
                float(place.recommended_duration_hours)
                if place.recommended_duration_hours is not None
                else None
            ),
            "latitude": place.latitude,
            "longitude": place.longitude,
            "tips": place.tips,
            "tags": place.tags,
        }

    if name == "get_live_weather":
        lat = float(arguments["latitude"])
        lng = float(arguments["longitude"])
        w = await weather_service.get_current_weather(lat, lng)
        return w.model_dump(mode="json")

    if name == "find_travel_routes":
        routes = await practical_service.list_routes(
            db,
            mode=arguments.get("mode"),
            from_location=arguments.get("from_location"),
            to_location=arguments.get("to_location"),
        )
        return {
            "count": len(routes),
            "routes": [
                {
                    "from": r.from_location,
                    "to": r.to_location,
                    "mode": r.mode,
                    "duration_minutes": r.duration_minutes,
                    "approx_cost_lkr": r.approx_cost_lkr,
                    "notes": r.notes,
                }
                for r in routes
            ],
        }

    if name == "find_accommodations":
        stmt = (
            select(Accommodation)
            .where(Accommodation.is_published.is_(True))
            .options(selectinload(Accommodation.region))
        )
        if arguments.get("region"):
            stmt = stmt.where(Accommodation.region.has(Region.slug == str(arguments["region"])))
        if arguments.get("town"):
            stmt = stmt.where(Accommodation.town.ilike(str(arguments["town"]).strip()))
        if arguments.get("budget_tier"):
            stmt = stmt.where(Accommodation.budget_tier == str(arguments["budget_tier"]))
        stays = list(
            await db.scalars(
                stmt.order_by(Accommodation.price_per_night_usd, Accommodation.name).limit(10)
            )
        )
        return {
            "count": len(stays),
            "accommodations": [
                {
                    "name": s.name,
                    "town": s.town,
                    "region": s.region.name,
                    "stay_type": s.stay_type,
                    "budget_tier": s.budget_tier,
                    "price_per_night_usd": float(s.price_per_night_usd),
                    "highlights": s.highlights,
                }
                for s in stays
            ],
        }

    if name == "estimate_tuktuk_fare":
        km = float(arguments["distance_km"])
        if km <= 0 or km > 150:
            raise ValueError("distance_km must be between 0.5 and 150")
        wait = max(0, int(arguments.get("waiting_minutes", 0)))
        style = str(arguments.get("ride_style", "metered"))
        night = bool(arguments.get("night_ride", False))
        per_km = 95 if style == "metered" else 135 if style == "hill" else 120
        base = 110 + max(0.0, km - 1.0) * per_km + wait * 10
        mult = 1.2 if night else 1.0
        fair_low = int(round((base * mult) / 50.0) * 50)
        fair_high = int(round((fair_low * 1.25 + 50) / 50.0) * 50)
        return {
            "distance_km": km,
            "ride_style": style,
            "night_ride": night,
            "fair_lkr_low": fair_low,
            "fair_lkr_high": fair_high,
            "approx_usd_low": round(fair_low / 300.0, 2),
            "approx_usd_high": round(fair_high / 300.0, 2),
            "sinhala_meter_phrase": "කරුණාකර මීටරේ දාන්න (Ka-ru-na-ka-ra mee-ta-ray daan-na)",
        }

    raise KeyError(f"Unknown MCP tool: {name}")


async def read_mcp_resource(uri: str, db: AsyncSession) -> dict[str, Any]:
    if uri == "toursri://regions":
        regions = await content_service.list_regions(db)
        data = [
            {
                "slug": r.slug,
                "name": r.name,
                "province": r.province,
                "best_months": r.best_months,
                "latitude": r.latitude,
                "longitude": r.longitude,
            }
            for r in regions
        ]
        return {
            "contents": [
                {
                    "uri": uri,
                    "mimeType": "application/json",
                    "text": json.dumps(data, ensure_ascii=False, indent=2),
                }
            ]
        }

    if uri == "toursri://emergency-contacts":
        contacts = {
            "police_emergency": "119",
            "suwa_seriya_free_ambulance": "1990",
            "tourist_police": "1912",
            "fire_and_rescue": "110",
            "sri_lanka_tourism_hotline": "1912",
        }
        return {
            "contents": [
                {
                    "uri": uri,
                    "mimeType": "application/json",
                    "text": json.dumps(contacts, indent=2),
                }
            ]
        }

    raise KeyError(f"Unknown MCP resource URI: {uri}")


async def handle_mcp_jsonrpc(payload: dict[str, Any], db: AsyncSession) -> dict[str, Any] | None:
    """Process one MCP JSON-RPC 2.0 request and return a JSON-RPC response (or None for notifications)."""
    if not isinstance(payload, dict) or payload.get("jsonrpc") != "2.0" or "method" not in payload:
        return _jsonrpc_error(payload.get("id") if isinstance(payload, dict) else None, -32600, "Invalid JSON-RPC 2.0 request")

    req_id = payload.get("id")
    method = str(payload["method"])
    params = payload.get("params") or {}

    # JSON-RPC notifications have no `id` and expect no response body.
    if method.startswith("notifications/"):
        return None

    if method == "initialize":
        return _jsonrpc_result(
            req_id,
            {
                "protocolVersion": MCP_PROTOCOL_VERSION,
                "capabilities": {
                    "tools": {"listChanged": False},
                    "resources": {"subscribe": False, "listChanged": False},
                },
                "serverInfo": MCP_SERVER_INFO,
            },
        )

    if method == "ping":
        return _jsonrpc_result(req_id, {})

    if method == "tools/list":
        return _jsonrpc_result(req_id, {"tools": MCP_TOOLS})

    if method == "resources/list":
        return _jsonrpc_result(req_id, {"resources": MCP_RESOURCES})

    if method == "resources/read":
        uri = str(params.get("uri", ""))
        try:
            res = await read_mcp_resource(uri, db)
            return _jsonrpc_result(req_id, res)
        except KeyError as exc:
            return _jsonrpc_error(req_id, -32602, str(exc))

    if method == "tools/call":
        tool_name = str(params.get("name", ""))
        arguments = params.get("arguments") or {}
        started = time.perf_counter()
        try:
            tool_output = await execute_mcp_tool(tool_name, arguments, db)
            rendered = json.dumps(tool_output, ensure_ascii=False, indent=2)
            await record_ai_trace(
                db,
                endpoint="mcp_tool",
                model="mcp-local",
                mode=f"mcp:{tool_name}",
                status="ok",
                latency_ms=int((time.perf_counter() - started) * 1000),
                input_text=f"{tool_name}({json.dumps(arguments, ensure_ascii=False)})",
                output_text=rendered,
                metadata={"tool_name": tool_name},
            )
            return _jsonrpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": rendered}],
                    "isError": False,
                },
            )
        except KeyError as exc:
            return _jsonrpc_error(req_id, -32601, str(exc))
        except (ValueError, KeyError, TypeError) as exc:
            await record_ai_trace(
                db,
                endpoint="mcp_tool",
                model="mcp-local",
                mode=f"mcp:{tool_name}",
                status="error",
                latency_ms=int((time.perf_counter() - started) * 1000),
                input_text=f"{tool_name}({json.dumps(arguments, ensure_ascii=False)})",
                error_message=str(exc),
                metadata={"tool_name": tool_name},
            )
            return _jsonrpc_result(
                req_id,
                {
                    "content": [{"type": "text", "text": f"Tool error: {exc}"}],
                    "isError": True,
                },
            )
        except Exception as exc:
            await record_ai_trace(
                db,
                endpoint="mcp_tool",
                model="mcp-local",
                mode=f"mcp:{tool_name}",
                status="error",
                latency_ms=int((time.perf_counter() - started) * 1000),
                input_text=f"{tool_name}({json.dumps(arguments, ensure_ascii=False)})",
                error_message=str(exc),
                metadata={"tool_name": tool_name},
            )
            return _jsonrpc_error(req_id, -32603, f"Internal MCP tool error: {type(exc).__name__}")

    return _jsonrpc_error(req_id, -32601, f"Method not found: {method}")


async def _run_stdio_loop() -> None:
    """Stdio transport loop for local MCP hosts (Claude Desktop, Cursor, Antigravity)."""
    loop = asyncio.get_running_loop()
    while True:
        raw_line = await loop.run_in_executor(None, sys.stdin.readline)
        if not raw_line:
            break
        line = raw_line.strip()
        if not line:
            continue
        try:
            payload = json.loads(line)
        except json.JSONDecodeError:
            err = _jsonrpc_error(None, -32700, "Parse error: invalid JSON")
            sys.stdout.write(json.dumps(err) + "\n")
            sys.stdout.flush()
            continue

        async with SessionLocal() as db:
            response = await handle_mcp_jsonrpc(payload, db)

        if response is not None:
            sys.stdout.write(json.dumps(response, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    asyncio.run(_run_stdio_loop())
