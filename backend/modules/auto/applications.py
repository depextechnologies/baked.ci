"""bAUTO dealer/broker applications: register with documents, sign in, applicant self-service."""
from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Literal, Optional

import jwt
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import Partner, PartnerApplication
from core.security import create_access_token, hash_password, verify_password
from core.utils.rate_limit import check_rate_limit
from modules.immo.application_docs import doc_from_ref, serve_doc, sign_upload, store_doc

router = APIRouter(prefix="/auto/partner", tags=["auto-partner-application"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731

DOC_TYPES = ("id_document", "rccm", "tax_id", "address_proof", "licence", "partner_agreement", "other")
DocType = Literal["id_document", "rccm", "tax_id", "address_proof", "licence", "partner_agreement", "other"]
REQUIRED_DOCS = {
    "dealer": ("id_document", "rccm", "tax_id", "address_proof", "partner_agreement"),
    "broker": ("id_document", "address_proof", "rccm", "licence", "partner_agreement"),
}
OPEN_STATUSES = ("submitted", "under_review", "additional_info_required")
DOC_AREA = "auto-private"


def missing_required(kind: str, docs: list) -> list:
    have = {d["type"] for d in docs}
    return [t for t in REQUIRED_DOCS.get(kind, ()) if t not in have]


def outstanding(x: dict) -> list:
    """Requested types need a document uploaded after the request; required types need any document."""
    docs = x.get("documents") or []
    since = x.get("requested_at") or ""
    fresh = {d["type"] for d in docs if d["uploaded_at"] > since}
    requested = x.get("requested_docs") or []
    return [t for t in requested if t not in fresh] + [t for t in missing_required(x.get("kind") or "dealer", docs) if t not in requested]


def docs_out(a: PartnerApplication) -> dict:
    x = a.extra or {}
    docs = [{k: d[k] for k in ("id", "type", "name", "content_type", "size", "uploaded_at")} for d in x.get("documents") or []]
    return {"documents": docs, "requested_docs": x.get("requested_docs") or [], "missing_required": missing_required(x.get("kind") or "dealer", docs),
            "outstanding": outstanding(x) if a.status == "additional_info_required" else missing_required(x.get("kind") or "dealer", docs)}


async def _reference(session: AsyncSession) -> str:
    prefix = f"AUTO-CI-{now().year}-"
    refs = (await session.execute(select(PartnerApplication.reference).where(PartnerApplication.reference.like(prefix + "%")))).scalars().all()
    seq = max((int(r[len(prefix):]) for r in refs if r[len(prefix):].isdigit()), default=0) + 1
    return f"{prefix}{seq:04d}"


class ApplyDocIn(BaseModel):
    type: DocType
    ref: str = Field(..., max_length=2000)


class ApplyIn(BaseModel):
    kind: Literal["dealer", "broker"]
    business_name: str = Field(..., min_length=2, max_length=200)
    contact_name: str = Field(..., min_length=2, max_length=200)
    email: EmailStr
    phone: str = Field(..., min_length=8, max_length=40)
    whatsapp: Optional[str] = Field(None, max_length=40)
    password: str = Field(..., min_length=8, max_length=200)
    city: str = Field("Abidjan", min_length=2, max_length=120)
    address_text: str = Field(..., min_length=2, max_length=300)
    registration_number: Optional[str] = Field(None, max_length=80)
    tax_id: Optional[str] = Field(None, max_length=80)
    licence_number: Optional[str] = Field(None, max_length=80)
    specialization: Literal["new", "used", "both"] = "both"
    years_in_business: Optional[int] = Field(None, ge=0, le=100)
    accept_terms: bool
    documents: list[ApplyDocIn] = Field(default_factory=list, max_length=20)

    @field_validator("phone", "whatsapp")
    @classmethod
    def _phone(cls, v):
        if v is None or v == "":
            return None
        if len("".join(ch for ch in v if ch.isdigit())) < 8:
            raise ValueError("Enter a valid phone number")
        return v.strip()


@router.post("/apply/documents")
async def upload_apply_document(request: Request, file: UploadFile = File(...)):
    check_rate_limit(request, bucket="auto_apply_docs", limit=40, per_seconds=3600)
    meta = await store_doc(file, DOC_AREA)
    return {"ref": sign_upload(meta), "name": meta["name"], "size": meta["size"], "content_type": meta["content_type"]}


@router.post("/apply", status_code=201)
async def apply(body: ApplyIn, request: Request, session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="auto_apply", limit=10, per_seconds=3600)
    if not body.accept_terms:
        raise HTTPException(422, {"code": "terms_required", "message": "Please accept the terms to continue"})
    docs = [doc_from_ref(d.ref, d.type) for d in body.documents]
    email = body.email.lower()
    if (await session.execute(select(Partner.id).where(Partner.module == "auto", func.lower(Partner.owner_email) == email))).first():
        raise HTTPException(409, {"code": "email_taken", "message": "An account already exists for this email. Please sign in."})
    if (await session.execute(select(PartnerApplication.id).where(
            PartnerApplication.module == "auto", func.lower(PartnerApplication.primary_contact_email) == email,
            PartnerApplication.status.in_(OPEN_STATUSES)))).first():
        raise HTTPException(409, {"code": "application_pending", "message": "An application for this email is already under review. Sign in to follow it."})
    if len({d["key"] for d in docs}) != len(docs) or len({d["type"] for d in docs}) != len(docs):
        raise HTTPException(422, {"code": "duplicate_doc", "message": "Attach a separate file for each document"})
    missing = missing_required(body.kind, docs)
    if missing:
        raise HTTPException(422, {"code": "docs_missing", "missing": missing, "message": "Please attach the required documents"})
    for d in docs:
        if (await session.execute(select(PartnerApplication.id).where(PartnerApplication.extra["documents"].contains([{"key": d["key"]}])))).first():
            raise HTTPException(422, {"code": "invalid_doc_ref", "message": "A document upload expired, please attach it again"})
    extra = {"kind": body.kind, "whatsapp": body.whatsapp or body.phone, "licence_number": body.licence_number, "tax_id": body.tax_id,
             "specialization": body.specialization, "password_hash": hash_password(body.password), "source": "auto_partner_portal", "documents": docs}
    for attempt in range(5):
        row = PartnerApplication(
            module="auto", country="CI", status="submitted", submitted_at=now(), reference=await _reference(session),
            primary_contact_name=body.contact_name, primary_contact_email=email, primary_contact_phone=body.phone,
            owner_name=body.contact_name, business_name=body.business_name,
            business_type="car_dealership" if body.kind == "dealer" else "car_broker",
            registration_number=body.registration_number, years_in_business=body.years_in_business,
            warehouse_address_line=body.address_text, warehouse_city=body.city, extra=extra,
        )
        session.add(row)
        try:
            await session.commit()
            break
        except IntegrityError:
            await session.rollback()
            if attempt == 4:
                raise HTTPException(409, {"code": "retry", "message": "Please try again"})
    return {"reference": row.reference, "status": row.status, "applicant_token": create_access_token(row.id, role="auto_applicant")}


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1, max_length=200)


@router.post("/login")
async def login(body: LoginIn, request: Request, session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="auto_login", limit=20, per_seconds=300)
    email = body.email.lower()
    pt = (await session.execute(select(Partner).where(Partner.module == "auto", func.lower(Partner.owner_email) == email))).scalars().first()
    if pt and pt.temp_password_hash and verify_password(body.password, pt.temp_password_hash):
        if not pt.is_active:
            raise HTTPException(403, {"code": "suspended", "message": "This account is suspended. Contact BAKED support."})
        return {"access_token": create_access_token(pt.id, role="auto_partner")}
    app = (await session.execute(select(PartnerApplication).where(
        PartnerApplication.module == "auto", func.lower(PartnerApplication.primary_contact_email) == email,
        PartnerApplication.status != "approved").order_by(PartnerApplication.created_at.desc()))).scalars().first()
    if not pt and app and verify_password(body.password, (app.extra or {}).get("password_hash") or ""):
        return {"applicant_token": create_access_token(app.id, role="auto_applicant"), "status": app.status, "reference": app.reference}
    raise HTTPException(401, {"code": "invalid_credentials", "message": "Invalid email or password"})


async def get_applicant(authorization: Optional[str] = Header(default=None), session: AsyncSession = Depends(get_session)) -> PartnerApplication:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        claims = jwt.decode(authorization[7:], os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Session expired")
    if claims.get("role") != "auto_applicant":
        raise HTTPException(403, "Applicant session required")
    a = await session.get(PartnerApplication, claims.get("sub"))
    if not a or a.module != "auto":
        raise HTTPException(401, "Application not found")
    return a


def application_view(a: PartnerApplication) -> dict:
    x = a.extra or {}
    return {"reference": a.reference, "status": a.status, "kind": x.get("kind"), "business_name": a.business_name,
            "email": a.primary_contact_email, "message": a.additional_info_message if a.status == "additional_info_required" else None,
            "rejection_reason": a.rejection_reason, "submitted_at": a.submitted_at.isoformat() if a.submitted_at else None, **docs_out(a)}


@router.get("/application")
async def my_application(a: PartnerApplication = Depends(get_applicant)):
    return application_view(a)


@router.post("/application/documents")
async def add_document(request: Request, doc_type: DocType = Form(...), file: UploadFile = File(...),
                       a: PartnerApplication = Depends(get_applicant), session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="auto_applicant_docs", limit=60, per_seconds=3600)
    if a.status not in OPEN_STATUSES:
        raise HTTPException(409, {"code": "application_closed", "message": f"This application is already {a.status}"})
    x = dict(a.extra or {})
    if len(x.get("documents") or []) >= 20:
        raise HTTPException(422, {"code": "too_many_docs", "message": "Maximum 20 documents"})
    meta = await store_doc(file, DOC_AREA)
    x["documents"] = [*(x.get("documents") or []), doc_from_ref(sign_upload(meta), doc_type)]
    a.extra = x
    await session.commit()
    return application_view(a)


@router.delete("/application/documents/{doc_id}")
async def remove_document(doc_id: str, a: PartnerApplication = Depends(get_applicant), session: AsyncSession = Depends(get_session)):
    if a.status != "additional_info_required":
        raise HTTPException(409, {"code": "doc_locked", "message": "Documents can only be removed while BAKED is asking for changes"})
    x = dict(a.extra or {})
    x["documents"] = [d for d in x.get("documents") or [] if d["id"] != doc_id]
    a.extra = x
    await session.commit()
    return application_view(a)


@router.get("/application/documents/{doc_id}")
async def get_my_document(doc_id: str, a: PartnerApplication = Depends(get_applicant)):
    return serve_doc(a, doc_id)


class ResubmitIn(BaseModel):
    note: Optional[str] = Field(None, max_length=1000)


@router.post("/application/resubmit")
async def resubmit(body: ResubmitIn, a: PartnerApplication = Depends(get_applicant), session: AsyncSession = Depends(get_session)):
    if a.status != "additional_info_required":
        raise HTTPException(409, {"code": "not_requested", "message": "BAKED has not requested anything for this application"})
    x = dict(a.extra or {})
    still = outstanding(x)
    if still:
        raise HTTPException(422, {"code": "docs_missing", "missing": still, "message": "Please attach every requested document"})
    if body.note:
        x["applicant_note"] = body.note.strip()
    a.extra, a.status, a.submitted_at = x, "submitted", now()
    await session.commit()
    return application_view(a)
