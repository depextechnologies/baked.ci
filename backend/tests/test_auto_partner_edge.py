"""bAUTO applications edge cases: requested-doc resubmit loophole, doc-ref reuse across slots."""
import os
import uuid

import requests

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
DOCS = ["id_document", "rccm", "tax_id", "address_proof", "partner_agreement"]


def _ref():
    return requests.post(f"{API}/auto/partner/apply/documents", files={"file": ("d.pdf", PDF, "application/pdf")}, timeout=30).json()["ref"]


def test_same_doc_ref_reused_for_all_slots_rejected():
    one = _ref()
    body = {"kind": "dealer", "business_name": "TEST_Edge Motors", "contact_name": "TEST Edge", "email": f"test_auto_edge_{uuid.uuid4().hex[:6]}@test.example",
            "phone": "+2250700000002", "password": "TestPass123!", "address_text": "Plateau", "accept_terms": True, "documents": [{"type": t, "ref": one} for t in DOCS]}
    r = requests.post(f"{API}/auto/partner/apply", json=body, timeout=30)
    assert r.status_code == 422 and r.json()["detail"]["code"] == "duplicate_doc"


def test_resubmit_needs_fresh_upload_of_requested_doc():
    email = f"test_auto_edge_{uuid.uuid4().hex[:6]}@test.example"
    body = {"kind": "dealer", "business_name": "TEST_Edge Motors", "contact_name": "TEST Edge", "email": email, "phone": "+2250700000002",
            "password": "TestPass123!", "address_text": "Plateau", "accept_terms": True, "documents": [{"type": t, "ref": _ref()} for t in DOCS]}
    r = requests.post(f"{API}/auto/partner/apply", json=body, timeout=30)
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['applicant_token']}"}
    ah = {"Authorization": f"Bearer {requests.post(f'{API}/admin/auth/login', json=ADMIN, timeout=30).json()['access_token']}"}
    app_id = next(a["id"] for a in requests.get(f"{API}/admin/auto/applications", headers=ah, timeout=30).json() if a["email"] == email)
    requests.post(f"{API}/admin/auto/applications/{app_id}/request-info", headers=ah, json={"reason": "TEST resend tax id", "documents": ["tax_id"]}, timeout=30)
    assert requests.get(f"{API}/auto/partner/application", headers=h, timeout=30).json()["outstanding"] == ["tax_id"]
    assert requests.post(f"{API}/auto/partner/application/resubmit", headers=h, json={}, timeout=30).status_code == 422
    up = requests.post(f"{API}/auto/partner/application/documents", headers=h, data={"doc_type": "tax_id"}, files={"file": ("t.pdf", PDF, "application/pdf")}, timeout=30)
    assert up.json()["outstanding"] == []
    assert requests.post(f"{API}/auto/partner/application/resubmit", headers=h, json={}, timeout=30).json()["status"] == "submitted"
    requests.post(f"{API}/admin/auto/applications/{app_id}/reject", headers=ah, json={"reason": "TEST cleanup"}, timeout=30)
