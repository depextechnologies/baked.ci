"""bAUTO dealer/broker portal API (/api/auto/partner): profile, dashboard, photos, vehicle listings."""
from __future__ import annotations

import io
import os
import secrets
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

import jwt
from PIL import Image
from fastapi import APIRouter, Depends, File, Header, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import AutoBrand, AutoCategory, AutoFeature, AutoModel, AutoOwnerLead, AutoTestDrive, AutoPartnerProfile, AutoVehicle, ImmoLocation, Partner
from core.providers import object_storage as storage
from core.utils.rate_limit import check_rate_limit
from modules.immo.common import slugify

from .routes import _detail, base_any, brand_out

router = APIRouter(prefix="/auto/partner", tags=["auto-partner"])
media_router = APIRouter(prefix="/auto", tags=["auto-media"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731

MEDIA_PREFIX = "/api/auto/media/"
PHOTO_TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_PHOTO_BYTES = 8 * 1024 * 1024
MAX_PHOTOS = 25
MIN_PHOTOS = 3
# Edits to these fields on a live listing wait for BAKED review; everything else applies at once.
REVIEWED_FIELDS = ("brand_id", "model_id", "variant", "condition", "category_id", "year_manufactured", "year_registered", "mileage_km",
                   "vin", "description_fr", "description_en", "images", "video_url", "accident_history", "inspection_source", "inspection")
LIVE = ("active", "reserved")


def _media_dir(partner_id: str) -> str:
    return f"{storage.APP_NAME}/auto/{partner_id}/"


async def get_auto_partner(authorization: Optional[str] = Header(default=None), session: AsyncSession = Depends(get_session)) -> Partner:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        claims = jwt.decode(authorization[7:], os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.ExpiredSignatureError:
        raise HTTPException(401, "Session expired")
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Invalid token")
    if claims.get("role") != "auto_partner":
        raise HTTPException(403, "bAUTO partner account required")
    pt = await session.get(Partner, claims.get("sub"))
    if not pt or pt.module != "auto" or not pt.is_active:
        raise HTTPException(401, "Partner not found or inactive")
    return pt


async def _profile(session: AsyncSession, pt: Partner) -> AutoPartnerProfile:
    prof = await session.get(AutoPartnerProfile, pt.id)
    if not prof:
        raise HTTPException(409, "Partner profile missing")
    return prof


def _profile_out(p: AutoPartnerProfile) -> dict:
    return {k: getattr(p, k) for k in ("partner_id", "slug", "kind", "display_name", "bio_fr", "bio_en", "logo", "cover", "phone", "whatsapp", "email",
                                         "address_text", "location_id", "business_hours", "specialization", "brands", "categories", "service_areas",
                                         "website", "is_verified", "is_sample")}


@router.get("/me")
async def me(pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    prof = await _profile(session, pt)
    return {"partner": {"id": pt.id, "business_name": pt.business_name, "owner_name": pt.owner_name, "owner_email": pt.owner_email,
                        "owner_phone": pt.owner_phone}, "profile": _profile_out(prof)}


class ProfileIn(BaseModel):
    display_name: str = Field(..., min_length=2, max_length=200)
    bio_fr: Optional[str] = Field(None, max_length=2000)
    bio_en: Optional[str] = Field(None, max_length=2000)
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    email: Optional[EmailStr] = None
    address_text: Optional[str] = Field(None, max_length=300)
    location_id: Optional[str] = None
    business_hours: Optional[str] = Field(None, max_length=200)
    specialization: Literal["new", "used", "both"] = "both"
    brands: list[str] = Field(default_factory=list, max_length=40)
    categories: list[str] = Field(default_factory=list, max_length=20)
    service_areas: list[str] = Field(default_factory=list, max_length=30)
    website: Optional[str] = Field(None, max_length=300)
    logo: Optional[str] = Field(None, max_length=500)
    cover: Optional[str] = Field(None, max_length=500)


@router.put("/profile")
async def update_profile(body: ProfileIn, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    prof = await _profile(session, pt)
    own = MEDIA_PREFIX + _media_dir(pt.id)
    if any(u and not u.startswith(own) for u in (body.logo, body.cover)):
        raise HTTPException(422, {"code": "invalid_image", "message": "Images must be uploaded through the portal"})
    brands = {s for (s,) in (await session.execute(select(AutoBrand.slug).where(AutoBrand.is_active.is_(True)))).all()}
    cats = {s for (s,) in (await session.execute(select(AutoCategory.slug).where(AutoCategory.is_active.is_(True)))).all()}
    locs = {s for (s,) in (await session.execute(select(ImmoLocation.slug).where(ImmoLocation.is_active.is_(True)))).all()}
    if set(body.brands) - brands or set(body.categories) - cats or set(body.service_areas) - locs:
        raise HTTPException(422, {"code": "invalid_area", "message": "Unknown brand, category or service area"})
    if body.location_id and not await session.get(ImmoLocation, body.location_id):
        raise HTTPException(422, {"code": "invalid_location", "message": "Choose a commune or neighbourhood"})
    for k, v in body.model_dump().items():
        setattr(prof, k, v)
    await session.commit()
    return await me(pt, session)


@router.get("/dashboard")
async def dashboard(pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    by_status = dict((await session.execute(select(AutoVehicle.status, func.count()).where(AutoVehicle.partner_id == pt.id).group_by(AutoVehicle.status))).all())
    views = (await session.execute(select(func.coalesce(func.sum(AutoVehicle.view_count), 0)).where(AutoVehicle.partner_id == pt.id))).scalar_one()
    pending = (await session.execute(select(func.count()).select_from(AutoVehicle).where(
        AutoVehicle.partner_id == pt.id, AutoVehicle.pending_changes.is_not(None)))).scalar_one()
    prof = await _profile(session, pt)
    leads = (await session.execute(select(func.count()).select_from(AutoOwnerLead).where(
        AutoOwnerLead.assigned_partner_id == pt.id, AutoOwnerLead.status == "assigned"))).scalar_one()
    tds = (await session.execute(select(func.count()).select_from(AutoTestDrive).where(AutoTestDrive.partner_id == pt.id, AutoTestDrive.status == "requested"))).scalar_one()
    return {"new_test_drives": tds, "by_status": by_status, "views": int(views), "pending_changes": pending, "profile_views": prof.view_count, "new_owner_leads": leads}


# ── Photos ───────────────────────────────────────────────────────────────────
@router.post("/uploads")
async def upload_photo(request: Request, file: UploadFile = File(...), pt: Partner = Depends(get_auto_partner)):
    check_rate_limit(request, bucket="auto_upload", limit=150, per_seconds=600)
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
    if not key.startswith(f"{storage.APP_NAME}/auto/") or ".." in key:
        raise HTTPException(404, "Not found")
    try:
        content, ct = storage.get_object(key)
    except Exception:  # noqa: BLE001
        raise HTTPException(404, "Not found")
    return Response(content=content, media_type=ct, headers={"Cache-Control": "public, max-age=31536000, immutable"})


# ── Vehicles ─────────────────────────────────────────────────────────────────
class VehicleIn(BaseModel):
    condition: Literal["new", "used", "certified"]
    category_id: str
    brand_id: str
    model_id: Optional[str] = None
    variant: Optional[str] = Field(None, max_length=120)
    body_type: Optional[Literal["sedan", "hatchback", "suv", "crossover", "coupe", "convertible", "wagon", "pickup", "van", "minivan", "truck"]] = None
    fuel_type: Optional[Literal["petrol", "diesel", "hybrid", "electric", "lpg"]] = None
    transmission: Optional[Literal["manual", "automatic"]] = None
    year_manufactured: int = Field(..., ge=1950, le=2030)
    year_registered: Optional[int] = Field(None, ge=1950, le=2030)
    mileage_km: Optional[int] = Field(None, ge=0, le=2_000_000)
    colour: Optional[str] = Field(None, max_length=40)
    engine_cc: Optional[int] = Field(None, ge=0, le=20000)
    power_hp: Optional[int] = Field(None, ge=0, le=2000)
    seats: Optional[int] = Field(None, ge=1, le=60)
    doors: Optional[int] = Field(None, ge=1, le=8)
    previous_owners: Optional[int] = Field(None, ge=0, le=30)
    warranty_months: Optional[int] = Field(None, ge=0, le=240)
    warranty_text: Optional[str] = Field(None, max_length=300)
    service_history: Optional[bool] = None
    accident_history: Optional[str] = Field(None, max_length=300)
    vin: Optional[str] = Field(None, max_length=40)
    description_fr: Optional[str] = Field(None, max_length=5000)
    description_en: Optional[str] = Field(None, max_length=5000)
    features: list[str] = Field(default_factory=list, max_length=60)
    price_type: Literal["fixed", "negotiable", "on_request"] = "fixed"
    price: Optional[float] = Field(None, gt=0, le=1e12)
    location_id: str
    address_text: Optional[str] = Field(None, max_length=300)
    images: list[str] = Field(default_factory=list, max_length=MAX_PHOTOS)
    video_url: Optional[str] = Field(None, max_length=500)
    inspection_declared: bool = False
    inspection_summary: Optional[str] = Field(None, max_length=1000)


async def _validate(session: AsyncSession, body: VehicleIn, pt: Partner) -> dict:
    cat = await session.get(AutoCategory, body.category_id)
    if not cat or not cat.is_active:
        raise HTTPException(422, {"code": "invalid_category", "message": "Choose a category"})
    brand = await session.get(AutoBrand, body.brand_id)
    if not brand or not brand.is_active:
        raise HTTPException(422, {"code": "invalid_brand", "message": "Choose a brand"})
    if body.model_id:
        m = await session.get(AutoModel, body.model_id)
        if not m or m.brand_id != brand.id:
            raise HTTPException(422, {"code": "invalid_model", "message": "Choose a model of this brand"})
    loc = await session.get(ImmoLocation, body.location_id)
    if not loc or not loc.is_active or loc.level not in ("commune", "neighbourhood"):
        raise HTTPException(422, {"code": "invalid_location", "message": "Choose a commune or neighbourhood"})
    if body.price_type != "on_request" and not body.price:
        raise HTTPException(422, {"code": "price_required", "message": "Enter a price or choose 'price on request'"})
    valid = {s for (s,) in (await session.execute(select(AutoFeature.slug).where(AutoFeature.is_active.is_(True)))).all()}
    if set(body.features) - valid:
        raise HTTPException(422, {"code": "invalid_feature", "message": "Unknown feature"})
    own = MEDIA_PREFIX + _media_dir(pt.id)
    if any(not u.startswith(own) for u in body.images):
        raise HTTPException(422, {"code": "invalid_image", "message": "Photos must be uploaded through the portal"})
    data = body.model_dump(exclude={"inspection_declared", "inspection_summary"})
    data["features"] = list(dict.fromkeys(body.features))
    data["images"] = list(dict.fromkeys(body.images))
    data["price"] = None if body.price_type == "on_request" else body.price
    data["vin"] = (body.vin or "").strip().upper() or None
    data["inspection_source"] = "declared" if body.inspection_declared else "none"
    data["inspection"] = {"summary": body.inspection_summary.strip()} if body.inspection_declared and body.inspection_summary else {}
    if body.condition == "new":
        data["mileage_km"] = body.mileage_km or 0
    if loc.lat is not None:
        data["lat"], data["lng"] = float(loc.lat), float(loc.lng)
    return data


def _missing(v: dict) -> list[str]:
    miss = []
    if len((v.get("description_fr") or "").strip()) < 30:
        miss.append("description_fr")
    if len(v.get("images") or []) < MIN_PHOTOS:
        miss.append("images")
    if v.get("condition") != "new" and v.get("mileage_km") is None:
        miss.append("mileage_km")
    return miss


async def _own(session: AsyncSession, pt: Partner, vid: str) -> AutoVehicle:
    v = await session.get(AutoVehicle, vid)
    if not v or v.partner_id != pt.id:
        raise HTTPException(404, "Vehicle not found")
    return v


def _jsonable(v):
    return float(v) if v is not None and hasattr(v, "as_integer_ratio") and not isinstance(v, (int, bool)) else v


async def private_detail(session: AsyncSession, v: AutoVehicle) -> dict:
    row = (await session.execute(base_any().where(AutoVehicle.id == v.id))).first()
    out = await _detail(session, row)
    out.update({"status": v.status, "rejection_reason": v.rejection_reason, "pending_changes": v.pending_changes, "vin": v.vin,
                "category_id": v.category_id, "brand_id": v.brand_id, "model_id": v.model_id, "location_id": v.location_id,
                "features_slugs": v.features, "inspection_raw": v.inspection, "partner_id": v.partner_id,
                "submitted_at": v.submitted_at.isoformat() if v.submitted_at else None,
                "updated_at": v.updated_at.isoformat() if v.updated_at else None,
                "missing": _missing({"description_fr": v.description_fr, "images": v.images, "condition": v.condition, "mileage_km": v.mileage_km})})
    return out


@router.get("/vehicles")
async def list_vehicles(status: Optional[str] = None, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    from .routes import vehicle_card
    stmt = base_any().where(AutoVehicle.partner_id == pt.id)
    if status:
        stmt = stmt.where(AutoVehicle.status == status)
    rows = (await session.execute(stmt.order_by(AutoVehicle.updated_at.desc()))).all()
    items = [{**vehicle_card(*r), "has_pending_changes": r[0].pending_changes is not None,
              "rejection_reason": r[0].rejection_reason if r[0].status in ("rejected", "suspended") else None,
              "view_count": r[0].view_count, "updated_at": r[0].updated_at.isoformat() if r[0].updated_at else None} for r in rows]
    return {"items": items, "total": len(items)}


@router.get("/vehicles/{vid}")
async def get_vehicle(vid: str, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    return await private_detail(session, await _own(session, pt, vid))


async def _unique_slug(session: AsyncSession, title: str) -> str:
    base = slugify(title)
    for _ in range(5):
        slug = f"{base}-{secrets.token_hex(2)}"
        if not (await session.execute(select(AutoVehicle.id).where(AutoVehicle.slug == slug))).first():
            return slug
    return f"{base}-{secrets.token_hex(4)}"


async def _title(session: AsyncSession, data: dict) -> str:
    brand = await session.get(AutoBrand, data["brand_id"])
    model = await session.get(AutoModel, data["model_id"]) if data.get("model_id") else None
    return " ".join(x for x in (brand.name, model.name if model else None, data.get("variant"), str(data["year_manufactured"])) if x)


@router.post("/vehicles", status_code=201)
async def create_vehicle(body: VehicleIn, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    data = await _validate(session, body, pt)
    v = AutoVehicle(**data, partner_id=pt.id, country=pt.country, currency="XOF", status="draft",
                    reference="AU-" + secrets.token_hex(3).upper(), slug=await _unique_slug(session, await _title(session, data)))
    session.add(v)
    await session.commit()
    return await private_detail(session, v)


@router.put("/vehicles/{vid}")
async def update_vehicle(vid: str, body: VehicleIn, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    v = await _own(session, pt, vid)
    if v.status in ("archived", "sold", "suspended"):
        raise HTTPException(409, {"code": "locked", "message": f"A {v.status} listing cannot be edited"})
    data = await _validate(session, body, pt)
    if v.status not in ("draft", "rejected") and _missing(data):
        raise HTTPException(422, {"code": "incomplete", "missing": _missing(data), "message": f"Keep a description (30+ characters) and at least {MIN_PHOTOS} photos"})
    if v.status not in LIVE + ("unpublished",):
        for k, val in data.items():
            setattr(v, k, val)
        await session.commit()
        return await private_detail(session, v)
    changes = {}
    for k, val in data.items():
        if k in REVIEWED_FIELDS:
            if _jsonable(getattr(v, k)) != val:
                changes[k] = val
        else:
            setattr(v, k, val)
    v.pending_changes = changes or None
    if changes:
        v.rejection_reason = None
    await session.commit()
    return await private_detail(session, v)


@router.post("/vehicles/{vid}/submit")
async def submit(vid: str, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    v = await _own(session, pt, vid)
    if v.status not in ("draft", "rejected"):
        raise HTTPException(409, {"code": "invalid_status", "message": f"A {v.status} listing cannot be submitted"})
    miss = _missing({"description_fr": v.description_fr, "images": v.images, "condition": v.condition, "mileage_km": v.mileage_km})
    if miss:
        raise HTTPException(422, {"code": "incomplete", "missing": miss,
                                  "message": f"Add a description (30+ characters), mileage and at least {MIN_PHOTOS} photos before submitting"})
    v.status, v.submitted_at, v.rejection_reason = "pending_review", now(), None
    await session.commit()
    return await private_detail(session, v)


class StatusIn(BaseModel):
    status: Literal["active", "reserved", "sold", "unpublished"]


ALLOWED = {"active": ("reserved", "unpublished"), "reserved": ("active", "unpublished"), "unpublished": ("active", "reserved")}


@router.post("/vehicles/{vid}/status")
async def set_status(vid: str, body: StatusIn, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    v = await _own(session, pt, vid)
    allowed = ALLOWED.get(v.status, ()) + (("sold",) if v.status in LIVE + ("unpublished",) else ())
    if body.status not in allowed:
        raise HTTPException(409, {"code": "invalid_status", "message": f"A {v.status} listing cannot become {body.status}"})
    v.status = body.status
    if body.status == "sold":
        v.sold_at = now()
    await session.commit()
    return await private_detail(session, v)


@router.post("/vehicles/{vid}/archive")
async def archive(vid: str, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    v = await _own(session, pt, vid)
    v.status, v.pending_changes = "archived", None
    await session.commit()
    return {"ok": True}


@router.delete("/vehicles/{vid}")
async def delete_draft(vid: str, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    v = await _own(session, pt, vid)
    if v.status != "draft":
        raise HTTPException(409, {"code": "not_draft", "message": "Only drafts can be deleted; archive other listings instead"})
    for u in v.images or []:
        try:
            storage.get_storage_provider().delete(u[len(MEDIA_PREFIX):])
        except Exception:  # noqa: BLE001
            pass
    await session.delete(v)
    await session.commit()
    return {"ok": True}


@router.get("/brands")
async def brands_with_models(pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    bs = (await session.execute(select(AutoBrand).where(AutoBrand.is_active.is_(True)).order_by(AutoBrand.name))).scalars().all()
    ms = (await session.execute(select(AutoModel).where(AutoModel.is_active.is_(True)).order_by(AutoModel.name))).scalars().all()
    by: dict = {}
    for m in ms:
        by.setdefault(m.brand_id, []).append({"id": m.id, "slug": m.slug, "name": m.name, "variants": m.variants})
    return [{**brand_out(b), "models": by.get(b.id, [])} for b in bs]
