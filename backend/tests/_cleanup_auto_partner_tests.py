"""Cleanup helper: archive dealer.demo vehicles created by test_auto_partner_portal.py (identified by its exact description); deactivate TEST partners created by these tests."""
import os
import requests

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
MY_DESC = "TEST_ Véhicule très propre, entretien complet chez le concessionnaire."
h = {"Authorization": "Bearer " + requests.post(f"{API}/auto/partner/login", json={"email": "dealer.demo@baked.ci", "password": "DealerDemo@2026"}).json()["access_token"]}
for it in requests.get(f"{API}/auto/partner/vehicles", headers=h).json()["items"]:
    if it["status"] == "archived":
        continue
    d = requests.get(f"{API}/auto/partner/vehicles/{it['id']}", headers=h).json()
    if (d.get("description_fr") or "") == MY_DESC or ((d.get("pending_changes") or {}).get("description_fr") == MY_DESC):
        print("archive", it["reference"], it["status"], requests.post(f"{API}/auto/partner/vehicles/{it['id']}/archive", headers=h).status_code)
ah = {"Authorization": "Bearer " + requests.post(f"{API}/admin/auth/login", json={"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}).json()["access_token"]}
for p in requests.get(f"{API}/admin/auto/partners", headers=ah).json():
    if p["owner_email"].startswith("test_auto_") and p["owner_email"].endswith("@test.example") and p["is_active"]:
        print("deactivate", p["owner_email"], requests.patch(f"{API}/admin/auto/partners/{p['id']}", headers=ah, json={"is_active": False}).status_code)
