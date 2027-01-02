"""Weather endpoint proxying Open-Meteo with in-memory TTL caching."""

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.rate_limit import weather_rate_limiter
from app.schemas import WeatherOut
from app.services.weather_service import WeatherUpstreamError, get_current_weather

router = APIRouter(prefix="/weather", tags=["weather"])


@router.get("", response_model=WeatherOut, dependencies=[Depends(weather_rate_limiter)])
async def get_weather(
    lat: float = Query(..., ge=-90.0, le=90.0, description="Latitude in decimal degrees"),
    lng: float = Query(..., ge=-180.0, le=180.0, description="Longitude in decimal degrees"),
) -> WeatherOut:
    try:
        return await get_current_weather(lat, lng)
    except WeatherUpstreamError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc
