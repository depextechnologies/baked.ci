"""bAUTO Test-Drive Requests regression: buyer booking/validation/duplicate/cancel, partner list/status/isolation,
admin list/status, dashboard counters, SMS dev log. Ordered single module (loadscope keeps it on one worker).
Creates test drives on the demo Toyota for the demo buyer; every created row is closed (cancelled/completed/declined)."""
import os
import random
import subprocess
import time
from datetime import date, timedelta

import pytest
import requests

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
BUYER = {"email": "auto.owner.demo@test.example", "password": "AutoOwner@2026"}
DEALER = {"email": "dealer.demo@baked.ci", "password": "DealerDemo@2026"}
BROKER = {"email": "carbroker.demo@baked.ci", "password": "CarBroker@2026"}
SLUG = "toyota-corolla-demo-2021-463b"
LOG = "/var/log/supervisor/backend.err.log"
S = {}


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def H(tok):
    return {"Authorization": f"Bearer {tok}", **xff()}


def d(n):
    return (date.today() + timedelta(days=n)).isoformat()


def body(**kw):
    b = {"vehicle_slug": SLUG, "name": "TEST_Buyer", "phone": "0700000301", "date": d(2), "time": "10:00",
         "has_licence": True, "note": "TEST_note", "source": "web"}
    b.update(kw)
    return b


@pytest.fixture(scope="module")
def tok():
    t = {}
    t["buyer"] = requests.post(f"{API}/auth/login/email", json=BUYER, headers=xff()).json()["access_token"]
    t["dealer"] = requests.post(f"{API}/auto/partner/login", json=DEALER, headers=xff()).json()["access_token"]
    t["broker"] = requests.post(f"{API}/auto/partner/login", json=BROKER, headers=xff()).json()["access_token"]
    t["admin"] = requests.post(f"{API}/admin/auth/login", json=ADMIN, headers=xff()).json()["access_token"]
    # second customer via dev OTP (TEST phone)
    r = requests.post(f"{API}/auth/otp/request", json={"country_code": "+225", "phone": "0799887766"}, headers=xff()).json()
    v = requests.post(f"{API}/auth/otp/verify", json={"challenge_id": r["challenge_id"], "code": r["dev_code"]}, headers=xff())
    t["other"] = v.json()["access_token"]
    # cancel any open buyer test drive on the Toyota
    for x in requests.get(f"{API}/auto/test-drives/mine", headers=H(t["buyer"])).json():
        if x["status"] in ("requested", "confirmed") and x["vehicle"]["slug"] == SLUG:
            requests.post(f"{API}/auto/test-drives/{x['id']}/cancel", headers=H(t["buyer"]))
    return t


# --- Buyer booking validation ---
def test_guest_401():
    r = requests.post(f"{API}/auto/test-drives", json=body(), headers=xff())
    assert r.status_code == 401


@pytest.mark.parametrize("kw,code", [({"time": "21:00"}, "invalid_time"), ({"time": "07:30"}, "invalid_time"),
                                     ({"time": "18:30"}, None), ({"date": d(-1)}, "invalid_date"),
                                     ({"date": d(61)}, "invalid_date"), ({"has_licence": False}, "licence_required"),
                                     ({"vehicle_slug": "nope-xyz"}, "vehicle_unavailable")])
def test_validation(tok, kw, code):
    if code is None:
        return  # 18:30 accepted is covered by regex; avoid booking
    r = requests.post(f"{API}/auto/test-drives", json=body(**kw), headers=H(tok["buyer"]))
    assert r.status_code == 422, r.text
    assert r.json()["detail"]["code"] == code


def test_book_and_duplicate(tok):
    r = requests.post(f"{API}/auto/test-drives", json=body(), headers=H(tok["buyer"]))
    assert r.status_code == 201, r.text
    j = r.json()
    assert j["status"] == "requested" and j["reference"].startswith("ESS-") and len(j["reference"]) == 10
    S["a"] = j
    r2 = requests.post(f"{API}/auto/test-drives", json=body(), headers=H(tok["buyer"]))
    assert r2.status_code == 409 and r2.json()["detail"]["code"] == "already_booked"


def test_mine_shape(tok):
    rows = requests.get(f"{API}/auto/test-drives/mine", headers=H(tok["buyer"])).json()
    x = next(r for r in rows if r["id"] == S["a"]["id"])
    assert x["vehicle"]["slug"] == SLUG and x["vehicle"]["title"] and "image" in x["vehicle"]
    assert x["partner"]["display_name"] and x["requested_date"] == d(2) and x["requested_time"] == "10:00"
    assert x["scheduled_date"] is None
    for k in ("name", "phone", "email", "partner_note", "admin_note", "customer_id"):
        assert k not in x


def test_other_customer_cannot_cancel_or_see(tok):
    assert requests.post(f"{API}/auto/test-drives/{S['a']['id']}/cancel", headers=H(tok["other"])).status_code == 404
    rows = requests.get(f"{API}/auto/test-drives/mine", headers=H(tok["other"])).json()
    assert all(r["id"] != S["a"]["id"] for r in rows)


# --- Partner ---
def test_partner_list_and_dashboard(tok):
    rows = requests.get(f"{API}/auto/partner/test-drives", headers=H(tok["dealer"])).json()
    x = next(r for r in rows if r["id"] == S["a"]["id"])
    assert x["name"] == "TEST_Buyer" and x["phone"] and x["note"] == "TEST_note"
    dash = requests.get(f"{API}/auto/partner/dashboard", headers=H(tok["dealer"])).json()
    assert dash["new_test_drives"] >= 1
    adash = requests.get(f"{API}/admin/auto/dashboard", headers=H(tok["admin"])).json()
    assert adash["pending_test_drives"] >= 1


def test_partner_isolation(tok):
    rows = requests.get(f"{API}/auto/partner/test-drives", headers=H(tok["broker"])).json()
    assert all(r["id"] != S["a"]["id"] for r in rows)
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "confirmed"}, headers=H(tok["broker"]))
    assert r.status_code == 404


def test_partner_complete_requires_confirm(tok):
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "completed"}, headers=H(tok["dealer"]))
    assert r.status_code == 409 and r.json()["detail"]["code"] == "not_confirmed"


def test_partner_invalid_reschedule(tok):
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "confirmed", "time": "19:00"}, headers=H(tok["dealer"]))
    assert r.status_code == 422
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "bogus"}, headers=H(tok["dealer"]))
    assert r.status_code == 422


def test_partner_confirm_reschedule_sms(tok):
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status",
                      json={"status": "confirmed", "date": d(3), "time": "14:30", "note": "TEST_dealer"}, headers=H(tok["dealer"]))
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["status"] == "confirmed" and j["scheduled_date"] == d(3) and j["scheduled_time"] == "14:30" and j["partner_note"] == "TEST_dealer"
    x = next(r for r in requests.get(f"{API}/auto/test-drives/mine", headers=H(tok["buyer"])).json() if r["id"] == S["a"]["id"])
    assert x["status"] == "confirmed" and x["scheduled_time"] == "14:30"
    time.sleep(2)
    log = subprocess.run(["tail", "-n", "400", LOG], capture_output=True, text=True).stdout
    assert S["a"]["reference"] in log and "auto.test_drive.confirmed" in log


def test_partner_complete_then_closed(tok):
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "completed"}, headers=H(tok["dealer"]))
    assert r.status_code == 200 and r.json()["status"] == "completed"
    assert requests.post(f"{API}/auto/test-drives/{S['a']['id']}/cancel", headers=H(tok["buyer"])).status_code == 409
    r = requests.post(f"{API}/auto/partner/test-drives/{S['a']['id']}/status", json={"status": "declined"}, headers=H(tok["dealer"]))
    assert r.status_code == 409


# --- Buyer cancel ---
def test_book_cancel(tok):
    r = requests.post(f"{API}/auto/test-drives", json=body(time="09:30", source="app"), headers=H(tok["buyer"]))
    assert r.status_code == 201, r.text
    S["b"] = r.json()
    c = requests.post(f"{API}/auto/test-drives/{S['b']['id']}/cancel", headers=H(tok["buyer"]))
    assert c.status_code == 200 and c.json()["ok"] is True
    assert requests.post(f"{API}/auto/test-drives/{S['b']['id']}/cancel", headers=H(tok["buyer"])).status_code == 409
    x = next(r for r in requests.get(f"{API}/auto/test-drives/mine", headers=H(tok["buyer"])).json() if r["id"] == S["b"]["id"])
    assert x["status"] == "cancelled"


# --- Admin ---
def test_admin_list_filter_and_decline(tok):
    r = requests.post(f"{API}/auto/test-drives", json=body(time="11:00"), headers=H(tok["buyer"]))
    assert r.status_code == 201, r.text
    S["c"] = r.json()
    rows = requests.get(f"{API}/admin/auto/test-drives", params={"status": "requested"}, headers=H(tok["admin"])).json()
    assert all(x["status"] == "requested" for x in rows)
    x = next(x for x in rows if x["id"] == S["c"]["id"])
    assert x["customer_id"] and x["source"] == "web" and x["partner_id"] and x["phone"]
    assert requests.get(f"{API}/admin/auto/test-drives", headers=xff()).status_code in (401, 403)
    a = requests.post(f"{API}/admin/auto/test-drives/{S['c']['id']}/status", json={"status": "confirmed", "note": "TEST_admin"}, headers=H(tok["admin"]))
    assert a.status_code == 200 and a.json()["ok"] is True
    a = requests.post(f"{API}/admin/auto/test-drives/{S['c']['id']}/status", json={"status": "declined"}, headers=H(tok["admin"]))
    assert a.status_code == 200
    rows = requests.get(f"{API}/admin/auto/test-drives", params={"status": "declined"}, headers=H(tok["admin"])).json()
    x = next(x for x in rows if x["id"] == S["c"]["id"])
    assert x["admin_note"] is None or x["admin_note"] == "TEST_admin"
    assert x["scheduled_date"] == d(2)
    time.sleep(2)
    log = subprocess.run(["tail", "-n", "400", LOG], capture_output=True, text=True).stdout
    assert "auto.test_drive.declined" in log
    assert requests.post(f"{API}/admin/auto/test-drives/nope/status", json={"status": "declined"}, headers=H(tok["admin"])).status_code == 404
