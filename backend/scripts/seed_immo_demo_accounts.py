"""Create persistent bIMMO demo logins on the preview (idempotent). Run: python scripts/seed_immo_demo_accounts.py"""
import io
import os
import sys

import requests
from PIL import Image

API = os.environ["DEMO_API"].rstrip("/") + "/api"
ADMIN = {"email": os.environ["DEMO_ADMIN_EMAIL"], "password": os.environ["DEMO_ADMIN_PASSWORD"]}
ACCOUNTS = [
    {"kind": "agency", "business_name": "DEMO Agence Riviera Immobilier", "contact_name": "Aïcha Koné", "email": "agency.demo@baked.ci",
     "password": "AgencyDemo@2026", "phone": "+225 07 11 22 33 44", "address_text": "Cocody, Riviera 3", "approve": True},
    {"kind": "broker", "business_name": "DEMO Yao Conseil Immo", "contact_name": "Yao Kouassi", "email": "broker.demo@baked.ci",
     "password": "BrokerDemo@2026", "phone": "+225 05 44 33 22 11", "address_text": "Marcory Zone 4", "approve": True},
    {"kind": "broker", "business_name": "DEMO Applicant Broker", "contact_name": "Koffi N'Guessan", "email": "applicant.demo@baked.ci",
     "password": "ApplicantDemo@2026", "phone": "+225 01 23 45 67 89", "address_text": "Yopougon", "approve": False},
]
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


def jpg(color):
    b = io.BytesIO()
    Image.new("RGB", (1200, 800), color).save(b, "JPEG")
    return b.getvalue()


def doc_ref():
    r = requests.post(f"{API}/immo/partner/apply/documents", files={"file": ("document.pdf", PDF, "application/pdf")}, timeout=30)
    r.raise_for_status()
    return r.json()["ref"]


def main():
    ah = {"Authorization": "Bearer " + requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30).json()["access_token"]}
    cats = requests.get(f"{API}/immo/categories", timeout=30).json()
    locs = [loc for loc in requests.get(f"{API}/immo/locations", timeout=30).json() if loc.get("level") in ("commune", "neighbourhood")]
    for acc in ACCOUNTS:
        login = requests.post(f"{API}/immo/partner/login", json={"email": acc["email"], "password": acc["password"]}, timeout=30)
        if login.status_code == 401:
            docs = [{"type": t, "ref": doc_ref()} for t in ("id_document", "licence", "address_proof")]
            body = {k: v for k, v in acc.items() if k != "approve"} | {"accept_terms": True, "documents": docs, "whatsapp": acc["phone"]}
            r = requests.post(f"{API}/immo/partner/apply", json=body, timeout=30)
            print(acc["email"], "apply", r.status_code, r.text[:120])
            apps = requests.get(f"{API}/admin/immo/applications", params={"status": "submitted"}, headers=ah, timeout=30).json()
            app = next(a for a in apps if a["email"] == acc["email"])
            if acc["approve"]:
                pid = requests.post(f"{API}/admin/immo/applications/{app['id']}/approve", headers=ah, timeout=30).json()["partner_id"]
                requests.post(f"{API}/admin/immo/partners/{pid}/verify", json={"is_verified": True}, headers=ah, timeout=30)
            else:
                requests.post(f"{API}/admin/immo/applications/{app['id']}/request-info", headers=ah, timeout=30,
                              json={"reason": "Merci d'ajouter votre extrait RCCM et votre identifiant fiscal.", "documents": ["rccm", "tax_id"]})
            login = requests.post(f"{API}/immo/partner/login", json={"email": acc["email"], "password": acc["password"]}, timeout=30)
        if not acc["approve"]:
            continue
        h = {"Authorization": "Bearer " + login.json()["access_token"]}
        if requests.get(f"{API}/immo/partner/properties", headers=h, timeout=30).json()["total"]:
            continue
        imgs = [requests.post(f"{API}/immo/partner/uploads", headers=h, timeout=30,
                              files={"file": (f"p{i}.jpg", jpg(c), "image/jpeg")}).json()["url"] for i, c in enumerate([(166, 89, 255), (90, 60, 160), (40, 30, 70)])]
        for i, (tt, title, price) in enumerate([("rent", "DEMO Appartement 3 pièces lumineux", 450000), ("sale", "DEMO Villa duplex avec jardin", 185000000)]):
            prop = {"transaction_type": tt, "category_id": cats[0]["id"], "title_fr": title, "price": price, "rent_period": "month" if tt == "rent" else None,
                    "location_id": locs[i % len(locs)]["id"], "bedrooms": 3, "bathrooms": 2, "area_m2": 120, "images": imgs,
                    "description_fr": "Bien de démonstration pour tester le portail partenaire bIMMO. Non réel."}
            r = requests.post(f"{API}/immo/partner/properties", json=prop, headers=h, timeout=30)
            print("  listing", r.status_code, r.text[:100])
            if i == 0 and r.ok:
                requests.post(f"{API}/immo/partner/properties/{r.json()['id']}/submit", headers=h, timeout=30)
        print(acc["email"], "listings created")
    print("done")


if __name__ == "__main__":
    sys.exit(main())
