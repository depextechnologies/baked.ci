"""bAUTO dealer sign-up portal: applications, admin review, partner vehicles CRUD/moderation, security."""
import io
import os
import uuid

import pytest
import requests
from PIL import Image

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
DEALER = {"email": "dealer.demo@baked.ci", "password": "DealerDemo@2026"}
BROKER = {"email": "carbroker.demo@baked.ci", "password": "CarBroker@2026"}
APPLICANT = {"email": "autoapplicant.demo@baked.ci", "password": "AutoApplicant@2026"}
IMMO = {"email": "agency.demo@baked.ci", "password": "AgencyDemo@2026"}
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
DEALER_DOCS = ["id_document", "rccm", "tax_id", "address_proof", "partner_agreement"]
BROKER_DOCS = ["id_document", "address_proof", "rccm", "licence", "partner_agreement"]
STATE = {}


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


def jpg(color=(200, 30, 40)):
    b = io.BytesIO()
    Image.new("RGB", (64, 48), color).save(b, "JPEG")
    return b.getvalue()


def upload_doc():
    r = requests.post(f"{API}/auto/partner/apply/documents", files={"file": ("d.pdf", PDF, "application/pdf")}, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()["ref"]


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def dealer_h():
    r = requests.post(f"{API}/auto/partner/login", json=DEALER, timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def taxo(dealer_h):
    brands = requests.get(f"{API}/auto/partner/brands", headers=dealer_h, timeout=30).json()
    cats = requests.get(f"{API}/auto/categories", timeout=30).json()
    locs = requests.get(f"{API}/immo/locations", timeout=30).json()
    b = next(x for x in brands if x["models"])
    return {"brand": b["id"], "model": b["models"][0]["id"], "cat": cats[0]["id"],
            "loc": next(x["id"] for x in locs if x["level"] in ("commune", "neighbourhood"))}


def apply_body(kind, email, docs):
    return {"kind": kind, "business_name": f"TEST_{kind} Motors", "contact_name": "TEST Contact", "email": email, "phone": "+2250700000001",
            "password": "TestPass123!", "address_text": "Marcory", "accept_terms": True, "documents": docs}


# ── Applications ──
class TestApplications:
    def test_missing_docs_422(self):
        email = f"test_auto_{uuid.uuid4().hex[:6]}@test.example"
        r = requests.post(f"{API}/auto/partner/apply", json=apply_body("broker", email, [{"type": "id_document", "ref": upload_doc()}]), timeout=30)
        assert r.status_code == 422
        assert set(r.json()["detail"]["missing"]) == {"address_proof", "rccm", "licence", "partner_agreement"}

    def test_pdf_magic_check(self):
        r = requests.post(f"{API}/auto/partner/apply/documents", files={"file": ("d.pdf", b"notapdf", "application/pdf")}, timeout=30)
        assert r.status_code == 400

    def test_apply_dealer_and_login_applicant(self):
        email = f"test_auto_{uuid.uuid4().hex[:6]}@test.example"
        r = requests.post(f"{API}/auto/partner/apply", json=apply_body("dealer", email, [{"type": t, "ref": upload_doc()} for t in DEALER_DOCS]), timeout=30)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["reference"].startswith("AUTO-CI-2026-") and d["status"] == "submitted"
        STATE["email"] = email
        # duplicate pending application
        r2 = requests.post(f"{API}/auto/partner/apply", json=apply_body("dealer", email, [{"type": t, "ref": upload_doc()} for t in DEALER_DOCS]), timeout=30)
        assert r2.status_code == 409
        lg = requests.post(f"{API}/auto/partner/login", json={"email": email, "password": "TestPass123!"}, timeout=30)
        assert lg.status_code == 200 and "applicant_token" in lg.json()
        STATE["app_tok"] = lg.json()["applicant_token"]
        me = requests.get(f"{API}/auto/partner/application", headers=H(STATE["app_tok"]), timeout=30).json()
        assert me["status"] == "submitted" and len(me["documents"]) == 5 and me["missing_required"] == []
        # applicant token can't hit partner endpoints
        assert requests.get(f"{API}/auto/partner/me", headers=H(STATE["app_tok"]), timeout=30).status_code == 403

    def test_wrong_password_401(self):
        r = requests.post(f"{API}/auto/partner/login", json={"email": DEALER["email"], "password": "nope12345"}, timeout=30)
        assert r.status_code == 401

    def test_admin_request_info_then_resubmit_then_approve(self, admin_h):
        apps = requests.get(f"{API}/admin/auto/applications", headers=admin_h, timeout=30).json()
        a = next(x for x in apps if x["email"] == STATE["email"])
        STATE["app_id"] = a["id"]
        assert a["kind"] == "dealer" and len(a["documents"]) == 5
        doc = requests.get(f"{API}/admin/auto/applications/{a['id']}/documents/{a['documents'][0]['id']}", headers=admin_h, timeout=30)
        assert doc.status_code == 200
        assert requests.post(f"{API}/admin/auto/applications/{a['id']}/request-info", headers=admin_h, json={"documents": ["other"]}, timeout=30).status_code == 422
        r = requests.post(f"{API}/admin/auto/applications/{a['id']}/request-info", headers=admin_h, json={"reason": "TEST need other", "documents": ["other"]}, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "additional_info_required"
        me = requests.get(f"{API}/auto/partner/application", headers=H(STATE["app_tok"]), timeout=30).json()
        assert me["message"] == "TEST need other" and me["requested_docs"] == ["other"]
        assert requests.post(f"{API}/auto/partner/application/resubmit", headers=H(STATE["app_tok"]), json={}, timeout=30).status_code == 422
        up = requests.post(f"{API}/auto/partner/application/documents", headers=H(STATE["app_tok"]), data={"doc_type": "other"},
                           files={"file": ("o.pdf", PDF, "application/pdf")}, timeout=30)
        assert up.status_code == 200, up.text
        rs = requests.post(f"{API}/auto/partner/application/resubmit", headers=H(STATE["app_tok"]), json={"note": "done"}, timeout=30)
        assert rs.status_code == 200 and rs.json()["status"] == "submitted"
        ap = requests.post(f"{API}/admin/auto/applications/{a['id']}/approve", headers=admin_h, timeout=30)
        assert ap.status_code == 200, ap.text
        STATE["new_partner_id"] = ap.json()["partner_id"]
        lg = requests.post(f"{API}/auto/partner/login", json={"email": STATE["email"], "password": "TestPass123!"}, timeout=30)
        assert lg.status_code == 200 and "access_token" in lg.json()
        STATE["new_h"] = H(lg.json()["access_token"])
        me = requests.get(f"{API}/auto/partner/me", headers=STATE["new_h"], timeout=30).json()
        assert me["profile"]["kind"] == "dealer" and me["profile"]["is_verified"] is True
        # approve again → 409
        assert requests.post(f"{API}/admin/auto/applications/{a['id']}/approve", headers=admin_h, timeout=30).status_code == 409

    def test_demo_applicant_state(self):
        lg = requests.post(f"{API}/auto/partner/login", json=APPLICANT, timeout=30)
        assert lg.status_code == 200 and "applicant_token" in lg.json()
        me = requests.get(f"{API}/auto/partner/application", headers=H(lg.json()["applicant_token"]), timeout=30).json()
        assert me["status"] == "additional_info_required" and "tax_id" in me["requested_docs"]


# ── Security ──
class TestSecurity:
    def test_immo_token_rejected(self):
        r = requests.post(f"{API}/immo/partner/login", json=IMMO, timeout=30)
        assert r.status_code == 200, r.text
        assert requests.get(f"{API}/auto/partner/me", headers=H(r.json()["access_token"]), timeout=30).status_code == 403

    def test_no_token_401(self):
        assert requests.get(f"{API}/auto/partner/vehicles", timeout=30).status_code == 401

    def test_bad_photo_type(self, dealer_h):
        r = requests.post(f"{API}/auto/partner/uploads", headers=dealer_h, files={"file": ("x.jpg", b"notimage", "image/jpeg")}, timeout=30)
        assert r.status_code == 400


# ── Vehicles lifecycle ──
class TestVehicles:
    def body(self, taxo, images, **kw):
        b = {"condition": "used", "category_id": taxo["cat"], "brand_id": taxo["brand"], "model_id": taxo["model"], "year_manufactured": 2019,
             "mileage_km": 50000, "fuel_type": "petrol", "transmission": "automatic", "price_type": "fixed", "price": 9500000,
             "location_id": taxo["loc"], "description_fr": "TEST_ Véhicule très propre, entretien complet chez le concessionnaire.",
             "images": images, "features": []}
        b.update(kw)
        return b

    def test_full_lifecycle(self, dealer_h, admin_h, taxo):
        imgs = []
        for c in [(10, 10, 10), (90, 90, 90), (200, 0, 0)]:
            r = requests.post(f"{API}/auto/partner/uploads", headers=dealer_h, files={"file": ("p.jpg", jpg(c), "image/jpeg")}, timeout=30)
            assert r.status_code == 200, r.text
            imgs.append(r.json()["url"])
        assert requests.get(API.replace("/api", "") + imgs[0], timeout=30).status_code == 200
        # external URL rejected
        ext = requests.post(f"{API}/auto/partner/vehicles", headers=dealer_h, json=self.body(taxo, ["https://example.com/a.jpg"]), timeout=30)
        assert ext.status_code == 422
        # draft with 1 photo → submit 422
        r = requests.post(f"{API}/auto/partner/vehicles", headers=dealer_h, json=self.body(taxo, imgs[:1]), timeout=30)
        assert r.status_code == 201, r.text
        v = r.json()
        STATE["vid"] = v["id"]
        assert v["status"] == "draft" and "images" in v["missing"]
        assert requests.post(f"{API}/auto/partner/vehicles/{v['id']}/submit", headers=dealer_h, timeout=30).status_code == 422
        # other partner can't see it
        bh = H(requests.post(f"{API}/auto/partner/login", json=BROKER, timeout=30).json()["access_token"])
        assert requests.get(f"{API}/auto/partner/vehicles/{v['id']}", headers=bh, timeout=30).status_code == 404
        assert requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=bh, json=self.body(taxo, []), timeout=30).status_code == 404
        # update with 3 photos & submit
        u = requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, json=self.body(taxo, imgs), timeout=30)
        assert u.status_code == 200 and u.json()["missing"] == []
        s = requests.post(f"{API}/auto/partner/vehicles/{v['id']}/submit", headers=dealer_h, timeout=30)
        assert s.status_code == 200 and s.json()["status"] == "pending_review"
        # admin reject → reason, resubmit, approve
        rj = requests.post(f"{API}/admin/auto/vehicles/{v['id']}/reject", headers=admin_h, json={"reason": "TEST blurry"}, timeout=30)
        assert rj.status_code == 200
        g = requests.get(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, timeout=30).json()
        assert g["status"] == "rejected" and g["rejection_reason"] == "TEST blurry"
        assert requests.post(f"{API}/auto/partner/vehicles/{v['id']}/submit", headers=dealer_h, timeout=30).json()["status"] == "pending_review"
        pend = requests.get(f"{API}/admin/auto/vehicles?status=pending_review", headers=admin_h, timeout=30).json()
        assert any(x["id"] == v["id"] for x in pend)
        assert requests.post(f"{API}/admin/auto/vehicles/{v['id']}/approve", headers=admin_h, timeout=30).status_code == 200
        pub = requests.get(f"{API}/auto/vehicles/{v['slug']}", timeout=30)
        assert pub.status_code == 200 and pub.json()["mileage_km"] == 50000
        partner_slug = requests.get(f"{API}/auto/partner/me", headers=dealer_h, timeout=30).json()["profile"]["slug"]
        srch = requests.get(f"{API}/auto/vehicles", params={"partner": partner_slug, "page_size": 60}, timeout=30).json()
        items = srch.get("items", srch if isinstance(srch, list) else [])
        assert any(x["id"] == v["id"] for x in items), "approved vehicle missing from public search"
        # live edit: mileage pending, price immediate
        e = requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, json=self.body(taxo, imgs, mileage_km=61000, price=9000000), timeout=30)
        assert e.status_code == 200 and e.json()["pending_changes"] == {"mileage_km": 61000}
        pub = requests.get(f"{API}/auto/vehicles/{v['slug']}", timeout=30).json()
        assert pub["mileage_km"] == 50000 and float(pub["price"]) == 9000000
        # second edit (price only, form carries pending value) keeps pending changes
        e2 = requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, json=self.body(taxo, imgs, mileage_km=61000, price=8900000), timeout=30)
        assert e2.json()["pending_changes"] == {"mileage_km": 61000}
        chg = requests.get(f"{API}/admin/auto/vehicles?changes=true", headers=admin_h, timeout=30).json()
        assert any(x["id"] == v["id"] for x in chg)
        assert requests.post(f"{API}/admin/auto/vehicles/{v['id']}/reject-changes", headers=admin_h, json={"reason": "TEST no"}, timeout=30).status_code == 200
        assert requests.get(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, timeout=30).json()["pending_changes"] is None
        requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, json=self.body(taxo, imgs, mileage_km=62000, price=8900000), timeout=30)
        assert requests.post(f"{API}/admin/auto/vehicles/{v['id']}/approve-changes", headers=admin_h, json={}, timeout=30).status_code == 200
        assert requests.get(f"{API}/auto/vehicles/{v['slug']}", timeout=30).json()["mileage_km"] == 62000
        # status transitions
        st = lambda s: requests.post(f"{API}/auto/partner/vehicles/{v['id']}/status", headers=dealer_h, json={"status": s}, timeout=30)
        assert st("reserved").json()["status"] == "reserved"
        assert st("active").json()["status"] == "active"
        assert st("unpublished").json()["status"] == "unpublished"
        assert requests.get(f"{API}/auto/vehicles/{v['slug']}", timeout=30).status_code == 404
        assert st("active").status_code == 200
        assert st("sold").json()["status"] == "sold"
        assert st("active").status_code == 409
        assert requests.put(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, json=self.body(taxo, imgs), timeout=30).status_code == 409
        assert requests.delete(f"{API}/auto/partner/vehicles/{v['id']}", headers=dealer_h, timeout=30).status_code == 409
        assert requests.post(f"{API}/auto/partner/vehicles/{v['id']}/archive", headers=dealer_h, timeout=30).status_code == 200

    def test_on_request_and_delete_draft(self, dealer_h, taxo):
        r = requests.post(f"{API}/auto/partner/vehicles", headers=dealer_h, json=self.body(taxo, [], price_type="on_request", price=None), timeout=30)
        assert r.status_code == 201 and r.json()["price"] is None
        assert requests.post(f"{API}/auto/partner/vehicles", headers=dealer_h, json=self.body(taxo, [], price=None), timeout=30).status_code == 422
        d = requests.delete(f"{API}/auto/partner/vehicles/{r.json()['id']}", headers=dealer_h, timeout=30)
        assert d.status_code == 200
        assert requests.get(f"{API}/auto/partner/vehicles/{r.json()['id']}", headers=dealer_h, timeout=30).status_code == 404

    def test_dashboard(self, dealer_h):
        d = requests.get(f"{API}/auto/partner/dashboard", headers=dealer_h, timeout=30).json()
        assert "by_status" in d and isinstance(d["views"], int)


# ── Profile (on newly approved TEST partner) ──
class TestProfile:
    def test_profile_update_public(self):
        h = STATE.get("new_h")
        if not h:
            pytest.skip("no new partner")
        r = requests.post(f"{API}/auto/partner/uploads", headers=h, files={"file": ("l.png", jpg(), "image/jpeg")}, timeout=30)
        logo = r.json()["url"]
        bad = requests.put(f"{API}/auto/partner/profile", headers=h, json={"display_name": "TEST_X", "phone": "+2250700000001", "logo": "https://evil.com/x.png"}, timeout=30)
        assert bad.status_code == 422
        p = requests.put(f"{API}/auto/partner/profile", headers=h, json={"display_name": "TEST_Updated Motors", "phone": "+2250700000009",
                                                                           "business_hours": "Lun-Sam 8h-18h", "logo": logo}, timeout=30)
        assert p.status_code == 200, p.text
        slug = p.json()["profile"]["slug"]
        pub = requests.get(f"{API}/auto/dealers/{slug}", timeout=30)
        assert pub.status_code == 200
        assert "TEST_Updated Motors" in pub.text
