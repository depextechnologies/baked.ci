"""bIMMO Phase 1 regression: public discovery API + Super Admin moderation/taxonomy API."""
import os
import uuid

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{BASE_URL}/api/admin/auth/login", json=ADMIN, timeout=30)
    if r.status_code != 200:
        pytest.skip(f"admin login failed {r.status_code}")
    d = r.json()
    return {"Authorization": f"Bearer {d.get('access_token') or d.get('token')}"}


@pytest.fixture(scope="module")
def customer_h():
    r = requests.post(f"{BASE_URL}/api/auth/otp/request", json={"country_code": "+225", "phone": "0700000098"}, timeout=30)
    if r.status_code != 200 or "dev_code" not in r.json():
        pytest.skip("customer otp unavailable")
    d = r.json()
    v = requests.post(f"{BASE_URL}/api/auth/otp/verify", json={"challenge_id": d["challenge_id"], "code": d["dev_code"]}, timeout=30)
    if v.status_code != 200:
        pytest.skip("otp verify failed")
    return {"Authorization": f"Bearer {v.json()['access_token']}"}


def pub(path, **params):
    return requests.get(f"{BASE_URL}/api/immo{path}", params=params, timeout=30)


# ---- Public taxonomy ----
class TestPublicTaxonomy:
    def test_categories(self):
        r = pub("/categories")
        assert r.status_code == 200
        assert len(r.json()) >= 9
        assert "villa" in {c["slug"] for c in r.json()}

    def test_amenities(self):
        r = pub("/amenities")
        assert r.status_code == 200 and len(r.json()) > 0

    def test_locations(self):
        r = pub("/locations", country="CI")
        assert r.status_code == 200
        locs = r.json()
        levels = {l["level"] for l in locs}
        assert {"city", "commune", "neighbourhood"} <= levels
        assert any(l["slug"] == "abidjan" for l in locs)
        assert any(l["slug"] == "cocody" for l in locs)

    def test_locations_popular(self):
        r = pub("/locations", country="CI", popular="true")
        assert r.status_code == 200 and len(r.json()) > 0
        assert all(l["is_popular"] for l in r.json())


# ---- Public property search ----
class TestPublicProperties:
    def test_list_all(self):
        r = pub("/properties", limit=50)
        d = r.json()
        assert r.status_code == 200 and d["total"] > 0
        assert any(p["is_sample"] for p in d["items"])  # real approved listings may also exist

    def test_transaction_filter(self):
        for t in ("sale", "rent"):
            items = pub("/properties", transaction=t, limit=50).json()["items"]
            assert items and all(p["transaction_type"] == t for p in items)

    def test_invalid_transaction(self):
        assert pub("/properties", transaction="lease").status_code == 422

    def test_category_comma_list(self):
        items = pub("/properties", category="villa,apartment", limit=50).json()["items"]
        assert all(p["category"]["slug"] in ("villa", "apartment") for p in items)
        villas = pub("/properties", category="villa", limit=50).json()["items"]
        assert villas and all(p["category"]["slug"] == "villa" for p in villas)

    def test_location_includes_children(self):
        locs = pub("/locations").json()
        coc = next(l for l in locs if l["slug"] == "cocody")
        child_ids = {coc["id"]} | {l["id"] for l in locs if l["parent_id"] == coc["id"]}
        items = pub("/properties", location="cocody", limit=50).json()["items"]
        assert items
        assert all(p["location"]["id"] in child_ids for p in items)
        assert any(p["location"]["id"] != coc["id"] for p in items), "expected neighbourhood-level listings"

    def test_unknown_location_empty(self):
        d = pub("/properties", location="nowhere-xyz").json()
        assert d["total"] == 0 and d["items"] == []

    def test_scenario_rent_cocody_max_price(self):
        d = pub("/properties", transaction="rent", location="cocody", max_price=2000000, limit=50).json()
        for p in d["items"]:
            assert p["transaction_type"] == "rent" and p["price"] <= 2000000
        assert d["total"] == len(d["items"])

    def test_price_range(self):
        items = pub("/properties", min_price=100000, max_price=500000, limit=50).json()["items"]
        assert all(100000 <= p["price"] <= 500000 for p in items)

    def test_bedrooms_furnished_featured(self):
        assert all((p["bedrooms"] or 0) >= 3 for p in pub("/properties", bedrooms=3, limit=50).json()["items"])
        assert all(p["furnished"] is True for p in pub("/properties", furnished="true", limit=50).json()["items"])
        assert all(p["furnished"] is False for p in pub("/properties", furnished="false", limit=50).json()["items"])
        assert all(p["is_featured"] for p in pub("/properties", featured="true", limit=50).json()["items"])

    def test_q_search(self):
        first = pub("/properties", limit=1).json()["items"][0]
        items = pub("/properties", q=first["reference"]).json()["items"]
        assert any(p["id"] == first["id"] for p in items)

    def test_sorts(self):
        asc = [p["price"] for p in pub("/properties", sort="price_asc", limit=50).json()["items"]]
        desc = [p["price"] for p in pub("/properties", sort="price_desc", limit=50).json()["items"]]
        assert asc == sorted(asc) and desc == sorted(desc, reverse=True)
        feat = [p["is_featured"] for p in pub("/properties", sort="featured", limit=50).json()["items"]]
        assert feat == sorted(feat, reverse=True)
        assert pub("/properties", sort="bogus").status_code == 422

    def test_pagination(self):
        full = pub("/properties", limit=50).json()
        p1 = pub("/properties", limit=2, offset=0).json()
        p2 = pub("/properties", limit=2, offset=2).json()
        assert p1["total"] == full["total"] == p2["total"]
        assert len(p1["items"]) <= 2
        assert not ({x["id"] for x in p1["items"]} & {x["id"] for x in p2["items"]})
        assert pub("/properties", limit=51).status_code == 422

    def test_agency_filter(self):
        ags = pub("/agencies").json()
        ag = next(a for a in ags if a["active_listings"] > 0)
        d = pub("/properties", agency=ag["slug"], limit=50).json()
        assert d["total"] == ag["active_listings"]
        assert all(p["agency"]["slug"] == ag["slug"] for p in d["items"])


# ---- Property detail ----
class TestPropertyDetail:
    def test_detail_and_view_count(self, admin_h):
        p = pub("/properties", limit=1).json()["items"][0]
        before = requests.get(f"{BASE_URL}/api/admin/immo/properties/{p['id']}", headers=admin_h).json()["view_count"]
        r = pub(f"/properties/{p['slug']}")
        d = r.json()
        assert r.status_code == 200
        for k in ("description_fr", "amenities", "images"):
            assert k in d
        assert isinstance(d["images"], list)
        if not d["exact_location"] and d["lat"] is not None:
            assert round(d["lat"], 2) == d["lat"] and round(d["lng"], 2) == d["lng"]
            assert d["address_text"] is None
        after = requests.get(f"{BASE_URL}/api/admin/immo/properties/{p['id']}", headers=admin_h).json()["view_count"]
        assert after == before + 1

    def test_detail_404(self):
        assert pub("/properties/does-not-exist-xyz").status_code == 404

    def test_rounding_vs_admin(self, admin_h):
        items = pub("/properties", limit=50).json()["items"]
        p = next((x for x in items if not x["exact_location"] and x["lat"] is not None), None)
        if not p:
            pytest.skip("no approximate-location listing")
        adm = requests.get(f"{BASE_URL}/api/admin/immo/properties/{p['id']}", headers=admin_h).json()
        assert round(adm["lat"], 2) == p["lat"]


# ---- Agencies ----
class TestAgencies:
    def test_list_and_detail(self):
        ags = pub("/agencies").json()
        assert ags
        d = pub(f"/agencies/{ags[0]['slug']}").json()
        assert d["slug"] == ags[0]["slug"]
        assert len(d["properties"]) == min(ags[0]["active_listings"], 30)

    def test_agency_404(self):
        assert pub("/agencies/nope-xyz").status_code == 404


# ---- Admin auth guards ----
ADMIN_PATHS = ["/dashboard", "/properties", "/categories", "/amenities", "/locations", "/partners", "/revisions"]


class TestAdminGuards:
    @pytest.mark.parametrize("path", ADMIN_PATHS)
    def test_no_token(self, path):
        assert requests.get(f"{BASE_URL}/api/admin/immo{path}").status_code == 401

    @pytest.mark.parametrize("path", ADMIN_PATHS)
    def test_customer_token(self, path, customer_h):
        assert requests.get(f"{BASE_URL}/api/admin/immo{path}", headers=customer_h).status_code in (401, 403)

    def test_customer_cannot_reject(self, customer_h):
        r = requests.post(f"{BASE_URL}/api/admin/immo/properties/x/reject", json={"reason": "x"}, headers=customer_h)
        assert r.status_code in (401, 403)


# ---- Admin moderation ----
class TestAdminModeration:
    def test_dashboard(self, admin_h):
        d = requests.get(f"{BASE_URL}/api/admin/immo/dashboard", headers=admin_h).json()
        for k in ("properties", "active_availability", "pending_revisions", "partners", "verified_partners"):
            assert k in d
        assert d["properties"].get("active", 0) > 0

    def test_status_filter(self, admin_h):
        d = requests.get(f"{BASE_URL}/api/admin/immo/properties", params={"status": "active"}, headers=admin_h).json()
        assert d["total"] > 0 and all(p["status"] == "active" for p in d["items"])

    def test_reject_approve_cycle(self, admin_h):
        p = pub("/properties", limit=1, sort="price_asc").json()["items"][0]
        pid, slug = p["id"], p["slug"]
        try:
            r = requests.post(f"{BASE_URL}/api/admin/immo/properties/{pid}/reject", json={}, headers=admin_h)
            assert r.status_code == 422
            r = requests.post(f"{BASE_URL}/api/admin/immo/properties/{pid}/reject", json={"reason": "   "}, headers=admin_h)
            assert r.status_code == 422
            r = requests.post(f"{BASE_URL}/api/admin/immo/properties/{pid}/reject", json={"reason": "TEST_ blurry photos"}, headers=admin_h)
            assert r.status_code == 200 and r.json()["status"] == "rejected"
            assert pub(f"/properties/{slug}").status_code == 404
            assert pid not in {x["id"] for x in pub("/properties", limit=50).json()["items"]}
            adm = requests.get(f"{BASE_URL}/api/admin/immo/properties/{pid}", headers=admin_h).json()
            assert adm["rejection_reason"] == "TEST_ blurry photos"
        finally:
            r = requests.post(f"{BASE_URL}/api/admin/immo/properties/{pid}/approve", headers=admin_h)
        assert r.status_code == 200 and r.json()["status"] == "active"
        assert pub(f"/properties/{slug}").status_code == 200
        # approving an active listing -> 409
        assert requests.post(f"{BASE_URL}/api/admin/immo/properties/{pid}/approve", headers=admin_h).status_code == 409

    def test_reject_unknown_404(self, admin_h):
        r = requests.post(f"{BASE_URL}/api/admin/immo/properties/nope/reject", json={"reason": "x"}, headers=admin_h)
        assert r.status_code == 404

    def test_feature_toggle(self, admin_h):
        p = pub("/properties", limit=1).json()["items"][0]
        orig = p["is_featured"]
        try:
            r = requests.patch(f"{BASE_URL}/api/admin/immo/properties/{p['id']}", json={"is_featured": not orig}, headers=admin_h)
            assert r.status_code == 200
            assert pub(f"/properties/{p['slug']}").json()["is_featured"] is (not orig)
        finally:
            requests.patch(f"{BASE_URL}/api/admin/immo/properties/{p['id']}", json={"is_featured": orig}, headers=admin_h)

    def test_revisions(self, admin_h):
        r = requests.get(f"{BASE_URL}/api/admin/immo/revisions", headers=admin_h)
        assert r.status_code == 200 and isinstance(r.json(), list)
        for dec in ("approve", "reject"):
            r = requests.post(f"{BASE_URL}/api/admin/immo/revisions/nope/{dec}", json={"reason": "x"}, headers=admin_h)
            assert r.status_code == 404

    def test_partners_verify_toggle(self, admin_h):
        parts = requests.get(f"{BASE_URL}/api/admin/immo/partners", headers=admin_h).json()
        assert parts
        pt = parts[0]
        orig = bool(pt["profile"] and pt["profile"]["is_verified"])
        try:
            r = requests.post(f"{BASE_URL}/api/admin/immo/partners/{pt['id']}/verify", json={"is_verified": not orig}, headers=admin_h)
            assert r.status_code == 200
            now = next(x for x in requests.get(f"{BASE_URL}/api/admin/immo/partners", headers=admin_h).json() if x["id"] == pt["id"])
            assert now["profile"]["is_verified"] is (not orig)
        finally:
            requests.post(f"{BASE_URL}/api/admin/immo/partners/{pt['id']}/verify", json={"is_verified": orig}, headers=admin_h)
        assert requests.post(f"{BASE_URL}/api/admin/immo/partners/nope/verify", json={"is_verified": True}, headers=admin_h).status_code == 404


# ---- Admin taxonomy CRUD (TEST_ rows, deactivated at end; no delete endpoint exists) ----
class TestAdminTaxonomy:
    def test_category_create_update(self, admin_h):
        tag = uuid.uuid4().hex[:6]
        body = {"name_fr": f"TEST_cat {tag}", "name_en": f"TEST_cat {tag}", "group": "residential", "is_active": False}
        r = requests.post(f"{BASE_URL}/api/admin/immo/categories", json=body, headers=admin_h)
        assert r.status_code == 200
        c = r.json()
        assert c["slug"] == f"test-cat-{tag}"
        r = requests.put(f"{BASE_URL}/api/admin/immo/categories/{c['id']}", json={**body, "name_en": f"TEST_cat2 {tag}"}, headers=admin_h)
        assert r.status_code == 200 and r.json()["name_en"] == f"TEST_cat2 {tag}"
        assert c["slug"] not in {x["slug"] for x in pub("/categories").json()}  # inactive not public

    def test_category_duplicate_slug(self, admin_h):
        body = {"name_fr": "Villa", "name_en": "Villa", "slug": "villa", "group": "residential"}
        r = requests.post(f"{BASE_URL}/api/admin/immo/categories", json=body, headers=admin_h)
        assert r.status_code in (400, 409, 422), f"duplicate slug returned {r.status_code}"

    def test_category_validation(self, admin_h):
        r = requests.post(f"{BASE_URL}/api/admin/immo/categories", json={"name_fr": "x", "name_en": "TEST_y", "group": "bogus"}, headers=admin_h)
        assert r.status_code == 422

    def test_amenity_create_update(self, admin_h):
        tag = uuid.uuid4().hex[:6]
        body = {"name_fr": f"TEST_am {tag}", "name_en": f"TEST_am {tag}", "is_active": False}
        r = requests.post(f"{BASE_URL}/api/admin/immo/amenities", json=body, headers=admin_h)
        assert r.status_code == 200
        aid = r.json()["id"]
        r = requests.put(f"{BASE_URL}/api/admin/immo/amenities/{aid}", json=body, headers=admin_h)
        assert r.status_code == 200
        assert any(a["id"] == aid for a in requests.get(f"{BASE_URL}/api/admin/immo/amenities", headers=admin_h).json())

    def test_location_create_update(self, admin_h):
        tag = uuid.uuid4().hex[:6]
        coc = next(l for l in pub("/locations").json() if l["slug"] == "cocody")
        body = {"name": f"TEST_loc {tag}", "level": "neighbourhood", "parent_id": coc["id"], "is_active": False}
        r = requests.post(f"{BASE_URL}/api/admin/immo/locations", json=body, headers=admin_h)
        assert r.status_code == 200
        loc = r.json()
        r = requests.put(f"{BASE_URL}/api/admin/immo/locations/{loc['id']}", json={**body, "lat": 5.35}, headers=admin_h)
        assert r.status_code == 200 and r.json()["lat"] == 5.35

    def test_location_bad_parent(self, admin_h):
        body = {"name": f"TEST_orphan {uuid.uuid4().hex[:4]}", "level": "commune", "parent_id": "does-not-exist", "is_active": False}
        r = requests.post(f"{BASE_URL}/api/admin/immo/locations", json=body, headers=admin_h)
        assert r.status_code in (400, 404, 422), f"bad parent returned {r.status_code}"
