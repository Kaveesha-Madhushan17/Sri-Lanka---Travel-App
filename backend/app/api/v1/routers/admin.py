"""Admin panel CRUD endpoints + Cloudinary image upload.

Every route in this router requires `role == "admin"` via `dependencies=[Depends(require_admin)]`.
"""

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.deps import require_admin
from app.db.session import get_db
from app.models import Article, Category, Food, Image, Place, Region, TravelRoute
from app.schemas import ArticleOut, FoodOut, TravelRouteOut
from app.schemas.auth import (
    AdminPlaceOut,
    ArticleCreateIn,
    ArticleUpdateIn,
    FoodCreateIn,
    FoodUpdateIn,
    ImageOwnerType,
    PlaceCreateIn,
    PlaceUpdateIn,
    RouteCreateIn,
    RouteUpdateIn,
    UploadedImageOut,
)
from app.schemas.observability import AIObservabilitySummaryOut
from app.services import image_service, observability_service

router = APIRouter(
    prefix="/admin",
    tags=["admin"],
    dependencies=[Depends(require_admin)],
)


# -------------------- Places CRUD --------------------


@router.get("/places", response_model=list[AdminPlaceOut])
async def admin_list_places(db: AsyncSession = Depends(get_db)):
    """Includes both published and unpublished places for admin management."""
    result = await db.scalars(
        select(Place).options(selectinload(Place.images)).order_by(Place.name)
    )
    return list(result)


@router.post("/places", response_model=AdminPlaceOut, status_code=201)
async def admin_create_place(body: PlaceCreateIn, db: AsyncSession = Depends(get_db)):
    region = await db.scalar(select(Region).where(Region.id == body.region_id))
    if region is None:
        raise HTTPException(status_code=400, detail="Invalid region_id")

    categories: list[Category] = []
    if body.category_ids:
        categories = list(
            await db.scalars(select(Category).where(Category.id.in_(body.category_ids)))
        )

    data = body.model_dump(exclude={"category_ids"})
    place = Place(**data, categories=categories)
    db.add(place)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Place slug already exists") from exc

    return await db.scalar(
        select(Place).options(selectinload(Place.images)).where(Place.id == place.id)
    )


@router.patch("/places/{place_id}", response_model=AdminPlaceOut)
async def admin_update_place(
    place_id: int,
    body: PlaceUpdateIn,
    db: AsyncSession = Depends(get_db),
):
    place = await db.scalar(
        select(Place)
        .options(selectinload(Place.categories), selectinload(Place.images))
        .where(Place.id == place_id)
    )
    if place is None:
        raise HTTPException(status_code=404, detail="Place not found")

    updates = body.model_dump(exclude_unset=True)
    category_ids = updates.pop("category_ids", None)
    for field, value in updates.items():
        setattr(place, field, value)
    if category_ids is not None:
        place.categories = list(
            await db.scalars(select(Category).where(Category.id.in_(category_ids)))
        )

    await db.commit()
    return await db.scalar(
        select(Place).options(selectinload(Place.images)).where(Place.id == place.id)
    )


@router.delete("/places/{place_id}")
async def admin_delete_place(place_id: int, db: AsyncSession = Depends(get_db)):
    place = await db.scalar(select(Place).where(Place.id == place_id))
    if place is None:
        raise HTTPException(status_code=404, detail="Place not found")
    await db.execute(delete(Image).where(Image.owner_type == "place", Image.owner_id == place_id))
    await db.delete(place)
    await db.commit()
    return {"status": "deleted", "id": place_id}


# -------------------- Foods CRUD --------------------


@router.post("/foods", response_model=FoodOut, status_code=201)
async def admin_create_food(body: FoodCreateIn, db: AsyncSession = Depends(get_db)):
    food = Food(**body.model_dump())
    db.add(food)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Food slug already exists") from exc
    return await db.scalar(select(Food).options(selectinload(Food.images)).where(Food.id == food.id))


@router.patch("/foods/{food_id}", response_model=FoodOut)
async def admin_update_food(food_id: int, body: FoodUpdateIn, db: AsyncSession = Depends(get_db)):
    food = await db.scalar(select(Food).options(selectinload(Food.images)).where(Food.id == food_id))
    if food is None:
        raise HTTPException(status_code=404, detail="Food not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(food, field, value)
    await db.commit()
    return await db.scalar(select(Food).options(selectinload(Food.images)).where(Food.id == food.id))


@router.delete("/foods/{food_id}")
async def admin_delete_food(food_id: int, db: AsyncSession = Depends(get_db)):
    food = await db.scalar(select(Food).where(Food.id == food_id))
    if food is None:
        raise HTTPException(status_code=404, detail="Food not found")
    await db.execute(delete(Image).where(Image.owner_type == "food", Image.owner_id == food_id))
    await db.delete(food)
    await db.commit()
    return {"status": "deleted", "id": food_id}


# -------------------- Articles CRUD --------------------


@router.post("/articles", response_model=ArticleOut, status_code=201)
async def admin_create_article(body: ArticleCreateIn, db: AsyncSession = Depends(get_db)):
    article = Article(**body.model_dump())
    db.add(article)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(status_code=409, detail="Article slug already exists") from exc
    return await db.scalar(
        select(Article).options(selectinload(Article.images)).where(Article.id == article.id)
    )


@router.patch("/articles/{article_id}", response_model=ArticleOut)
async def admin_update_article(
    article_id: int,
    body: ArticleUpdateIn,
    db: AsyncSession = Depends(get_db),
):
    article = await db.scalar(
        select(Article).options(selectinload(Article.images)).where(Article.id == article_id)
    )
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(article, field, value)
    await db.commit()
    return await db.scalar(
        select(Article).options(selectinload(Article.images)).where(Article.id == article.id)
    )


@router.delete("/articles/{article_id}")
async def admin_delete_article(article_id: int, db: AsyncSession = Depends(get_db)):
    article = await db.scalar(select(Article).where(Article.id == article_id))
    if article is None:
        raise HTTPException(status_code=404, detail="Article not found")
    await db.execute(
        delete(Image).where(Image.owner_type == "article", Image.owner_id == article_id)
    )
    await db.delete(article)
    await db.commit()
    return {"status": "deleted", "id": article_id}


# -------------------- Travel Routes CRUD --------------------


@router.post("/routes", response_model=TravelRouteOut, status_code=201)
async def admin_create_route(body: RouteCreateIn, db: AsyncSession = Depends(get_db)):
    route = TravelRoute(**body.model_dump())
    db.add(route)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        raise HTTPException(
            status_code=409,
            detail="A route with the same origin, destination, and mode already exists",
        ) from exc
    await db.refresh(route)
    return route


@router.patch("/routes/{route_id}", response_model=TravelRouteOut)
async def admin_update_route(
    route_id: int,
    body: RouteUpdateIn,
    db: AsyncSession = Depends(get_db),
):
    route = await db.scalar(select(TravelRoute).where(TravelRoute.id == route_id))
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    for field, value in body.model_dump(exclude_unset=True).items():
        setattr(route, field, value)
    await db.commit()
    await db.refresh(route)
    return route


@router.delete("/routes/{route_id}")
async def admin_delete_route(route_id: int, db: AsyncSession = Depends(get_db)):
    route = await db.scalar(select(TravelRoute).where(TravelRoute.id == route_id))
    if route is None:
        raise HTTPException(status_code=404, detail="Route not found")
    await db.delete(route)
    await db.commit()
    return {"status": "deleted", "id": route_id}


# -------------------- Cloudinary Image Upload --------------------


_OWNER_MODELS = {
    "place": Place,
    "food": Food,
    "article": Article,
}


@router.post("/images", response_model=UploadedImageOut, status_code=201)
async def admin_upload_image(
    owner_type: ImageOwnerType = Form(...),
    owner_id: int = Form(...),
    alt_text: str = Form(""),
    replace_existing: bool = Form(True),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    """Upload a real image to Cloudinary via image_service and attach it to a place/food/article."""
    model = _OWNER_MODELS[owner_type]
    owner = await db.scalar(select(model).where(model.id == owner_id))
    if owner is None:
        raise HTTPException(status_code=404, detail=f"{owner_type.title()} not found")

    # Bounded read prevents huge uploads from filling RAM before size validation.
    file_bytes = await file.read(image_service.MAX_IMAGE_BYTES + 1)
    if len(file_bytes) > image_service.MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=413,
            detail="Image exceeds the 5 MB size limit.",
        )
    try:
        uploaded = await image_service.upload_image(
            file_bytes=file_bytes,
            filename=file.filename or f"{owner_type}-{owner_id}.jpg",
            content_type=file.content_type or "",
            folder=f"tour-sri/{owner_type}s",
        )
    except image_service.ImageServiceError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    if replace_existing:
        existing_imgs = list(
            await db.scalars(
                select(Image).where(Image.owner_type == owner_type, Image.owner_id == owner_id)
            )
        )
        for old in existing_imgs:
            if old.cloudinary_public_id:
                await image_service.delete_image(old.cloudinary_public_id)
            await db.delete(old)

    default_alt = getattr(owner, "name", None) or getattr(owner, "title", "")
    image = Image(
        owner_type=owner_type,
        owner_id=owner_id,
        cloudinary_public_id=uploaded.public_id,
        url=uploaded.url,
        alt_text=alt_text.strip() or default_alt,
        sort_order=0,
    )
    db.add(image)
    await db.commit()
    await db.refresh(image)
    return image


# -------------------- Sprint E: AI Observability --------------------


@router.get("/observability", response_model=AIObservabilitySummaryOut)
async def admin_ai_observability(
    limit: int = 30,
    db: AsyncSession = Depends(get_db),
) -> AIObservabilitySummaryOut:
    """Aggregated latency, verified-DB hit-rate, error-rate, token usage & recent AI traces."""
    safe_limit = max(1, min(limit, 100))
    return await observability_service.get_observability_summary(db, recent_limit=safe_limit)
