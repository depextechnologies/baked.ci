"""Setup TEST_ broker applications for iteration 148 UI retest. Prints JSON with references/emails/ids."""
import json
import os
import random
import uuid

import requests

API = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/") + "/api"
ADMIN = {"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}
PWD = "TestPass@2026"
PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


def xff():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def refs(types=("id_document", "licence", "address_proof")):
    out = []
    for t in types:
        r = requests.post(f"{API}/immo/partner/apply/documents", files={"file": (f"TEST_{t}.pdf", PDF, "application/pdf")}, headers=xff(), timeout=30)
        r.raise_for_status()
        out.append({"type": t, "ref": r.json()["ref"]})
    return out


def apply(tag):
    email = f"test_ui148_{tag}_{uuid.uuid4().hex[:5]}@test.example"
    p = {"kind": "broker", "business_name": f"TEST_UI148 {tag}", "contact_name": "TEST Contact", "email": email,
         "phone": "+225 07 07 07 07 07", "password": PWD, "city": "Abidjan", "address_text": "Cocody", "accept_terms": True, "documents": refs()}
    r = requests.post(f"{API}/immo/partner/apply", json=p, headers=xff(), timeout=30)
    r.raise_for_status()
    return email, r.json()


def main():
    tok = requests.post(f"{API}/admin/auth/login", json=ADMIN, timeout=30).json()
    ah = {"Authorization": f"Bearer {tok.get('access_token') or tok.get('token')}"}
    out = {}
    for tag in ("missing", "full", "reject", "info", "applicant"):
        email, d = apply(tag)
        apps = requests.get(f"{API}/admin/immo/applications", headers=ah, timeout=30).json()
        a = next(x for x in apps if x["email"] == email.lower())
        out[tag] = {"email": email, "reference": a["reference"], "id": a["id"], "applicant_token": d.get("applicant_token")}
    # missing: request info, then applicant deletes licence doc -> missing_required non-empty
    for tag, docs in (("missing", ["licence"]), ("applicant", ["rccm", "tax_id"])):
        a = out[tag]
        r = requests.post(f"{API}/admin/immo/applications/{a['id']}/request-info", headers=ah, json={"reason": "TEST please send", "documents": docs}, timeout=30)
        r.raise_for_status()
    ath = {"Authorization": f"Bearer {out['missing']['applicant_token']}"}
    app = requests.get(f"{API}/immo/partner/application", headers=ath, timeout=30).json()
    lic = next(d for d in app["documents"] if d["type"] == "licence")
    r = requests.delete(f"{API}/immo/partner/application/documents/{lic['id']}", headers=ath, timeout=30)
    print("delete licence", r.status_code)
    print(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
