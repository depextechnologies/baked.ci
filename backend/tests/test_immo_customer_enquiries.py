"""bIMMO customer screens regression: public discovery, enquiries (customer -> broker), broker messages, admin samples toggle.
Run with -n0 (shared state across ordered tests). Leaves ONE persistent QA broker + approved real listing (requested by E1)."""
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
QA_BROKER = {"email": "qa-broker-web@test.example", "password": "Broker123!"}
RUN = uuid.uuid4().hex[:6]


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


XFF = xff()


def png_bytes(color=(166, 89, 255)):
    raw = b"".join(b"\x00" + bytes(color) * 4 for _ in range(4))

    def chunk(t, d):
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 4, 4, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    d = r.json()
    return {"Authorization": f"Bearer {d.get('access_token') or d.get('token')}"}


def _ensure_broker(admin_h, email, password, name):
    r = requests.post(f"{API}/immo/partner/login", json={"email": email, "password": password}, headers=XFF, timeout=30)
    if r.status_code != 200:
        a = requests.post(f"{API}/immo/partner/apply", headers=XFF, timeout=30, json={
            "kind": "agency", "business_name": name, "contact_name": "TEST Contact", "email": email,
            "phone": "+225 07 00 00 12 34", "whatsapp": "+225 07 00 00 12 34", "password": password, "city": "Abidjan",
            "address_text": "Cocody Riviera 3", "licence_number": "LIC-QA", "accept_terms": True})
        assert a.status_code in (201, 409), a.text
        apps = requests.get(f"{API}/admin/immo/applications", params={"status": "submitted"}, headers=admin_h, timeout=30).json()
        aid = next(x["id"] for x in apps if x["email"].lower() == email.lower())
        assert requests.post(f"{API}/admin/immo/applications/{aid}/approve", headers=admin_h, timeout=30).status_code == 200
        r = requests.post(f"{API}/immo/partner/login", json={"email": email, "password": password}, headers=XFF, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _ensure_listing(admin_h, h, title, transaction="rent", price=350_000):
    mine = requests.get(f"{API}/immo/partner/properties", headers=h, timeout=30).json()
    mine = mine.get("items", mine) if isinstance(mine, dict) else mine
    for p in mine:
        if p["title_fr"] == title and p["status"] == "active" and p.get("availability") in ("available", "under_offer"):
            return p
    cats = requests.get(f"{API}/immo/categories", timeout=30).json()
    locs = requests.get(f"{API}/immo/locations", params={"country": "CI"}, timeout=30).json()
    loc = next((x for x in locs if x["slug"] == "cocody"), next(x for x in locs if x["level"] == "commune"))
    cat = next((c for c in cats if "appart" in c["slug"]), cats[0])
    urls = []
    for i in range(3):
        u = requests.post(f"{API}/immo/partner/uploads", files={"file": (f"p{i}.png", png_bytes((i * 60, 120, 200)), "image/png")}, headers=h, timeout=60)
        assert u.status_code == 200, u.text
        urls.append(u.json()["url"])
    body = {"transaction_type": transaction, "category_id": cat["id"], "title_fr": title, "price": price,
            "description_fr": "Appartement lumineux et calme, proche commerces et écoles, gardiennage 24h/24.",
            "location_id": loc["id"], "bedrooms": 2, "bathrooms": 1, "area_m2": 90, "furnished": True, "amenities": [], "images": urls}
    r = requests.post(f"{API}/immo/partner/properties", json=body, headers=h, timeout=30)
    assert r.status_code == 201, r.text
    pid = r.json()["id"]
    assert requests.post(f"{API}/immo/partner/properties/{pid}/submit", headers=h, timeout=30).status_code == 200
    assert requests.post(f"{API}/admin/immo/properties/{pid}/approve", headers=admin_h, timeout=30).status_code == 200
    return requests.get(f"{API}/immo/partner/properties/{pid}", headers=h, timeout=30).json()


@pytest.fixture(scope="module")
def ctx(admin_h):
    h = _ensure_broker(admin_h, QA_BROKER["email"], QA_BROKER["password"], "QA Agence Web")
    requests.put(f"{API}/immo/partner/profile", headers=h, timeout=30, json={
        "display_name": "QA Agence Web", "phone": "+225 0700001111", "whatsapp": "+225 0700001111", "bio_fr": "Agence de test QA"})
    p = _ensure_listing(admin_h, h, "QA Appartement 2 pièces Cocody (test)")
    # second throwaway broker to prove isolation
    h2 = _ensure_broker(admin_h, f"test_immo_iso_{RUN}@test.example", "TestBroker123!", f"TEST_Iso {RUN}")
    return {"h": h, "h2": h2, "slug": p["slug"], "pid": p["id"]}


# ── Public discovery ──
class TestPublic:
    def test_properties_list_filters(self):
        r = requests.get(f"{API}/immo/properties", params={"transaction": "rent", "limit": 50}, timeout=30)
        assert r.status_code == 200
        d = r.json()
        assert d["total"] >= 1 and all(p["transaction_type"] == "rent" for p in d["items"])
        r2 = requests.get(f"{API}/immo/properties", params={"min_price": 1, "max_price": 500000, "sort": "price_asc"}, timeout=30).json()
        prices = [p["price"] for p in r2["items"]]
        assert prices == sorted(prices) and all(x <= 500000 for x in prices)

    def test_location_includes_children(self):
        locs = requests.get(f"{API}/immo/locations", params={"country": "CI"}, timeout=30).json()
        assert any(l.get("parent_id") for l in locs)
        r = requests.get(f"{API}/immo/properties", params={"location": "cocody"}, timeout=30)
        assert r.status_code == 200

    def test_unknown_property_404(self):
        assert requests.get(f"{API}/immo/properties/nope-xyz-{RUN}", timeout=30).status_code == 404

    def test_agencies(self):
        r = requests.get(f"{API}/immo/agencies", timeout=30)
        assert r.status_code == 200 and len(r.json()) >= 1
        slug = r.json()[0]["slug"]
        a = requests.get(f"{API}/immo/agencies/{slug}", timeout=30)
        assert a.status_code == 200 and "properties" in a.json()
        assert requests.get(f"{API}/immo/agencies/nope-{RUN}", timeout=30).status_code == 404


# ── Enquiries ──
class TestEnquiries:
    BODY = {"name": "TEST_Client", "phone": "+225 07 11 22 33 44", "email": "test_client@test.example",
            "message": "Bonjour, je suis intéressé par ce bien.", "wants_visit": True, "preferred_date": "2027-01-15", "source": "web"}

    def test_validation_422(self, ctx):
        for bad in ({"name": "A"}, {"phone": "12-34"}, {"message": "court"}, {"preferred_date": "15/01/2027"}, {"source": "sms"}, {"email": "bad"}):
            r = requests.post(f"{API}/immo/properties/{ctx['slug']}/enquiries", json={**self.BODY, **bad}, headers=xff(), timeout=30)
            assert r.status_code == 422, (bad, r.status_code)

    def test_sample_409(self):
        s = requests.get(f"{API}/immo/properties", params={"limit": 50}, timeout=30).json()["items"]
        sample = next((p for p in s if p["is_sample"]), None)
        if not sample:
            pytest.skip("no visible sample")
        r = requests.post(f"{API}/immo/properties/{sample['slug']}/enquiries", json=self.BODY, headers=xff(), timeout=30)
        assert r.status_code == 409 and r.json()["detail"]["code"] == "sample_listing"

    def test_unknown_404(self):
        r = requests.post(f"{API}/immo/properties/nope-{RUN}/enquiries", json=self.BODY, headers=xff(), timeout=30)
        assert r.status_code == 404

    def test_create_and_broker_sees_it(self, ctx):
        body = {**self.BODY, "name": f"TEST_Client {RUN}"}
        r = requests.post(f"{API}/immo/properties/{ctx['slug']}/enquiries", json=body, headers=xff(), timeout=30)
        assert r.status_code == 201, r.text
        eid = r.json()["id"]
        ctx["eid"] = eid
        lst = requests.get(f"{API}/immo/partner/enquiries", headers=ctx["h"], timeout=30)
        assert lst.status_code == 200
        e = next(x for x in lst.json() if x["id"] == eid)
        assert e["name"] == body["name"] and e["wants_visit"] is True and e["preferred_date"] == "2027-01-15"
        assert e["status"] == "new" and e["source"] == "web" and e["property"]["id"] == ctx["pid"]
        dash = requests.get(f"{API}/immo/partner/dashboard", headers=ctx["h"], timeout=30).json()
        assert dash["new_enquiries"] >= 1

    def test_app_source_minimal(self, ctx):
        r = requests.post(f"{API}/immo/properties/{ctx['slug']}/enquiries", headers=xff(), timeout=30,
                          json={"name": f"TEST_App {RUN}", "phone": "0700112233", "message": "Message depuis l'app mobile", "source": "app"})
        assert r.status_code == 201

    def test_isolation(self, ctx):
        lst = requests.get(f"{API}/immo/partner/enquiries", headers=ctx["h2"], timeout=30).json()
        assert all(x["id"] != ctx["eid"] for x in lst)
        r = requests.post(f"{API}/immo/partner/enquiries/{ctx['eid']}/status", json={"status": "closed"}, headers=ctx["h2"], timeout=30)
        assert r.status_code == 404
        assert requests.get(f"{API}/immo/partner/enquiries", timeout=30).status_code in (401, 403)

    def test_status_flow_and_filter(self, ctx):
        for st in ("contacted", "closed", "new", "contacted"):
            r = requests.post(f"{API}/immo/partner/enquiries/{ctx['eid']}/status", json={"status": st}, headers=ctx["h"], timeout=30)
            assert r.status_code == 200 and r.json()["status"] == st
        f = requests.get(f"{API}/immo/partner/enquiries", params={"status": "contacted"}, headers=ctx["h"], timeout=30).json()
        assert any(x["id"] == ctx["eid"] for x in f) and all(x["status"] == "contacted" for x in f)
        bad = requests.post(f"{API}/immo/partner/enquiries/{ctx['eid']}/status", json={"status": "spam"}, headers=ctx["h"], timeout=30)
        assert bad.status_code == 422


# ── Admin samples toggle ──
class TestSamples:
    def test_requires_admin(self):
        assert requests.post(f"{API}/admin/immo/samples", json={"visible": False}, timeout=30).status_code in (401, 403)

    def test_hide_then_show(self, admin_h):
        try:
            r = requests.post(f"{API}/admin/immo/samples", json={"visible": False}, headers=admin_h, timeout=30)
            assert r.status_code == 200 and r.json()["visible"] == 0 and r.json()["total"] >= 1
            items = requests.get(f"{API}/immo/properties", params={"limit": 50}, timeout=30).json()["items"]
            assert not any(p["is_sample"] for p in items)
        finally:
            s = requests.post(f"{API}/admin/immo/samples", json={"visible": True}, headers=admin_h, timeout=30)
        assert s.status_code == 200 and s.json()["visible"] == s.json()["total"]
        items = requests.get(f"{API}/immo/properties", params={"limit": 50}, timeout=30).json()["items"]
        assert any(p["is_sample"] for p in items)
        g = requests.get(f"{API}/admin/immo/samples", headers=admin_h, timeout=30)
        assert g.status_code == 200 and g.json()["visible"] >= 1
