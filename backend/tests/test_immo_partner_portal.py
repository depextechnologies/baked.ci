"""bIMMO Phase 2 regression: broker partner portal (apply/login/admin applications/profile/uploads/listings/revisions)."""
import io
import os
import random
import struct
import uuid
import zlib

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
BROKER = {"email": "qa-broker-27582@test.example", "password": "Broker123!"}
MART = {"email": "partner-alpha-store@test.example", "password": "Alpha1234!Beta"}
PWD = "TestBroker123!"
RUN = uuid.uuid4().hex[:6]
# Unique synthetic client IP per run so we don't burn the shared per-IP rate limit (also proves XFF is trusted)
XFF = {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def png_bytes(color=(166, 89, 255)):
    raw = b"".join(b"\x00" + bytes(color) * 4 for _ in range(4))
    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


def doc_refs(api, types=("id_document", "licence", "address_proof")):
    pdf = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
    out = []
    for t in types:
        r = requests.post(f"{api}/immo/partner/apply/documents", files={"file": ("d.pdf", pdf, "application/pdf")},
                          headers={"X-Forwarded-For": f"10.9.{random.randint(1, 250)}.{random.randint(1, 250)}"}, timeout=30)
        assert r.status_code == 200, r.text
        out.append({"type": t, "ref": r.json()["ref"]})
    return out


def apply_payload(email, **kw):
    d = {"kind": "broker", "business_name": f"TEST_Broker {RUN}", "contact_name": "TEST Contact", "email": email,
         "phone": "+225 07 00 00 12 34", "password": PWD, "city": "Abidjan", "address_text": "Cocody Riviera 3",
         "licence_number": "LIC-1", "accept_terms": True, "documents": doc_refs(API)}
    d.update(kw)
    return d


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    d = r.json()
    return {"Authorization": f"Bearer {d.get('access_token') or d.get('token')}"}


@pytest.fixture(scope="module")
def taxonomy():
    cats = requests.get(f"{API}/immo/categories", timeout=30).json()
    locs = requests.get(f"{API}/immo/locations", params={"country": "CI"}, timeout=30).json()
    ams = requests.get(f"{API}/immo/amenities", timeout=30).json()
    commune = next(l for l in locs if l["level"] == "commune")
    return {"cat": cats[0]["id"], "loc": commune["id"], "amenity": ams[0]["slug"] if ams else None}


@pytest.fixture(scope="module")
def state():
    return {}


# ── Apply / login / admin applications ──────────────────────────────────────
class TestApplication:
    def test_apply_creates_reference(self, state):
        state["email"] = f"test_immo_{RUN}@test.example"
        r = requests.post(f"{API}/immo/partner/apply", json=apply_payload(state["email"]), headers=XFF, timeout=30)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["reference"].startswith("IMMO-CI-2026-") and d["status"] == "submitted"
        state["reference"] = d["reference"]

    def test_duplicate_pending(self, state):
        r = requests.post(f"{API}/immo/partner/apply", json=apply_payload(state["email"].upper()), headers=XFF, timeout=30)
        assert r.status_code == 409 and r.json()["detail"]["code"] == "application_pending"

    def test_terms_false_422(self):
        r = requests.post(f"{API}/immo/partner/apply", json=apply_payload(f"t2_{RUN}@test.example", accept_terms=False), headers=XFF, timeout=30)
        assert r.status_code == 422

    def test_invalid_phone_422(self):
        r = requests.post(f"{API}/immo/partner/apply", json=apply_payload(f"t3_{RUN}@test.example", phone="abc-defg-hij"), headers=XFF, timeout=30)
        assert r.status_code == 422

    def test_login_pending_gives_applicant_session(self, state):
        r = requests.post(f"{API}/immo/partner/login", json={"email": state["email"], "password": PWD}, headers=XFF, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert "access_token" not in d and d["applicant_token"] and d["reference"] == state["reference"]
        me = requests.get(f"{API}/immo/partner/application", headers={"Authorization": f"Bearer {d['applicant_token']}"}, timeout=30)
        assert me.status_code == 200 and len(me.json()["documents"]) == 3
        assert requests.get(f"{API}/immo/partner/me", headers={"Authorization": f"Bearer {d['applicant_token']}"}, timeout=30).status_code == 403

    def test_login_wrong_password_401(self, state):
        r = requests.post(f"{API}/immo/partner/login", json={"email": state["email"], "password": "nope12345"}, headers=XFF, timeout=30)
        assert r.status_code == 401

    def test_admin_list_submitted(self, admin_h, state):
        r = requests.get(f"{API}/admin/immo/applications", params={"status": "submitted"}, headers=admin_h, timeout=30)
        assert r.status_code == 200
        row = next(a for a in r.json() if a["reference"] == state["reference"])
        assert row["email"] == state["email"] and row["kind"] == "broker" and "password_hash" not in str(row)
        state["app_id"] = row["id"]

    def test_reject_requires_reason(self, admin_h, state):
        r = requests.post(f"{API}/admin/immo/applications/{state['app_id']}/reject", json={"reason": " "}, headers=admin_h, timeout=30)
        assert r.status_code == 422
        r = requests.post(f"{API}/admin/immo/applications/{state['app_id']}/request-info", json={}, headers=admin_h, timeout=30)
        assert r.status_code == 422

    def test_request_info_then_approve(self, admin_h, state):
        r = requests.post(f"{API}/admin/immo/applications/{state['app_id']}/request-info", json={"reason": "TEST send RCCM", "documents": ["rccm"]}, headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "additional_info_required"
        r = requests.post(f"{API}/immo/partner/login", json={"email": state["email"], "password": PWD}, headers=XFF, timeout=30)
        ah = {"Authorization": f"Bearer {r.json()['applicant_token']}"}
        v = requests.get(f"{API}/immo/partner/application", headers=ah, timeout=30).json()
        assert v["message"] == "TEST send RCCM" and v["requested_docs"] == ["rccm"]
        assert requests.post(f"{API}/immo/partner/application/resubmit", json={}, headers=ah, timeout=30).status_code == 422
        pdf = b"%PDF-1.4\n%%EOF"
        r = requests.post(f"{API}/immo/partner/application/documents", data={"doc_type": "rccm"}, files={"file": ("r.pdf", pdf, "application/pdf")}, headers=ah, timeout=30)
        assert r.status_code == 200 and len(r.json()["documents"]) == 4
        bad = requests.post(f"{API}/immo/partner/application/documents", data={"doc_type": "rccm"}, files={"file": ("x.exe", b"MZ", "application/x-msdownload")}, headers=ah, timeout=30)
        assert bad.status_code == 400
        doc = r.json()["documents"][-1]["id"]
        assert requests.get(f"{API}/immo/partner/application/documents/{doc}", headers=ah, timeout=30).content.startswith(b"%PDF")
        assert requests.get(f"{API}/admin/immo/applications/{state['app_id']}/documents/{doc}", headers=admin_h, timeout=30).status_code == 200
        assert requests.get(f"{API}/admin/immo/applications/{state['app_id']}/documents/{doc}", headers=ah, timeout=30).status_code in (401, 403)
        r = requests.post(f"{API}/immo/partner/application/resubmit", json={"note": "TEST done"}, headers=ah, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "submitted"
        r = requests.post(f"{API}/admin/immo/applications/{state['app_id']}/approve", headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.json()["partner_id"]
        state["partner_id"] = r.json()["partner_id"]
        r2 = requests.post(f"{API}/admin/immo/applications/{state['app_id']}/approve", headers=admin_h, timeout=30)
        assert r2.status_code == 409

    def test_login_approved(self, state):
        r = requests.post(f"{API}/immo/partner/login", json={"email": state["email"], "password": PWD}, headers=XFF, timeout=30)
        assert r.status_code == 200 and r.json()["access_token"]
        state["h"] = {"Authorization": f"Bearer {r.json()['access_token']}"}

    def test_rejected_application(self, admin_h):
        email = f"test_immo_rej_{RUN}@test.example"
        assert requests.post(f"{API}/immo/partner/apply", json=apply_payload(email), headers=XFF, timeout=30).status_code == 201
        apps = requests.get(f"{API}/admin/immo/applications", params={"status": "submitted"}, headers=admin_h, timeout=30).json()
        aid = next(a["id"] for a in apps if a["email"] == email)
        r = requests.post(f"{API}/admin/immo/applications/{aid}/reject", json={"reason": "TEST not eligible"}, headers=admin_h, timeout=30)
        assert r.status_code == 200
        r = requests.post(f"{API}/immo/partner/login", json={"email": email, "password": PWD}, headers=XFF, timeout=30)
        assert r.status_code == 403
        d = r.json()["detail"]
        assert d["code"] == "application_rejected" and d["reason"] == "TEST not eligible"
        assert requests.post(f"{API}/admin/immo/applications/{aid}/approve", headers=admin_h, timeout=30).status_code == 409


# ── Profile / dashboard / uploads ──────────────────────────────────────────
class TestProfileUploads:
    def test_me_and_dashboard(self, state):
        r = requests.get(f"{API}/immo/partner/me", headers=state["h"], timeout=30)
        assert r.status_code == 200 and r.json()["partner"]["owner_email"] == state["email"]
        d = requests.get(f"{API}/immo/partner/dashboard", headers=state["h"], timeout=30)
        assert d.status_code == 200 and {"by_status", "by_availability", "views", "pending_revisions"} <= set(d.json())

    def test_uploads(self, state):
        urls = []
        for i in range(4):
            r = requests.post(f"{API}/immo/partner/uploads", files={"file": (f"p{i}.png", png_bytes((i * 40, 89, 255)), "image/png")}, headers=state["h"], timeout=60)
            assert r.status_code == 200, r.text
            assert r.json()["url"].startswith("/api/immo/media/")
            urls.append(r.json()["url"])
        g = requests.get(BASE_URL + urls[0], timeout=30)
        assert g.status_code == 200 and g.headers["content-type"].startswith("image/png")
        state["urls"] = urls
        bad = requests.post(f"{API}/immo/partner/uploads", files={"file": ("x.gif", b"GIF89a", "image/gif")}, headers=state["h"], timeout=30)
        assert bad.status_code == 400
        big = requests.post(f"{API}/immo/partner/uploads", files={"file": ("b.jpg", b"\xff" * (8 * 1024 * 1024 + 10), "image/jpeg")}, headers=state["h"], timeout=120)
        assert big.status_code == 413

    def test_profile_update(self, state):
        body = {"display_name": f"TEST_Broker {RUN} Pro", "phone": "+225 0700001111", "bio_fr": "TEST bio", "logo": state["urls"][0]}
        r = requests.put(f"{API}/immo/partner/profile", json=body, headers=state["h"], timeout=30)
        assert r.status_code == 200, r.text
        m = requests.get(f"{API}/immo/partner/me", headers=state["h"], timeout=30).json()
        assert m["profile"]["display_name"] == body["display_name"] and m["profile"]["logo"] == state["urls"][0]
        bad = requests.put(f"{API}/immo/partner/profile", json={**body, "logo": "https://evil.example/x.png"}, headers=state["h"], timeout=30)
        assert bad.status_code == 422


# ── Listings lifecycle ─────────────────────────────────────────────────────
class TestListings:
    def _body(self, taxonomy, **kw):
        d = {"transaction_type": "sale", "category_id": taxonomy["cat"], "title_fr": f"TEST_Villa {RUN}", "description_fr": "court",
             "price": 50_000_000, "location_id": taxonomy["loc"], "bedrooms": 3, "bathrooms": 2, "area_m2": 200,
             "amenities": [taxonomy["amenity"]] if taxonomy["amenity"] else [], "images": []}
        d.update(kw)
        return d

    def test_create_draft_and_submit_incomplete(self, state, taxonomy):
        r = requests.post(f"{API}/immo/partner/properties", json=self._body(taxonomy), headers=state["h"], timeout=30)
        assert r.status_code == 201, r.text
        p = r.json()
        assert p["status"] == "draft" and set(p["missing"]) == {"description_fr", "images"}
        state["pid"] = p["id"]
        s = requests.post(f"{API}/immo/partner/properties/{p['id']}/submit", headers=state["h"], timeout=30)
        assert s.status_code == 422 and s.json()["detail"]["code"] == "incomplete"

    def test_foreign_image_rejected(self, state, taxonomy):
        body = self._body(taxonomy, images=["/api/immo/media/baked/immo/other_partner/x.png"])
        r = requests.put(f"{API}/immo/partner/properties/{state['pid']}", json=body, headers=state["h"], timeout=30)
        assert r.status_code == 422 and r.json()["detail"]["code"] == "invalid_image"

    def test_availability_on_draft_409(self, state):
        r = requests.post(f"{API}/immo/partner/properties/{state['pid']}/availability", json={"availability": "sold"}, headers=state["h"], timeout=30)
        assert r.status_code == 409

    def test_update_and_submit(self, state, taxonomy):
        body = self._body(taxonomy, description_fr="Belle villa moderne avec piscine et jardin arboré à Cocody.", images=state["urls"][:3])
        r = requests.put(f"{API}/immo/partner/properties/{state['pid']}", json=body, headers=state["h"], timeout=30)
        assert r.status_code == 200 and r.json()["missing"] == []
        s = requests.post(f"{API}/immo/partner/properties/{state['pid']}/submit", headers=state["h"], timeout=30)
        assert s.status_code == 200 and s.json()["status"] == "pending_review"
        assert requests.delete(f"{API}/immo/partner/properties/{state['pid']}", headers=state["h"], timeout=30).status_code == 409

    def test_other_partner_404(self, state):
        r = requests.post(f"{API}/immo/partner/login", json=BROKER, headers=XFF, timeout=30)
        if r.status_code != 200:
            pytest.skip("seed broker login failed")
        h = {"Authorization": f"Bearer {r.json()['access_token']}"}
        assert requests.get(f"{API}/immo/partner/properties/{state['pid']}", headers=h, timeout=30).status_code == 404

    def test_mart_token_forbidden(self):
        r = requests.post(f"{API}/partner/auth/login", json=MART, timeout=30)
        if r.status_code != 200:
            pytest.skip("mart login failed")
        tok = r.json().get("access_token") or r.json().get("token")
        assert requests.get(f"{API}/immo/partner/me", headers={"Authorization": f"Bearer {tok}"}, timeout=30).status_code == 403

    def test_admin_approve_public(self, admin_h, state):
        r = requests.post(f"{API}/admin/immo/properties/{state['pid']}/approve", headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "active"
        p = requests.get(f"{API}/immo/partner/properties/{state['pid']}", headers=state["h"], timeout=30).json()
        state["slug"], state["ref"] = p["slug"], p["reference"]
        pub = requests.get(f"{API}/immo/properties/{p['slug']}", timeout=30)
        assert pub.status_code == 200
        lst = requests.get(f"{API}/immo/properties", params={"q": f"TEST_Villa {RUN}"}, timeout=30)
        assert lst.status_code == 200

    def test_revision_flow(self, admin_h, state, taxonomy):
        body = self._body(taxonomy, description_fr="Belle villa moderne avec piscine et jardin arboré à Cocody.", images=state["urls"][:3], price=55_000_000)
        r = requests.put(f"{API}/immo/partner/properties/{state['pid']}", json=body, headers=state["h"], timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["pending_revision"] and d["pending_revision"]["changes"].get("price") == 55_000_000
        assert float(d["price"]) == 50_000_000
        revs = requests.get(f"{API}/admin/immo/revisions", headers=admin_h, timeout=30).json()
        rev = next(x for x in revs if x["property_id"] == state["pid"])
        assert list(rev["changes"].keys()) == ["price"], rev["changes"]
        a = requests.post(f"{API}/admin/immo/revisions/{rev['id']}/approve", json={}, headers=admin_h, timeout=30)
        assert a.status_code == 200
        p = requests.get(f"{API}/immo/partner/properties/{state['pid']}", headers=state["h"], timeout=30).json()
        assert float(p["price"]) == 55_000_000 and p["pending_revision"] is None

    def test_availability(self, state):
        h = state["h"]
        bad = requests.post(f"{API}/immo/partner/properties/{state['pid']}/availability", json={"availability": "rented"}, headers=h, timeout=30)
        assert bad.status_code == 422
        ok = requests.post(f"{API}/immo/partner/properties/{state['pid']}/availability", json={"availability": "under_offer"}, headers=h, timeout=30)
        assert ok.status_code == 200 and ok.json()["availability"] == "under_offer"

    def test_archive_and_delete_draft(self, state, taxonomy):
        h = state["h"]
        a = requests.post(f"{API}/immo/partner/properties/{state['pid']}/archive", headers=h, timeout=30)
        assert a.status_code == 200
        assert requests.get(f"{API}/immo/properties/{state['slug']}", timeout=30).status_code == 404
        r = requests.post(f"{API}/immo/partner/properties", json=self._body(taxonomy, transaction_type="rent", title_fr=f"TEST_Appart {RUN}"), headers=h, timeout=30)
        assert r.status_code == 201 and r.json()["rent_period"] == "month"
        pid2 = r.json()["id"]
        assert requests.delete(f"{API}/immo/partner/properties/{pid2}", headers=h, timeout=30).status_code == 200
        assert requests.get(f"{API}/immo/partner/properties/{pid2}", headers=h, timeout=30).status_code == 404


# ── Cross-module isolation (code review probe) ─────────────────────────────
class TestIsolation:
    def test_immo_token_on_mart_portal(self, state):
        r = requests.get(f"{API}/partner/auth/me", headers=state["h"], timeout=30)
        print("immo token on /api/partner/auth/me ->", r.status_code, r.text[:200])
        assert r.status_code in (401, 403), f"bIMMO broker token accepted by MART partner portal: {r.status_code}"

    def test_immo_creds_on_mart_login(self, state):
        r = requests.post(f"{API}/partner/auth/login", json={"email": state["email"], "password": PWD}, timeout=30)
        print("immo creds on MART login ->", r.status_code, r.text[:200])
        assert r.status_code in (401, 403)
