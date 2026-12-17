"""Helper: restore demo applicant (autoapplicant.demo) to 'additional_info_required' for tax_id and drop TEST_ docs."""
import os
import requests

API = os.environ["REACT_APP_BACKEND_URL"].rstrip("/") + "/api"
adm = requests.post(f"{API}/admin/auth/login", json={"email": "depexopenai@gmail.com", "password": "baked@2026#!$@"}).json()["access_token"]
ah = {"Authorization": f"Bearer {adm}"}
apps = requests.get(f"{API}/admin/auto/applications", headers=ah).json()
a = next(x for x in apps if x["email"] == "autoapplicant.demo@baked.ci")
print("demo status", a["status"])
if a["status"] != "additional_info_required":
    r = requests.post(f"{API}/admin/auto/applications/{a['id']}/request-info", headers=ah,
                      json={"reason": "Merci d'ajouter une copie plus lisible de votre identifiant fiscal (DFE / NCC).", "documents": ["tax_id"]})
    print("request-info", r.status_code)
tok = requests.post(f"{API}/auto/partner/login", json={"email": "autoapplicant.demo@baked.ci", "password": "AutoApplicant@2026"}).json()["applicant_token"]
h = {"Authorization": f"Bearer {tok}"}
me = requests.get(f"{API}/auto/partner/application", headers=h).json()
for d in me["documents"]:
    if d["name"].startswith("TEST_"):
        print("delete", d["name"], requests.delete(f"{API}/auto/partner/application/documents/{d['id']}", headers=h).status_code)
me = requests.get(f"{API}/auto/partner/application", headers=h).json()
print("final", me["status"], me["requested_docs"], [d["name"] for d in me["documents"]])
# Show resubmit would be accepted without new upload (bug check) — do not actually call it.
