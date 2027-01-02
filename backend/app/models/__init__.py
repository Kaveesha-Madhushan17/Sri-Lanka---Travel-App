"""Import every model here so Base.metadata knows about all tables
(Alembic and the test setup import this package)."""

from app.models.content import Category, Image, Place, Region, place_categories
from app.models.knowledge import KnowledgeChunk
from app.models.observability import AITrace
from app.models.planning import Accommodation, Itinerary
from app.models.practical import Article, Food, TravelRoute
from app.models.users import Favourite, RefreshToken, User

__all__ = [
    "AITrace",
    "Accommodation",
    "Article",
    "Category",
    "Favourite",
    "Food",
    "Image",
    "Itinerary",
    "KnowledgeChunk",
    "Place",
    "Region",
    "TravelRoute",
    "User",
    "place_categories",
]
