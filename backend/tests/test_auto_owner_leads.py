"""bAUTO 'Sell my vehicle' regression: owner sell/trade-in requests (via BAKED + direct), partner owner-leads, admin assign/close,
security (auth, upload origin, cross-partner isolation, registration-card access), SMS dev log lines.
Run with -n0 (ordered, shared state). Creates TEST_ requests owned by the demo owner and closes them at the end."""
import io
import os
import random
import subprocess
import time

import pytest
import requests
from PIL import Image

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
OWNER = {"email": "auto.owner.demo@test.example", "password": "AutoOwner@2026"}
DEALER = {"email": "dealer.demo@baked.ci", "password": "DealerDemo@2026"}
BROKER = {"email": "carbroker.demo@baked.ci", "password": "CarBroker@2026"}
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"
S = {"created": []}
LOG = "/var/log/supervisor/backend.err.log"


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def H(tok):
    return {"Authorization": f"Bearer {tok}"}


def jpg():
    b = io.BytesIO()
    Image.new("RGB", (64, 48), (200, 30, 40)).save(b, "JPEG")
    return b.getvalue()


def sms_logged(tag, ref, wait=6):
    for _ in range(wait * 2):
        out = subprocess.run(["tail", "-n", "3000", LOG], capture_output=True, text=True).stdout
        if any(tag in ln and ref in ln for ln in out.splitlines() if "sms" in ln.lower()):
            return True
        time.sleep(0.5)
    return False


@pytest.fixture(scope="module")
def admin_h():
    r = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def owner_h():
    r = requests.post(f"{API}/auth/login/email", json=OWNER, headers=xff(), timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def dealer_h():
    r = requests.post(f"{API}/auto/partner/login", json=DEALER, headers=xff(), timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def broker_h():
    r = requests.post(f"{API}/auto/partner/login", json=BROKER, headers=xff(), timeout=30)
    assert r.status_code == 200, r.text
    return H(r.json()["access_token"])


@pytest.fixture(scope="module")
def tax():
    brands = requests.get(f"{API}/auto/brands", timeout=30).json()
    brands = brands.get("items", brands) if isinstance(brands, dict) else brands
    locs = requests.get(f"{API}/immo/locations", timeout=30).json()
    dealers = requests.get(f"{API}/auto/dealers", timeout=30).json()
    dealers = dealers.get("items", dealers) if isinstance(dealers, dict) else dealers
    vehs = requests.get(f"{API}/auto/vehicles", timeout=30).json()
    vehs = vehs.get("items", vehs) if isinstance(vehs, dict) else vehs
    return {"brand": brands[0]["id"], "loc": next(x["id"] for x in locs if x["level"] in ("commune", "neighbourhood")),
            "demo_dealer": next(d["slug"] for d in dealers if d["display_name"] == "DEMO Abidjan Motors"),
            "sample_dealer": next(d["slug"] for d in dealers if "(exemple)" in d["display_name"]),
            "veh": vehs[0]["slug"]}


def body(tax, photo, **kw):
    b = {"name": "TEST_Owner Auto", "phone": "+225 07 00 00 03 01", "contact_method": "phone", "brand_id": tax["brand"],
         "year": 2018, "mileage_km": 85000, "location_id": tax["loc"], "asking_price": 7500000,
         "description": "TEST_ véhicule bien entretenu, carnet complet.", "images": [photo]}
    b.update(kw)
    return b


# ── Owner side ──
class TestOwner:
    def test_create_requires_auth(self, tax):
        r = requests.post(f"{API}/auto/owner-leads", json=body(tax, "x"), timeout=30)
        assert r.status_code == 401

    def test_upload_requires_auth(self):
        r = requests.post(f"{API}/auto/owner-leads/uploads", files={"file": ("a.jpg", jpg(), "image/jpeg")}, timeout=30)
        assert r.status_code == 401

    def test_upload_photo_and_doc(self, owner_h):
        r = requests.post(f"{API}/auto/owner-leads/uploads", files={"file": ("a.jpg", jpg(), "image/jpeg")}, headers={**owner_h, **xff()}, timeout=30)
        assert r.status_code == 200, r.text
        S["photo"] = r.json()["url"]
        bad = requests.post(f"{API}/auto/owner-leads/uploads", files={"file": ("a.jpg", b"notanimage", "image/jpeg")}, headers={**owner_h, **xff()}, timeout=30)
        assert bad.status_code == 400
        d = requests.post(f"{API}/auto/owner-leads/documents", files={"file": ("c.pdf", PDF, "application/pdf")}, headers={**owner_h, **xff()}, timeout=30)
        assert d.status_code == 200, d.text
        S["doc"] = d.json()["ref"]

    def test_validation(self, owner_h, tax):
        h = {**owner_h, **xff()}
        assert requests.post(f"{API}/auto/owner-leads", json=body(tax, "https://evil.example/x.jpg"), headers=h, timeout=30).status_code == 422
        assert requests.post(f"{API}/auto/owner-leads", json={**body(tax, S["photo"]), "images": []}, headers=h, timeout=30).status_code == 422
        r = requests.post(f"{API}/auto/owner-leads", json=body(tax, S["photo"], kind="trade_in"), headers=h, timeout=30)
        assert r.status_code == 422 and "trade_wish_required" in r.text
        r = requests.post(f"{API}/auto/owner-leads", json=body(tax, S["photo"], contact_method="callback"), headers=h, timeout=30)
        assert r.status_code == 422 and "callback_time_required" in r.text
        r = requests.post(f"{API}/auto/owner-leads", json=body(tax, S["photo"], route="direct", partner_slug=tax["sample_dealer"]), headers=h, timeout=30)
        assert r.status_code == 422 and "partner_unavailable" in r.text

    def test_create_via_baked(self, owner_h, tax):
        r = requests.post(f"{API}/auto/owner-leads", headers={**owner_h, **xff()}, timeout=30,
                          json=body(tax, S["photo"], registration_card_ref=S["doc"], contact_method="callback", callback_time="Lundi 10h"))
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["status"] == "new" and d["route"] == "baked" and d["reference"].startswith("VND-") and len(d["reference"]) == 10
        S["baked"] = d
        S["created"].append(d["id"])

    def test_create_direct_trade_in(self, owner_h, tax):
        r = requests.post(f"{API}/auto/owner-leads", headers={**owner_h, **xff()}, timeout=30,
                          json=body(tax, S["photo"], route="direct", partner_slug=tax["demo_dealer"], kind="trade_in", trade_in_vehicle_slug=tax["veh"]))
        assert r.status_code == 201, r.text
        d = r.json()
        assert d["status"] == "assigned" and d["route"] == "direct"
        S["direct"] = d
        S["created"].append(d["id"])
        assert sms_logged("auto.owner_lead.assigned", d["reference"]), "no SMS log for direct submit"

    def test_mine_hides_private_fields(self, owner_h):
        rows = requests.get(f"{API}/auto/owner-leads/mine", headers=owner_h, timeout=30).json()
        mine = {x["reference"]: x for x in rows}
        b, dr = mine[S["baked"]["reference"]], mine[S["direct"]["reference"]]
        assert b["partner"] is None and b["has_registration_card"] is True
        assert dr["partner"]["display_name"] == "DEMO Abidjan Motors" and dr["trade_in_vehicle"]["slug"]
        for k in ("documents", "admin_note", "partner_note", "assigned_partner_id"):
            assert k not in b
        assert "VND-31FE6E" in mine and "VND-1AE72A" in mine


# ── Partner + admin ──
class TestPartnerAdmin:
    def test_dealer_sees_direct_not_baked(self, dealer_h):
        rows = requests.get(f"{API}/auto/partner/owner-leads", headers=dealer_h, timeout=30).json()
        refs = {x["reference"] for x in rows}
        assert S["direct"]["reference"] in refs and S["baked"]["reference"] not in refs
        x = next(r for r in rows if r["reference"] == S["direct"]["reference"])
        assert x["phone"] and x["name"] == "TEST_Owner Auto"

    def test_admin_lists_both_with_filters(self, admin_h):
        rows = requests.get(f"{API}/admin/auto/owner-leads", headers=admin_h, timeout=30).json()
        refs = {x["reference"] for x in rows}
        assert S["baked"]["reference"] in refs and S["direct"]["reference"] in refs
        direct = requests.get(f"{API}/admin/auto/owner-leads", params={"route": "direct"}, headers=admin_h, timeout=30).json()
        assert all(x["route"] == "direct" for x in direct)
        new = requests.get(f"{API}/admin/auto/owner-leads", params={"status": "new"}, headers=admin_h, timeout=30).json()
        assert all(x["status"] == "new" for x in new)

    def test_doc_access(self, admin_h, dealer_h, owner_h):
        rows = requests.get(f"{API}/admin/auto/owner-leads", headers=admin_h, timeout=30).json()
        x = next(r for r in rows if r["id"] == S["baked"]["id"])
        doc = x["documents"][0]["id"]
        S["docid"] = doc
        r = requests.get(f"{API}/admin/auto/owner-leads/{x['id']}/documents/{doc}", headers=admin_h, timeout=30)
        assert r.status_code == 200 and r.content.startswith(b"%PDF")
        # dealer not yet assigned → 404
        assert requests.get(f"{API}/auto/partner/owner-leads/{x['id']}/documents/{doc}", headers=dealer_h, timeout=30).status_code == 404
        # owner token cannot hit partner/admin doc routes
        assert requests.get(f"{API}/admin/auto/owner-leads/{x['id']}/documents/{doc}", headers=owner_h, timeout=30).status_code in (401, 403)

    def test_assignable_and_assign(self, admin_h, dealer_h):
        parts = requests.get(f"{API}/admin/auto/owner-leads-partners", headers=admin_h, timeout=30).json()
        names = [p["display_name"] for p in parts]
        assert "DEMO Abidjan Motors" in names and not any("(exemple)" in n for n in names)
        S["dealer_id"] = next(p["id"] for p in parts if p["display_name"] == "DEMO Abidjan Motors")
        S["broker_id"] = next((p["id"] for p in parts if p["display_name"] == "DEMO Koné Auto Courtage"), None)
        r = requests.post(f"{API}/admin/auto/owner-leads/{S['baked']['id']}/assign", json={"partner_id": S["dealer_id"]}, headers=admin_h, timeout=30)
        assert r.status_code == 200, r.text
        assert sms_logged("auto.owner_lead.assigned", S["baked"]["reference"])
        rows = requests.get(f"{API}/auto/partner/owner-leads", headers=dealer_h, timeout=30).json()
        assert S["baked"]["reference"] in {x["reference"] for x in rows}
        r = requests.get(f"{API}/auto/partner/owner-leads/{S['baked']['id']}/documents/{S['docid']}", headers=dealer_h, timeout=30)
        assert r.status_code == 200

    def test_owner_sees_partner(self, owner_h):
        rows = requests.get(f"{API}/auto/owner-leads/mine", headers=owner_h, timeout=30).json()
        x = next(r for r in rows if r["id"] == S["baked"]["id"])
        assert x["status"] == "assigned" and x["partner"]["display_name"] == "DEMO Abidjan Motors"

    def test_broker_isolation(self, broker_h):
        rows = requests.get(f"{API}/auto/partner/owner-leads", headers=broker_h, timeout=30).json()
        assert S["baked"]["reference"] not in {x["reference"] for x in rows}
        r = requests.post(f"{API}/auto/partner/owner-leads/{S['baked']['id']}/status", json={"status": "closed"}, headers=broker_h, timeout=30)
        assert r.status_code == 404
        r = requests.get(f"{API}/auto/partner/owner-leads/{S['baked']['id']}/documents/{S['docid']}", headers=broker_h, timeout=30)
        assert r.status_code == 404

    def test_offer(self, dealer_h, owner_h):
        lid = S["direct"]["id"]
        assert requests.post(f"{API}/auto/partner/owner-leads/{lid}/status", json={"status": "offer_made"}, headers=dealer_h, timeout=30).status_code == 422
        r = requests.post(f"{API}/auto/partner/owner-leads/{lid}/status", json={"status": "offer_made", "offer_amount": 6500000, "offer_note": "TEST_ offre"},
                          headers=dealer_h, timeout=30)
        assert r.status_code == 200, r.text
        assert r.json()["offer_amount"] == 6500000
        assert sms_logged("auto.owner_lead.offer", S["direct"]["reference"])
        x = next(r for r in requests.get(f"{API}/auto/owner-leads/mine", headers=owner_h, timeout=30).json() if r["id"] == lid)
        assert x["status"] == "offer_made" and x["offer_amount"] == 6500000

    def test_partner_close_and_closed_locked(self, dealer_h):
        lid = S["direct"]["id"]
        r = requests.post(f"{API}/auto/partner/owner-leads/{lid}/status", json={"status": "closed"}, headers=dealer_h, timeout=30)
        assert r.status_code == 200
        assert sms_logged("auto.owner_lead.closed", S["direct"]["reference"])
        assert requests.post(f"{API}/auto/partner/owner-leads/{lid}/status", json={"status": "in_progress"}, headers=dealer_h, timeout=30).status_code == 409

    def test_admin_close(self, admin_h):
        r = requests.post(f"{API}/admin/auto/owner-leads/{S['baked']['id']}/status", json={"status": "closed", "note": "TEST_ close"}, headers=admin_h, timeout=30)
        assert r.status_code == 200
        assert sms_logged("auto.owner_lead.closed", S["baked"]["reference"])
        assert requests.post(f"{API}/admin/auto/owner-leads/{S['baked']['id']}/assign", json={"partner_id": S["dealer_id"]}, headers=admin_h, timeout=30).status_code == 409

    def test_owner_cancel(self, owner_h, tax):
        r = requests.post(f"{API}/auto/owner-leads", headers={**owner_h, **xff()}, timeout=30,
                          json=body(tax, S["photo"], kind="trade_in", trade_in_wish="TEST_ Un SUV récent"))
        assert r.status_code == 201
        lid = r.json()["id"]
        S["created"].append(lid)
        assert requests.post(f"{API}/auto/owner-leads/{lid}/cancel", headers=owner_h, timeout=30).status_code == 200
        assert requests.post(f"{API}/auto/owner-leads/{lid}/cancel", headers=owner_h, timeout=30).status_code == 409
        x = next(r for r in requests.get(f"{API}/auto/owner-leads/mine", headers=owner_h, timeout=30).json() if r["id"] == lid)
        assert x["status"] == "cancelled"

    def test_dealer_page_accepts_requests(self, tax):
        d = requests.get(f"{API}/auto/dealers/{tax['demo_dealer']}", timeout=30).json()
        s = requests.get(f"{API}/auto/dealers/{tax['sample_dealer']}", timeout=30).json()
        assert d["accepts_requests"] is True and s["accepts_requests"] is False
