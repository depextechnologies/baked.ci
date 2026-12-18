"""bIMMO customer favourites API (GET/POST/DELETE /api/immo/favourites) + bAUTO regression."""
import os

import pytest
import requests

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
PHONE = "0700000394"  # dedicated TEST customer for immo favourite API tests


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
def props():
    d = requests.get(f"{API}/immo/properties", params={"page_size": 5}, timeout=30).json()
    assert len(d["items"]) >= 2
    return d["items"][:2]


# Auth required
@pytest.mark.parametrize("method,path", [("get", "/immo/favourites"), ("post", "/immo/favourites/x"), ("delete", "/immo/favourites/x")])
def test_requires_auth(method, path):
    r = getattr(requests, method)(f"{API}{path}", timeout=30)
    assert r.status_code == 401, (r.status_code, r.text)


def test_unknown_property_404(cust_h):
    r = requests.post(f"{API}/immo/favourites/does-not-exist", headers=cust_h, timeout=30)
    assert r.status_code == 404


def test_delete_unknown_is_ok(cust_h):
    r = requests.delete(f"{API}/immo/favourites/does-not-exist", headers=cust_h, timeout=30)
    assert r.status_code == 200 and r.json()["ok"] is True


# Add (idempotent) -> list -> remove (idempotent) -> list
def test_add_list_remove(cust_h, props):
    a, b = props[0]["id"], props[1]["id"]
    try:
        for pid in (a, a, b):
            r = requests.post(f"{API}/immo/favourites/{pid}", headers=cust_h, timeout=30)
            assert r.status_code == 200 and r.json()["ok"] is True
        d = requests.get(f"{API}/immo/favourites", headers=cust_h, timeout=30).json()
        assert d["ids"].count(a) == 1 and b in d["ids"]
        items = [p["id"] for p in d["items"]]
        assert items.count(a) == 1 and b in items
        it = next(p for p in d["items"] if p["id"] == a)
        assert it["slug"] and it["reference"] and "price" in it and "_id" not in it
    finally:
        for pid in (a, a, b):
            r = requests.delete(f"{API}/immo/favourites/{pid}", headers=cust_h, timeout=30)
            assert r.status_code == 200
    d = requests.get(f"{API}/immo/favourites", headers=cust_h, timeout=30).json()
    assert a not in d["ids"] and b not in d["ids"]


def test_auto_favourites_unchanged_auth():
    assert requests.get(f"{API}/auto/favourites", timeout=30).status_code == 401
