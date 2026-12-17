"""bAUTO Phase 2: customer favourites API (GET/POST/DELETE /api/auto/favourites)."""
import os

import pytest
import requests

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
PHONE = "0700000393"  # dedicated TEST customer for API tests


@pytest.fixture(scope="module")
def cust_h():
    r = requests.post(f"{API}/auth/otp/request", json={"country_code": "+225", "phone": PHONE}, timeout=30)
    assert r.status_code == 200, r.text
    d = r.json()
    v = requests.post(f"{API}/auth/otp/verify", json={"challenge_id": d["challenge_id"], "code": d["dev_code"]}, timeout=30)
    assert v.status_code == 200, v.text
    tok = v.json().get("access_token") or v.json().get("token")
    assert tok
    return {"Authorization": f"Bearer {tok}"}


@pytest.fixture(scope="module")
def vehicles():
    d = requests.get(f"{API}/auto/vehicles", params={"page_size": 5}, timeout=30).json()
    assert len(d["items"]) >= 2
    return d["items"][:2]


# Auth required
@pytest.mark.parametrize("method,path", [("get", "/auto/favourites"), ("post", "/auto/favourites/x"), ("delete", "/auto/favourites/x")])
def test_requires_auth(method, path):
    r = getattr(requests, method)(f"{API}{path}", timeout=30)
    assert r.status_code == 401, (r.status_code, r.text)


# Unknown vehicle -> 404
def test_unknown_vehicle_404(cust_h):
    r = requests.post(f"{API}/auto/favourites/does-not-exist", headers=cust_h, timeout=30)
    assert r.status_code == 404


# Add (idempotent) -> list -> remove (idempotent) -> list
def test_add_list_remove(cust_h, vehicles):
    a, b = vehicles[0]["id"], vehicles[1]["id"]
    for vid in (a, a, b):
        r = requests.post(f"{API}/auto/favourites/{vid}", headers=cust_h, timeout=30)
        assert r.status_code == 200 and r.json()["ok"] is True
    d = requests.get(f"{API}/auto/favourites", headers=cust_h, timeout=30).json()
    assert d["ids"].count(a) == 1 and b in d["ids"]
    ids_items = [v["id"] for v in d["items"]]
    assert a in ids_items and b in ids_items
    item = next(v for v in d["items"] if v["id"] == a)
    assert item["slug"] and item["title"] and "price_type" in item and "_id" not in item
    for vid in (a, a, b):
        r = requests.delete(f"{API}/auto/favourites/{vid}", headers=cust_h, timeout=30)
        assert r.status_code == 200
    d = requests.get(f"{API}/auto/favourites", headers=cust_h, timeout=30).json()
    assert a not in d["ids"] and b not in d["ids"]


# Public endpoints the mobile app relies on
def test_mobile_public_endpoints():
    assert requests.get(f"{API}/auto/brands", timeout=30).status_code == 200
    assert requests.get(f"{API}/auto/categories", timeout=30).status_code == 200
    ds = requests.get(f"{API}/auto/dealers", timeout=30).json()
    assert ds
    d = requests.get(f"{API}/auto/dealers/{ds[0]['slug']}", timeout=30).json()
    assert "vehicles" in d
    vs = requests.get(f"{API}/auto/vehicles", params={"page_size": 2}, timeout=30).json()["items"]
    c = requests.get(f"{API}/auto/vehicles/compare", params={"ids": ",".join(v["slug"] for v in vs)}, timeout=30)
    assert c.status_code == 200 and len(c.json()) == 2
    tesla = requests.get(f"{API}/auto/vehicles", params={"q": "tesla"}, timeout=30).json()["items"]
    assert any(v["price_type"] == "on_request" and v["price"] is None for v in tesla)
