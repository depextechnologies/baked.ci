"""bAUTO test drives: a signed-in buyer books a slot with the listing dealer; dealer confirms or reschedules, BAKED monitors."""
from __future__ import annotations

import logging
import os
import re
import uuid
import datetime as dt
from datetime import date, datetime, timedelta, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.deps import get_current_customer
from core.models import AdminUser, AutoBrand, AutoModel, AutoPartnerProfile, AutoTestDrive, AutoVehicle, Partner
from core.providers.sms_provider import send_sms
from core.utils.rate_limit import check_rate_limit
from modules.immo.owner_alerts import owner_e164
from shared.admin.routes import _audit, get_current_admin

from .owner_leads import _background, _phone
from .partner_routes import get_auto_partner
from .routes import partner_out

router = APIRouter(prefix="/auto", tags=["auto-test-drives"])
partner_router = APIRouter(prefix="/auto/partner", tags=["auto-partner-test-drives"])
admin_router = APIRouter(prefix="/admin/auto", tags=["admin-auto-test-drives"])
log = logging.getLogger(__name__)
OPEN = ("requested", "confirmed")
TIME_RE = re.compile(r"^(0[8-9]|1[0-8]):(00|30)$")
MSG = {
    "invalid_date": ("Choisissez une date dans les 60 prochains jours", "Choose a date within the next 60 days"),
    "invalid_time": ("Choisissez un créneau à venir entre 08:00 et 18:30", "Choose an upcoming time between 08:00 and 18:30"),
    "vehicle_unavailable": ("Ce véhicule n'est pas disponible pour un essai", "This vehicle is not available for a test drive"),
    "licence_required": ("Un permis de conduire valide est requis pour un essai", "A valid driving licence is required for a test drive"),
    "already_booked": ("Vous avez déjà une demande d'essai en cours pour ce véhicule", "You already have an open test-drive request for this vehicle"),
    "test_drive_closed": ("Cet essai est déjà clôturé", "This test drive is already closed"),
    "not_confirmed": ("Confirmez d'abord l'essai", "Confirm the test drive first"),
}


def err(status: int, code: str, request: Optional[Request]) -> HTTPException:
    en = request is not None and (request.headers.get("X-BAKED-Language") or "fr").lower().startswith("en")
    return HTTPException(status, {"code": code, "message": MSG[code][1 if en else 0]})


def _check_slot(d: date, t: str, request: Optional[Request] = None) -> None:
    now_ = datetime.now(timezone.utc)
    today = now_.date()
    if d < today or d > today + timedelta(days=60):
        raise err(422, "invalid_date", request)
    if not TIME_RE.match(t or "") or (d == today and t <= now_.strftime("%H:%M")):
        raise err(422, "invalid_time", request)


def _when(d: date, t: str) -> str:
    return f"{d.strftime('%d/%m/%Y')} à {t}"


def alert_buyer(x: AutoTestDrive, event: str, dealer: str, vehicle: str) -> None:
    link = f"{os.environ.get('PUBLIC_WEB_ORIGIN') or 'https://baked.ci'}/profile/activities?tab=vehicle"
    if event == "confirmed":
        msg = f"BAKED bAUTO : {dealer} confirme votre essai du {vehicle} le {_when(x.scheduled_date, x.scheduled_time)} ({x.reference}). Suivi : {link}"
    else:
        msg = f"BAKED bAUTO : {dealer} ne peut pas honorer votre demande d'essai {x.reference}. Découvrez d'autres véhicules : {link}"
    _background(send_sms(owner_e164(x.phone), msg, tag=f"auto.test_drive.{event}"))


async def _email_dealer(to: str, name: str, x: AutoTestDrive, vehicle: str) -> None:
    try:
        from core.mailer import send_email_async
        portal = os.environ.get("PUBLIC_WEB_ORIGIN") or "https://baked.ci"
        await send_email_async(to=to, subject=f"bAUTO — demande d'essai ({x.reference})",
                               html_body=f"<p>Bonjour {name},</p><p>{x.name} souhaite essayer votre <b>{vehicle}</b> le "
                                         f"{_when(x.requested_date, x.requested_time)}. Confirmez ou proposez un autre créneau : "
                                         f"<a href='{portal}/auto/partner/test-drives'>BAKED partner portal</a>.</p>")
    except Exception as e:  # noqa: BLE001
        log.warning("test drive email failed for %s: %s", x.id, e)


async def hydrate(session: AsyncSession, rows: list[AutoTestDrive], view: str) -> list[dict]:
    vids = {r.vehicle_id for r in rows} or {""}
    pids = {r.partner_id for r in rows} or {""}
    vehs = {v.id: v for v in (await session.execute(select(AutoVehicle).where(AutoVehicle.id.in_(vids)))).scalars()}
    profs = {p.partner_id: p for p in (await session.execute(select(AutoPartnerProfile).where(AutoPartnerProfile.partner_id.in_(pids)))).scalars()}
    brands = {b.id: b.name for b in (await session.execute(select(AutoBrand).where(AutoBrand.id.in_({v.brand_id for v in vehs.values()} or {""})))).scalars()}
    models = {m.id: m.name for m in (await session.execute(select(AutoModel).where(AutoModel.id.in_({v.model_id for v in vehs.values() if v.model_id} or {""})))).scalars()}
    out = []
    for x in rows:
        v, p = vehs.get(x.vehicle_id), partner_out(profs.get(x.partner_id))
        d = {"id": x.id, "reference": x.reference, "status": x.status,
             "vehicle": {"slug": v.slug, "reference": v.reference, "title": " ".join(s for s in (brands.get(v.brand_id), models.get(v.model_id), v.variant) if s),
                         "image": (v.images or [None])[0], "price": float(v.price) if v.price is not None else None, "status": v.status} if v else None,
             "requested_date": x.requested_date.isoformat(), "requested_time": x.requested_time,
             "scheduled_date": x.scheduled_date.isoformat() if x.scheduled_date else None, "scheduled_time": x.scheduled_time,
             "note": x.note, "has_licence": x.has_licence, "created_at": x.created_at.isoformat(),
             "partner": {k: p[k] for k in ("slug", "display_name", "logo", "phone", "whatsapp", "kind", "is_verified", "address_text") if k in p} if p else None}
        if view in ("partner", "admin"):
            d.update({"name": x.name, "phone": x.phone, "whatsapp": x.whatsapp, "email": x.email, "partner_note": x.partner_note})
        if view == "admin":
            d.update({"admin_note": x.admin_note, "customer_id": x.customer_id, "source": x.source, "partner_id": x.partner_id})
        out.append(d)
    return out


# ── Buyer ────────────────────────────────────────────────────────────────────
class BookIn(BaseModel):
    vehicle_slug: str = Field(..., max_length=200)
    name: str = Field(..., min_length=2, max_length=120)
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    email: Optional[EmailStr] = None
    date: dt.date
    time: str = Field(..., max_length=5)
    has_licence: bool = False
    note: Optional[str] = Field(None, max_length=1000)
    source: Literal["web", "app"] = "web"

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phones(cls, v):
        return _phone(v)


@router.post("/test-drives", status_code=201)
async def book(body: BookIn, request: Request, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="auto_test_drive", limit=10, per_seconds=3600)
    v = (await session.execute(select(AutoVehicle).where(AutoVehicle.slug == body.vehicle_slug, AutoVehicle.status.in_(("active", "changes_pending"))))).scalar_one_or_none()
    if not v:
        raise err(422, "vehicle_unavailable", request)
    if not body.has_licence:
        raise err(422, "licence_required", request)
    _check_slot(body.date, body.time, request)
    dup = (await session.execute(select(AutoTestDrive.id).where(AutoTestDrive.customer_id == customer.id, AutoTestDrive.vehicle_id == v.id,
                                                                AutoTestDrive.status.in_(OPEN)))).first()
    if dup:
        raise err(409, "already_booked", request)
    x = AutoTestDrive(reference=f"ESS-{uuid.uuid4().hex[:6].upper()}", customer_id=customer.id, vehicle_id=v.id, partner_id=v.partner_id,
                      name=body.name.strip(), phone=body.phone, whatsapp=body.whatsapp, email=body.email, requested_date=body.date,
                      requested_time=body.time, has_licence=True, note=(body.note or "").strip() or None, source=body.source)
    session.add(x)
    await session.commit()
    pt, prof = await session.get(Partner, v.partner_id), await session.get(AutoPartnerProfile, v.partner_id)
    to = (prof.email if prof else None) or (pt.owner_email if pt else None)
    if to and pt and pt.temp_password_hash:
        _background(_email_dealer(to, prof.display_name if prof else "", x, (await hydrate(session, [x], "owner"))[0]["vehicle"]["title"]))
    return {"id": x.id, "reference": x.reference, "status": x.status}


@router.get("/test-drives/mine")
async def mine(customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(AutoTestDrive).where(AutoTestDrive.customer_id == customer.id).order_by(AutoTestDrive.created_at.desc()))).scalars())
    return await hydrate(session, rows, "owner")


@router.post("/test-drives/{tid}/cancel")
async def cancel(tid: str, request: Request, customer=Depends(get_current_customer), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoTestDrive, tid)
    if not x or x.customer_id != customer.id:
        raise HTTPException(404, "Test drive not found")
    if x.status not in OPEN:
        raise err(409, "test_drive_closed", request)
    x.status = "cancelled"
    await session.commit()
    return {"ok": True}


# ── Shared status change (dealer or admin) ───────────────────────────────────
class StatusIn(BaseModel):
    status: Literal["confirmed", "completed", "declined"]
    date: Optional[dt.date] = None
    time: Optional[str] = Field(None, max_length=5)
    note: Optional[str] = Field(None, max_length=1000)


async def _apply(x: AutoTestDrive, body: StatusIn, request: Request) -> Optional[str]:
    if x.status not in OPEN:
        raise err(409, "test_drive_closed", request)
    if body.status == "completed" and x.status != "confirmed":
        raise err(409, "not_confirmed", request)
    event = None
    if body.status == "confirmed":
        d, t = body.date or x.requested_date, body.time or x.requested_time
        _check_slot(d, t, request)
        event = "confirmed" if (x.status != "confirmed" or (d, t) != (x.scheduled_date, x.scheduled_time)) else None
        x.scheduled_date, x.scheduled_time = d, t
    elif body.status == "declined":
        event = "declined"
    x.status = body.status
    return event


async def _notify(session: AsyncSession, x: AutoTestDrive, event: Optional[str]) -> None:
    if not event:
        return
    prof = await session.get(AutoPartnerProfile, x.partner_id)
    title = (await hydrate(session, [x], "owner"))[0]["vehicle"]["title"]
    alert_buyer(x, event, prof.display_name if prof else "Le professionnel", title)


# ── Partner portal ───────────────────────────────────────────────────────────
@partner_router.get("/test-drives")
async def partner_list(pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    rows = list((await session.execute(select(AutoTestDrive).where(AutoTestDrive.partner_id == pt.id).order_by(AutoTestDrive.created_at.desc()))).scalars())
    return await hydrate(session, rows, "partner")


@partner_router.post("/test-drives/{tid}/status")
async def partner_status(tid: str, body: StatusIn, request: Request, pt: Partner = Depends(get_auto_partner), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoTestDrive, tid)
    if not x or x.partner_id != pt.id:
        raise HTTPException(404, "Test drive not found")
    event = await _apply(x, body, request)
    if body.note is not None:
        x.partner_note = body.note.strip() or None
    await session.commit()
    await _notify(session, x, event)
    return (await hydrate(session, [x], "partner"))[0]


# ── Super Admin ──────────────────────────────────────────────────────────────
@admin_router.get("/test-drives")
async def admin_list(status: Optional[str] = None, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    q = select(AutoTestDrive).order_by(AutoTestDrive.created_at.desc()).limit(300)
    if status:
        q = q.where(AutoTestDrive.status == status)
    return await hydrate(session, list((await session.execute(q)).scalars()), "admin")


@admin_router.post("/test-drives/{tid}/status")
async def admin_status(tid: str, body: StatusIn, request: Request, admin: AdminUser = Depends(get_current_admin), session: AsyncSession = Depends(get_session)):
    x = await session.get(AutoTestDrive, tid)
    if not x:
        raise HTTPException(404, "Test drive not found")
    event = await _apply(x, body, request)
    if body.note is not None:
        x.admin_note = body.note.strip() or None
    await _audit(session, admin, "auto.test_drive.status", x.id)
    await session.commit()
    await _notify(session, x, event)
    return {"ok": True}
