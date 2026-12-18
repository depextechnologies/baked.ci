"""bAUTO Super Admin: master data (categories, brands, models, features, banners) + overview."""

import io
import uuid
from datetime import datetime, timezone
from typing import Optional

from PIL import Image
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import AdminUser, AutoBanner, AutoBrand, AutoCategory, AutoFeature, AutoModel, AutoOwnerLead, AutoTestDrive, AutoPartnerProfile, AutoVehicle, Partner, PartnerApplication
from core.providers import object_storage as storage
from shared.admin.routes import _audit, get_current_admin
from modules.immo.application_docs import serve_doc
from modules.immo.common import slugify

from .applications import DOC_TYPES, docs_out
from .partner_routes import MEDIA_PREFIX, PHOTO_TYPES, private_detail
from .routes import base_any, vehicle_card

router = APIRouter(prefix="/admin/auto", tags=["admin-auto"])


class CategoryIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    image: Optional[str] = Field(None, max_length=500)
    sort_order: int = 0
    is_active: bool = True


class BrandIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    logo: Optional[str] = Field(None, max_length=500)
    is_popular: bool = False
    sort_order: int = 0
    is_active: bool = True


class ModelIn(BaseModel):
    brand_id: str
    name: str = Field(..., min_length=1, max_length=120)
    variants: list[str] = Field(default_factory=list, max_length=50)
    sort_order: int = 0
    is_active: bool = True


class FeatureIn(BaseModel):
    name_fr: str = Field(..., min_length=2, max_length=120)
    name_en: str = Field(..., min_length=2, max_length=120)
    sort_order: int = 0
    is_active: bool = True


class BannerIn(BaseModel):
    title_fr: str = Field(..., min_length=2, max_length=160)
    title_en: Optional[str] = Field(None, max_length=160)
    subtitle_fr: Optional[str] = Field(None, max_length=300)
    subtitle_en: Optional[str] = Field(None, max_length=300)
    image: str = Field(..., min_length=5, max_length=500)
    cta_fr: Optional[str] = Field(None, max_length=60)
    cta_en: Optional[str] = Field(None, max_length=60)
    cta_url: Optional[str] = Field(None, max_length=300)
    sort_order: int = 0
    is_active: bool = True


def _row(o) -> dict:
    return {c.name: getattr(o, c.name) for c in o.__table__.columns if c.name not in ("created_at", "updated_at")}


# path → (model, input schema, slug source field or None)
RESOURCES = {
    "categories": (AutoCategory, CategoryIn, "name_fr"), "brands": (AutoBrand, BrandIn, "name"),
    "models": (AutoModel, ModelIn, "name"), "features": (AutoFeature, FeatureIn, "name_en"), "banners": (AutoBanner, BannerIn, None),
}


async def _commit(session: AsyncSession) -> None:
    try:
        await session.commit()
    except IntegrityError as e:
        await session.rollback()
        msg = str(e.orig).lower()
        raise HTTPException(409 if "unique" in msg or "duplicate" in msg else 422, "An item with this name already exists" if "unique" in msg or "duplicate" in msg else "Invalid linked value")


def _register(path: str, Model, Schema, slug_from: Optional[str]):
    @router.get(f"/{path}", name=f"auto_list_{path}")
    async def list_(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
        return [_row(o) for o in (await session.execute(select(Model).order_by(Model.sort_order))).scalars()]

    @router.post(f"/{path}", status_code=201, name=f"auto_create_{path}")
    async def create(body: Schema, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):  # type: ignore[valid-type]
        o = Model(**body.model_dump())
        if slug_from:
            src = getattr(body, slug_from)
            limit = Model.__table__.c.slug.type.length
            o.slug = slugify(src)[:limit].strip("-") if any(ch.isalnum() for ch in src) else f"{path[:-1]}-{uuid.uuid4().hex[:6]}"
        session.add(o)
        await _commit(session)
        return _row(o)

    @router.patch(f"/{path}/{{item_id}}", name=f"auto_update_{path}")
    async def update(item_id: str, body: Schema, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):  # type: ignore[valid-type]
        o = await session.get(Model, item_id)
        if not o:
            raise HTTPException(404, "Not found")
        for k, v in body.model_dump(exclude_unset=True).items():
            setattr(o, k, v)
        await _commit(session)
        return _row(o)

    @router.delete(f"/{path}/{{item_id}}", name=f"auto_delete_{path}")
    async def delete(item_id: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
        o = await session.get(Model, item_id)
        if not o:
            raise HTTPException(404, "Not found")
        if Model in (AutoCategory, AutoBrand, AutoModel):
            col = {AutoCategory: AutoVehicle.category_id, AutoBrand: AutoVehicle.brand_id, AutoModel: AutoVehicle.model_id}[Model]
            if (await session.execute(select(AutoVehicle.id).where(col == item_id).limit(1))).first():
                raise HTTPException(409, "In use by vehicles — deactivate it instead")
        await session.delete(o)
        await _commit(session)
        return {"ok": True}


for _p, (_m, _s, _f) in RESOURCES.items():
    _register(_p, _m, _s, _f)


@router.get("/dashboard")
async def dashboard(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    by_status = dict((await session.execute(select(AutoVehicle.status, func.count()).group_by(AutoVehicle.status))).all())
    partners = dict((await session.execute(select(AutoPartnerProfile.kind, func.count()).group_by(AutoPartnerProfile.kind))).all())
    apps = (await session.execute(select(func.count()).select_from(PartnerApplication).where(
        PartnerApplication.module == "auto", PartnerApplication.status == "submitted"))).scalar_one()
    changes = (await session.execute(select(func.count()).select_from(AutoVehicle).where(AutoVehicle.pending_changes.is_not(None)))).scalar_one()
    leads = (await session.execute(select(func.count()).select_from(AutoOwnerLead).where(AutoOwnerLead.status == "new"))).scalar_one()
    tds = (await session.execute(select(func.count()).select_from(AutoTestDrive).where(AutoTestDrive.status == "requested"))).scalar_one()
    return {"pending_test_drives": tds, "vehicles_by_status": by_status, "dealers": partners.get("dealer", 0), "brokers": partners.get("broker", 0),
            "pending_applications": apps, "pending_changes": changes, "new_owner_leads": leads,
            "brands": (await session.execute(select(func.count()).select_from(AutoBrand))).scalar_one()}


# ── Dealer / broker applications (from /auto/partner) ───────────────────────
now = lambda: datetime.now(timezone.utc)  # noqa: E731


class DecisionIn(BaseModel):
    reason: Optional[str] = Field(None, max_length=1000)
    documents: list[str] = Field(default_factory=list, max_length=len(DOC_TYPES))


def _app_out(a: PartnerApplication) -> dict:
    x = a.extra or {}
    return {"id": a.id, "reference": a.reference, "status": a.status, "kind": x.get("kind"), "business_name": a.business_name,
            "contact_name": a.primary_contact_name, "email": a.primary_contact_email, "phone": a.primary_contact_phone,
            "whatsapp": x.get("whatsapp"), "licence_number": x.get("licence_number"), "tax_id": x.get("tax_id"),
            "specialization": x.get("specialization"), "registration_number": a.registration_number, "years_in_business": a.years_in_business,
            "address_text": a.warehouse_address_line, "city": a.warehouse_city, "rejection_reason": a.rejection_reason,
            "additional_info_message": a.additional_info_message, "partner_id": a.partner_id, "applicant_note": x.get("applicant_note"),
            "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None, **docs_out(a)}


@router.get("/applications")
async def applications(status: Optional[str] = None, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    conds = [PartnerApplication.module == "auto", PartnerApplication.submitted_at.is_not(None)]
    if status:
        conds.append(PartnerApplication.status == status)
    rows = (await session.execute(select(PartnerApplication).where(*conds).order_by(PartnerApplication.submitted_at.desc()))).scalars()
    return [_app_out(a) for a in rows]


async def _open_app(session: AsyncSession, app_id: str) -> PartnerApplication:
    a = await session.get(PartnerApplication, app_id)
    if not a or a.module != "auto":
        raise HTTPException(404, "Application not found")
    if a.status in ("approved", "rejected"):
        raise HTTPException(409, f"Application already {a.status}")
    return a


@router.get("/applications/{app_id}/documents/{doc_id}")
async def application_document(app_id: str, doc_id: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    a = await session.get(PartnerApplication, app_id)
    if not a or a.module != "auto":
        raise HTTPException(404, "Application not found")
    return serve_doc(a, doc_id)


@router.post("/applications/{app_id}/approve")
async def approve_application(app_id: str, force: bool = False, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    a = await _open_app(session, app_id)
    missing = docs_out(a)["missing_required"]
    if missing and not force:
        raise HTTPException(409, {"code": "docs_missing", "missing": missing, "message": "Required documents are missing; confirm to approve anyway"})
    x = dict(a.extra or {})
    pwd = x.pop("password_hash", None)
    if not pwd:
        raise HTTPException(409, "This application has no portal password; ask the applicant to register again")
    if (await session.execute(select(Partner.id).where(Partner.module == "auto", func.lower(Partner.owner_email) == a.primary_contact_email.lower()))).first():
        raise HTTPException(409, "A bAUTO partner with this email already exists")
    pt = Partner(application_id=a.id, module="auto", country=a.country, business_name=a.business_name, business_type=a.business_type,
                 owner_name=a.owner_name, owner_email=a.primary_contact_email, owner_phone=a.primary_contact_phone,
                 temp_password_hash=pwd, must_reset_password=False, approved_at=now(), approved_by_admin_id=admin.id)
    session.add(pt)
    await session.flush()
    session.add(AutoPartnerProfile(partner_id=pt.id, slug=f"{slugify(a.business_name)}-{pt.id[-4:]}", kind=x.get("kind") or "dealer",
                                   display_name=a.business_name, phone=a.primary_contact_phone, whatsapp=x.get("whatsapp"),
                                   email=a.primary_contact_email, address_text=a.warehouse_address_line,
                                   specialization=x.get("specialization") or "both", is_verified=True, verified_at=now()))
    a.status, a.partner_id, a.reviewed_at, a.reviewed_by_admin_id, a.extra = "approved", pt.id, now(), admin.id, x
    await _audit(session, admin, "auto.application.approve", a.id)
    await session.commit()
    return {"ok": True, "partner_id": pt.id}


@router.post("/applications/{app_id}/{decision}")
async def decide_application(app_id: str, decision: str, body: DecisionIn, admin: AdminUser = Depends(get_current_admin),
                             session: AsyncSession = Depends(get_session)):
    if decision not in ("reject", "request-info"):
        raise HTTPException(404, "Unknown decision")
    if not (body.reason or "").strip():
        raise HTTPException(422, "A message for the applicant is required")
    if any(d not in DOC_TYPES for d in body.documents):
        raise HTTPException(422, "Unknown document type")
    a = await _open_app(session, app_id)
    if decision == "reject":
        a.status, a.rejection_reason, a.reviewed_at = "rejected", body.reason.strip(), now()
    else:
        a.status, a.additional_info_message = "additional_info_required", body.reason.strip()
        a.extra = {**(a.extra or {}), "requested_docs": list(dict.fromkeys(body.documents)), "requested_at": now().isoformat()}
    a.reviewed_by_admin_id = admin.id
    await _audit(session, admin, f"auto.application.{decision}", a.id)
    await session.commit()
    return {"ok": True, "status": a.status}


# ── Vehicle moderation ───────────────────────────────────────────────────────
@router.get("/vehicles")
async def admin_vehicles(status: Optional[str] = None, q: Optional[str] = None, changes: Optional[bool] = None,
                         admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    stmt = base_any()
    if status:
        stmt = stmt.where(AutoVehicle.status == status)
    if changes:
        stmt = stmt.where(AutoVehicle.pending_changes.is_not(None))
    if q:
        stmt = stmt.where(or_(AutoVehicle.reference.ilike(f"%{q}%"), AutoBrand.name.ilike(f"%{q}%"), AutoModel.name.ilike(f"%{q}%")))
    rows = (await session.execute(stmt.order_by(AutoVehicle.updated_at.desc()).limit(200))).all()
    return [{**vehicle_card(*r), "has_pending_changes": r[0].pending_changes is not None,
             "rejection_reason": r[0].rejection_reason if r[0].status in ("rejected", "suspended") else None} for r in rows]


async def _veh(session: AsyncSession, vid: str) -> AutoVehicle:
    v = await session.get(AutoVehicle, vid)
    if not v:
        raise HTTPException(404, "Vehicle not found")
    return v


@router.get("/vehicles/{vid}")
async def admin_vehicle(vid: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    return await private_detail(session, await _veh(session, vid))


@router.post("/vehicles/{vid}/approve")
async def approve_vehicle(vid: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    v = await _veh(session, vid)
    if v.status not in ("pending_review", "rejected", "suspended"):
        raise HTTPException(409, f"Cannot approve a {v.status} listing")
    v.status, v.rejection_reason, v.reviewed_by_admin_id = "active", None, admin.id
    v.published_at = v.published_at or now()
    await _audit(session, admin, "auto.vehicle.approve", v.id)
    await session.commit()
    return {"ok": True, "status": v.status}


@router.post("/vehicles/{vid}/{decision}")
async def decide_vehicle(vid: str, decision: str, body: Optional[DecisionIn] = None, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    v = await _veh(session, vid)
    reason = ((body.reason if body else None) or "").strip()
    if decision == "approve-changes":
        if not v.pending_changes:
            raise HTTPException(409, "No pending changes")
        for k, val in v.pending_changes.items():
            setattr(v, k, val)
        v.pending_changes, v.rejection_reason = None, None
    elif decision in ("reject", "reject-changes", "suspend"):
        if not reason:
            raise HTTPException(422, "A reason is required")
        if decision == "reject":
            if v.status not in ("pending_review", "active", "reserved"):
                raise HTTPException(409, f"Cannot reject a {v.status} listing")
            v.status, v.pending_changes = "rejected", None
        elif decision == "reject-changes":
            if not v.pending_changes:
                raise HTTPException(409, "No pending changes")
            v.pending_changes = None
        else:
            v.status = "suspended"
        v.rejection_reason = reason
    else:
        raise HTTPException(404, "Unknown decision")
    v.reviewed_by_admin_id = admin.id
    await _audit(session, admin, f"auto.vehicle.{decision}", v.id, {"reason": reason} if reason else None)
    await session.commit()
    return {"ok": True, "status": v.status}


class VehicleFlagsIn(BaseModel):
    is_featured: Optional[bool] = None
    certified: Optional[bool] = None


@router.patch("/vehicles/{vid}")
async def vehicle_flags(vid: str, body: VehicleFlagsIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    v = await _veh(session, vid)
    if body.is_featured is not None:
        v.is_featured = body.is_featured
    if body.certified is not None:
        v.inspection_source = "certified" if body.certified else ("declared" if (v.inspection or {}).get("summary") else "none")
        if body.certified:
            v.condition = "certified" if v.condition != "new" else v.condition
    await _audit(session, admin, "auto.vehicle.flags", v.id, body.model_dump(exclude_none=True))
    await session.commit()
    return {"ok": True}


# ── Dealers & brokers ────────────────────────────────────────────────────────
@router.get("/partners")
async def admin_partners(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(Partner, AutoPartnerProfile).outerjoin(AutoPartnerProfile, AutoPartnerProfile.partner_id == Partner.id)
                                  .where(Partner.module == "auto").order_by(Partner.business_name))).all()
    counts = dict((await session.execute(select(AutoVehicle.partner_id, func.count()).group_by(AutoVehicle.partner_id))).all())
    return [{"id": pt.id, "business_name": pt.business_name, "owner_email": pt.owner_email, "owner_phone": pt.owner_phone, "is_active": pt.is_active,
             "listings": counts.get(pt.id, 0), "kind": prof.kind if prof else None, "slug": prof.slug if prof else None,
             "is_verified": bool(prof and prof.is_verified), "is_sample": bool(prof and prof.is_sample)} for pt, prof in rows]


class PartnerFlagsIn(BaseModel):
    is_verified: Optional[bool] = None
    is_active: Optional[bool] = None


@router.patch("/partners/{partner_id}")
async def partner_flags(partner_id: str, body: PartnerFlagsIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    pt = await session.get(Partner, partner_id)
    prof = await session.get(AutoPartnerProfile, partner_id)
    if not pt or pt.module != "auto" or not prof:
        raise HTTPException(404, "bAUTO partner not found")
    if body.is_verified is not None:
        prof.is_verified, prof.verified_at = body.is_verified, now() if body.is_verified else None
    if body.is_active is not None:
        pt.is_active = body.is_active
    await _audit(session, admin, "auto.partner.flags", partner_id, body.model_dump(exclude_none=True))
    await session.commit()
    return {"ok": True}


# ── Catalogue images (brand logos, category images, banners) ────────────────
@router.post("/uploads")
async def admin_upload(file: UploadFile = File(...), admin: AdminUser = Depends(get_current_admin)):
    ext = PHOTO_TYPES.get((file.content_type or "").lower())
    data = await file.read()
    if not ext or not data:
        raise HTTPException(400, "Images must be JPG, PNG or WEBP")
    if len(data) > 8 * 1024 * 1024:
        raise HTTPException(413, "Each image must be 8 MB or less")
    try:
        with Image.open(io.BytesIO(data)) as im:
            im.verify()
    except Exception:  # noqa: BLE001
        raise HTTPException(400, "Images must be JPG, PNG or WEBP")
    key = f"{storage.APP_NAME}/auto/admin/{uuid.uuid4().hex}.{ext}"
    storage.put_object(key, data, file.content_type)
    return {"url": MEDIA_PREFIX + key}
