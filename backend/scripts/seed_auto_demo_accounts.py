"""Create persistent bAUTO demo logins on the preview (idempotent). Run: python scripts/seed_auto_demo_accounts.py"""
import io
import os
import sys

import requests
from PIL import Image

API = os.environ["DEMO_API"].rstrip("/") + "/api"
ADMIN = {"email": os.environ["DEMO_ADMIN_EMAIL"], "password": os.environ["DEMO_ADMIN_PASSWORD"]}
DEALER_DOCS = ("id_document", "rccm", "tax_id", "address_proof", "partner_agreement")
BROKER_DOCS = ("id_document", "address_proof", "rccm", "licence", "partner_agreement")
ACCOUNTS = [
    {"kind": "dealer", "business_name": "DEMO Abidjan Motors", "contact_name": "Serge Bamba", "email": "dealer.demo@baked.ci",
     "password": "DealerDemo@2026", "phone": "+225 07 21 32 43 54", "address_text": "Marcory, Bd VGE", "approve": True},
    {"kind": "broker", "business_name": "DEMO Koné Auto Courtage", "contact_name": "Ibrahim Koné", "email": "carbroker.demo@baked.ci",
     "password": "CarBroker@2026", "phone": "+225 05 65 54 43 32", "address_text": "Cocody, Angré", "approve": True},
    {"kind": "dealer", "business_name": "DEMO Applicant Garage", "contact_name": "Awa Traoré", "email": "autoapplicant.demo@baked.ci",
     "password": "AutoApplicant@2026", "phone": "+225 01 98 87 76 65", "address_text": "Yopougon", "approve": False},
]
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


def jpg(color):
    b = io.BytesIO()
    Image.new("RGB", (1200, 800), color).save(b, "JPEG")
    return b.getvalue()


def doc_ref():
    r = requests.post(f"{API}/auto/partner/apply/documents", files={"file": ("document.pdf", PDF, "application/pdf")}, timeout=30)
    r.raise_for_status()
    return r.json()["ref"]


def main():
    ah = {"Authorization": "Bearer " + requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30).json()["access_token"]}
    cats = requests.get(f"{API}/auto/categories", timeout=30).json()
    locs = [loc for loc in requests.get(f"{API}/immo/locations", timeout=30).json() if loc.get("level") in ("commune", "neighbourhood")]
    for acc in ACCOUNTS:
        login = requests.post(f"{API}/auto/partner/login", json={"email": acc["email"], "password": acc["password"]}, timeout=30)
        if login.status_code == 401:
            needed = DEALER_DOCS if acc["kind"] == "dealer" else BROKER_DOCS
            docs = [{"type": t, "ref": doc_ref()} for t in needed]
            body = {k: v for k, v in acc.items() if k != "approve"} | {"accept_terms": True, "documents": docs, "whatsapp": acc["phone"]}
            r = requests.post(f"{API}/auto/partner/apply", json=body, timeout=30)
            print(acc["email"], "apply", r.status_code, r.text[:120])
            apps = requests.get(f"{API}/admin/auto/applications", params={"status": "submitted"}, headers=ah, timeout=30).json()
            app = next(a for a in apps if a["email"] == acc["email"])
            if acc["approve"]:
                requests.post(f"{API}/admin/auto/applications/{app['id']}/approve", headers=ah, timeout=30).raise_for_status()
            else:
                requests.post(f"{API}/admin/auto/applications/{app['id']}/request-info", headers=ah, timeout=30,
                              json={"reason": "Merci d'ajouter une copie plus lisible de votre identifiant fiscal (DFE / NCC).", "documents": ["tax_id"]})
            login = requests.post(f"{API}/auto/partner/login", json={"email": acc["email"], "password": acc["password"]}, timeout=30)
        if not acc["approve"]:
            continue
        h = {"Authorization": "Bearer " + login.json()["access_token"]}
        if requests.get(f"{API}/auto/partner/vehicles", headers=h, timeout=30).json()["total"]:
            continue
        brands = requests.get(f"{API}/auto/partner/brands", headers=h, timeout=30).json()
        imgs = [requests.post(f"{API}/auto/partner/uploads", headers=h, timeout=30,
                              files={"file": (f"v{i}.jpg", jpg(c), "image/jpeg")}).json()["url"] for i, c in enumerate([(255, 76, 82), (150, 40, 45), (40, 20, 22)])]
        toyota = next(b for b in brands if b["slug"] == "toyota")
        for i, (cond, km, price, model) in enumerate([("used", 64000, 14500000, toyota["models"][0]), ("new", 0, 32000000, toyota["models"][-1])]):
            veh = {"condition": cond, "category_id": cats[0]["id"], "brand_id": toyota["id"], "model_id": model["id"], "variant": "DEMO",
                   "fuel_type": "petrol", "transmission": "automatic", "body_type": "suv", "year_manufactured": 2021 if cond == "used" else 2026,
                   "mileage_km": km, "price_type": "negotiable", "price": price, "location_id": locs[i % len(locs)]["id"], "images": imgs,
                   "description_fr": "Véhicule de démonstration pour tester le portail partenaire bAUTO. Non réel, ne pas acheter."}
            r = requests.post(f"{API}/auto/partner/vehicles", json=veh, headers=h, timeout=30)
            print("  vehicle", r.status_code, r.text[:100])
            if i == 0 and r.ok:
                requests.post(f"{API}/auto/partner/vehicles/{r.json()['id']}/submit", headers=h, timeout=30)
        print(acc["email"], "vehicles created")
    print("done")


if __name__ == "__main__":
    sys.exit(main())
