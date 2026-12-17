# bIMMO location / radius search tests for GET /api/immo/properties (lat/lng/radius_km/sort=distance)
import math
import os

import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
URL = f"{BASE_URL}/api/immo/properties"
ABJ = {"lat": 5.36, "lng": -3.99}


def hav(a, b, c, d):
    r = math.radians
    x = math.sin(r(c - a) / 2) ** 2 + math.cos(r(a)) * math.cos(r(c)) * math.sin(r(d - b) / 2) ** 2
    return 6371 * 2 * math.asin(math.sqrt(min(1, x)))


def get(**p):
    r = requests.get(URL, params=p, timeout=30)
    return r


@pytest.fixture(scope="module")
def all_items():
    r = get(limit=50)
    assert r.status_code == 200
    return r.json()["items"]


# Radius filter + distance ordering
class TestRadius:
    def test_within_radius_sorted(self):
        r = get(**ABJ, radius_km=5, sort="distance", limit=50)
        assert r.status_code == 200
        d = r.json()
        assert d["nearest_fallback"] is False and d["radius_km"] == 5
        assert d["total"] == len(d["items"]) and d["total"] > 0
        dists = [i["distance_km"] for i in d["items"]]
        assert all(x <= 5.5 for x in dists)
        # ordering by exact distance; fuzzed (0.5-step) values may tie, allow 0.5 slack
        assert all(dists[i] <= dists[i + 1] + 0.5 for i in range(len(dists) - 1)), dists

    def test_distance_matches_haversine(self):
        d = get(**ABJ, radius_km=20, sort="distance", limit=50).json()
        for it in d["items"]:
            if it.get("lat") is not None and it.get("lng") is not None:
                assert abs(hav(ABJ["lat"], ABJ["lng"], it["lat"], it["lng"]) - it["distance_km"]) <= 1.2  # public coords are rounded for privacy

    def test_total_counts_matches(self, all_items):
        small = get(**ABJ, radius_km=1, limit=50).json()
        big = get(**ABJ, radius_km=20, limit=50).json()
        if not small["nearest_fallback"]:
            assert small["total"] <= big["total"]
        assert big["total"] <= len(all_items) + 0

    def test_pagination(self):
        full = get(**ABJ, radius_km=20, sort="distance", limit=50).json()
        if full["total"] < 3:
            pytest.skip("not enough listings")
        p1 = get(**ABJ, radius_km=20, sort="distance", limit=2, offset=0).json()
        p2 = get(**ABJ, radius_km=20, sort="distance", limit=2, offset=2).json()
        ids = [i["id"] for i in full["items"]]
        assert [i["id"] for i in p1["items"] + p2["items"]] == ids[:4]
        assert p1["total"] == full["total"]


# Combination with other filters / sorts
class TestCombine:
    def test_transaction_filter(self):
        d = get(**ABJ, radius_km=20, transaction="rent", limit=50).json()
        assert all(i["transaction_type"] == "rent" for i in d["items"])
        allr = get(**ABJ, radius_km=20, limit=50).json()
        assert d["total"] <= allr["total"]

    def test_price_filter(self):
        d = get(**ABJ, radius_km=20, max_price=500000, limit=50).json()
        if not d["nearest_fallback"]:
            assert all(float(i["price"]) <= 500000 for i in d["items"])

    def test_category_filter(self):
        cats = requests.get(f"{BASE_URL}/api/immo/categories", timeout=20)
        if cats.status_code != 200 or not cats.json():
            pytest.skip("no categories")
        slug = cats.json()[0]["slug"]
        r = get(**ABJ, radius_km=20, category=slug, limit=50)
        assert r.status_code == 200

    def test_sort_price_asc_with_latlng(self):
        d = get(**ABJ, radius_km=20, sort="price_asc", limit=50).json()
        prices = [float(i["price"]) for i in d["items"]]
        assert prices == sorted(prices)
        assert all("distance_km" in i for i in d["items"])


# Validation and fallback
class TestEdge:
    def test_lat_without_lng(self):
        assert get(lat=5.36).status_code == 422
        assert get(lng=-3.99).status_code == 422

    def test_bad_radius(self):
        assert get(**ABJ, radius_km=0).status_code == 422
        assert get(**ABJ, radius_km=101).status_code == 422
        assert get(lat=91, lng=0).status_code == 422

    def test_far_point_fallback(self):
        d = get(lat=6.8, lng=-5.27, radius_km=3).json()
        assert d["nearest_fallback"] is True
        assert 0 < len(d["items"]) <= 6
        assert d["total"] == len(d["items"])
        dists = [i["distance_km"] for i in d["items"]]
        assert all(x > 3 for x in dists)
        assert all(dists[i] <= dists[i + 1] + 0.5 for i in range(len(dists) - 1))

    def test_no_latlng_unchanged(self, all_items):
        d = get(limit=50).json()
        assert "nearest_fallback" not in d
        assert all("distance_km" not in i for i in d["items"])
        d2 = get(sort="distance", limit=50).json()
        assert [i["id"] for i in d2["items"]] == [i["id"] for i in d["items"]]
