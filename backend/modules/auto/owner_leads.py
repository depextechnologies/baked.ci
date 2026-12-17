"""bAUTO sell / trade-in requests from owners: via BAKED (admin assigns a partner) or straight to a chosen verified partner."""
from __future__ import annotations

import asyncio
import io
import logging
import os
import uuid
from datetime import datetime, timezone
from typing import Literal, Optional

from PIL import Image
from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.deps import get_current_customer
from core.models import AdminUser, AutoBrand, AutoCategory, AutoModel, AutoOwnerLead, AutoPartnerProfile, AutoVehicle, ImmoLocation, Partner
from core.providers.sms_provider import send_sms
from core.utils.rate_limit import check_rate_limit
from modules.immo.application_docs import doc_from_ref, serve_doc, sign_upload, store_doc
from modules.immo.owner_alerts import owner_e164
from shared.admin.routes import _audit, get_current_admin

from core.providers import object_storage as storage

from .partner_routes import MEDIA_PREFIX, PHOTO_TYPES, get_auto_partner
from .routes import partner_out

router = APIRouter(prefix="/auto", tags=["auto-owner-leads"])
partner_router = APIRouter(prefix="/auto/partner", tags=["auto-partner-leads"])
admin_router = APIRouter(prefix="/admin/auto", tags=["admin-auto-leads"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731
log = logging.getLogger(__name__)
_tasks: set = set()
OWNER_DIR = "auto/owner/"


# ── Alerts ───────────────────────────────────────────────────────────────────
def alert_text(event: str, ref: str, partner: Optional[str] = None, amount: Optional[float] = None) -> str:
    link = f"{os.environ.get('PUBLIC_WEB_ORIGIN') or 'https://baked.ci'}/profile/activities?tab=vehicle"
    if event == "assigned":
        return f"BAKED bAUTO : votre demande {ref} a été transmise à {partner or 'un professionnel vérifié'}. Il va vous contacter très bientôt. Suivi : {link}"
    if event == "offer":
        price = f" de {int(amount):,} FCFA".replace(",", " ") if amount else ""
        return f"BAKED bAUTO : {partner or 'Le professionnel'} vous a fait une offre{price} pour votre véhicule ({ref}). Suivi : {link}"
    return f"BAKED bAUTO : votre demande {ref} est clôturée. Merci d'avoir utilisé BAKED. Détails : {link}"


def _background(coro) -> None:
    t = asyncio.create_task(coro)
    _tasks.add(t)
    t.add_done_callback(_tasks.discard)


def alert_owner(x: AutoOwnerLead, event: str, partner: Optional[str] = None) -> None:
    _background(send_sms(owner_e164(x.phone), alert_text(event, x.reference, partner, float(x.offer_amount) if x.offer_amount else None),
                         tag=f"auto.owner_lead.{event}"))


def email_partner(prof: AutoPartnerProfile, pt: Partner, x: AutoOwnerLead) -> None:
    to = prof.email or pt.owner_email
    if to:
        _background(_send_partner_email(to, prof.display_name, x.reference, x.kind, x.id))


async def _send_partner_email(to: str, name: str, ref: str, kind: str, lid: str) -> None:
    try:
        from core.mailer import send_email_async
        portal = os.environ.get("PUBLIC_WEB_ORIGIN") or "https://baked.ci"
        what = "reprise" if kind == "trade_in" else "vente"
        await send_email_async(to=to, subject=f"bAUTO — nouvelle demande de {what} ({ref})",
                               html_body=f"<p>Bonjour {name},</p><p>Un propriétaire vous a confié une demande de {what} "
                                         f"(<b>{ref}</b>). Retrouvez ses coordonnées et son véhicule dans votre espace partenaire : "
                                         f"<a href='{portal}/auto/partner/owner-leads'>BAKED partner portal</a>.</p>")
    except Exception as e:  # noqa: BLE001
        log.warning("auto lead email failed for %s: %s", lid, e)


async def eligible_partner(session: AsyncSession, partner_id: str) -> tuple[Partner, AutoPartnerProfile]:
    pt = await session.get(Partner, partner_id)
    prof = await session.get(AutoPartnerProfile, partner_id)
    # Seed sample dealers have no portal login, so nobody could ever read the request.
    if not pt or not prof or pt.module != "auto" or not pt.is_active or not prof.is_verified or not pt.temp_password_hash:
        raise HTTPException(422, {"code": "partner_unavailable", "message": "Choose an active, verified dealer or broker"})
    return pt, prof


# ── Output ───────────────────────────────────────────────────────────────────
def _num(v):
    return float(v) if v is not None else None


async def hydrate(session: AsyncSession, rows: list[AutoOwnerLead], view: str) -> list[dict]:
    ids = lambda attr: {getattr(r, attr) for r in rows if getattr(r, attr)} or {""}  # noqa: E731
    brands = {b.id: b for b in (await session.execute(select(AutoBrand).where(AutoBrand.id.in_(ids("brand_id"))))).scalars()}
    models = {m.id: m for m in (await session.execute(select(AutoModel).where(AutoModel.id.in_(ids("model_id"))))).scalars()}
    cats = {c.id: c for c in (await session.execute(select(AutoCategory).where(AutoCategory.id.in_(ids("category_id"))))).scalars()}
    locs = {loc.id: loc for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.id.in_(ids("location_id"))))).scalars()}
    profs = {p.partner_id: p for p in (await session.execute(select(AutoPartnerProfile).where(AutoPartnerProfile.partner_id.in_(ids("assigned_partner_id"))))).scalars()}
    vehs = {v.id: v for v in (await session.execute(select(AutoVehicle).where(AutoVehicle.id.in_(ids("trade_in_vehicle_id"))))).scalars()}
    out = []
    for x in rows:
        b, m, c, loc, v = brands.get(x.brand_id), models.get(x.model_id), cats.get(x.category_id), locs.get(x.location_id), vehs.get(x.trade_in_vehicle_id)
        p = partner_out(profs.get(x.assigned_partner_id)) if x.assigned_partner_id else None
        d = {"id": x.id, "reference": x.reference, "route": x.route, "kind": x.kind, "status": x.status,
             "vehicle": " ".join(s for s in (b.name if b else None, m.name if m else x.model_text) if s), "brand_id": x.brand_id, "model_id": x.model_id,
             "category": {"slug": c.slug, "name_fr": c.name_fr, "name_en": c.name_en} if c else None, "year": x.year, "mileage_km": x.mileage_km,
             "fuel_type": x.fuel_type, "transmission": x.transmission, "location": {"slug": loc.slug, "name": loc.name} if loc else None,
             "asking_price": _num(x.asking_price), "description": x.description, "images": x.images or [],
             "trade_in_vehicle": {"slug": v.slug, "reference": v.reference, "price": _num(v.price), "image": (v.images or [None])[0]} if v else None,
             "trade_in_wish": x.trade_in_wish, "offer_amount": _num(x.offer_amount), "offer_note": x.offer_note,
             "partner": {k: p[k] for k in ("slug", "display_name", "logo", "phone", "whatsapp", "kind", "is_verified") if k in p} if p else None,
             "created_at": x.created_at.isoformat(), "assigned_at": x.assigned_at.isoformat() if x.assigned_at else None,
             "has_registration_card": bool(x.documents)}
        if view in ("partner", "admin"):
            d.update({"name": x.name, "phone": x.phone, "whatsapp": x.whatsapp, "email": x.email, "contact_method": x.contact_method,
                      "callback_time": x.callback_time, "partner_note": x.partner_note,
                      "documents": [{"id": doc["id"], "name": doc["name"], "content_type": doc["content_type"]} for doc in x.documents or []]})
        if view == "admin":
            d.update({"admin_note": x.admin_note, "assigned_partner_id": x.assigned_partner_id, "customer_id": x.customer_id, "source": x.source})
        out.append(d)
    return out


# ── Owner (customer) ─────────────────────────────────────────────────────────
@router.post("/owner-leads/uploads")
async def owner_upload(request: Request, file: UploadFile = File(...), customer=Depends(get_current_customer)):
    check_rate_limit(request, bucket="auto_owner_upload", limit=60, per_seconds=3600)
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
    key = f"{storage.APP_NAME}/{OWNER_DIR}{customer.id}/{uuid.uuid4().hex}.{ext}"
    storage.put_object(key, data, file.content_type)
    return {"url": MEDIA_PREFIX + key}


@router.post("/owner-leads/documents")
async def owner_document(request: Request, file: UploadFile = File(...), customer=Depends(get_current_customer)):
    check_rate_limit(request, bucket="auto_owner_doc", limit=20, per_seconds=3600)
    meta = await store_doc(file, "auto-private/owner")
    return {"ref": sign_upload(meta), "name": meta["name"]}


def _phone(v):
    if v in (None, ""):
        return None
    if len("".join(ch for ch in v if ch.isdigit())) < 8:
        raise ValueError("Enter a valid phone number")
    return v.strip()


class LeadIn(BaseModel):
    route: Literal["baked", "direct"] = "baked"
    partner_slug: Optional[str] = Field(None, max_length=200)
    kind: Literal["sell", "trade_in"] = "sell"
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    email: Optional[EmailStr] = None
    contact_method: Literal["phone", "whatsapp", "email", "callback"] = "phone"
    callback_time: Optional[str] = Field(None, max_length=80)
    brand_id: str
    model_id: Optional[str] = None
    model_text: Optional[str] = Field(None, max_length=120)
    category_id: Optional[str] = None
    year: int = Field(..., ge=1950, le=2030)
    mileage_km: int = Field(..., ge=0, le=2_000_000)
    fuel_type: Optional[Literal["petrol", "diesel", "hybrid", "electric", "lpg"]] = None
    transmission: Optional[Literal["manual", "automatic"]] = None
    location_id: str
    asking_price: Optional[float] = Field(None, gt=0, le=1e12)
    description: str = Field(..., min_length=20, max_length=4000)
    images: list[str] = Field(default_factory=list, max_length=10)
    registration_card_ref: Optional[str] = Field(None, max_length=2000)
    trade_in_vehicle_slug: Optional[str] = Field(None, max_length=200)
    trade_in_wish: Optional[str] = Field(None, max_length=1000)
    source: Literal["web", "app"] = "web"

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phones(cls, v):
        return _phone(v)


@router.post("/owner-leads", status_code=201)
async def create_lead(body: LeadIn, request: Request, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="auto_owner_lead", limit=10, per_seconds=3600)
    brand = await session.get(AutoBrand, body.brand_id)
    if not brand or not brand.is_active:
        raise HTTPException(422, {"code": "invalid_brand", "message": "Choose a brand"})
    if body.model_id:
        m = await session.get(AutoModel, body.model_id)
        if not m or m.brand_id != brand.id:
            raise HTTPException(422, {"code": "invalid_model", "message": "Choose a model of this brand"})
    if body.category_id and not await session.get(AutoCategory, body.category_id):
        raise HTTPException(422, {"code": "invalid_category", "message": "Choose a category"})
    loc = await session.get(ImmoLocation, body.location_id)
    if not loc or not loc.is_active or loc.level not in ("commune", "neighbourhood"):
        raise HTTPException(422, {"code": "invalid_location", "message": "Choose a commune or neighbourhood"})
    if len(body.images) < 1:
        raise HTTPException(422, {"code": "photos_required", "message": "Add at least one photo of the vehicle"})
    if any(not u.startswith(f"{MEDIA_PREFIX}{storage.APP_NAME}/{OWNER_DIR}{customer.id}/") for u in body.images):
        raise HTTPException(422, {"code": "invalid_image", "message": "Photos must be uploaded with the form"})
    if body.contact_method == "callback" and not (body.callback_time or "").strip():
        raise HTTPException(422, {"code": "callback_time_required", "message": "Tell us when to call you back"})
    trade = None
    if body.kind == "trade_in":
        if body.trade_in_vehicle_slug:
            trade = (await session.execute(select(AutoVehicle).where(AutoVehicle.slug == body.trade_in_vehicle_slug, AutoVehicle.status.in_(("active", "reserved"))))).scalar_one_or_none()
            if not trade:
                raise HTTPException(422, {"code": "invalid_trade_vehicle", "message": "This vehicle is no longer available"})
        elif not (body.trade_in_wish or "").strip():
            raise HTTPException(422, {"code": "trade_wish_required", "message": "Tell us which vehicle you want in exchange"})
    pt = prof = None
    if body.route == "direct":
        prof = (await session.execute(select(AutoPartnerProfile).where(AutoPartnerProfile.slug == (body.partner_slug or "")))).scalar_one_or_none()
        if not prof:
            raise HTTPException(422, {"code": "partner_unavailable", "message": "Choose an active, verified dealer or broker"})
        pt, prof = await eligible_partner(session, prof.partner_id)
    docs = [doc_from_ref(body.registration_card_ref, "registration_card")] if body.registration_card_ref else []
    data = body.model_dump(exclude={"route", "partner_slug", "registration_card_ref", "trade_in_vehicle_slug", "images"})
    x = AutoOwnerLead(**data, route=body.route, customer_id=customer.id, reference=f"VND-{uuid.uuid4().hex[:6].upper()}",
                      images=list(dict.fromkeys(body.images)), documents=docs, trade_in_vehicle_id=trade.id if trade else None)
    if body.kind != "trade_in":
        x.trade_in_wish = None
    if pt:
        x.assigned_partner_id, x.assigned_at, x.status = pt.id, now(), "assigned"
    session.add(x)
    await session.commit()
    if pt:
        alert_owner(x, "assigned", prof.display_name)
        email_partner(prof, pt, x)
    return {"id": x.id, "reference": x.reference, "status": x.status, "route": x.route}


@router.get("/owner-leads/mine")
async def my_leads(customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(AutoOwnerLead).where(AutoOwnerLead.customer_id == customer.id).order_by(AutoOwnerLead.created_at.desc()))).scalars())
    return await hydrate(session, rows, "owner")


@router.post("/owner-leads/{lid}/cancel")
async def cancel_lead(lid: str, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoOwnerLead, lid)
    if not x or x.customer_id != customer.id:
        raise HTTPException(404, "Request not found")
    if x.status in ("closed", "rejected", "listed", "cancelled"):
        raise HTTPException(409, {"code": "lead_closed", "message": "This request is already closed"})
    x.status = "cancelled"
    await session.commit()
    return {"ok": True}


# ── Partner portal ───────────────────────────────────────────────────────────
@partner_router.get("/owner-leads")
async def partner_leads(pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(AutoOwnerLead).where(AutoOwnerLead.assigned_partner_id == pt.id).order_by(AutoOwnerLead.assigned_at.desc()))).scalars())
    return await hydrate(session, rows, "partner")


async def _partner_lead(session: AsyncSession, pt: Partner, lid: str) -> AutoOwnerLead:
    x = await session.get(AutoOwnerLead, lid)
    if not x or x.assigned_partner_id != pt.id:
        raise HTTPException(404, "Request not found")
    return x


@partner_router.get("/owner-leads/{lid}/documents/{doc_id}")
async def partner_lead_doc(lid: str, doc_id: str, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    x = await _partner_lead(session, pt, lid)
    return serve_doc(type("D", (), {"extra": {"documents": x.documents}})(), doc_id)


class PartnerStatusIn(BaseModel):
    status: Literal["in_progress", "offer_made", "listed", "closed"]
    offer_amount: Optional[float] = Field(None, gt=0, le=1e12)
    offer_note: Optional[str] = Field(None, max_length=1000)
    note: Optional[str] = Field(None, max_length=1000)


@partner_router.post("/owner-leads/{lid}/status")
async def partner_lead_status(lid: str, body: PartnerStatusIn, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    x = await _partner_lead(session, pt, lid)
    if x.status in ("closed", "rejected", "cancelled"):
        raise HTTPException(409, {"code": "lead_closed", "message": "This request is already closed"})
    if body.status == "offer_made" and not body.offer_amount:
        raise HTTPException(422, {"code": "offer_required", "message": "Enter the amount you offer"})
    event = None
    if body.status == "offer_made":
        event = "offer" if (x.status != "offer_made" or _num(x.offer_amount) != body.offer_amount) else None
        x.offer_amount, x.offer_note = body.offer_amount, (body.offer_note or "").strip() or None
    elif body.status == "closed" and x.status != "closed":
        event = "closed"
    x.status = body.status
    if body.note is not None:
        x.partner_note = body.note.strip() or None
    await session.commit()
    if event:
        prof = await session.get(AutoPartnerProfile, pt.id)
        alert_owner(x, event, prof.display_name if prof else None)
    return (await hydrate(session, [x], "partner"))[0]


# ── Super Admin ──────────────────────────────────────────────────────────────
@admin_router.get("/owner-leads")
async def admin_leads(status: Optional[str] = None, route: Optional[str] = None, admin: AdminUser = Depends(get_current_admin),
                      session: AsyncSession = Depends(get_session)):
    conds = []
    if status:
        conds.append(AutoOwnerLead.status == status)
    if route:
        conds.append(AutoOwnerLead.route == route)
    rows = list((await session.execute(select(AutoOwnerLead).where(*conds).order_by(AutoOwnerLead.created_at.desc()).limit(300))).scalars())
    return await hydrate(session, rows, "admin")


@admin_router.get("/owner-leads/{lid}/documents/{doc_id}")
async def admin_lead_doc(lid: str, doc_id: str, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoOwnerLead, lid)
    if not x:
        raise HTTPException(404, "Request not found")
    return serve_doc(type("D", (), {"extra": {"documents": x.documents}})(), doc_id)


class AssignIn(BaseModel):
    partner_id: str
    note: Optional[str] = Field(None, max_length=1000)


@admin_router.post("/owner-leads/{lid}/assign")
async def assign_lead(lid: str, body: AssignIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoOwnerLead, lid)
    if not x:
        raise HTTPException(404, "Request not found")
    if x.status in ("closed", "rejected", "cancelled"):
        raise HTTPException(409, "This request is closed")
    pt, prof = await eligible_partner(session, body.partner_id)
    changed = x.assigned_partner_id != pt.id
    x.assigned_partner_id, x.assigned_at = pt.id, now()
    if changed or x.status == "new":
        x.status, x.offer_amount, x.offer_note = "assigned", None, None
    if body.note is not None:
        x.admin_note = body.note.strip() or None
    await _audit(session, admin, "auto.owner_lead.assign", x.id)
    await session.commit()
    if changed:
        alert_owner(x, "assigned", prof.display_name)
        email_partner(prof, pt, x)
    return {"ok": True}


class AdminStatusIn(BaseModel):
    status: Literal["new", "in_progress", "closed", "rejected"]
    note: Optional[str] = Field(None, max_length=1000)


@admin_router.post("/owner-leads/{lid}/status")
async def admin_lead_status(lid: str, body: AdminStatusIn, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoOwnerLead, lid)
    if not x:
        raise HTTPException(404, "Request not found")
    closing = body.status in ("closed", "rejected") and x.status not in ("closed", "rejected", "cancelled")
    x.status = body.status
    if body.status == "new":
        x.assigned_partner_id, x.assigned_at = None, None
    if body.note is not None:
        x.admin_note = body.note.strip() or None
    await _audit(session, admin, "auto.owner_lead.status", x.id)
    await session.commit()
    if closing:
        alert_owner(x, "closed")
    return {"ok": True}


@admin_router.get("/owner-leads-partners")
async def assignable_partners(admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    rows = (await session.execute(select(Partner, AutoPartnerProfile).join(AutoPartnerProfile, AutoPartnerProfile.partner_id == Partner.id)
                                  .where(Partner.module == "auto", Partner.is_active.is_(True), AutoPartnerProfile.is_verified.is_(True),
                                         Partner.temp_password_hash.is_not(None)).order_by(AutoPartnerProfile.display_name))).all()
    return [{"id": pt.id, "display_name": prof.display_name, "kind": prof.kind, "specialization": prof.specialization, "brands": prof.brands,
             "categories": prof.categories, "service_areas": prof.service_areas, "location_id": prof.location_id} for pt, prof in rows]
