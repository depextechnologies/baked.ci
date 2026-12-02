set -e
API=$(grep REACT_APP_BACKEND_URL /app/frontend/.env | cut -d= -f2)
TOK=$(curl -s -X POST "$API/api/admin/auth/login" -H "Content-Type: application/json" -d '{"email":"depexopenai@gmail.com","password":"baked@2026#!$@"}' | python3 -c "import sys,json;d=json.load(sys.stdin);print(d.get('access_token') or d.get('token'))")
H="Authorization: Bearer $TOK"
curl -s "$API/api/admin/immo/dashboard" -H "$H"; echo
PID=$(curl -s "$API/api/admin/immo/properties?limit=1" -H "$H" | python3 -c "import sys,json;print(json.load(sys.stdin)['items'][0]['id'])")
curl -s -X POST "$API/api/admin/immo/properties/$PID/reject" -H "$H" -H "Content-Type: application/json" -d '{}'; echo
curl -s -X POST "$API/api/admin/immo/properties/$PID/reject" -H "$H" -H "Content-Type: application/json" -d '{"reason":"Photos floues"}'; echo
curl -s "$API/api/immo/properties/$PID" -o /dev/null -w "public after reject %{http_code}\n"
curl -s -X POST "$API/api/admin/immo/properties/$PID/approve" -H "$H"; echo
curl -s -X PATCH "$API/api/admin/immo/properties/$PID" -H "$H" -H "Content-Type: application/json" -d '{"is_featured":true}'; echo
curl -s "$API/api/admin/immo/partners" -H "$H" | python3 -c "import sys,json;print([(p['business_name'],p['listings']) for p in json.load(sys.stdin)])"
curl -s "$API/api/admin/immo/locations" -H "$H" | python3 -c "import sys,json;print('locations',len(json.load(sys.stdin)))"
curl -s -X POST "$API/api/admin/immo/categories" -H "$H" -H "Content-Type: application/json" -d '{"name_fr":"Résidence meublée","name_en":"Serviced residence","group":"residential","attribute_keys":["bedrooms"]}' | head -c 120; echo
curl -s "$API/api/admin/immo/revisions" -H "$H"; echo
curl -s -o /dev/null -w "noauth %{http_code}\n" "$API/api/admin/immo/dashboard"
