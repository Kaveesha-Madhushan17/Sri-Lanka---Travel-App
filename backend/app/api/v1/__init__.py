"""Version 1 of the API. All routers are collected here under /api/v1."""

from fastapi import APIRouter

from app.api.v1.routers import (
    admin,
    auth,
    chat,
    favourites,
    health,
    lens,
    mcp,
    places,
    planning,
    practical,
    taxonomy,
    toolkit,
    weather,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(places.router)
api_router.include_router(taxonomy.router)
api_router.include_router(practical.router)
api_router.include_router(weather.router)
api_router.include_router(auth.router)
api_router.include_router(favourites.router)
api_router.include_router(admin.router)
api_router.include_router(chat.router)
api_router.include_router(planning.router)
api_router.include_router(lens.router)
api_router.include_router(toolkit.router)
api_router.include_router(mcp.router)
