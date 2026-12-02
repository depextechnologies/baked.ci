"""bIMMO Super Admin API (/api/admin/immo): moderation, revisions, taxonomy, locations, partners."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import (
    AdminUser, ImmoAmenity, ImmoCategory, ImmoLocation, ImmoPartnerProfile, ImmoProperty, ImmoPropertyRevision, Partner,
)
from shared.admin.routes import _audit, get_current_admin

from .common import category_out, hydrate, location_out, profile_out, slugify

router = APIRouter(prefix="/admin/immo", tags=["admin-immo"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731


async def _commit_unique(session: AsyncSession, what: str) -> None:
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(409, f"A {what} with this name already exists")


@router.get("/dashboard")
async def dashboard(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    by_status = dict((await session.execute(select(ImmoProperty.status, func.count()).group_by(ImmoProperty.status))).all())
    by_avail = dict((await session.execute(
        select(ImmoProperty.availability, func.count()).where(ImmoProperty.status == "active").group_by(ImmoProperty.availability)
    )).all())
    revisions = (await session.execute(select(func.count()).select_from(ImmoPropertyRevision).where(ImmoPropertyRevision.status == "pending"))).scalar_one()
    partners = (await session.execute(select(func.count()).select_from(Partner).where(Partner.module == "immo"))).scalar_one()
    verified = (await session.execute(select(func.count()).select_from(ImmoPartnerProfile).where(ImmoPartnerProfile.is_verified.is_(True)))).scalar_one()
    return {"properties": by_status, "active_availability": by_avail, "pending_revisions": revisions,
            "partners": partners, "verified_partners": verified}


# ── Listings moderation ──────────────────────────────────────────────────────
@router.get("/properties")
async def list_properties(status: Optional[str] = None, q: Optional[str] = None, partner_id: Optional[str] = None,
                          featured: Optional[bool] = None, limit: int = Query(50, le=200), offset: int = 0,
                          admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    conds = []
    if status:
        conds.append(ImmoProperty.status == status)
    if partner_id:
        conds.append(ImmoProperty.partner_id == partner_id)
    if featured is not None:
        conds.append(ImmoProperty.is_featured.is_(featured))
    if q:
        conds.append(ImmoProperty.title_fr.ilike(f"%{q}%") | ImmoProperty.reference.ilike(f"%{q}%"))
    total = (await session.execute(select(func.count()).select_from(ImmoProperty).where(*conds))).scalar_one()
    rows = list((await session.execute(select(ImmoProperty).where(*conds).order_by(ImmoProperty.updated_at.desc()).limit(limit).offset(offset))).scalars())
    return {"items": await hydrate(session, rows, private=True), "total": total}


async def _prop(session: AsyncSession, pid: str) -> ImmoProperty:
    p = await session.get(ImmoProperty, pid)
    if not p:
        raise HTTPException(404, "Property not found")
    return p


@router.get("/properties/{pid}")
async def get_property(pid: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    return (await hydrate(session, [await _prop(session, pid)], private=True, full=True))[0]


class DecisionIn(BaseModel):
    reason: Optional[str] = Field(None, max_length=1000)


@router.post("/properties/{pid}/approve")
async def approve(pid: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    p = await _prop(session, pid)
    if p.status not in ("pending_review", "rejected", "archived"):
        raise HTTPException(409, f"Cannot approve a {p.status} listing")
    p.status, p.rejection_reason, p.reviewed_by_admin_id = "active", None, admin.id
    p.published_at = p.published_at or now()
    await _audit(session, admin, "immo.property.approve", p.id)
    await session.commit()
    return {"ok": True, "status": p.status}


@router.post("/properties/{pid}/reject")
async def reject(pid: str, body: DecisionIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    p = await _prop(session, pid)
    if not (body.reason or "").strip():
        raise HTTPException(422, "A rejection reason is required")
    p.status, p.rejection_reason, p.reviewed_by_admin_id = "rejected", body.reason.strip(), admin.id
    await _audit(session, admin, "immo.property.reject", p.id, {"reason": p.rejection_reason})
    await session.commit()
    return {"ok": True, "status": p.status}


class FlagsIn(BaseModel):
    is_featured: Optional[bool] = None
    archived: Optional[bool] = None


@router.patch("/properties/{pid}")
async def set_flags(pid: str, body: FlagsIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    p = await _prop(session, pid)
    if body.is_featured is not None:
        p.is_featured = body.is_featured
    if body.archived is True:
        p.status = "archived"
    await _audit(session, admin, "immo.property.flags", p.id, body.model_dump(exclude_none=True))
    await session.commit()
    return {"ok": True}


# ── Revisions (changes to live listings) ─────────────────────────────────────
@router.get("/revisions")
async def revisions(status: str = "pending", admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(ImmoPropertyRevision).where(ImmoPropertyRevision.status == status).order_by(ImmoPropertyRevision.created_at))).scalars())
    props = {p.id: p for p in (await session.execute(select(ImmoProperty).where(ImmoProperty.id.in_({r.property_id for r in rows} or {"-"})))).scalars()}
    return [{"id": r.id, "property_id": r.property_id, "reference": props[r.property_id].reference if r.property_id in props else None,
             "title": props[r.property_id].title_fr if r.property_id in props else None, "changes": r.changes, "previous": r.previous,
             "status": r.status, "review_note": r.review_note, "created_at": r.created_at.isoformat()} for r in rows]


@router.post("/revisions/{rid}/{decision}")
async def decide_revision(rid: str, decision: str, body: DecisionIn, admin: AdminUser = Depends(get_current_admin),
                          session: AsyncSession = Depends(get_session)):
    if decision not in ("approve", "reject"):
        raise HTTPException(404, "Unknown decision")
    r = await session.get(ImmoPropertyRevision, rid)
    if not r or r.status != "pending":
        raise HTTPException(404, "Pending revision not found")
    if decision == "approve":
        p = await _prop(session, r.property_id)
        for k, v in r.changes.items():
            setattr(p, k, v)
    elif not (body.reason or "").strip():
        raise HTTPException(422, "A rejection reason is required")
    r.status = "approved" if decision == "approve" else "rejected"
    r.review_note, r.reviewed_by_admin_id, r.reviewed_at = body.reason, admin.id, now()
    await _audit(session, admin, f"immo.revision.{decision}", r.id)
    await session.commit()
    return {"ok": True, "status": r.status}


# ── Taxonomy ────────────────────────────────────────────────────────────────
class CategoryIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    slug: Optional[str] = None
    icon: Optional[str] = None
    group: str = Field("residential", pattern="^(residential|commercial|land)$")
    attribute_keys: list[str] = []
    sort_order: int = 0
    is_active: bool = True


@router.get("/categories")
async def list_categories(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    return [category_out(c) for c in (await session.execute(select(ImmoCategory).order_by(ImmoCategory.sort_order))).scalars()]


@router.post("/categories")
async def create_category(body: CategoryIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    c = ImmoCategory(**{**body.model_dump(), "slug": body.slug or slugify(body.name_en)})
    session.add(c)
    await _commit_unique(session, "category")
    return category_out(c)


@router.put("/categories/{cid}")
async def update_category(cid: str, body: CategoryIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    c = await session.get(ImmoCategory, cid)
    if not c:
        raise HTTPException(404, "Category not found")
    for k, v in body.model_dump(exclude={"slug"}).items():
        setattr(c, k, v)
    await session.commit()
    return category_out(c)


class AmenityIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    icon: Optional[str] = None
    sort_order: int = 0
    is_active: bool = True


@router.get("/amenities")
async def list_amenities(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(ImmoAmenity).order_by(ImmoAmenity.sort_order))).scalars()
    return [{"id": a.id, "slug": a.slug, "name_fr": a.name_fr, "name_en": a.name_en, "icon": a.icon, "sort_order": a.sort_order, "is_active": a.is_active} for a in rows]


@router.post("/amenities")
async def create_amenity(body: AmenityIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    a = ImmoAmenity(**body.model_dump(), slug=slugify(body.name_en))
    session.add(a)
    await _commit_unique(session, "amenity")
    return {"id": a.id, "slug": a.slug}


@router.put("/amenities/{aid}")
async def update_amenity(aid: str, body: AmenityIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    a = await session.get(ImmoAmenity, aid)
    if not a:
        raise HTTPException(404, "Amenity not found")
    for k, v in body.model_dump().items():
        setattr(a, k, v)
    await session.commit()
    return {"ok": True}


# ── Locations ───────────────────────────────────────────────────────────────
class LocationIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    level: str = Field(..., pattern="^(city|commune|neighbourhood)$")
    parent_id: Optional[str] = None
    country: str = "CI"
    lat: Optional[float] = None
    lng: Optional[float] = None
    is_popular: bool = False
    image: Optional[str] = None
    sort_order: int = 0
    is_active: bool = True


@router.get("/locations")
async def list_locations(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    return [location_out(loc) for loc in (await session.execute(select(ImmoLocation).order_by(ImmoLocation.level, ImmoLocation.sort_order, ImmoLocation.name))).scalars()]


@router.post("/locations")
async def create_location(body: LocationIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    parent = await _check_parent(session, body)
    loc = ImmoLocation(**body.model_dump(), slug=f"{parent.slug}-{slugify(body.name)}" if parent else slugify(body.name))
    session.add(loc)
    await _commit_unique(session, "location")
    return location_out(loc)


LEVEL_PARENT = {"city": None, "commune": "city", "neighbourhood": "commune"}


async def _check_parent(session: AsyncSession, body: "LocationIn", self_id: Optional[str] = None) -> Optional[ImmoLocation]:
    want = LEVEL_PARENT[body.level]
    if not body.parent_id:
        if want:
            raise HTTPException(422, f"A {body.level} needs a parent {want}")
        return None
    parent = await session.get(ImmoLocation, body.parent_id)
    if not parent or parent.level != want:
        raise HTTPException(422, f"Parent must be an existing {want or 'nothing'}")
    node = parent
    while node is not None:  # levels are strictly ordered, but guard against cycles anyway
        if node.id == self_id:
            raise HTTPException(422, "A location cannot be inside itself")
        node = await session.get(ImmoLocation, node.parent_id) if node.parent_id else None
    return parent


@router.put("/locations/{lid}")
async def update_location(lid: str, body: LocationIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    loc = await session.get(ImmoLocation, lid)
    if not loc:
        raise HTTPException(404, "Location not found")
    await _check_parent(session, body, self_id=lid)
    for k, v in body.model_dump().items():
        setattr(loc, k, v)
    await session.commit()
    return location_out(loc)


# ── Partners (brokers / agencies) ───────────────────────────────────────────
@router.get("/partners")
async def partners(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(Partner, ImmoPartnerProfile).outerjoin(ImmoPartnerProfile, ImmoPartnerProfile.partner_id == Partner.id)
                                  .where(Partner.module == "immo").order_by(Partner.business_name))).all()
    counts = dict((await session.execute(select(ImmoProperty.partner_id, func.count()).group_by(ImmoProperty.partner_id))).all())
    return [{"id": pt.id, "business_name": pt.business_name, "owner_name": pt.owner_name, "owner_email": pt.owner_email,
             "owner_phone": pt.owner_phone, "is_active": pt.is_active, "listings": counts.get(pt.id, 0), "profile": profile_out(prof)}
            for pt, prof in rows]


class VerifyIn(BaseModel):
    is_verified: bool


@router.post("/partners/{partner_id}/verify")
async def verify(partner_id: str, body: VerifyIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    prof = await session.get(ImmoPartnerProfile, partner_id)
    if not prof:
        pt = await session.get(Partner, partner_id)
        if not pt or pt.module != "immo":
            raise HTTPException(404, "bIMMO partner not found")
        prof = ImmoPartnerProfile(partner_id=pt.id, slug=f"{slugify(pt.business_name)}-{pt.id[-4:]}", display_name=pt.business_name,
                                  phone=pt.owner_phone, email=pt.owner_email)
        session.add(prof)
    prof.is_verified, prof.verified_at = body.is_verified, now() if body.is_verified else None
    await _audit(session, admin, "immo.partner.verify", partner_id, {"verified": body.is_verified})
    await session.commit()
    return {"ok": True}
