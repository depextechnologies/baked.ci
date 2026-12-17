"""bIMMO owner journey regression: owner leads (submit/track), admin assign/decline, partner owner-leads + dashboard/profile,
agency directory filters, contact-tap tracking, agency-level enquiries/appointments and reviews.
Run with -n0 (ordered, shared state). Leaves ONE persistent verified QA broker (qa-immo-owner-broker@test.example)."""
import os
import random
import struct
import uuid
import zlib
from datetime import date, timedelta

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
BROKER = {"email": "qa-immo-owner-broker@test.example", "password": "Broker123!", "name": "TEST_QA Owner Broker"}
RUN = uuid.uuid4().hex[:6]
S = {}


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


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


def customer_h(phone):
    r = requests.post(f"{API}/auth/otp/request", json={"country_code": "+225", "phone": phone}, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    v = requests.post(f"{API}/auth/otp/verify", json={"challenge_id": d["challenge_id"], "code": d["dev_code"]}, timeout=30)
    assert v.status_code == 200, v.text
    return {"Authorization": f"Bearer {v.json()['access_token']}"}


def ensure_partner(admin_h, email, password, name, kind="broker"):
    r = requests.post(f"{API}/immo/partner/login", json={"email": email, "password": password}, headers=xff(), timeout=30)
    if r.status_code != 200:
        a = requests.post(f"{API}/immo/partner/apply", headers=xff(), timeout=30, json={
            "kind": kind, "business_name": name, "contact_name": "TEST Contact", "email": email,
            "phone": "+225 07 00 00 55 66", "whatsapp": "+225 07 00 00 55 66", "password": password, "city": "Abidjan",
            "address_text": "Cocody Angré", "licence_number": "LIC-QA2", "accept_terms": True, "documents": doc_refs(API)})
        assert a.status_code in (201, 409), a.text
        apps = requests.get(f"{API}/admin/immo/applications", params={"status": "submitted"}, headers=admin_h, timeout=30).json()
        aid = next(x["id"] for x in apps if x["email"].lower() == email.lower())
        assert requests.post(f"{API}/admin/immo/applications/{aid}/approve", headers=admin_h, timeout=30).status_code == 200
        r = requests.post(f"{API}/immo/partner/login", json={"email": email, "password": password}, headers=xff(), timeout=30)
    assert r.status_code == 200, r.text
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}
    me = requests.get(f"{API}/immo/partner/me", headers=h, timeout=30).json()
    return h, me


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    d = r.json()
    return {"Authorization": f"Bearer {d.get('access_token') or d.get('token')}"}


@pytest.fixture(scope="module")
def tax():
    cats = requests.get(f"{API}/immo/categories", timeout=30).json()
    locs = requests.get(f"{API}/immo/locations", params={"country": "CI"}, timeout=30).json()
    return {"cat": next((c for c in cats if "appart" in c["slug"]), cats[0]), "cats": cats,
            "loc": next((x for x in locs if x["slug"] == "cocody"), next(x for x in locs if x["level"] == "commune")), "locs": locs}


@pytest.fixture(scope="module")
def cust_a():
    return customer_h("0700000098")


@pytest.fixture(scope="module")
def cust_b():
    return customer_h("0700000097")


def lead_body(tax, **kw):
    b = {"name": "TEST_Owner Kouassi", "phone": "+225 07 11 22 33 44", "whatsapp": "+225 07 11 22 33 44",
         "email": "test_owner@test.example", "category_id": tax["cat"]["id"], "transaction_type": "sale",
         "location_id": tax["loc"]["id"], "address_text": "Riviera Golf, rue 12", "price": 85000000,
         "description": "Belle villa 4 pièces avec jardin, garage et piscine.", "images": [], "contact_method": "whatsapp", "source": "web"}
    b.update(kw)
    return b


# ── Owner lead submit ───────────────────────────────────────────────────────
class TestOwnerLeadSubmit:
    def test_upload_photo(self):
        r = requests.post(f"{API}/immo/owner-leads/uploads", files={"file": ("a.png", png_bytes(), "image/png")}, headers=xff(), timeout=60)
        assert r.status_code == 200, r.text
        S["photo"] = r.json()["url"]
        assert "/immo/owner/" in S["photo"]
        g = requests.get(f"{BASE_URL}{S['photo']}", timeout=30)
        assert g.status_code == 200 and g.headers["content-type"].startswith("image/")

    def test_upload_bad_type(self):
        r = requests.post(f"{API}/immo/owner-leads/uploads", files={"file": ("a.txt", b"hello", "text/plain")}, headers=xff(), timeout=30)
        assert r.status_code == 400
        r = requests.post(f"{API}/immo/owner-leads/uploads", files={"file": ("a.png", b"notapng", "image/png")}, headers=xff(), timeout=30)
        assert r.status_code == 400

    @pytest.mark.parametrize("field,val", [("name", "A"), ("phone", "123-45"), ("description", "trop court"),
                                           ("category_id", "nope"), ("location_id", "nope"),
                                           ("images", ["/api/immo/media/baked/immo/prt_x/foo.png"]), ("email", "bad")])
    def test_validation_422(self, tax, field, val):
        r = requests.post(f"{API}/immo/owner-leads", json=lead_body(tax, **{field: val}), headers=xff(), timeout=30)
        assert r.status_code == 422, (field, r.status_code, r.text)

    def test_guest_submit(self, tax):
        r = requests.post(f"{API}/immo/owner-leads", json=lead_body(tax, name=f"TEST_Guest {RUN}", images=[S["photo"]]), headers=xff(), timeout=30)
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["reference"].startswith("PRO-") and len(d["reference"]) == 10
        assert d["status"] == "new" and d["tracked"] is False
        S["guest_lead"] = d["id"]

    def test_customer_submit_and_mine(self, tax, cust_a, cust_b):
        r = requests.post(f"{API}/immo/owner-leads", json=lead_body(tax, name=f"TEST_Cust {RUN}", source="app"),
                          headers={**cust_a, **xff()}, timeout=30)
        assert r.status_code == 201, r.text
        assert r.json()["tracked"] is True
        S["lead"], S["ref"] = r.json()["id"], r.json()["reference"]
        mine = requests.get(f"{API}/immo/owner-leads/mine", headers=cust_a, timeout=30)
        assert mine.status_code == 200
        row = next(x for x in mine.json() if x["id"] == S["lead"])
        assert row["reference"] == S["ref"] and row["status"] == "new"
        for k in ("phone", "email", "admin_note", "partner_note", "customer_id", "assigned_partner_id"):
            assert k not in row, k
        other = requests.get(f"{API}/immo/owner-leads/mine", headers=cust_b, timeout=30).json()
        assert all(x["id"] != S["lead"] for x in other)

    def test_mine_requires_auth(self):
        assert requests.get(f"{API}/immo/owner-leads/mine", timeout=30).status_code == 401


# ── Admin + partner owner leads ─────────────────────────────────────────────
class TestOwnerLeadAssign:
    def test_admin_list_and_dashboard(self, admin_h):
        r = requests.get(f"{API}/admin/immo/owner-leads", params={"status": "new"}, headers=admin_h, timeout=30)
        assert r.status_code == 200
        row = next(x for x in r.json() if x["id"] == S["lead"])
        assert row["phone"] and row["name"].startswith("TEST_Cust") and row["category"] and row["location"]
        d = requests.get(f"{API}/admin/immo/dashboard", headers=admin_h, timeout=30).json()
        assert d["new_owner_leads"] >= 2
        assert requests.get(f"{API}/admin/immo/owner-leads", timeout=30).status_code in (401, 403)

    def test_setup_partners(self, admin_h):
        S["bh"], me = ensure_partner(admin_h, BROKER["email"], BROKER["password"], BROKER["name"])
        S["broker_id"], S["broker_slug"] = me["partner"]["id"], me["profile"]["slug"]
        assert requests.post(f"{API}/admin/immo/partners/{S['broker_id']}/verify", json={"is_verified": True}, headers=admin_h, timeout=30).status_code == 200
        S["uh"], me2 = ensure_partner(admin_h, f"test_unv_{RUN}@test.example", "Broker123!", f"TEST_Unverified {RUN}")
        S["unv_id"] = me2["partner"]["id"]

    def test_assign_rejects_sample_and_unverified(self, admin_h):
        parts = requests.get(f"{API}/admin/immo/partners", headers=admin_h, timeout=30).json()
        sample = next(p for p in parts if p["profile"] and p["profile"]["is_sample"])
        for pid in (sample["id"], S["unv_id"], "nope"):
            r = requests.post(f"{API}/admin/immo/owner-leads/{S['lead']}/assign", json={"partner_id": pid}, headers=admin_h, timeout=30)
            assert r.status_code == 422, (pid, r.text)

    def test_assign_verified(self, admin_h):
        r = requests.post(f"{API}/admin/immo/owner-leads/{S['lead']}/assign", json={"partner_id": S["broker_id"], "note": "TEST admin note"},
                          headers=admin_h, timeout=30)
        assert r.status_code == 200, r.text
        row = next(x for x in requests.get(f"{API}/admin/immo/owner-leads", headers=admin_h, timeout=30).json() if x["id"] == S["lead"])
        assert row["status"] == "assigned" and row["assigned_partner_id"] == S["broker_id"] and row["admin_note"] == "TEST admin note"

    def test_partner_sees_lead(self):
        r = requests.get(f"{API}/immo/partner/owner-leads", headers=S["bh"], timeout=30)
        assert r.status_code == 200
        row = next(x for x in r.json() if x["id"] == S["lead"])
        assert row["phone"] and row["whatsapp"] and "admin_note" not in row and "customer_id" not in row
        d = requests.get(f"{API}/immo/partner/dashboard", headers=S["bh"], timeout=30).json()
        assert d["new_owner_leads"] >= 1
        for k in ("contact_taps_30d", "rating", "review_count"):
            assert k in d
        assert all(x["id"] != S["lead"] for x in requests.get(f"{API}/immo/partner/owner-leads", headers=S["uh"], timeout=30).json())

    def test_partner_status(self, cust_a):
        r = requests.post(f"{API}/immo/partner/owner-leads/{S['lead']}/status", json={"status": "in_progress", "note": "TEST visite prévue"},
                          headers=S["bh"], timeout=30)
        assert r.status_code == 200 and r.json()["status"] == "in_progress"
        assert requests.post(f"{API}/immo/partner/owner-leads/{S['lead']}/status", json={"status": "listed"}, headers=S["uh"], timeout=30).status_code == 404
        assert requests.post(f"{API}/immo/partner/owner-leads/{S['lead']}/status", json={"status": "assigned"}, headers=S["bh"], timeout=30).status_code == 422
        row = next(x for x in requests.get(f"{API}/immo/owner-leads/mine", headers=cust_a, timeout=30).json() if x["id"] == S["lead"])
        assert row["status"] == "in_progress" and row["agency"]["slug"] == S["broker_slug"]
        assert "partner_note" not in row

    def test_admin_decline_guest(self, admin_h):
        r = requests.post(f"{API}/admin/immo/owner-leads/{S['guest_lead']}/status", json={"status": "rejected", "note": "TEST decline"}, headers=admin_h, timeout=30)
        assert r.status_code == 200
        assert requests.post(f"{API}/admin/immo/owner-leads/{S['guest_lead']}/status", json={"status": "bogus"}, headers=admin_h, timeout=30).status_code == 422
        rows = requests.get(f"{API}/admin/immo/owner-leads", params={"status": "rejected"}, headers=admin_h, timeout=30).json()
        assert any(x["id"] == S["guest_lead"] for x in rows)


# ── Partner profile + agency directory ──────────────────────────────────────
class TestAgencyDirectory:
    def test_profile_areas(self, tax):
        me = requests.get(f"{API}/immo/partner/me", headers=S["bh"], timeout=30).json()["profile"]
        body = {"display_name": me["display_name"], "phone": me["phone"] or "+225 07 00 00 55 66", "whatsapp": me["whatsapp"],
                "address_text": me["address_text"], "email": me.get("email"), "licence_number": me.get("licence_number"),
                "bio_fr": me.get("bio_fr"), "bio_en": me.get("bio_en"), "logo": me.get("logo"), "service_areas": [tax["loc"]["slug"]], "specializations": [tax["cat"]["slug"]]}
        r = requests.put(f"{API}/immo/partner/profile", json=body, headers=S["bh"], timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["profile"]["service_areas"] == [tax["loc"]["slug"]]
        bad = requests.put(f"{API}/immo/partner/profile", json={**body, "service_areas": ["atlantis"]}, headers=S["bh"], timeout=30)
        assert bad.status_code == 422

    def test_directory_filters(self, tax):
        allr = requests.get(f"{API}/immo/agencies", timeout=30).json()
        a = next(x for x in allr if x["slug"] == S["broker_slug"])
        assert a["is_verified"] and a["service_areas"][0]["slug"] == tax["loc"]["slug"] and "active_listings" in a and "review_count" in a
        assert any(x["slug"] == S["broker_slug"] for x in requests.get(f"{API}/immo/agencies", params={"location": tax["loc"]["slug"]}, timeout=30).json())
        assert any(x["slug"] == S["broker_slug"] for x in requests.get(f"{API}/immo/agencies", params={"category": tax["cat"]["slug"]}, timeout=30).json())
        assert any(x["slug"] == S["broker_slug"] for x in requests.get(f"{API}/immo/agencies", params={"q": "qa owner"}, timeout=30).json())
        assert requests.get(f"{API}/immo/agencies", params={"location": "atlantis"}, timeout=30).json() == []
        other = next(x for x in tax["locs"] if x["level"] == "commune" and x["slug"] != tax["loc"]["slug"] and x["slug"] != "abidjan")
        r = requests.get(f"{API}/immo/agencies", params={"location": other["slug"]}, timeout=30).json()
        assert all(x["slug"] != S["broker_slug"] for x in r), other["slug"]
        assert all(x["slug"] != S.get("unv_slug", "-") for x in allr)

    def test_track(self):
        before = requests.get(f"{API}/immo/partner/dashboard", headers=S["bh"], timeout=30).json()["contact_taps_30d"]
        for k in ("call", "whatsapp"):
            assert requests.post(f"{API}/immo/track", json={"kind": k, "agency": S["broker_slug"]}, headers=xff(), timeout=30).status_code == 204
        assert requests.post(f"{API}/immo/track", json={"kind": "sms", "agency": S["broker_slug"]}, timeout=30).status_code == 422
        after = requests.get(f"{API}/immo/partner/dashboard", headers=S["bh"], timeout=30).json()["contact_taps_30d"]
        assert after.get("call", 0) == before.get("call", 0) + 1 and after.get("whatsapp", 0) == before.get("whatsapp", 0) + 1

    def test_agency_enquiries(self):
        sample = next(x for x in requests.get(f"{API}/immo/agencies", timeout=30).json() if x["is_sample"])
        S["sample_slug"] = sample["slug"]
        body = {"name": "TEST_Visitor", "phone": "+225 07 99 88 77 66", "message": "Bonjour, je cherche un appartement.", "source": "web"}
        assert requests.post(f"{API}/immo/agencies/{sample['slug']}/enquiries", json=body, headers=xff(), timeout=30).status_code == 409
        past = (date.today() - timedelta(days=2)).isoformat()
        assert requests.post(f"{API}/immo/agencies/{S['broker_slug']}/enquiries", json={**body, "wants_visit": True, "preferred_date": past},
                             headers=xff(), timeout=30).status_code == 422
        assert requests.post(f"{API}/immo/agencies/nope-x/enquiries", json=body, headers=xff(), timeout=30).status_code == 404
        r1 = requests.post(f"{API}/immo/agencies/{S['broker_slug']}/enquiries", json=body, headers=xff(), timeout=30)
        fut = (date.today() + timedelta(days=3)).isoformat()
        r2 = requests.post(f"{API}/immo/agencies/{S['broker_slug']}/enquiries", json={**body, "wants_visit": True, "preferred_date": fut},
                           headers=xff(), timeout=30)
        assert r1.status_code == 201 and r2.status_code == 201
        inbox = {e["id"]: e for e in requests.get(f"{API}/immo/partner/enquiries", headers=S["bh"], timeout=30).json()}
        assert inbox[r1.json()["id"]]["property"] is None and inbox[r2.json()["id"]]["preferred_date"] == fut and inbox[r2.json()["id"]]["wants_visit"]


# ── Reviews ─────────────────────────────────────────────────────────────────
class TestReviews:
    def test_post_and_upsert(self, cust_a):
        h = {**cust_a, **xff()}
        assert requests.post(f"{API}/immo/agencies/{S['broker_slug']}/reviews", json={"rating": 6}, headers=h, timeout=30).status_code == 422
        assert requests.post(f"{API}/immo/agencies/{S['broker_slug']}/reviews", json={"rating": 4}, timeout=30).status_code == 401
        assert requests.post(f"{API}/immo/agencies/{S['sample_slug']}/reviews", json={"rating": 4}, headers=h, timeout=30).status_code == 409
        assert requests.post(f"{API}/immo/agencies/{S['broker_slug']}/reviews", json={"rating": 3, "comment": "TEST ok"}, headers=h, timeout=30).status_code == 201
        assert requests.post(f"{API}/immo/agencies/{S['broker_slug']}/reviews", json={"rating": 5, "comment": "TEST super"}, headers=h, timeout=30).status_code == 201
        rev = requests.get(f"{API}/immo/agencies/{S['broker_slug']}/reviews", timeout=30).json()
        mine = [x for x in rev if x["comment"] in ("TEST ok", "TEST super")]
        assert len(mine) == 1 and mine[0]["rating"] == 5
        S["review_id"] = mine[0]["id"]
        det = requests.get(f"{API}/immo/agencies/{S['broker_slug']}", timeout=30).json()
        assert det["rating"] is not None and det["review_count"] >= 1 and det["service_areas"]

    def test_admin_hide_publish(self, admin_h):
        rows = requests.get(f"{API}/admin/immo/reviews", headers=admin_h, timeout=30).json()
        assert any(r["id"] == S["review_id"] for r in rows)
        assert requests.post(f"{API}/admin/immo/reviews/{S['review_id']}/hide", headers=admin_h, timeout=30).status_code == 200
        assert all(x["id"] != S["review_id"] for x in requests.get(f"{API}/immo/agencies/{S['broker_slug']}/reviews", timeout=30).json())
        assert requests.post(f"{API}/admin/immo/reviews/{S['review_id']}/bogus", headers=admin_h, timeout=30).status_code == 404
        assert requests.post(f"{API}/admin/immo/reviews/{S['review_id']}/publish", headers=admin_h, timeout=30).status_code == 200
        assert any(x["id"] == S["review_id"] for x in requests.get(f"{API}/immo/agencies/{S['broker_slug']}/reviews", timeout=30).json())
