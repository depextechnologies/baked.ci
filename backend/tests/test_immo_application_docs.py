"""bIMMO partner application documents: broker required docs, applicant self-service, admin request-docs/approve, demo logins, security.
Stateful — run serially: pytest tests/test_immo_application_docs.py -n0"""
import base64
import json
import os
import random
import re
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
PWD = "TestPass@2026"
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64 + b"\xff\xd9"
DEMOS = {"agency": ("agency.demo@baked.ci", "AgencyDemo@2026"), "broker": ("broker.demo@baked.ci", "BrokerDemo@2026")}
APPLICANT_DEMO = ("applicant.demo@baked.ci", "ApplicantDemo@2026")


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def upload(name="doc.pdf", data=PDF, ct="application/pdf"):
    return requests.post(f"{API}/immo/partner/apply/documents", files={"file": (name, data, ct)}, headers=xff(), timeout=30)


def refs(types=("id_document", "licence", "address_proof")):
    out = []
    for t in types:
        r = upload(f"TEST_{t}.pdf")
        assert r.status_code == 200, r.text
        out.append({"type": t, "ref": r.json()["ref"]})
    return out


def payload(email, kind="broker", **kw):
    p = {"kind": kind, "business_name": f"TEST_{kind} {uuid.uuid4().hex[:5]}", "contact_name": "TEST Contact", "email": email,
         "phone": "+225 07 07 07 07 07", "whatsapp": "545895959", "password": PWD, "city": "Abidjan", "address_text": "18",
         "accept_terms": True, "documents": []}
    p.update(kw)
    return p


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    tok = r.json().get("access_token") or r.json().get("token")
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def st():
    return {}


def app_id(admin_h, email):
    r = requests.get(f"{API}/admin/immo/applications", headers=admin_h, timeout=30)
    return next(a for a in r.json() if a["email"] == email.lower())


# Registration validation + docs
class TestApply:
    def test_phone_only_prefix_422(self):
        r = requests.post(f"{API}/immo/partner/apply", json=payload(f"test_{uuid.uuid4().hex[:6]}@example.com", phone="+225",
                          documents=[]), headers=xff(), timeout=30)
        assert r.status_code == 422

    def test_broker_without_docs_lists_missing(self):
        r = requests.post(f"{API}/immo/partner/apply", json=payload(f"test_{uuid.uuid4().hex[:6]}@example.com"), headers=xff(), timeout=30)
        assert r.status_code == 422
        d = r.json()["detail"]
        assert d["code"] == "docs_missing" and set(d["missing"]) == {"id_document", "licence", "address_proof"}

    def test_upload_rejects_txt_and_fake_pdf(self):
        assert upload("a.txt", b"hello", "text/plain").status_code == 400
        assert upload("a.pdf", b"notapdf", "application/pdf").status_code == 400
        assert upload("a.pdf", b"", "application/pdf").status_code == 400

    def test_upload_jpg_ok(self):
        r = upload("TEST_id.jpg", JPG, "image/jpeg")
        assert r.status_code == 200 and r.json()["name"] == "TEST_id.jpg" and r.json()["ref"]

    def test_broker_with_docs_address_18(self, st):
        st["email"] = f"test_broker_{uuid.uuid4().hex[:6]}@example.com"
        r = requests.post(f"{API}/immo/partner/apply", json=payload(st["email"], documents=refs()), headers=xff(), timeout=30)
        assert r.status_code == 201, r.text
        d = r.json()
        assert re.fullmatch(r"IMMO-CI-2026-\d{4}", d["reference"]) and d["applicant_token"]
        st["ref"], st["tok"] = d["reference"], d["applicant_token"]

    def test_agency_no_docs_and_ref_increasing(self, st):
        st["agency_email"] = f"test_agency_{uuid.uuid4().hex[:6]}@example.com"
        r = requests.post(f"{API}/immo/partner/apply", json=payload(st["agency_email"], kind="agency"), headers=xff(), timeout=30)
        assert r.status_code == 201, r.text
        assert int(r.json()["reference"][-4:]) > int(st["ref"][-4:])
        st["agency_tok"] = r.json()["applicant_token"]


# Applicant self-service + security
class TestApplicant:
    def test_login_gives_applicant_token(self, st):
        r = requests.post(f"{API}/immo/partner/login", json={"email": st["email"], "password": PWD}, headers=xff(), timeout=30)
        assert r.status_code == 200 and r.json()["applicant_token"] and r.json()["status"] == "submitted"
        st["tok"] = r.json()["applicant_token"]

    def test_application_view(self, st):
        r = requests.get(f"{API}/immo/partner/application", headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["reference"] == st["ref"] and len(d["documents"]) == 3 and d["missing_required"] == []
        st["doc_id"] = d["documents"][0]["id"]

    def test_applicant_forbidden_me(self, st):
        r = requests.get(f"{API}/immo/partner/me", headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 403

    def test_applicant_forbidden_admin_doc(self, st, admin_h):
        a = app_id(admin_h, st["email"])
        st["app_id"] = a["id"]
        r = requests.get(f"{API}/admin/immo/applications/{a['id']}/documents/{st['doc_id']}",
                         headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code in (401, 403)

    def test_no_auth_application_401(self):
        assert requests.get(f"{API}/immo/partner/application", timeout=30).status_code == 401

    def test_view_own_doc(self, st):
        r = requests.get(f"{API}/immo/partner/application/documents/{st['doc_id']}", headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 200 and r.content.startswith(b"%PDF")
        assert "no-store" in r.headers.get("cache-control", "")

    def test_private_key_not_on_public_media(self, st):
        # The signed ref payload contains the storage key; public media route must not serve it
        r = upload("TEST_leak.pdf")
        body = r.json()["ref"].split(".")[1]
        key = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))["key"]
        assert requests.get(f"{API}/immo/media/{key}", timeout=30).status_code == 404

    def test_resubmit_not_requested_409(self, st):
        r = requests.post(f"{API}/immo/partner/application/resubmit", json={}, headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 409

    def test_unicode_filename_view(self, st):
        h = {"Authorization": f"Bearer {st['tok']}"}
        r = requests.post(f"{API}/immo/partner/application/documents", data={"doc_type": "other"},
                          files={"file": ("pièce d'identité.pdf", PDF, "application/pdf")}, headers=h, timeout=30)
        assert r.status_code == 200, r.text
        did = next(d["id"] for d in r.json()["documents"] if d["type"] == "other")
        st["unicode_doc"] = did
        g = requests.get(f"{API}/immo/partner/application/documents/{did}", headers=h, timeout=30)
        assert g.status_code == 200, f"unicode filename download -> {g.status_code}"

    def test_delete_doc_locked_while_submitted(self, st):
        h = {"Authorization": f"Bearer {st['tok']}"}
        did = st.get("unicode_doc")
        if not did:
            pytest.skip("no doc")
        r = requests.delete(f"{API}/immo/partner/application/documents/{did}", headers=h, timeout=30)
        assert r.status_code == 409 and r.json()["detail"]["code"] == "doc_locked"


# Admin request-docs → applicant upload → resubmit → approve → partner login
class TestAdminFlow:
    def test_request_info_requires_message(self, admin_h, st):
        r = requests.post(f"{API}/admin/immo/applications/{st['app_id']}/request-info", json={"reason": " ", "documents": ["rccm"]}, headers=admin_h, timeout=30)
        assert r.status_code == 422

    def test_request_info_unknown_doc(self, admin_h, st):
        r = requests.post(f"{API}/admin/immo/applications/{st['app_id']}/request-info", json={"reason": "x", "documents": ["passport2"]}, headers=admin_h, timeout=30)
        assert r.status_code == 422

    def test_request_info(self, admin_h, st):
        r = requests.post(f"{API}/admin/immo/applications/{st['app_id']}/request-info",
                          json={"reason": "TEST please send RCCM and tax id", "documents": ["rccm", "tax_id"]}, headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "additional_info_required"
        lst = requests.get(f"{API}/admin/immo/applications?status=additional_info_required", headers=admin_h, timeout=30).json()
        a = next(x for x in lst if x["id"] == st["app_id"])
        assert a["requested_docs"] == ["rccm", "tax_id"] and len(a["documents"]) == 4

    def test_admin_view_doc(self, admin_h, st):
        r = requests.get(f"{API}/admin/immo/applications/{st['app_id']}/documents/{st['doc_id']}", headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.content.startswith(b"%PDF")

    def test_applicant_sees_request_and_resubmit_blocked(self, st):
        h = {"Authorization": f"Bearer {st['tok']}"}
        d = requests.get(f"{API}/immo/partner/application", headers=h, timeout=30).json()
        assert d["status"] == "additional_info_required" and d["message"].startswith("TEST") and d["requested_docs"] == ["rccm", "tax_id"]
        r = requests.post(f"{API}/immo/partner/application/resubmit", json={"note": "TEST note"}, headers=h, timeout=30)
        assert r.status_code == 422 and set(r.json()["detail"]["missing"]) == {"rccm", "tax_id"}

    def test_upload_and_resubmit(self, st, admin_h):
        h = {"Authorization": f"Bearer {st['tok']}"}
        for t in ("rccm", "tax_id"):
            r = requests.post(f"{API}/immo/partner/application/documents", data={"doc_type": t},
                              files={"file": (f"TEST_{t}.png", b"\x89PNG\r\n\x1a\n" + b"0" * 20, "image/png")}, headers=h, timeout=30)
            assert r.status_code == 200, r.text
        r = requests.post(f"{API}/immo/partner/application/resubmit", json={"note": "TEST note"}, headers=h, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "submitted"
        a = app_id(admin_h, st["email"])
        assert a["applicant_note"] == "TEST note" and len(a["documents"]) == 6

    def test_approve_and_partner_login(self, admin_h, st):
        r = requests.post(f"{API}/admin/immo/applications/{st['app_id']}/approve", headers=admin_h, timeout=30)
        assert r.status_code == 200, r.text
        r = requests.post(f"{API}/immo/partner/login", json={"email": st["email"], "password": PWD}, headers=xff(), timeout=30)
        assert r.status_code == 200 and r.json().get("access_token")
        me = requests.get(f"{API}/immo/partner/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}, timeout=30)
        assert me.status_code == 200

    def test_old_applicant_token_after_approval(self, st):
        r = requests.get(f"{API}/immo/partner/application", headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "approved"
        r = requests.post(f"{API}/immo/partner/application/documents", data={"doc_type": "other"},
                          files={"file": ("x.pdf", PDF, "application/pdf")}, headers={"Authorization": f"Bearer {st['tok']}"}, timeout=30)
        assert r.status_code == 409

    def test_cleanup_reject_agency(self, admin_h, st):
        a = app_id(admin_h, st["agency_email"])
        r = requests.post(f"{API}/admin/immo/applications/{a['id']}/reject", json={"reason": "TEST cleanup"}, headers=admin_h, timeout=30)
        assert r.status_code == 200


# Demo accounts (read-only)
class TestDemos:
    @pytest.mark.parametrize("kind", ["agency", "broker"])
    def test_demo_login_listings(self, kind):
        e, p = DEMOS[kind]
        r = requests.post(f"{API}/immo/partner/login", json={"email": e, "password": p}, headers=xff(), timeout=30)
        assert r.status_code == 200 and r.json().get("access_token"), r.text
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert requests.get(f"{API}/immo/partner/me", headers=h, timeout=30).status_code == 200
        props = requests.get(f"{API}/immo/partner/properties", headers=h, timeout=30).json()
        items = props if isinstance(props, list) else props.get("items", [])
        assert len(items) == 2 and all("DEMO" in (x.get("title_fr") or x.get("title") or "") for x in items)

    def test_applicant_demo_state(self):
        r = requests.post(f"{API}/immo/partner/login", json=dict(zip(("email", "password"), APPLICANT_DEMO)), headers=xff(), timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "additional_info_required"
        d = requests.get(f"{API}/immo/partner/application", headers={"Authorization": f"Bearer {r.json()['applicant_token']}"}, timeout=30).json()
        assert set(d["requested_docs"]) == {"rccm", "tax_id"} and d["message"] and len(d["documents"]) >= 1
