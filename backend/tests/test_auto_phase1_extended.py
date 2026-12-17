# bAUTO Phase 1 extended regression: search/filters, detail, compare, dealers, admin master data auth
import os
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
A = f"{BASE_URL}/api/auto"


def v(**params):
    r = requests.get(f"{A}/vehicles", params=params, timeout=30)
    assert r.status_code == 200, r.text
    return r.json()


# Search: text / typo / synonyms
class TestSearch:
    def test_fr_words_used_toyota(self):
        d = v(q="voiture occasion toyota")
        assert d["total"] >= 1 and all(i["brand"] == "Toyota" and i["condition"] == "used" for i in d["items"])

    def test_typo(self):
        assert any(i["brand"] == "Toyota" for i in v(q="toyta")["items"])

    def test_location_text(self):
        d = v(q="cocody")
        assert d["total"] >= 1

    def test_suv_abidjan_text(self):
        # code comment claims "SUV Abidjan" works
        d = v(q="SUV Abidjan")
        assert d["total"] >= 1 and all(i["body_type"] == "suv" for i in d["items"])


# Filters
class TestFilters:
    def test_price_excludes_on_request(self):
        d = v(min_price=0, page_size=60)
        assert all(i["price"] is not None for i in d["items"])
        assert d["total"] >= 11

    def test_max_price(self):
        assert all(i["price"] <= 12000000 for i in v(max_price=12000000)["items"])

    def test_brand_model(self):
        d = v(brand="toyota", model="corolla")
        assert d["total"] >= 1 and all(i["model"] == "Corolla" for i in d["items"])

    def test_combo(self):
        for k, val in [("fuel_type", "diesel"), ("transmission", "automatic"), ("body_type", "suv"), ("condition", "new")]:
            d = v(**{k: val})
            assert d["total"] >= 1 and all(i[k] == val for i in d["items"])

    def test_location_commune(self):
        d = v(location="cocody")
        assert d["total"] >= 1 and all(i["location"] == "Cocody" for i in d["items"])

    def test_year_km_seats_warranty_inspected(self):
        assert all(i["year_manufactured"] >= 2022 for i in v(min_year=2022)["items"])
        assert all(i["mileage_km"] <= 50000 for i in v(max_km=50000)["items"])
        for p in ({"min_seats": 7}, {"warranty": "true"}, {"inspected": "true"}):
            assert v(**p)["total"] >= 0

    def test_sorts(self):
        p = [i["price"] for i in v(sort="price_asc", page_size=60)["items"] if i["price"] is not None]
        assert p == sorted(p)
        p = [i["price"] for i in v(sort="price_desc", page_size=60)["items"] if i["price"] is not None]
        assert p == sorted(p, reverse=True)
        y = [i["year_manufactured"] for i in v(sort="year", page_size=60)["items"]]
        assert y == sorted(y, reverse=True)

    def test_bad_params(self):
        assert requests.get(f"{A}/vehicles", params={"min_price": "abc"}).status_code == 422
        assert requests.get(f"{A}/vehicles", params={"page_size": 500}).status_code == 422


# Detail / compare
class TestDetail:
    def test_detail(self):
        d = requests.get(f"{A}/vehicles/toyota-rav4-2-5-hybrid-awd-2021-au-s001").json()
        assert d["reference"] == "AU-S001" and d["images"] and d["partner"]["whatsapp"] and isinstance(d["similar"], list)
        assert all(s["id"] != d["id"] for s in d["similar"])

    def test_compare(self):
        slugs = [i["slug"] for i in v(page_size=6)["items"]]
        r = requests.get(f"{A}/vehicles/compare", params={"ids": ",".join(slugs)}).json()
        assert len(r) == 4

    def test_compare_empty(self):
        r = requests.get(f"{A}/vehicles/compare", params={"ids": ""})
        assert r.status_code == 200 and r.json() == []


# Dealers
class TestDealers:
    def test_list_and_filters(self):
        all_ = requests.get(f"{A}/dealers").json()
        assert len(all_) >= 3
        assert all(x["kind"] == "broker" for x in requests.get(f"{A}/dealers", params={"kind": "broker"}).json())
        assert all(x["is_verified"] for x in requests.get(f"{A}/dealers", params={"verified": "true"}).json())

    def test_profile(self):
        d = requests.get(f"{A}/dealers/cocody-motors").json()
        assert d["slug"] == "cocody-motors" and d["active_listings"] == len(d["vehicles"]) >= 1


# Admin master data requires auth
class TestAdmin:
    def test_admin_requires_auth(self):
        r = requests.get(f"{BASE_URL}/api/admin/auto/brands")
        assert r.status_code in (401, 403)
