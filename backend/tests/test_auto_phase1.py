"""bAUTO Phase 1: public discovery API + admin master data."""
import os

import pytest
import requests

API = os.environ.get("REACT_APP_BACKEND_URL", "http://localhost:8001").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_home_sections():
    d = requests.get(f"{API}/auto/home", timeout=30).json()
    assert d["banners"] and d["categories"] and d["brands"] and d["latest"]
    assert not any(c["slug"] in ("motorcycle", "scooter", "moto") for c in d["categories"])
    assert all(v["status"] in ("active", "changes_pending", "reserved") for v in d["latest"])
    assert all(v["is_certified"] for v in d["certified"])


def test_search_filters_and_synonyms():
    d = requests.get(f"{API}/auto/vehicles", params={"q": "voiture occasion toyota"}, timeout=30).json()
    assert d["applied"]["condition"] == "used" and d["total"] >= 1
    assert all(v["brand"] == "Toyota" and v["condition"] == "used" for v in d["items"])
    assert requests.get(f"{API}/auto/vehicles", params={"q": "toyta"}, timeout=30).json()["total"] >= 1
    d = requests.get(f"{API}/auto/vehicles", params={"brand": "toyota", "fuel_type": "diesel"}, timeout=30).json()
    assert all(v["brand_slug"] == "toyota" and v["fuel_type"] == "diesel" for v in d["items"])


def test_price_on_request_not_zero():
    allv = requests.get(f"{API}/auto/vehicles", params={"page_size": 60}, timeout=30).json()
    por = [v for v in allv["items"] if v["price_type"] == "on_request"]
    assert por and all(v["price"] is None for v in por)
    priced = requests.get(f"{API}/auto/vehicles", params={"max_price": 10_000_000, "page_size": 60}, timeout=30).json()
    assert all(v["price"] is not None and v["price"] <= 10_000_000 for v in priced["items"])
    asc = requests.get(f"{API}/auto/vehicles", params={"sort": "price_asc", "page_size": 60}, timeout=30).json()["items"]
    prices = [v["price"] for v in asc if v["price"] is not None]
    assert prices == sorted(prices) and asc[-1]["price"] is None


def test_detail_hides_private_data():
    slug = requests.get(f"{API}/auto/vehicles", params={"page_size": 1}, timeout=30).json()["items"][0]["slug"]
    d = requests.get(f"{API}/auto/vehicles/{slug}", timeout=30).json()
    assert "vin" not in d and "documents" not in d and d["partner"]["display_name"]
    assert requests.get(f"{API}/auto/vehicles/does-not-exist", timeout=30).status_code == 404


def test_compare_max_four():
    items = requests.get(f"{API}/auto/vehicles", params={"page_size": 6}, timeout=30).json()["items"]
    r = requests.get(f"{API}/auto/vehicles/compare", params={"ids": ",".join(v["slug"] for v in items)}, timeout=30).json()
    assert len(r) == 4


def test_dealers_directory():
    rows = requests.get(f"{API}/auto/dealers", params={"kind": "broker"}, timeout=30).json()
    assert rows and all(r["kind"] == "broker" for r in rows)
    d = requests.get(f"{API}/auto/dealers/{next(r for r in rows if r['active_listings'])['slug']}", timeout=30).json()
    assert d["vehicles"] and "partner_id" not in d


def test_admin_master_data_crud(admin_h):
    assert requests.get(f"{API}/admin/auto/brands", timeout=30).status_code in (401, 403)
    r = requests.post(f"{API}/admin/auto/brands", json={"name": "TEST Marque Zeta"}, headers=admin_h, timeout=30)
    assert r.status_code == 201
    bid = r.json()["id"]
    assert requests.post(f"{API}/admin/auto/brands", json={"name": "TEST Marque Zeta"}, headers=admin_h, timeout=30).status_code == 409
    m = requests.post(f"{API}/admin/auto/models", json={"brand_id": bid, "name": "Z1", "variants": ["Base"]}, headers=admin_h, timeout=30)
    assert m.status_code == 201
    assert requests.patch(f"{API}/admin/auto/brands/{bid}", json={"name": "TEST Marque Zeta", "is_active": False}, headers=admin_h, timeout=30).json()["is_active"] is False
    assert requests.delete(f"{API}/admin/auto/brands/{bid}", headers=admin_h, timeout=30).status_code == 200
    toyota = next(b for b in requests.get(f"{API}/admin/auto/brands", headers=admin_h, timeout=30).json() if b["slug"] == "toyota")
    assert requests.delete(f"{API}/admin/auto/brands/{toyota['id']}", headers=admin_h, timeout=30).status_code == 409


def test_favourites_require_login_and_roundtrip():
    assert requests.get(f"{API}/auto/favourites", timeout=30).status_code == 401
    d = requests.post(f"{API}/auth/otp/request", json={"country_code": "+225", "phone": "0700000391"}, timeout=30).json()
    tok = requests.post(f"{API}/auth/otp/verify", json={"challenge_id": d["challenge_id"], "code": d["dev_code"]}, timeout=30).json()["access_token"]
    h = {"Authorization": f"Bearer {tok}"}
    vid = requests.get(f"{API}/auto/vehicles", params={"page_size": 1}, timeout=30).json()["items"][0]["id"]
    assert requests.post(f"{API}/auto/favourites/{vid}", headers=h, timeout=30).status_code == 200
    assert requests.post(f"{API}/auto/favourites/{vid}", headers=h, timeout=30).status_code == 200
    f = requests.get(f"{API}/auto/favourites", headers=h, timeout=30).json()
    assert f["ids"].count(vid) == 1 and f["items"][0]["id"] == vid
    assert requests.post(f"{API}/auto/favourites/nope", headers=h, timeout=30).status_code == 404
    requests.delete(f"{API}/auto/favourites/{vid}", headers=h, timeout=30)
    assert vid not in requests.get(f"{API}/auto/favourites", headers=h, timeout=30).json()["ids"]
