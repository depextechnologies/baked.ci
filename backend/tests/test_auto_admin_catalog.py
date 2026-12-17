"""bAUTO Super Admin catalogue: brands/models/categories/features/banners CRUD, uploads, public visibility."""
import io
import os
import uuid

import pytest
import requests
from PIL import Image

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
DEALER = {"email": "dealer.demo@baked.ci", "password": "DealerDemo@2026"}
SFX = uuid.uuid4().hex[:6]
CREATED = []  # (resource, id) – deleted at module teardown


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


def png():
    b = io.BytesIO()
    Image.new("RGB", (80, 40), (10, 120, 200)).save(b, "PNG")
    return b.getvalue()


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, r.text
    h = H(r.json()["access_token"])
    yield h
    for res, i in reversed(CREATED):
        requests.delete(f"{API}/admin/auto/{res}/{i}", headers=h, timeout=30)


@pytest.fixture(scope="module")
def dealer_h():
    r = requests.post(f"{API}/auto/partner/login", json=DEALER, timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


def create(h, res, body):
    r = requests.post(f"{API}/admin/auto/{res}", json=body, headers=h, timeout=30)
    assert r.status_code == 201, r.text
    CREATED.append((res, r.json()["id"]))
    return r.json()


# ── Auth & uploads
class TestUploadsAuth:
    def test_list_requires_admin(self):
        for res in ("brands", "models", "categories", "features", "banners"):
            assert requests.get(f"{API}/admin/auto/{res}", timeout=30).status_code == 401

    def test_upload_requires_admin(self):
        r = requests.post(f"{API}/admin/auto/uploads", files={"file": ("a.png", png(), "image/png")}, timeout=30)
        assert r.status_code == 401

    def test_dealer_token_cannot_upload(self, dealer_h):
        r = requests.post(f"{API}/admin/auto/uploads", files={"file": ("a.png", png(), "image/png")}, headers=dealer_h, timeout=30)
        assert r.status_code in (401, 403)

    def test_upload_rejects_non_image(self, admin_h):
        r = requests.post(f"{API}/admin/auto/uploads", files={"file": ("a.txt", b"hello", "text/plain")}, headers=admin_h, timeout=30)
        assert r.status_code == 400 and "JPG" in r.json()["detail"]
        r = requests.post(f"{API}/admin/auto/uploads", files={"file": ("a.png", b"not really png", "image/png")}, headers=admin_h, timeout=30)
        assert r.status_code == 400

    def test_upload_ok_and_served(self, admin_h):
        r = requests.post(f"{API}/admin/auto/uploads", files={"file": ("a.png", png(), "image/png")}, headers=admin_h, timeout=30)
        assert r.status_code == 200, r.text
        url = r.json()["url"]
        assert url.startswith("/api/")
        g = requests.get(os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + url, timeout=30)
        assert g.status_code == 200 and g.headers.get("content-type", "").startswith("image/")


# ── Brands & models
class TestBrandsModels:
    def test_brand_crud_dup_and_visibility(self, admin_h, dealer_h):
        b = create(admin_h, "brands", {"name": f"TEST_Brand {SFX}", "is_popular": True, "sort_order": 999, "is_active": True})
        assert b["slug"] == f"test-brand-{SFX}" or b["slug"].startswith("test")
        # duplicate
        d = requests.post(f"{API}/admin/auto/brands", json={"name": f"TEST_Brand {SFX}"}, headers=admin_h, timeout=30)
        assert d.status_code == 409 and d.json()["detail"] == "An item with this name already exists"
        # public + dealer visible
        assert any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/brands", timeout=30).json())
        assert any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/partner/brands", headers=dealer_h, timeout=30).json())
        assert any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/home", timeout=30).json()["brands"])
        # hide
        u = requests.patch(f"{API}/admin/auto/brands/{b['id']}", json={"name": b["name"], "is_popular": True, "sort_order": 999, "is_active": False}, headers=admin_h, timeout=30)
        assert u.status_code == 200 and u.json()["is_active"] is False
        assert not any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/brands", timeout=30).json())
        assert not any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/partner/brands", headers=dealer_h, timeout=30).json())
        assert not any(x["id"] == b["id"] for x in requests.get(f"{API}/auto/home", timeout=30).json()["brands"])
        # rename keeps slug
        u = requests.patch(f"{API}/admin/auto/brands/{b['id']}", json={"name": f"TEST_Renamed {SFX}", "is_active": True}, headers=admin_h, timeout=30)
        assert u.status_code == 200 and u.json()["slug"] == b["slug"] and u.json()["name"] == f"TEST_Renamed {SFX}"
        lst = requests.get(f"{API}/admin/auto/brands", headers=admin_h, timeout=30).json()
        assert next(x for x in lst if x["id"] == b["id"])["name"] == f"TEST_Renamed {SFX}"

    def test_models_and_cascade_delete(self, admin_h):
        b = create(admin_h, "brands", {"name": f"TEST_Casc {SFX}"})
        m = create(admin_h, "models", {"brand_id": b["id"], "name": "TEST_M1", "variants": ["LX", "GX"]})
        assert m["variants"] == ["LX", "GX"] and m["brand_id"] == b["id"]
        pub = next(x for x in requests.get(f"{API}/auto/brands", timeout=30).json() if x["id"] == b["id"])
        assert pub["models"][0]["variants"] == ["LX", "GX"]
        # dup model in same brand -> 409
        d = requests.post(f"{API}/admin/auto/models", json={"brand_id": b["id"], "name": "TEST_M1"}, headers=admin_h, timeout=30)
        assert d.status_code == 409
        # hide model
        u = requests.patch(f"{API}/admin/auto/models/{m['id']}", json={"brand_id": b["id"], "name": "TEST_M1", "variants": ["LX"], "is_active": False}, headers=admin_h, timeout=30)
        assert u.status_code == 200
        pub = next(x for x in requests.get(f"{API}/auto/brands", timeout=30).json() if x["id"] == b["id"])
        assert pub["models"] == []
        # delete brand cascades models
        r = requests.delete(f"{API}/admin/auto/brands/{b['id']}", headers=admin_h, timeout=30)
        assert r.status_code == 200, r.text
        ms = requests.get(f"{API}/admin/auto/models", headers=admin_h, timeout=30).json()
        assert not any(x["id"] == m["id"] for x in ms)
        assert not any(x["id"] == b["id"] for x in requests.get(f"{API}/admin/auto/brands", headers=admin_h, timeout=30).json())

    def test_model_bad_brand(self, admin_h):
        r = requests.post(f"{API}/admin/auto/models", json={"brand_id": "nope_xyz", "name": "TEST_X"}, headers=admin_h, timeout=30)
        assert r.status_code == 422, r.text

    def test_in_use_brand_cannot_delete(self, admin_h):
        brands = requests.get(f"{API}/admin/auto/brands", headers=admin_h, timeout=30).json()
        toyota = next((x for x in brands if x["slug"] == "toyota"), None)
        if not toyota:
            pytest.skip("no toyota")
        vs = requests.get(f"{API}/admin/auto/vehicles", params={"q": "Toyota"}, headers=admin_h, timeout=30).json()
        if not vs:
            pytest.skip("no toyota vehicles - unsafe to call delete")
        r = requests.delete(f"{API}/admin/auto/brands/{toyota['id']}", headers=admin_h, timeout=30)
        assert r.status_code == 409 and r.json()["detail"] == "In use by vehicles — deactivate it instead"

    def test_404s(self, admin_h):
        assert requests.patch(f"{API}/admin/auto/brands/nope", json={"name": "x"}, headers=admin_h, timeout=30).status_code == 404
        assert requests.delete(f"{API}/admin/auto/banners/nope", headers=admin_h, timeout=30).status_code == 404

    def test_unsluggable_name(self, admin_h):
        r = requests.post(f"{API}/admin/auto/brands", json={"name": "!!!"}, headers=admin_h, timeout=30)
        if r.status_code == 201:
            CREATED.append(("brands", r.json()["id"]))
        print("unsluggable:", r.status_code, r.text[:200])
        assert r.status_code in (201, 422)
        if r.status_code == 201:
            assert r.json()["slug"], "empty slug created"


# ── Categories, features, banners
class TestOtherResources:
    def test_category(self, admin_h):
        c = create(admin_h, "categories", {"name_fr": f"TEST_Cat FR {SFX}", "name_en": f"TEST_Cat EN {SFX}", "image": "/api/x.png"})
        assert any(x["id"] == c["id"] for x in requests.get(f"{API}/auto/categories", timeout=30).json())
        requests.patch(f"{API}/admin/auto/categories/{c['id']}", json={"name_fr": c["name_fr"], "name_en": c["name_en"], "is_active": False}, headers=admin_h, timeout=30)
        assert not any(x["id"] == c["id"] for x in requests.get(f"{API}/auto/categories", timeout=30).json())
        assert not any(x["id"] == c["id"] for x in requests.get(f"{API}/auto/home", timeout=30).json()["categories"])
        assert requests.post(f"{API}/admin/auto/categories", json={"name_fr": "x", "name_en": "TEST_y"}, headers=admin_h, timeout=30).status_code == 422

    def test_feature(self, admin_h):
        f = create(admin_h, "features", {"name_fr": f"TEST_Feat FR {SFX}", "name_en": f"TEST_Feat EN {SFX}"})
        assert any(x["slug"] == f["slug"] for x in requests.get(f"{API}/auto/features", timeout=30).json())
        requests.patch(f"{API}/admin/auto/features/{f['id']}", json={"name_fr": f["name_fr"], "name_en": f["name_en"], "is_active": False}, headers=admin_h, timeout=30)
        assert not any(x["slug"] == f["slug"] for x in requests.get(f"{API}/auto/features", timeout=30).json())

    def test_banner(self, admin_h):
        assert requests.post(f"{API}/admin/auto/banners", json={"title_fr": "TEST_no image"}, headers=admin_h, timeout=30).status_code == 422
        bn = create(admin_h, "banners", {"title_fr": f"TEST_Banner {SFX}", "title_en": "TEST_Banner EN", "image": "/api/auto/media/x.png",
                                         "cta_fr": "Voir", "cta_en": "See", "cta_url": "/auto/vehicles", "sort_order": 99})
        home = requests.get(f"{API}/auto/home", timeout=30).json()["banners"]
        assert any(x["id"] == bn["id"] and x["cta_url"] == "/auto/vehicles" for x in home)
        requests.patch(f"{API}/admin/auto/banners/{bn['id']}", json={**{k: bn[k] for k in ("title_fr", "image")}, "is_active": False}, headers=admin_h, timeout=30)
        assert not any(x["id"] == bn["id"] for x in requests.get(f"{API}/auto/home", timeout=30).json()["banners"])
        r = requests.delete(f"{API}/admin/auto/banners/{bn['id']}", headers=admin_h, timeout=30)
        assert r.status_code == 200
        assert not any(x["id"] == bn["id"] for x in requests.get(f"{API}/admin/auto/banners", headers=admin_h, timeout=30).json())
