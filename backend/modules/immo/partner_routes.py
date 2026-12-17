"""bIMMO broker/agency portal API (/api/immo/partner): register, sign in, profile, listings, photo uploads."""
from __future__ import annotations

import io
import os
import uuid

import jwt
from PIL import Image
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.providers import object_storage as storage
from core.db import get_session
from core.models import (
    ImmoAgencyReview, ImmoAmenity, ImmoCategory, ImmoContactEvent, ImmoEnquiry, ImmoOwnerLead, ImmoLocation, ImmoPartnerProfile, ImmoProperty, ImmoPropertyRevision,
    Partner, PartnerApplication,
)
from core.models.immo import IMMO_REVIEWED_FIELDS
from .owner_alerts import alert_owner
from core.security import create_access_token, hash_password, verify_password
from core.utils.rate_limit import check_rate_limit
from .application_docs import DocType, doc_from_ref, missing_required

from .common import hydrate, new_reference, num, profile_out, unique_slug

router = APIRouter(prefix="/immo/partner", tags=["immo-partner"])
media_router = APIRouter(prefix="/immo", tags=["immo-media"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731

OPEN_APP_STATUSES = ("submitted", "under_review", "additional_info_required")
MEDIA_PREFIX = "/api/immo/media/"
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_PHOTO_BYTES = 8 * 1024 * 1024
MAX_PHOTOS = 20
MIN_PHOTOS = 3


def _media_dir(partner_id: str) -> str:
    return f"{storage.APP_NAME}/immo/{partner_id}/"


# ── Registration & sign-in ──────────────────────────────────────────────────
class ApplyDocIn(BaseModel):
    type: DocType
    ref: str = Field(..., max_length=2000)


async def _immo_reference(session: AsyncSession) -> str:
    prefix = f"IMMO-CI-{now().year}-"
    refs = (await session.execute(select(PartnerApplication.reference).where(PartnerApplication.reference.like(prefix + "%")))).scalars().all()
    seq = max((int(r[len(prefix):]) for r in refs if r[len(prefix):].isdigit()), default=0) + 1
    return f"{prefix}{seq:04d}"


class ApplyIn(BaseModel):
    kind: Literal["agency", "broker"]
    business_name: str = Field(..., min_length=2, max_length=200)
    contact_name: str = Field(..., min_length=2, max_length=200)
    email: EmailStr
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    password: str = Field(..., min_length=8, max_length=200)
    city: str = Field("Abidjan", min_length=2, max_length=120)
    address_text: str = Field(..., min_length=2, max_length=300)
    licence_number: Optional[str] = Field(None, max_length=80)
    registration_number: Optional[str] = Field(None, max_length=80)
    years_in_business: Optional[int] = Field(None, ge=0, le=100)
    accept_terms: bool
    documents: list["ApplyDocIn"] = Field(default_factory=list, max_length=20)

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phone(cls, v):
        if v is None or v == "":
            return None
        digits = "".join(ch for ch in v if ch.isdigit())
        if len(digits) < 8:
            raise ValueError("Enter a valid phone number")
        return v.strip()


@router.post("/apply", status_code=201)
async def apply(body: ApplyIn, request: Request, session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="immo_apply", limit=10, per_seconds=3600)
    if not body.accept_terms:
        raise HTTPException(422, {"code": "terms_required", "message": "Please accept the terms to continue"})
    docs = [doc_from_ref(d.ref, d.type) for d in body.documents]
    email = body.email.lower()
    if (await session.execute(select(Partner.id).where(Partner.module == "immo", func.lower(Partner.owner_email) == email))).first():
        raise HTTPException(409, {"code": "email_taken", "message": "An account already exists for this email. Please sign in."})
    open_app = (await session.execute(select(PartnerApplication).where(
        PartnerApplication.module == "immo", func.lower(PartnerApplication.primary_contact_email) == email,
        PartnerApplication.status.in_(OPEN_APP_STATUSES)))).scalars().first()
    if open_app and open_app.status != "additional_info_required":
        raise HTTPException(409, {"code": "application_pending", "message": "An application for this email is already under review."})
    if open_app:  # applicant answers an info request by sending the form again: keep earlier documents
        prev = open_app.extra or {}
        known = {d["key"] for d in docs}
        docs = [*(d for d in prev.get("documents") or [] if d["key"] not in known), *docs]
    missing = missing_required(body.kind, docs)
    if missing:
        raise HTTPException(422, {"code": "docs_missing", "missing": missing, "message": "Please attach the required documents"})
    if open_app:
        await session.delete(open_app)
        await session.flush()
    for d in docs:
        used = (await session.execute(select(PartnerApplication.id).where(
            PartnerApplication.extra["documents"].contains([{"key": d["key"]}])))).first()
        if used:
            raise HTTPException(422, {"code": "invalid_doc_ref", "message": "A document upload expired, please attach it again"})
    extra = {"kind": body.kind, "whatsapp": body.whatsapp or body.phone, "licence_number": body.licence_number,
             "password_hash": hash_password(body.password), "source": "immo_partner_portal", "documents": docs}
    for attempt in range(5):
        row = PartnerApplication(
            module="immo", country="CI", status="submitted", submitted_at=now(),
            reference=open_app.reference if open_app else await _immo_reference(session),
            primary_contact_name=body.contact_name, primary_contact_email=email, primary_contact_phone=body.phone,
            owner_name=body.contact_name, business_name=body.business_name,
            business_type="real_estate_agency" if body.kind == "agency" else "real_estate_broker",
            registration_number=body.registration_number, years_in_business=body.years_in_business,
            warehouse_address_line=body.address_text, warehouse_city=body.city, extra=extra,
        )
        session.add(row)
        try:
            await session.commit()
            break
        except IntegrityError:
            await session.rollback()
            if open_app or attempt == 4:
                raise HTTPException(409, {"code": "retry", "message": "Please try again"})
    return {"reference": row.reference, "status": row.status, "applicant_token": create_access_token(row.id, role="immo_applicant")}


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=200)


@router.post("/login")
async def login(body: LoginIn, request: Request, session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="immo_login", limit=20, per_seconds=300)
    email = body.email.lower()
    pt = (await session.execute(select(Partner).where(Partner.module == "immo", func.lower(Partner.owner_email) == email))).scalars().first()
    if pt and pt.temp_password_hash and verify_password(body.password, pt.temp_password_hash):
        if not pt.is_active:
            raise HTTPException(403, {"code": "suspended", "message": "This account is suspended. Contact BAKED support."})
        return {"access_token": create_access_token(pt.id, role="immo_partner")}
    app = (await session.execute(select(PartnerApplication).where(
        PartnerApplication.module == "immo", func.lower(PartnerApplication.primary_contact_email) == email,
        PartnerApplication.status != "approved").order_by(PartnerApplication.created_at.desc()))).scalars().first()
    if not pt and app and verify_password(body.password, (app.extra or {}).get("password_hash") or ""):
        if app.status == "rejected":
            raise HTTPException(403, {"code": "application_rejected", "status": app.status, "reference": app.reference, "reason": app.rejection_reason})
        return {"applicant_token": create_access_token(app.id, role="immo_applicant"), "status": app.status, "reference": app.reference}
    raise HTTPException(401, {"code": "invalid_credentials", "message": "Invalid email or password"})


async def get_immo_partner(authorization: Optional[str] = Header(default=None), session: AsyncSession = Depends(get_session)) -> Partner:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        claims = jwt.decode(authorization[7:], os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    if claims.get("role") != "immo_partner":
        raise HTTPException(403, "bIMMO partner account required")
    pt = await session.get(Partner, claims.get("sub"))
    if not pt or pt.module != "immo" or not pt.is_active:
        raise HTTPException(401, "Partner not found or inactive")
    return pt


async def _profile(session: AsyncSession, pt: Partner) -> ImmoPartnerProfile:
    prof = await session.get(ImmoPartnerProfile, pt.id)
    if not prof:
        raise HTTPException(409, "Partner profile missing")
    return prof


@router.get("/me")
async def me(pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    prof = await _profile(session, pt)
    return {"partner": {"id": pt.id, "business_name": pt.business_name, "owner_name": pt.owner_name, "owner_email": pt.owner_email,
                        "owner_phone": pt.owner_phone}, "profile": {**profile_out(prof), "licence_number": prof.licence_number, "service_areas": prof.service_areas or [], "specializations": prof.specializations or []}}


class ProfileIn(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=200)
    bio_fr: Optional[str] = Field(None, max_length=2000)
    bio_en: Optional[str] = Field(None, max_length=2000)
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    email: Optional[EmailStr] = None
    address_text: Optional[str] = Field(None, max_length=300)
    licence_number: Optional[str] = Field(None, max_length=80)
    logo: Optional[str] = Field(None, max_length=500)
    service_areas: list[str] = Field(default_factory=list, max_length=30)
    specializations: list[str] = Field(default_factory=list, max_length=20)


@router.put("/profile")
async def update_profile(body: ProfileIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    prof = await _profile(session, pt)
    if body.logo and not body.logo.startswith(MEDIA_PREFIX + _media_dir(pt.id)):
        raise HTTPException(422, "Logo must be uploaded through the portal")
    locs = {s for (s,) in (await session.execute(select(ImmoLocation.slug).where(ImmoLocation.is_active.is_(True)))).all()}
    cats = {s for (s,) in (await session.execute(select(ImmoCategory.slug).where(ImmoCategory.is_active.is_(True)))).all()}
    if set(body.service_areas) - locs or set(body.specializations) - cats:
        raise HTTPException(422, {"code": "invalid_area", "message": "Unknown service area or speciality"})
    for k, v in body.model_dump().items():
        setattr(prof, k, v)
    await session.commit()
    return await me(pt, session)


@router.get("/dashboard")
async def dashboard(pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    by_status = dict((await session.execute(select(ImmoProperty.status, func.count()).where(ImmoProperty.partner_id == pt.id).group_by(ImmoProperty.status))).all())
    by_avail = dict((await session.execute(select(ImmoProperty.availability, func.count()).where(
        ImmoProperty.partner_id == pt.id, ImmoProperty.status == "active").group_by(ImmoProperty.availability))).all())
    views = (await session.execute(select(func.coalesce(func.sum(ImmoProperty.view_count), 0)).where(ImmoProperty.partner_id == pt.id))).scalar_one()
    revs = (await session.execute(select(func.count()).select_from(ImmoPropertyRevision).where(
        ImmoPropertyRevision.partner_id == pt.id, ImmoPropertyRevision.status == "pending"))).scalar_one()
    new_enq = (await session.execute(select(func.count()).select_from(ImmoEnquiry).where(
        ImmoEnquiry.partner_id == pt.id, ImmoEnquiry.status == "new"))).scalar_one()
    leads = (await session.execute(select(func.count()).select_from(ImmoOwnerLead).where(
        ImmoOwnerLead.assigned_partner_id == pt.id, ImmoOwnerLead.status == "assigned"))).scalar_one()
    taps = dict((await session.execute(select(ImmoContactEvent.kind, func.count()).where(
        ImmoContactEvent.partner_id == pt.id, ImmoContactEvent.created_at >= now() - timedelta(days=30)).group_by(ImmoContactEvent.kind))).all())
    rating = (await session.execute(select(func.avg(ImmoAgencyReview.rating), func.count()).where(
        ImmoAgencyReview.partner_id == pt.id, ImmoAgencyReview.status == "published"))).one()
    return {"by_status": by_status, "by_availability": by_avail, "views": int(views), "pending_revisions": revs, "new_enquiries": new_enq,
            "new_owner_leads": leads, "contact_taps_30d": taps, "rating": round(float(rating[0]), 1) if rating[0] else None, "review_count": rating[1]}


@router.get("/owner-leads")
async def partner_owner_leads(pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    from .owner_routes import hydrate_leads
    rows = list((await session.execute(select(ImmoOwnerLead).where(ImmoOwnerLead.assigned_partner_id == pt.id)
                                       .order_by(ImmoOwnerLead.assigned_at.desc()))).scalars())
    out = await hydrate_leads(session, rows)
    for o in out:
        o.pop("admin_note", None)
        o.pop("customer_id", None)
    return out


class LeadStatusIn(BaseModel):
    status: Literal["in_progress", "listed", "closed"]
    note: Optional[str] = Field(None, max_length=1000)


@router.post("/owner-leads/{lid}/status")
async def partner_lead_status(lid: str, body: LeadStatusIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    x = await session.get(ImmoOwnerLead, lid)
    if not x or x.assigned_partner_id != pt.id:
        raise HTTPException(404, "Lead not found")
    became_listed = body.status == "listed" and x.status != "listed"
    x.status = body.status
    if body.note is not None:
        x.partner_note = body.note.strip() or None
    await session.commit()
    if became_listed:
        alert_owner(x, "listed")
    return {"ok": True, "status": x.status}


@router.get("/enquiries")
async def enquiries(status: Optional[str] = None, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    conds = [ImmoEnquiry.partner_id == pt.id]
    if status:
        conds.append(ImmoEnquiry.status == status)
    rows = (await session.execute(select(ImmoEnquiry, ImmoProperty).outerjoin(ImmoProperty, ImmoProperty.id == ImmoEnquiry.property_id)
                                  .where(*conds).order_by(ImmoEnquiry.created_at.desc()).limit(200))).all()
    return [{"id": e.id, "name": e.name, "phone": e.phone, "email": e.email, "message": e.message, "wants_visit": e.wants_visit,
             "preferred_date": e.preferred_date, "status": e.status, "source": e.source, "created_at": e.created_at.isoformat(),
             "property": {"id": p.id, "reference": p.reference, "title_fr": p.title_fr, "image": (p.images or [None])[0]} if p else None} for e, p in rows]


class EnquiryStatusIn(BaseModel):
    status: Literal["new", "contacted", "closed"]


@router.post("/enquiries/{eid}/status")
async def enquiry_status(eid: str, body: EnquiryStatusIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    e = await session.get(ImmoEnquiry, eid)
    if not e or e.partner_id != pt.id:
        raise HTTPException(404, "Enquiry not found")
    e.status = body.status
    await session.commit()
    return {"ok": True, "status": e.status}


# ── Photos ───────────────────────────────────────────────────────────────────
@router.post("/uploads")
async def upload_photo(request: Request, file: UploadFile = File(...), pt: Partner = Depends(get_immo_partner)):
    check_rate_limit(request, bucket="immo_upload", limit=120, per_seconds=600)
    ext = PHOTO_TYPES.get((file.content_type or "").lower())
    if not ext:
        raise HTTPException(400, {"code": "invalid_photo_type", "message": "Photos must be JPG, PNG or WEBP"})
    data = await file.read()
    if not data:
        raise HTTPException(400, {"code": "empty_photo", "message": "Empty file"})
    if len(data) > MAX_PHOTO_BYTES:
        raise HTTPException(413, {"code": "photo_too_large", "message": "Each photo must be 8 MB or less"})
    try:
        with Image.open(io.BytesIO(data)) as im:
            if (im.format or "").upper() not in ("JPEG", "PNG", "WEBP"):
                raise ValueError
            im.verify()
    except Exception:  # noqa: BLE001
        raise HTTPException(400, {"code": "invalid_photo_type", "message": "Photos must be JPG, PNG or WEBP"})
    key = f"{_media_dir(pt.id)}{uuid.uuid4().hex}.{ext}"
    try:
        storage.put_object(key, data, file.content_type)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, {"code": "upload_failed", "message": f"Upload failed: {e}"})
    return {"url": MEDIA_PREFIX + key}


@media_router.get("/media/{key:path}")
async def serve_media(key: str):
    if not key.startswith(f"{storage.APP_NAME}/immo/") or ".." in key:
        raise HTTPException(404, "Not found")
    try:
        content, ct = storage.get_object(key)
    except Exception:  # noqa: BLE001
        raise HTTPException(404, "Not found")
    return Response(content=content, media_type=ct, headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ── Listings ─────────────────────────────────────────────────────────────────
class PropertyIn(BaseModel):
    transaction_type: Literal["sale", "rent"]
    category_id: str
    title_fr: str = Field(..., min_length=5, max_length=200)
    title_en: Optional[str] = Field(None, max_length=200)
    description_fr: Optional[str] = Field(None, max_length=5000)
    description_en: Optional[str] = Field(None, max_length=5000)
    price: float = Field(..., gt=0, le=1e13)
    rent_period: Optional[Literal["month", "year", "day"]] = None
    price_negotiable: bool = False
    location_id: str
    address_text: Optional[str] = Field(None, max_length=300)
    lat: Optional[float] = Field(None, ge=-90, le=90)
    lng: Optional[float] = Field(None, ge=-180, le=180)
    show_exact_location: bool = False
    bedrooms: Optional[int] = Field(None, ge=0, le=50)
    bathrooms: Optional[int] = Field(None, ge=0, le=50)
    area_m2: Optional[float] = Field(None, gt=0, le=1_000_000)
    land_area_m2: Optional[float] = Field(None, gt=0, le=100_000_000)
    furnished: Optional[bool] = None
    amenities: list[str] = Field(default_factory=list, max_length=40)
    images: list[str] = Field(default_factory=list, max_length=MAX_PHOTOS)


async def _validate(session: AsyncSession, body: PropertyIn, pt: Partner) -> dict:
    cat = await session.get(ImmoCategory, body.category_id)
    if not cat or not cat.is_active:
        raise HTTPException(422, {"code": "invalid_category", "message": "Choose a property type"})
    loc = await session.get(ImmoLocation, body.location_id)
    if not loc or not loc.is_active or loc.level not in ("commune", "neighbourhood"):
        raise HTTPException(422, {"code": "invalid_location", "message": "Choose a commune or neighbourhood"})
    valid = {s for (s,) in (await session.execute(select(ImmoAmenity.slug).where(ImmoAmenity.is_active.is_(True)))).all()}
    if set(body.amenities) - valid:
        raise HTTPException(422, {"code": "invalid_amenity", "message": "Unknown amenity"})
    own = MEDIA_PREFIX + _media_dir(pt.id)
    if any(not u.startswith(own) for u in body.images):
        raise HTTPException(422, {"code": "invalid_image", "message": "Photos must be uploaded through the portal"})
    data = body.model_dump()
    data["amenities"] = list(dict.fromkeys(body.amenities))
    data["images"] = list(dict.fromkeys(body.images))
    data["rent_period"] = (body.rent_period or "month") if body.transaction_type == "rent" else None
    if loc.lat is not None and (body.lat is None or body.lng is None):
        data["lat"], data["lng"] = num(loc.lat), num(loc.lng)
    return data


def _missing(description: Optional[str], images: Optional[list]) -> list[str]:
    miss = []
    if len((description or "").strip()) < 30:
        miss.append("description_fr")
    if len(images or []) < MIN_PHOTOS:
        miss.append("images")
    return miss


async def _own(session: AsyncSession, pt: Partner, pid: str) -> ImmoProperty:
    p = await session.get(ImmoProperty, pid)
    if not p or p.partner_id != pt.id:
        raise HTTPException(404, "Listing not found")
    return p


async def _pending_rev(session: AsyncSession, pid: str) -> Optional[ImmoPropertyRevision]:
    return (await session.execute(select(ImmoPropertyRevision).where(
        ImmoPropertyRevision.property_id == pid, ImmoPropertyRevision.status == "pending"))).scalars().first()


async def _detail(session: AsyncSession, p: ImmoProperty) -> dict:
    out = (await hydrate(session, [p], private=True, full=True))[0]
    rev = await _pending_rev(session, p.id)
    last = None if rev else (await session.execute(select(ImmoPropertyRevision).where(ImmoPropertyRevision.property_id == p.id)
                                                   .order_by(ImmoPropertyRevision.created_at.desc()))).scalars().first()
    out["pending_revision"] = {"id": rev.id, "changes": rev.changes, "created_at": rev.created_at.isoformat()} if rev else None
    out["last_revision"] = {"status": last.status, "note": last.review_note} if last else None
    out["missing"] = _missing(p.description_fr, p.images)
    return out


@router.get("/properties")
async def list_properties(status: Optional[str] = None, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    conds = [ImmoProperty.partner_id == pt.id]
    if status:
        conds.append(ImmoProperty.status == status)
    rows = list((await session.execute(select(ImmoProperty).where(*conds).order_by(ImmoProperty.updated_at.desc()))).scalars())
    revs = {r for (r,) in (await session.execute(select(ImmoPropertyRevision.property_id).where(
        ImmoPropertyRevision.partner_id == pt.id, ImmoPropertyRevision.status == "pending"))).all()}
    items = await hydrate(session, rows, private=True)
    for it in items:
        it["has_pending_revision"] = it["id"] in revs
    return {"items": items, "total": len(items)}


@router.get("/properties/{pid}")
async def get_property(pid: str, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    return await _detail(session, await _own(session, pt, pid))


@router.post("/properties", status_code=201)
async def create_property(body: PropertyIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    data = await _validate(session, body, pt)
    p = ImmoProperty(**data, partner_id=pt.id, country=pt.country, currency="XOF", status="draft",
                     reference=new_reference(), slug=await unique_slug(session, body.title_fr))
    session.add(p)
    await session.commit()
    return await _detail(session, p)


def _jsonable(v):
    return num(v) if hasattr(v, "as_integer_ratio") and not isinstance(v, (int, bool)) else v


@router.put("/properties/{pid}")
async def update_property(pid: str, body: PropertyIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    p = await _own(session, pt, pid)
    if p.status == "archived":
        raise HTTPException(409, {"code": "archived", "message": "Archived listings cannot be edited"})
    data = await _validate(session, body, pt)
    if p.status in ("active", "pending_review") and _missing(data["description_fr"], data["images"]):
        raise HTTPException(422, {"code": "incomplete", "message": f"Keep a description (30+ characters) and at least {MIN_PHOTOS} photos"})
    if p.status != "active":
        for k, v in data.items():
            setattr(p, k, v)
        await session.commit()
        return await _detail(session, p)
    changes, previous = {}, {}
    for k, v in data.items():
        cur = getattr(p, k)
        cur_j = num(cur) if k in ("price", "lat", "lng", "area_m2", "land_area_m2") else cur
        if k in IMMO_REVIEWED_FIELDS:
            if cur_j != v:
                changes[k], previous[k] = v, _jsonable(cur_j)
        else:
            setattr(p, k, v)
    rev = await _pending_rev(session, p.id)
    if changes and rev:
        rev.changes, rev.previous = changes, previous
    elif changes:
        session.add(ImmoPropertyRevision(property_id=p.id, partner_id=pt.id, changes=changes, previous=previous))
    elif rev:
        await session.delete(rev)
    await session.commit()
    return await _detail(session, p)


@router.post("/properties/{pid}/submit")
async def submit(pid: str, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    p = await _own(session, pt, pid)
    if p.status not in ("draft", "rejected"):
        raise HTTPException(409, {"code": "invalid_status", "message": f"A {p.status} listing cannot be submitted"})
    miss = _missing(p.description_fr, p.images)
    if miss:
        raise HTTPException(422, {"code": "incomplete", "missing": miss,
                                  "message": f"Add a description (30+ characters) and at least {MIN_PHOTOS} photos before submitting"})
    p.status, p.submitted_at, p.rejection_reason = "pending_review", now(), None
    await session.commit()
    return await _detail(session, p)


class AvailabilityIn(BaseModel):
    availability: Literal["available", "under_offer", "sold", "rented"]


@router.post("/properties/{pid}/availability")
async def set_availability(pid: str, body: AvailabilityIn, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    p = await _own(session, pt, pid)
    if p.status != "active":
        raise HTTPException(409, {"code": "not_active", "message": "Only live listings can change availability"})
    if body.availability == ("rented" if p.transaction_type == "sale" else "sold"):
        raise HTTPException(422, {"code": "invalid_availability", "message": "Use sold for sales and rented for rentals"})
    p.availability = body.availability
    await session.commit()
    return await _detail(session, p)


@router.post("/properties/{pid}/archive")
async def archive(pid: str, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    p = await _own(session, pt, pid)
    p.status = "archived"
    rev = await _pending_rev(session, p.id)
    if rev:
        await session.delete(rev)
    await session.commit()
    return {"ok": True}


@router.delete("/properties/{pid}")
async def delete_draft(pid: str, pt: Partner = Depends(get_immo_partner), session: AsyncSession = Depends(get_session)):
    p = await _own(session, pt, pid)
    if p.status != "draft":
        raise HTTPException(409, {"code": "not_draft", "message": "Only drafts can be deleted; archive live listings instead"})
    for u in p.images or []:
        try:
            storage.get_storage_provider().delete(u[len(MEDIA_PREFIX):])
        except Exception:  # noqa: BLE001
            pass
    await session.delete(p)
    await session.commit()
    return {"ok": True}
