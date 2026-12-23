"""Import every model here so Base.metadata knows about all tables
(Alembic and the test setup import this package)."""

from app.models.content import Category, Image, Place, Region, place_categories
from app.models.practical import Article, Food, TravelRoute

__all__ = [
    "Article",
    "Category",
    "Food",
    "Image",
    "Place",
    "Region",
    "TravelRoute",
    "place_categories",
]
