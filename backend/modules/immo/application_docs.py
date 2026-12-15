"""bIMMO partner applications: supporting documents + applicant self-service (status, requested docs, resubmit)."""
from __future__ import annotations

import os
import uuid
from urllib.parse import quote
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional

import jwt
from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, Response, UploadFile
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.models import PartnerApplication
from core.providers import object_storage as storage
from core.utils.rate_limit import check_rate_limit

router = APIRouter(prefix="/immo/partner", tags=["immo-partner-application"])
now = lambda: datetime.now(timezone.utc)  # noqa: E731

DOC_TYPES = ("id_document", "licence", "address_proof", "rccm", "tax_id", "other")
REQUIRED_DOCS = {"broker": ("id_document", "licence", "address_proof"), "agency": ()}
DOC_MIME = {"application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}
MAX_DOC_BYTES = 10 * 1024 * 1024
DocType = Literal["id_document", "licence", "address_proof", "rccm", "tax_id", "other"]


def _doc_key(ext: str, area: str) -> str:
    return f"{storage.APP_NAME}/{area}/applications/{uuid.uuid4().hex}.{ext}"


async def store_doc(file: UploadFile, area: str = "immo-private") -> dict:
    ext = DOC_MIME.get((file.content_type or "").lower())
    if not ext:
        raise HTTPException(400, {"code": "invalid_doc_type", "message": "Documents must be PDF, JPG, PNG or WEBP"})
    data = await file.read()
    if not data:
        raise HTTPException(400, {"code": "empty_doc", "message": "Empty file"})
    if len(data) > MAX_DOC_BYTES:
        raise HTTPException(413, {"code": "doc_too_large", "message": "Each document must be 10 MB or less"})
    if ext == "pdf" and not data.startswith(b"%PDF"):
        raise HTTPException(400, {"code": "invalid_doc_type", "message": "Documents must be PDF, JPG, PNG or WEBP"})
    key = _doc_key(ext, area)
    try:
        storage.put_object(key, data, file.content_type)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(502, {"code": "upload_failed", "message": f"Upload failed: {e}"})
    return {"key": key, "name": (file.filename or f"document.{ext}")[:150], "content_type": file.content_type, "size": len(data)}


def sign_upload(meta: dict) -> str:
    return jwt.encode({**meta, "kind": "immo_doc", "exp": now() + timedelta(hours=6)}, os.environ["JWT_SECRET"], algorithm="HS256")


def doc_from_ref(ref: str, doc_type: str) -> dict:
    try:
        m = jwt.decode(ref, os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(422, {"code": "invalid_doc_ref", "message": "A document upload expired, please attach it again"})
    if m.get("kind") != "immo_doc":
        raise HTTPException(422, {"code": "invalid_doc_ref", "message": "A document upload expired, please attach it again"})
    return {"id": uuid.uuid4().hex[:12], "type": doc_type, "key": m["key"], "name": m["name"],
            "content_type": m["content_type"], "size": m["size"], "uploaded_at": now().isoformat()}


def missing_required(kind: str, docs: list) -> list:
    have = {d["type"] for d in docs}
    return [t for t in REQUIRED_DOCS.get(kind, ()) if t not in have]


def docs_out(a: PartnerApplication) -> dict:
    x = a.extra or {}
    docs = [{k: d[k] for k in ("id", "type", "name", "content_type", "size", "uploaded_at")} for d in x.get("documents") or []]
    return {"documents": docs, "requested_docs": x.get("requested_docs") or [], "missing_required": missing_required(x.get("kind") or "agency", docs)}


def _disposition(name: str) -> str:
    ascii_name = "".join(c if 32 <= ord(c) < 127 and c not in '"\\' else "_" for c in name) or "document"
    return f"inline; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(name)}"


def serve_doc(a: PartnerApplication, doc_id: str) -> Response:
    d = next((d for d in (a.extra or {}).get("documents") or [] if d["id"] == doc_id), None)
    if not d:
        raise HTTPException(404, "Document not found")
    try:
        content, ct = storage.get_object(d["key"])
    except Exception:  # noqa: BLE001
        raise HTTPException(404, "Document not found")
    return Response(content=content, media_type=d.get("content_type") or ct,
                    headers={"Cache-Control": "private, no-store", "Content-Disposition": _disposition(d["name"])})


@router.post("/apply/documents")
async def upload_apply_document(request: Request, file: UploadFile = File(...)):
    check_rate_limit(request, bucket="immo_apply_docs", limit=40, per_seconds=3600)
    meta = await store_doc(file)
    return {"ref": sign_upload(meta), "name": meta["name"], "size": meta["size"], "content_type": meta["content_type"]}


# ── Applicant self-service (signed in with the email/password used at sign-up) ──
async def get_applicant(authorization: Optional[str] = Header(default=None), session: AsyncSession = Depends(get_session)) -> PartnerApplication:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Not authenticated")
    try:
        claims = jwt.decode(authorization[7:], os.environ["JWT_SECRET"], algorithms=["HS256"])
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Session expired")
    if claims.get("role") != "immo_applicant":
        raise HTTPException(403, "Applicant session required")
    a = await session.get(PartnerApplication, claims.get("sub"))
    if not a or a.module != "immo":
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


def _editable(a: PartnerApplication) -> None:
    if a.status not in ("submitted", "under_review", "additional_info_required"):
        raise HTTPException(409, {"code": "application_closed", "message": f"This application is already {a.status}"})


@router.post("/application/documents")
async def add_document(request: Request, doc_type: DocType = Form(...), file: UploadFile = File(...),
                       a: PartnerApplication = Depends(get_applicant), session: AsyncSession = Depends(get_session)):
    check_rate_limit(request, bucket="immo_applicant_docs", limit=60, per_seconds=3600)
    _editable(a)
    x = dict(a.extra or {})
    if len(x.get("documents") or []) >= 20:
        raise HTTPException(422, {"code": "too_many_docs", "message": "Maximum 20 documents"})
    meta = await store_doc(file)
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
    note: Optional[str] = None


@router.post("/application/resubmit")
async def resubmit(body: ResubmitIn, a: PartnerApplication = Depends(get_applicant), session: AsyncSession = Depends(get_session)):
    if a.status != "additional_info_required":
        raise HTTPException(409, {"code": "not_requested", "message": "BAKED has not requested anything for this application"})
    x = dict(a.extra or {})
    have = {d["type"] for d in x.get("documents") or []}
    still = [t for t in x.get("requested_docs") or [] if t not in have] + [t for t in missing_required(x.get("kind") or "agency", x.get("documents") or []) if t not in (x.get("requested_docs") or [])]
    if still:
        raise HTTPException(422, {"code": "docs_missing", "missing": still, "message": "Please attach every requested document"})
    if body.note:
        x["applicant_note"] = body.note.strip()[:1000]
    a.extra, a.status, a.submitted_at = x, "submitted", now()
    await session.commit()
    return application_view(a)
