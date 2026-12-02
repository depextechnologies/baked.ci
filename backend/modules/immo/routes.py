"""bIMMO public API: categories, locations, property discovery, property details, agencies."""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import ImmoAmenity, ImmoCategory, ImmoLocation, ImmoPartnerProfile, ImmoProperty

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
    sort: str = Query("newest", pattern="^(newest|price_asc|price_desc|featured)$"),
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
    total = (await session.execute(select(func.count()).select_from(ImmoProperty).where(*conds))).scalar_one()
    rows = list((await session.execute(
        select(ImmoProperty).where(*conds).order_by(SORTS[sort], ImmoProperty.id).limit(limit).offset(offset)
    )).scalars())
    return {"items": await hydrate(session, rows), "total": total, "limit": limit, "offset": offset}


@router.get("/properties/{slug}")
async def property_detail(slug: str, session: AsyncSession = Depends(get_session)):
    p = (await session.execute(select(ImmoProperty).where(or_(ImmoProperty.slug == slug, ImmoProperty.id == slug), *_public()))).scalar_one_or_none()
    if not p:
        raise HTTPException(404, "Property not found")
    await session.execute(update(ImmoProperty).where(ImmoProperty.id == p.id).values(view_count=ImmoProperty.view_count + 1))
    await session.commit()
    return (await hydrate(session, [p], full=True))[0]


@router.get("/agencies")
async def agencies(session: AsyncSession = Depends(get_session)):
    counts = dict((await session.execute(
        select(ImmoProperty.partner_id, func.count()).where(*_public()).group_by(ImmoProperty.partner_id)
    )).all())
    rows = (await session.execute(select(ImmoPartnerProfile).order_by(ImmoPartnerProfile.is_verified.desc(), ImmoPartnerProfile.display_name))).scalars()
    return [{**profile_out(a), "active_listings": counts.get(a.partner_id, 0)} for a in rows]


@router.get("/agencies/{slug}")
async def agency_detail(slug: str, session: AsyncSession = Depends(get_session)):
    a = (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.slug == slug))).scalar_one_or_none()
    if not a:
        raise HTTPException(404, "Agency not found")
    rows = list((await session.execute(
        select(ImmoProperty).where(ImmoProperty.partner_id == a.partner_id, *_public()).order_by(ImmoProperty.published_at.desc().nullslast()).limit(30)
    )).scalars())
    return {**profile_out(a), "properties": await hydrate(session, rows)}
