"""bAUTO public customer API: home, master data, vehicle discovery, details, compare, dealers."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import and_, func, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.deps import get_current_customer
from core.models import (
    AutoBanner, AutoBrand, AutoFavourite, Customer, AutoCategory, AutoFeature, AutoModel, AutoPartnerProfile, AutoVehicle, ImmoLocation, Partner,
)
from core.models.auto import AUTO_PUBLIC_STATUSES

router = APIRouter(prefix="/auto", tags=["auto"])

num = lambda v: float(v) if v is not None else None  # noqa: E731
# FR/EN search words → structured filters, so "voiture occasion" or "SUV Abidjan" work.
SYNONYMS = {
    "occasion": ("condition", "used"), "used": ("condition", "used"), "neuf": ("condition", "new"), "neuve": ("condition", "new"), "new": ("condition", "new"),
    "certifie": ("condition", "certified"), "certified": ("condition", "certified"), "diesel": ("fuel_type", "diesel"), "essence": ("fuel_type", "petrol"),
    "petrol": ("fuel_type", "petrol"), "hybride": ("fuel_type", "hybrid"), "hybrid": ("fuel_type", "hybrid"), "electrique": ("fuel_type", "electric"),
    "electric": ("fuel_type", "electric"), "automatique": ("transmission", "automatic"), "automatic": ("transmission", "automatic"),
    "manuelle": ("transmission", "manual"), "manual": ("transmission", "manual"),
    "suv": ("body_type", "suv"), "4x4": ("body_type", "suv"), "berline": ("body_type", "sedan"), "sedan": ("body_type", "sedan"),
    "citadine": ("body_type", "hatchback"), "hatchback": ("body_type", "hatchback"), "pick-up": ("body_type", "pickup"), "pickup": ("body_type", "pickup"),
    "van": ("body_type", "van"), "fourgon": ("body_type", "van"), "monospace": ("body_type", "minivan"), "coupe": ("body_type", "coupe"),
    "cabriolet": ("body_type", "convertible"), "crossover": ("body_type", "crossover"),
}
STOP = {"voiture", "voitures", "car", "cars", "vehicule", "vehicle", "auto", "a", "de", "en", "abidjan", "le", "la", "les"}


def brand_out(b: AutoBrand) -> dict:
    return {"id": b.id, "slug": b.slug, "name": b.name, "logo": b.logo, "is_popular": b.is_popular, "sort_order": b.sort_order, "is_active": b.is_active}


def category_out(c: AutoCategory) -> dict:
    return {"id": c.id, "slug": c.slug, "name_fr": c.name_fr, "name_en": c.name_en, "image": c.image, "sort_order": c.sort_order, "is_active": c.is_active}


def partner_out(p: Optional[AutoPartnerProfile], full: bool = False) -> Optional[dict]:
    if not p:
        return None
    d = {"slug": p.slug, "kind": p.kind, "display_name": p.display_name, "logo": p.logo, "is_verified": p.is_verified, "is_sample": p.is_sample,
         "phone": p.phone, "whatsapp": p.whatsapp, "address_text": p.address_text}
    if full:
        d.update({"bio_fr": p.bio_fr, "bio_en": p.bio_en, "cover": p.cover, "email": p.email, "business_hours": p.business_hours,
                  "specialization": p.specialization, "brands": p.brands, "categories": p.categories, "service_areas": p.service_areas, "website": p.website})
    return d


def vehicle_card(v: AutoVehicle, brand: AutoBrand, model: Optional[AutoModel], loc: Optional[ImmoLocation], prof: Optional[AutoPartnerProfile]) -> dict:
    return {
        "id": v.id, "reference": v.reference, "slug": v.slug, "brand": brand.name, "brand_slug": brand.slug, "model": model.name if model else None,
        "variant": v.variant, "title": " ".join(x for x in (brand.name, model.name if model else None, v.variant) if x),
        "year_manufactured": v.year_manufactured, "year_registered": v.year_registered, "price": num(v.price), "price_type": v.price_type,
        "currency": v.currency, "mileage_km": v.mileage_km, "fuel_type": v.fuel_type, "transmission": v.transmission, "condition": v.condition,
        "body_type": v.body_type, "location": loc.name if loc else None, "image": (v.images or [None])[0], "is_featured": v.is_featured,
        "is_certified": v.condition == "certified" and v.inspection_source == "certified", "status": v.status, "is_sample": v.is_sample,
        "partner": partner_out(prof), "published_at": v.published_at.isoformat() if v.published_at else None,
    }


def base_any():
    return (select(AutoVehicle, AutoBrand, AutoModel, ImmoLocation, AutoPartnerProfile)
            .join(AutoBrand, AutoBrand.id == AutoVehicle.brand_id)
            .outerjoin(AutoModel, AutoModel.id == AutoVehicle.model_id)
            .outerjoin(ImmoLocation, ImmoLocation.id == AutoVehicle.location_id)
            .outerjoin(AutoPartnerProfile, AutoPartnerProfile.partner_id == AutoVehicle.partner_id))


def _base():
    return (base_any().join(Partner, and_(Partner.id == AutoVehicle.partner_id, Partner.is_active.is_(True)))
            .where(AutoVehicle.status.in_(AUTO_PUBLIC_STATUSES)))


async def _cards(session: AsyncSession, stmt) -> list[dict]:
    return [vehicle_card(*row) for row in (await session.execute(stmt)).all()]


@router.get("/home")
async def home(session: AsyncSession = Depends(get_session)):
    banners = (await session.execute(select(AutoBanner).where(AutoBanner.is_active.is_(True)).order_by(AutoBanner.sort_order))).scalars().all()
    cats = (await session.execute(select(AutoCategory).where(AutoCategory.is_active.is_(True)).order_by(AutoCategory.sort_order))).scalars().all()
    brands = (await session.execute(select(AutoBrand).where(AutoBrand.is_active.is_(True), AutoBrand.is_popular.is_(True)).order_by(AutoBrand.sort_order))).scalars().all()
    partners = (await session.execute(select(AutoPartnerProfile).join(Partner, Partner.id == AutoPartnerProfile.partner_id)
                                      .where(Partner.is_active.is_(True), AutoPartnerProfile.is_verified.is_(True))
                                      .order_by(AutoPartnerProfile.is_featured.desc(), AutoPartnerProfile.display_name).limit(8))).scalars().all()
    return {
        "banners": [{k: getattr(b, k) for k in ("id", "title_fr", "title_en", "subtitle_fr", "subtitle_en", "image", "cta_fr", "cta_en", "cta_url")} for b in banners],
        "categories": [category_out(c) for c in cats],
        "brands": [brand_out(b) for b in brands],
        "featured": await _cards(session, _base().where(AutoVehicle.is_featured.is_(True)).order_by(AutoVehicle.published_at.desc()).limit(10)),
        "latest": await _cards(session, _base().order_by(AutoVehicle.published_at.desc()).limit(10)),
        "certified": await _cards(session, _base().where(AutoVehicle.condition == "certified", AutoVehicle.inspection_source == "certified").limit(10)),
        "partners": [partner_out(p) for p in partners],
    }


@router.get("/categories")
async def categories(session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(AutoCategory).where(AutoCategory.is_active.is_(True)).order_by(AutoCategory.sort_order))).scalars()
    return [category_out(c) for c in rows]


@router.get("/brands")
async def brands(session: AsyncSession = Depends(get_session)):
    bs = (await session.execute(select(AutoBrand).where(AutoBrand.is_active.is_(True)).order_by(AutoBrand.sort_order))).scalars().all()
    ms = (await session.execute(select(AutoModel).where(AutoModel.is_active.is_(True)).order_by(AutoModel.sort_order))).scalars().all()
    by = {}
    for m in ms:
        by.setdefault(m.brand_id, []).append({"id": m.id, "slug": m.slug, "name": m.name, "variants": m.variants})
    return [{**brand_out(b), "models": by.get(b.id, [])} for b in bs]


@router.get("/features")
async def features(session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(AutoFeature).where(AutoFeature.is_active.is_(True)).order_by(AutoFeature.sort_order))).scalars()
    return [{"slug": f.slug, "name_fr": f.name_fr, "name_en": f.name_en} for f in rows]


def _apply_text(stmt, q: str, filters: dict):
    words = []
    for w in q.lower().replace(",", " ").split():
        w2 = w.replace("é", "e").replace("è", "e")
        if w2 in SYNONYMS:
            k, v = SYNONYMS[w2]
            filters.setdefault(k, v)
        elif w2 not in STOP:
            words.append(w)
    for w in words:
        like = f"%{w}%"
        stmt = stmt.where(or_(AutoBrand.name.ilike(like), AutoModel.name.ilike(like), AutoVehicle.variant.ilike(like),
                              AutoVehicle.reference.ilike(like), ImmoLocation.name.ilike(like), AutoPartnerProfile.display_name.ilike(like),
                              func.similarity(AutoBrand.name, w) > 0.35, func.similarity(AutoModel.name, w) > 0.35))
    return stmt


SORTS = {
    "latest": [AutoVehicle.published_at.desc()], "price_asc": [AutoVehicle.price.asc().nulls_last()], "price_desc": [AutoVehicle.price.desc().nulls_last()],
    "mileage": [AutoVehicle.mileage_km.asc().nulls_last()], "year": [AutoVehicle.year_manufactured.desc().nulls_last()],
}


@router.get("/vehicles")
async def search(
    q: Optional[str] = None, brand: Optional[str] = None, model: Optional[str] = None, category: Optional[str] = None,
    condition: Optional[str] = None, body_type: Optional[str] = None, fuel_type: Optional[str] = None, transmission: Optional[str] = None,
    location: Optional[str] = None, partner: Optional[str] = None, min_price: Optional[float] = None, max_price: Optional[float] = None,
    min_year: Optional[int] = None, max_year: Optional[int] = None, max_km: Optional[int] = None, colour: Optional[str] = None,
    min_seats: Optional[int] = None, max_owners: Optional[int] = None, warranty: Optional[bool] = None, inspected: Optional[bool] = None,
    sort: str = "latest", page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=60), session: AsyncSession = Depends(get_session),
):
    stmt = _base()
    f = {"condition": condition, "fuel_type": fuel_type, "transmission": transmission, "body_type": body_type}
    f = {k: v for k, v in f.items() if v}
    if q:
        stmt = _apply_text(stmt, q, f)
    for k, v in f.items():
        stmt = stmt.where(getattr(AutoVehicle, k) == v)
    if brand:
        stmt = stmt.where(AutoBrand.slug == brand)
    if model:
        stmt = stmt.where(AutoModel.slug == model)
    if category:
        stmt = stmt.where(AutoVehicle.category_id.in_(select(AutoCategory.id).where(AutoCategory.slug == category)))
    if location:
        sub = select(ImmoLocation.id).where(or_(ImmoLocation.slug == location, ImmoLocation.parent_id.in_(select(ImmoLocation.id).where(ImmoLocation.slug == location))))
        stmt = stmt.where(AutoVehicle.location_id.in_(sub))
    if partner:
        stmt = stmt.where(AutoPartnerProfile.slug == partner)
    # Price-on-request vehicles have no price: numeric price filters exclude them instead of treating them as 0.
    if min_price is not None:
        stmt = stmt.where(AutoVehicle.price >= min_price)
    if max_price is not None:
        stmt = stmt.where(AutoVehicle.price <= max_price)
    if min_year:
        stmt = stmt.where(AutoVehicle.year_manufactured >= min_year)
    if max_year:
        stmt = stmt.where(AutoVehicle.year_manufactured <= max_year)
    if max_km is not None:
        stmt = stmt.where(AutoVehicle.mileage_km <= max_km)
    if colour:
        stmt = stmt.where(AutoVehicle.colour.ilike(colour))
    if min_seats:
        stmt = stmt.where(AutoVehicle.seats >= min_seats)
    if max_owners is not None:
        stmt = stmt.where(AutoVehicle.previous_owners <= max_owners)
    if warranty:
        stmt = stmt.where(or_(AutoVehicle.warranty_months > 0, AutoVehicle.warranty_text.isnot(None)))
    if inspected:
        stmt = stmt.where(AutoVehicle.inspection_source.in_(("report", "certified")))
    total = (await session.execute(select(func.count()).select_from(stmt.subquery()))).scalar_one()
    stmt = stmt.order_by(*SORTS.get(sort, SORTS["latest"]), AutoVehicle.id).offset((page - 1) * page_size).limit(page_size)
    return {"items": await _cards(session, stmt), "total": total, "page": page, "page_size": page_size, "applied": f}


async def _detail(session: AsyncSession, row) -> dict:
    v, brand, model, loc, prof = row
    feats = (await session.execute(select(AutoFeature).where(AutoFeature.slug.in_(v.features)))).scalars().all() if v.features else []
    cat = await session.get(AutoCategory, v.category_id) if v.category_id else None
    insp = v.inspection or {}
    return {
        **vehicle_card(v, brand, model, loc, prof), "images": v.images, "video_url": v.video_url, "category": category_out(cat) if cat else None,
        "colour": v.colour, "engine_cc": v.engine_cc, "power_hp": v.power_hp, "fuel_l_100km": num(v.fuel_l_100km), "seats": v.seats, "doors": v.doors,
        "previous_owners": v.previous_owners, "warranty_months": v.warranty_months, "warranty_text": v.warranty_text,
        "service_history": v.service_history, "accident_history": v.accident_history, "description_fr": v.description_fr,
        "description_en": v.description_en, "features": [{"slug": f.slug, "name_fr": f.name_fr, "name_en": f.name_en} for f in feats],
        "inspection_source": v.inspection_source, "inspection": {k: insp.get(k) for k in ("summary", "date", "provider", "checklist") if insp.get(k)},
        "vin_masked": f"•••••{v.vin[-4:]}" if v.vin else None, "partner": partner_out(prof, full=True), "view_count": v.view_count,
        "address_text": v.address_text, "lat": num(v.lat), "lng": num(v.lng),
    }


@router.get("/vehicles/compare")
async def compare(ids: str, session: AsyncSession = Depends(get_session)):
    keys = [k for k in ids.split(",") if k][:4]
    rows = (await session.execute(_base().where(or_(AutoVehicle.id.in_(keys), AutoVehicle.slug.in_(keys))))).all()
    return [await _detail(session, r) for r in rows]


@router.get("/vehicles/{slug}")
async def vehicle(slug: str, session: AsyncSession = Depends(get_session)):
    row = (await session.execute(_base().where(AutoVehicle.slug == slug))).first()
    if not row:
        raise HTTPException(404, "Vehicle not found")
    await session.execute(update(AutoVehicle).where(AutoVehicle.id == row[0].id).values(view_count=AutoVehicle.view_count + 1))
    await session.commit()
    d = await _detail(session, row)
    similar = _base().where(AutoVehicle.id != row[0].id, or_(AutoVehicle.category_id == row[0].category_id, AutoVehicle.brand_id == row[0].brand_id)).limit(6)
    d["similar"] = await _cards(session, similar)
    return d


@router.get("/dealers")
async def dealers(kind: Optional[str] = None, location: Optional[str] = None, brand: Optional[str] = None, category: Optional[str] = None,
                  specialization: Optional[str] = None, verified: Optional[bool] = None, q: Optional[str] = None, session: AsyncSession = Depends(get_session)):
    stmt = select(AutoPartnerProfile).join(Partner, Partner.id == AutoPartnerProfile.partner_id).where(Partner.is_active.is_(True))
    if kind:
        stmt = stmt.where(AutoPartnerProfile.kind == kind)
    if verified:
        stmt = stmt.where(AutoPartnerProfile.is_verified.is_(True))
    if specialization:
        stmt = stmt.where(AutoPartnerProfile.specialization.in_((specialization, "both")))
    if location:
        stmt = stmt.where(AutoPartnerProfile.service_areas.contains([location]))
    if brand:
        stmt = stmt.where(AutoPartnerProfile.brands.contains([brand]))
    if category:
        stmt = stmt.where(AutoPartnerProfile.categories.contains([category]))
    if q:
        stmt = stmt.where(AutoPartnerProfile.display_name.ilike(f"%{q}%"))
    profs = (await session.execute(stmt.order_by(AutoPartnerProfile.is_verified.desc(), AutoPartnerProfile.display_name))).scalars().all()
    counts = dict((await session.execute(select(AutoVehicle.partner_id, func.count()).where(AutoVehicle.status.in_(AUTO_PUBLIC_STATUSES))
                                         .group_by(AutoVehicle.partner_id))).all())
    return [{**partner_out(p, full=True), "active_listings": counts.get(p.partner_id, 0)} for p in profs]


@router.get("/dealers/{slug}")
async def dealer(slug: str, session: AsyncSession = Depends(get_session)):
    row = (await session.execute(select(AutoPartnerProfile, Partner.temp_password_hash).join(Partner, Partner.id == AutoPartnerProfile.partner_id)
                                 .where(AutoPartnerProfile.slug == slug, Partner.is_active.is_(True)))).first()
    if not row:
        raise HTTPException(404, "Dealer not found")
    p, has_login = row
    await session.execute(update(AutoPartnerProfile).where(AutoPartnerProfile.partner_id == p.partner_id).values(view_count=AutoPartnerProfile.view_count + 1))
    await session.commit()
    vehicles = await _cards(session, _base().where(AutoVehicle.partner_id == p.partner_id).order_by(AutoVehicle.published_at.desc()).limit(60))
    return {**partner_out(p, full=True), "vehicles": vehicles, "active_listings": len(vehicles), "accepts_requests": bool(p.is_verified and has_login)}


@router.get("/favourites")
async def my_favourites(c: Customer = Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    ids = select(AutoFavourite.vehicle_id).where(AutoFavourite.customer_id == c.id)
    items = await _cards(session, _base().where(AutoVehicle.id.in_(ids)).order_by(AutoVehicle.published_at.desc()))
    return {"items": items, "ids": [v["id"] for v in items]}


@router.post("/favourites/{vehicle_id}")
async def add_favourite(vehicle_id: str, c: Customer = Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    v = await session.get(AutoVehicle, vehicle_id)
    if not v or v.status not in AUTO_PUBLIC_STATUSES:
        raise HTTPException(404, "Vehicle not found")
    if not (await session.execute(select(AutoFavourite.id).where(AutoFavourite.customer_id == c.id, AutoFavourite.vehicle_id == vehicle_id))).first():
        session.add(AutoFavourite(customer_id=c.id, vehicle_id=vehicle_id))
        try:
            await session.commit()
        except IntegrityError:  # concurrent duplicate add; the unique constraint already holds the row
            await session.rollback()
    return {"ok": True}


@router.delete("/favourites/{vehicle_id}")
async def remove_favourite(vehicle_id: str, c: Customer = Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    fav = (await session.execute(select(AutoFavourite).where(AutoFavourite.customer_id == c.id, AutoFavourite.vehicle_id == vehicle_id))).scalar_one_or_none()
    if fav:
        await session.delete(fav)
        await session.commit()
    return {"ok": True}
