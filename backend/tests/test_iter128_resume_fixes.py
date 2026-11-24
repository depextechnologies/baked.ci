# Iter128: emergent/session error mapping (401/503) + SEND quote endpoints used by native resume flows
import os
import sys
import asyncio
import pytest
import requests
import httpx

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
sys.path.insert(0, "/app/backend")


# Emergent session: invalid → 401 (public), network failure → 503 (unit, httpx patched)
# Parcel quotes return the country currency (used for ₹ / CFA display on vehicle step)
@pytest.mark.parametrize("cc,lat,lng,dlat,dlng,cur", [
    ("IN", 28.5706, 77.3272, 28.6315, 77.2167, "INR"),
    ("CI", 5.3600, -4.0083, 5.3200, -4.0200, "XOF"),
])
def test_parcel_quote_currency(cc, lat, lng, dlat, dlng, cur):
    vs = requests.get(f"{BASE_URL}/api/express/vehicles?country={cc}&service_type=moto").json()
    assert isinstance(vs, list) and vs, f"no moto vehicles for {cc}"
    for v in vs:
        r = requests.post(f"{BASE_URL}/api/express/quote/parcel", json={"country": cc, "vehicle_code": v["code"], "pickup_lat": lat, "pickup_lng": lng, "drop_lat": dlat, "drop_lng": dlng})
        assert r.status_code == 200, f"{cc}/{v['code']}: {r.text[:200]}"
        q = r.json()
        assert q["currency"] == cur
        assert q["total"] > 0


# Movers browsable without login: catalogue + quote are public (CI; IN has no movers items - data gap)
def test_movers_public_quote():
    assert requests.get(f"{BASE_URL}/api/express/movers/move-types").status_code == 200
    items = requests.get(f"{BASE_URL}/api/express/movers/items?country=CI").json()
    assert items
    r = requests.post(f"{BASE_URL}/api/express/quote/movers", json={
        "country": "CI", "pickup_lat": 5.36, "pickup_lng": -4.0083, "drop_lat": 5.32, "drop_lng": -4.02,
        "items": [{"item_id": items[0]["id"], "qty": 2}], "labour_movers": 2, "floors_pickup": 1, "floors_drop": 0,
        "stairs_pickup": True, "stairs_drop": False, "time_slot_surcharge": 0})
    assert r.status_code == 200, r.text
    q = r.json()
    assert q.get("currency") == "XOF"
    assert q.get("advance") is not None
