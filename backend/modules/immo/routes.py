"""bIMMO public API: categories, locations, property discovery, property details, agencies."""
from __future__ import annotations

import math
from datetime import date
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from sqlalchemy.exc import IntegrityError

from core.deps import get_current_customer, get_optional_customer
from core.models import ImmoAmenity, ImmoCategory, ImmoEnquiry, ImmoFavourite, ImmoLocation, ImmoPartnerProfile, ImmoProperty, Partner
from core.utils.rate_limit import check_rate_limit

from .common import PUBLIC_AVAILABILITY, PUBLIC_STATUSES, category_out, hydrate, location_out, profile_out

router = APIRouter(prefix="/immo", tags=["immo"])

SORTS = {
    "newest": ImmoProperty.published_at.desc().nullslast(),
    "price_asc": ImmoProperty.price.asc(),
    "price_desc": ImmoProperty.price.desc(),
    "featured": ImmoProperty.is_featured.desc(),
}


def _public():
    return [ImmoProperty.status.in_(PUBLIC_STATUSES), ImmoProperty.availability.in_(PUBLIC_AVAILABILITY)]


@router.get("/categories")
async def categories(session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(ImmoCategory).where(ImmoCategory.is_active.is_(True)).order_by(ImmoCategory.sort_order))).scalars()
    return [category_out(c) for c in rows]


@router.get("/amenities")
async def amenities(session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(ImmoAmenity).where(ImmoAmenity.is_active.is_(True)).order_by(ImmoAmenity.sort_order))).scalars()
    return [{"slug": a.slug, "name_fr": a.name_fr, "name_en": a.name_en, "icon": a.icon} for a in rows]


@router.get("/locations")
async def locations(country: str = "CI", popular: bool = False, session: AsyncSession = Depends(get_session)):
    q = select(ImmoLocation).where(ImmoLocation.country == country.upper(), ImmoLocation.is_active.is_(True))
    if popular:
        q = q.where(ImmoLocation.is_popular.is_(True))
    rows = (await session.execute(q.order_by(ImmoLocation.sort_order, ImmoLocation.name))).scalars()
    return [location_out(loc) for loc in rows]


async def _location_ids(session: AsyncSession, slug: str) -> list[str]:
    root = (await session.execute(select(ImmoLocation).where(ImmoLocation.slug == slug))).scalar_one_or_none()
    if not root:
        return []
    ids, frontier = {root.id}, [root.id]
    while frontier:
        frontier = [i for i in (await session.execute(select(ImmoLocation.id).where(ImmoLocation.parent_id.in_(frontier)))).scalars() if i not in ids]
        ids.update(frontier)
    return list(ids)


@router.get("/properties")
async def list_properties(
    country: str = "CI",
    transaction: Optional[str] = Query(None, pattern="^(sale|rent)$"),
    category: Optional[str] = None,
    location: Optional[str] = None,
    q: Optional[str] = Query(None, max_length=100),
    min_price: Optional[float] = None,
    max_price: Optional[float] = None,
    bedrooms: Optional[int] = None,
    furnished: Optional[bool] = None,
    featured: Optional[bool] = None,
    agency: Optional[str] = None,
    lat: Optional[float] = Query(None, ge=-90, le=90),
    lng: Optional[float] = Query(None, ge=-180, le=180),
    radius_km: float = Query(5, ge=1, le=100),
    sort: str = Query("newest", pattern="^(newest|price_asc|price_desc|featured|distance)$"),
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    session: AsyncSession = Depends(get_session),
):
    conds = [*_public(), ImmoProperty.country == country.upper()]
    if transaction:
        conds.append(ImmoProperty.transaction_type == transaction)
    if category:
        conds.append(ImmoProperty.category_id.in_(select(ImmoCategory.id).where(ImmoCategory.slug.in_(category.split(",")))))
    if location:
        conds.append(ImmoProperty.location_id.in_(await _location_ids(session, location) or ["-"]))
    if q:
        like = f"%{q.strip()}%"
        conds.append(or_(ImmoProperty.title_fr.ilike(like), ImmoProperty.title_en.ilike(like),
                         ImmoProperty.reference.ilike(like), ImmoProperty.address_text.ilike(like)))
    if min_price is not None:
        conds.append(ImmoProperty.price >= min_price)
    if max_price is not None:
        conds.append(ImmoProperty.price <= max_price)
    if bedrooms is not None:
        conds.append(ImmoProperty.bedrooms >= bedrooms)
    if furnished is not None:
        conds.append(ImmoProperty.furnished.is_(furnished))
    if featured:
        conds.append(ImmoProperty.is_featured.is_(True))
    if agency:
        conds.append(ImmoProperty.partner_id.in_(select(ImmoPartnerProfile.partner_id).where(ImmoPartnerProfile.slug == agency)))
    if (lat is None) != (lng is None):
        raise HTTPException(422, "lat and lng must be sent together")
    if lat is None:
        if sort == "distance":
            sort = "newest"
        total = (await session.execute(select(func.count()).select_from(ImmoProperty).where(*conds))).scalar_one()
        rows = list((await session.execute(
            select(ImmoProperty).where(*conds).order_by(SORTS[sort], ImmoProperty.id).limit(limit).offset(offset)
        )).scalars())
        return {"items": await hydrate(session, rows), "total": total, "limit": limit, "offset": offset}

    dist = _distance_km(lat, lng)
    conds.append(ImmoProperty.lat.is_not(None))
    order = (dist, ImmoProperty.id) if sort == "distance" else (SORTS[sort], ImmoProperty.id)
    near = [*conds, dist <= radius_km]
    total = (await session.execute(select(func.count()).select_from(ImmoProperty).where(*near))).scalar_one()
    fallback = total == 0
    if fallback:  # nothing inside the radius: show the closest listings instead
        near, order, limit, offset = conds, (dist, ImmoProperty.id), min(limit, 6), 0
    res = (await session.execute(select(ImmoProperty, dist).where(*near).order_by(*order).limit(limit).offset(offset))).all()
    items = await hydrate(session, [r[0] for r in res])
    for it, (p, d) in zip(items, res):
        it["distance_km"] = round(float(d), 1) if p.show_exact_location else max(0.5, round(float(d) * 2) / 2)
    return {"items": items, "total": len(items) if fallback else total, "limit": limit, "offset": offset,
            "nearest_fallback": fallback, "radius_km": radius_km}


def _distance_km(lat: float, lng: float):
    plat, plng = func.radians(ImmoProperty.lat), func.radians(ImmoProperty.lng)
    rlat, rlng = math.radians(lat), math.radians(lng)
    a = func.power(func.sin((plat - rlat) / 2), 2) + math.cos(rlat) * func.cos(plat) * func.power(func.sin((plng - rlng) / 2), 2)
    return 6371.0 * 2 * func.asin(func.sqrt(func.least(1.0, a)))


@router.get("/properties/{slug}")
async def property_detail(slug: str, session: AsyncSession = Depends(get_session)):
    p = (await session.execute(select(ImmoProperty).where(or_(ImmoProperty.slug == slug, ImmoProperty.id == slug), *_public()))).scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Property not found")
    await session.execute(update(ImmoProperty).where(ImmoProperty.id == p.id).values(view_count=ImmoProperty.view_count + 1))
    await session.commit()
    return (await hydrate(session, [p], full=True))[0]


async def _agency_extras(session: AsyncSession, profs: list[ImmoPartnerProfile]) -> dict[str, dict]:
    from .owner_routes import rating_map
    ratings = await rating_map(session)
    slugs = {s for p in profs for s in (p.service_areas or [])}
    locs = {l.slug: l.name for l in (await session.execute(select(ImmoLocation).where(ImmoLocation.slug.in_(slugs or {""})))).scalars()}
    return {p.partner_id: {"rating": ratings.get(p.partner_id, (None, 0))[0], "review_count": ratings.get(p.partner_id, (None, 0))[1],
                           "service_areas": [{"slug": s, "name": locs[s]} for s in (p.service_areas or []) if s in locs],
                           "specializations": p.specializations or []} for p in profs}


@router.get("/agencies")
async def agencies(location: Optional[str] = None, category: Optional[str] = None, q: Optional[str] = Query(None, max_length=100),
                   session: AsyncSession = Depends(get_session)):
    counts = dict((await session.execute(
        select(ImmoProperty.partner_id, func.count()).where(*_public()).group_by(ImmoProperty.partner_id)
    )).all())
    rows = [a for a in (await session.execute(select(ImmoPartnerProfile).join(Partner, Partner.id == ImmoPartnerProfile.partner_id)
                                              .where(Partner.is_active.is_(True)).order_by(ImmoPartnerProfile.is_verified.desc(), ImmoPartnerProfile.display_name))).scalars()
            if counts.get(a.partner_id) or (a.is_verified and not a.is_sample)]
    if q:
        rows = [a for a in rows if q.lower() in a.display_name.lower()]
    if location:
        loc = (await session.execute(select(ImmoLocation).where(ImmoLocation.slug == location))).scalar_one_or_none()
        if not loc:
            return []
        ids = [loc.id] + [i for (i,) in (await session.execute(select(ImmoLocation.id).where(ImmoLocation.parent_id == loc.id))).all()]
        slugs = {location} | {s for (s,) in (await session.execute(select(ImmoLocation.slug).where(ImmoLocation.id.in_(ids)))).all()}
        if loc.parent_id:
            parent = await session.get(ImmoLocation, loc.parent_id)
            slugs.add(parent.slug)
        active = {pid for (pid,) in (await session.execute(select(ImmoProperty.partner_id).where(*_public(), ImmoProperty.location_id.in_(ids)).distinct())).all()}
        rows = [a for a in rows if a.partner_id in active or slugs & set(a.service_areas or [])]
    if category:
        active = {pid for (pid,) in (await session.execute(select(ImmoProperty.partner_id).join(ImmoCategory, ImmoCategory.id == ImmoProperty.category_id)
                                                          .where(*_public(), ImmoCategory.slug == category).distinct())).all()}
        rows = [a for a in rows if a.partner_id in active or category in (a.specializations or [])]
    extra = await _agency_extras(session, rows)
    return [{**profile_out(a), **extra[a.partner_id], "active_listings": counts.get(a.partner_id, 0)} for a in rows]


@router.get("/agencies/{slug}")
async def agency_detail(slug: str, session: AsyncSession = Depends(get_session)):
    a = (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.slug == slug))).scalar_one_or_none()
    if not a:
        raise HTTPException(404, "Agency not found")
    rows = list((await session.execute(
        select(ImmoProperty).where(ImmoProperty.partner_id == a.partner_id, *_public()).order_by(ImmoProperty.published_at.desc().nullslast()).limit(30)
    )).scalars())
    extra = (await _agency_extras(session, [a]))[a.partner_id]
    return {**profile_out(a), **extra, "properties": await hydrate(session, rows)}


class EnquiryIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=40)
    email: Optional[EmailStr] = None
    message: str = Field(..., min_length=10, max_length=2000)
    wants_visit: bool = False
    preferred_date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    source: str = Field("web", pattern="^(web|app)$")

    @field_validator("phone")
    @classmethod
    def _phone(cls, v):
        if len("".join(ch for ch in v if ch.isdigit())) < 8:
            raise ValueError("Enter a valid phone number")
        return v.strip()


@router.post("/properties/{slug}/enquiries", status_code=201)
async def create_enquiry(slug: str, body: EnquiryIn, request: Request, session: AsyncSession = Depends(get_session),
                         customer=Depends(get_optional_customer)):
    check_rate_limit(request, bucket="immo_enquiry", limit=10, per_seconds=3600)
    p = (await session.execute(select(ImmoProperty).where(or_(ImmoProperty.slug == slug, ImmoProperty.id == slug), *_public()))).scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Property not found")
    if body.preferred_date:
        try:
            if date.fromisoformat(body.preferred_date) < date.today():
                raise ValueError
        except ValueError:
            raise HTTPException(422, {"code": "invalid_date", "message": "Choose a valid date from today onwards"})
    if p.is_sample:
        raise HTTPException(409, {"code": "sample_listing", "message": "This is a sample listing; enquiries are not sent."})
    row = ImmoEnquiry(property_id=p.id, partner_id=p.partner_id, customer_id=getattr(customer, "id", None), **body.model_dump())
    session.add(row)
    await session.commit()
    return {"id": row.id, "ok": True}


# ── Favourites (signed-in customers) ─────────────────────────────────────────
@router.get("/favourites")
async def my_favourites(customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    ids = select(ImmoFavourite.property_id).where(ImmoFavourite.customer_id == customer.id)
    rows = list((await session.execute(select(ImmoProperty).where(ImmoProperty.id.in_(ids), *_public()).order_by(ImmoProperty.published_at.desc()))).scalars())
    items = await hydrate(session, rows)
    return {"items": items, "ids": [p.id for p in rows]}


@router.post("/favourites/{property_id}")
async def add_favourite(property_id: str, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    if not (await session.execute(select(ImmoProperty.id).where(ImmoProperty.id == property_id, *_public()))).first():
        raise HTTPException(404, "Property not found")
    if not (await session.execute(select(ImmoFavourite.id).where(ImmoFavourite.customer_id == customer.id, ImmoFavourite.property_id == property_id))).first():
        session.add(ImmoFavourite(customer_id=customer.id, property_id=property_id))
        try:
            await session.commit()
        except IntegrityError:
            await session.rollback()
    return {"ok": True}


@router.delete("/favourites/{property_id}")
async def remove_favourite(property_id: str, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    fav = (await session.execute(select(ImmoFavourite).where(ImmoFavourite.customer_id == customer.id, ImmoFavourite.property_id == property_id))).scalar_one_or_none()
    if fav:
        await session.delete(fav)
        await session.commit()
    return {"ok": True}
