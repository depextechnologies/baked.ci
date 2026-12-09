"""bIMMO owner journey: owner leads (never public), agency directory extras (reviews, agency enquiries, contact taps)."""
from __future__ import annotations

import io
import uuid
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from PIL import Image
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.deps import get_current_customer, get_optional_customer
from core.models import (
    ImmoAgencyReview, ImmoCategory, ImmoContactEvent, ImmoEnquiry, ImmoLocation, ImmoOwnerLead, ImmoPartnerProfile, ImmoProperty, Partner,
)
from core.providers import object_storage as storage
from core.utils.rate_limit import check_rate_limit

from .common import num, profile_out

router = APIRouter(prefix="/immo", tags=["immo-owner"])
MEDIA_PREFIX = "/api/immo/media/"
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _owner_dir() -> str:
    return f"{storage.APP_NAME}/immo/owner/"


def _phone(v):
    if v in (None, ""):
        return None
    if len("".join(ch for ch in v if ch.isdigit())) < 8:
        raise ValueError("Enter a valid phone number")
    return v.strip()


# ── Owner leads ──────────────────────────────────────────────────────────────
@router.post("/owner-leads/uploads")
async def owner_upload(request: Request, file: UploadFile = File(...)):
    check_rate_limit(request, bucket="immo_owner_upload", limit=40, per_seconds=3600)
    ext = PHOTO_TYPES.get((file.content_type or "").lower())
    data = await file.read()
    if not ext or not data:
        raise HTTPException(400, {"code": "invalid_photo_type", "message": "Photos must be JPG, PNG or WEBP"})
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, {"code": "photo_too_large", "message": "Each photo must be 8 MB or less"})
    try:
        with Image.open(io.BytesIO(data)) as im:
            if (im.format or "").upper() not in ("JPEG", "PNG", "WEBP"):
                raise ValueError
            im.verify()
    except Exception:  # noqa: BLE001
        raise HTTPException(400, {"code": "invalid_photo_type", "message": "Photos must be JPG, PNG or WEBP"})
    key = f"{_owner_dir()}{uuid.uuid4().hex}.{ext}"
    try:
        storage.put_object(key, data, file.content_type)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, {"code": "upload_failed", "message": f"Upload failed: {e}"})
    return {"url": MEDIA_PREFIX + key}


class OwnerLeadIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    email: Optional[EmailStr] = None
    category_id: str
    transaction_type: Literal["sale", "rent"]
    location_id: str
    address_text: str = Field(..., min_length=3, max_length=300)
    price: Optional[float] = Field(None, gt=0, le=1e13)
    description: str = Field(..., min_length=20, max_length=4000)
    images: list[str] = Field(default_factory=list, max_length=12)
    contact_method: Literal["phone", "whatsapp", "email"] = "phone"
    source: Literal["web", "app"] = "web"

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phones(cls, v):
        return _phone(v)


def lead_out(x: ImmoOwnerLead, cat: Optional[ImmoCategory] = None, loc: Optional[ImmoLocation] = None,
             agency: Optional[ImmoPartnerProfile] = None, private: bool = True) -> dict:
    out = {"id": x.id, "reference": x.reference, "status": x.status, "transaction_type": x.transaction_type,
           "category": {"slug": cat.slug, "name_fr": cat.name_fr, "name_en": cat.name_en} if cat else None,
           "location": {"slug": loc.slug, "name": loc.name} if loc else None, "address_text": x.address_text,
           "price": num(x.price), "description": x.description, "images": x.images or [], "created_at": x.created_at.isoformat(),
           "assigned_at": x.assigned_at.isoformat() if x.assigned_at else None,
           "agency": {k: v for k, v in (profile_out(agency) or {}).items() if k in ("slug", "display_name", "logo", "phone", "whatsapp", "is_verified", "kind")} or None}
    if private:
        out.update({"name": x.name, "phone": x.phone, "whatsapp": x.whatsapp, "email": x.email, "contact_method": x.contact_method,
                    "customer_id": x.customer_id, "admin_note": x.admin_note, "partner_note": x.partner_note, "source": x.source,
                    "assigned_partner_id": x.assigned_partner_id})
    return out


async def hydrate_leads(session: AsyncSession, rows: list[ImmoOwnerLead], private: bool = True) -> list[dict]:
    cats = {c.id: c for c in (await session.execute(select(ImmoCategory))).scalars()}
    locs = {loc.id: loc for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.id.in_({r.location_id for r in rows} or {""})))).scalars()}
    pids = {r.assigned_partner_id for r in rows if r.assigned_partner_id}
    profs = {p.partner_id: p for p in (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.partner_id.in_(pids or {""})))).scalars()}
    return [lead_out(r, cats.get(r.category_id), locs.get(r.location_id), profs.get(r.assigned_partner_id), private) for r in rows]


@router.post("/owner-leads", status_code=201)
async def create_owner_lead(body: OwnerLeadIn, request: Request, session: AsyncSession = Depends(get_session),
                            customer=Depends(get_optional_customer)):
    check_rate_limit(request, bucket="immo_owner_lead", limit=8, per_seconds=3600)
    cat = await session.get(ImmoCategory, body.category_id)
    loc = await session.get(ImmoLocation, body.location_id)
    if not cat or not cat.is_active:
        raise HTTPException(422, {"code": "invalid_category", "message": "Choose a property type"})
    if not loc or not loc.is_active or loc.level not in ("commune", "neighbourhood"):
        raise HTTPException(422, {"code": "invalid_location", "message": "Choose a commune or neighbourhood"})
    if any(not u.startswith(MEDIA_PREFIX + _owner_dir()) for u in body.images):
        raise HTTPException(422, {"code": "invalid_image", "message": "Photos must be uploaded with the form"})
    row = ImmoOwnerLead(**body.model_dump(), reference=f"PRO-{uuid.uuid4().hex[:6].upper()}", customer_id=getattr(customer, "id", None))
    row.images = list(dict.fromkeys(body.images))
    session.add(row)
    await session.commit()
    return {"id": row.id, "reference": row.reference, "status": row.status, "tracked": bool(row.customer_id)}


@router.get("/owner-leads/mine")
async def my_owner_leads(customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(ImmoOwnerLead).where(ImmoOwnerLead.customer_id == customer.id)
                                       .order_by(ImmoOwnerLead.created_at.desc()))).scalars())
    return await hydrate_leads(session, rows, private=False)


# ── Agency reviews, enquiries, contact taps ──────────────────────────────────
async def _agency(session: AsyncSession, slug: str) -> ImmoPartnerProfile:
    a = (await session.execute(select(ImmoPartnerProfile).join(Partner, Partner.id == ImmoPartnerProfile.partner_id)
                               .where(ImmoPartnerProfile.slug == slug, Partner.is_active.is_(True)))).scalar_one_or_none()
    if not a:
        raise HTTPException(404, "Agency not found")
    return a


@router.get("/agencies/{slug}/reviews")
async def agency_reviews(slug: str, session: AsyncSession = Depends(get_session)):
    a = await _agency(session, slug)
    rows = (await session.execute(select(ImmoAgencyReview).where(ImmoAgencyReview.partner_id == a.partner_id, ImmoAgencyReview.status == "published")
                                  .order_by(ImmoAgencyReview.created_at.desc()).limit(50))).scalars()
    return [{"id": r.id, "customer_name": r.customer_name, "rating": r.rating, "comment": r.comment, "created_at": r.created_at.isoformat()} for r in rows]


class ReviewIn(BaseModel):
    rating: int = Field(..., ge=1, le=5)
    comment: Optional[str] = Field(None, max_length=1500)


@router.post("/agencies/{slug}/reviews", status_code=201)
async def post_review(slug: str, body: ReviewIn, request: Request, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="immo_review", limit=10, per_seconds=3600)
    a = await _agency(session, slug)
    if a.is_sample:
        raise HTTPException(409, {"code": "sample_listing", "message": "Sample agencies cannot be reviewed."})
    r = (await session.execute(select(ImmoAgencyReview).where(ImmoAgencyReview.partner_id == a.partner_id, ImmoAgencyReview.customer_id == customer.id))).scalar_one_or_none()
    first = (customer.name or "").strip().split(" ")[0] or "Client"
    if r:
        r.rating, r.comment, r.customer_name = body.rating, (body.comment or "").strip() or None, first
    else:
        session.add(ImmoAgencyReview(partner_id=a.partner_id, customer_id=customer.id, customer_name=first, rating=body.rating,
                                     comment=(body.comment or "").strip() or None))
    await session.commit()
    return {"ok": True}


class AgencyEnquiryIn(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=40)
    email: Optional[EmailStr] = None
    message: str = Field(..., min_length=10, max_length=2000)
    wants_visit: bool = False
    preferred_date: Optional[str] = Field(None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    source: Literal["web", "app"] = "web"

    @field_validator("phone")
    @classmethod
    def _phones(cls, v):
        return _phone(v)


@router.post("/agencies/{slug}/enquiries", status_code=201)
async def agency_enquiry(slug: str, body: AgencyEnquiryIn, request: Request, session: AsyncSession = Depends(get_session),
                         customer=Depends(get_optional_customer)):
    from datetime import date
    check_rate_limit(request, bucket="immo_enquiry", limit=10, per_seconds=3600)
    a = await _agency(session, slug)
    if a.is_sample:
        raise HTTPException(409, {"code": "sample_listing", "message": "This is a sample agency; messages are not sent."})
    if body.preferred_date:
        try:
            if date.fromisoformat(body.preferred_date) < date.today():
                raise ValueError
        except ValueError:
            raise HTTPException(422, {"code": "invalid_date", "message": "Choose a valid date from today onwards"})
    row = ImmoEnquiry(property_id=None, partner_id=a.partner_id, customer_id=getattr(customer, "id", None), **body.model_dump())
    session.add(row)
    await session.commit()
    return {"id": row.id, "ok": True}


class TrackIn(BaseModel):
    kind: Literal["call", "whatsapp"]
    agency: Optional[str] = Field(None, max_length=120)
    property: Optional[str] = Field(None, max_length=200)
    source: Literal["web", "app"] = "web"


@router.post("/track", status_code=204)
async def track(body: TrackIn, request: Request, session: AsyncSession = Depends(get_session), customer=Depends(get_optional_customer)):
    check_rate_limit(request, bucket="immo_track", limit=120, per_seconds=3600)
    pid = prop_id = None
    if body.property:
        p = (await session.execute(select(ImmoProperty).where(ImmoProperty.slug == body.property))).scalar_one_or_none()
        if p:
            pid, prop_id = p.partner_id, p.id
    elif body.agency:
        a = (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.slug == body.agency))).scalar_one_or_none()
        pid = a.partner_id if a else None
    if pid:
        session.add(ImmoContactEvent(partner_id=pid, property_id=prop_id, kind=body.kind, customer_id=getattr(customer, "id", None), source=body.source))
        await session.commit()


async def rating_map(session: AsyncSession) -> dict[str, tuple[float, int]]:
    rows = (await session.execute(select(ImmoAgencyReview.partner_id, func.avg(ImmoAgencyReview.rating), func.count())
                                  .where(ImmoAgencyReview.status == "published").group_by(ImmoAgencyReview.partner_id))).all()
    return {pid: (round(float(avg), 1), n) for pid, avg, n in rows}
