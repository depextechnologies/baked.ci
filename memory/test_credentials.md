# BAKĒD — Test Credentials

## Super Admin
- Email: `depexopenai@gmail.com`
- Password: `baked@2026#!$@`
- Path: `/admin/login`

## 🍔 FOODbakēd Restaurant Partner — ALWAYS AVAILABLE
- URL: `https://baked-platform.preview.emergentagent.com/partner/food/login`
- Email: `qa-burger@test.example`
- Password: `QaBurger123!`
- Restaurant: **Burger Hub** (`burger_hub_ci`, slug `burger-hub`), Abidjan · XOF
- Auto-provisioned on every backend boot via `seed.run_seed()` → `seed_qa_partner()`. Password hash is reset each boot — this account **cannot** be locked out by an operator-rotated password.
- Scope: Orders · Reservations · Menu · Analytics · Floor plan (Main Hall T01-T04, Terrace T05-T06, reservation_public=true).


## Partner (Store Manager / Owner)
- Email: `partner-alpha-store@test.example`
- Password: `Alpha1234!Beta`
- Partner ID: `prt_alpha_demo_seed`
- Warehouse: `MRT-ABJ-001` (Côte d'Ivoire)

## Picker
- Employee: `EMP-ABJ-001`
- Password: `Packer1234!`
- Warehouse: `MRT-ABJ-001`

## Suppliers
### DEMO Delta Beverages CI (approved)
- Email: `demo-delta-supplier@test.example`
- Password: `Supplier1234!`
- Code: `SUP-CI-0001`
- Slug: `delta` → portal path `/martbaked/delta/portal/dashboard`
- **Modules**: `["MART", "SHOP"]` — SHOP tab visible at `/martbaked/delta/portal/shop` (Slice 4)

### DEMO Echo Fresh Produce (approved during P0 verification)
- Slug: `echo` → portal path `/martbaked/echo/portal/dashboard`
- Login credentials: request activation from Super Admin after approval (activation email flow)

## SENDbakēd Test Driver (phone OTP)
- Country: IN (India)
- Phone: `+919990001234`
- Driver ID: `drv_d0a9e4fad49048a1` (changes after a DB reset — look it up by phone)
- Status: `approved` + `is_online=true` (KYC + admin approval already done in DB). After a DB reset run `/root/.venv/bin/python /app/backend/scripts/dev_approve_test_driver.py` to re-approve it.
- Verify OTP body: `{"phone_e164":"+919990001234","code":"<dev_hint>"}` (request-otp body needs `country: "IN"`). Go online: `POST /api/driver/me/online {is_online:true,lat,lng}`; ping `POST /api/driver/me/location {lat,lng}` (stale after 60 s).
- PWA login: `https://baked-platform.preview.emergentagent.com/driver`
- **How to get the OTP** (mocked SMS): after tapping Continue on the phone-entry screen, open DevTools → Network → the response to `/api/driver/auth/request-otp` returns `dev_hint` = the 6-digit code. It's also printed to `/var/log/supervisor/backend.err.log`. OTP is valid for 10 minutes.
- Active demo job auto-dispatched — you'll see an incoming-request overlay right after login. Accept it to walk the delivery + chat + wallet flows.
- **Customer tracking page** (public, no login):
  - Format: `https://baked-platform.preview.emergentagent.com/send/track/{JOB_ID}?t={SHARE_TOKEN}`
  - To dispatch a fresh job + get a fresh tracking link, hit `POST /api/admin/drivers/drv_d0a9e4fad49048a1/dispatch-demo-job` with the Super Admin JWT — the response includes `id` and `share_token`.

## Notes
- **SENDbakēd real dispatch (Phase A, 2026-02)**: real driver → real customer end-to-end.
  - Driver → `POST /api/driver/me/online` bridges into `module_drivers` (linked via `linked_driver_id`)
  - GPS pings → `POST /api/driver/me/location` (~8s on-job / ~30s idle) update both `drivers` and `module_drivers` + broadcast to customer's track WS on active bookings
  - Customer booking → auto-dispatched via `dispatch_next_offer()` → status `offering`, offered to nearest real online driver with `last_seen_at < 60s`
  - Driver WebSocket `/api/driver/ws?token=…` pushes `job_offer` events; `/me/offers/current` polls as fallback
  - `POST /api/driver/me/offers/{id}/accept` atomic (single UPDATE .. WHERE guarantees one winner; 409 `already_taken` for losers)
  - `POST /api/driver/me/offers/{id}/decline` → re-dispatches to next eligible driver
  - Offer worker runs every 3s, auto-declines expired offers and re-dispatches
  - `EXPRESS_DEMO_MODE=false` — no simulation. Live GPS only.
  - Test drivers (idempotent): `dispatch.test@baked.dev` / `DispatchTest123!` (IN, approved, bike), `drv2@baked.dev` / `Pass123456!` (IN, approved, bike)
- Legacy `/martbaked/sellers/portal/*` still works — auto-redirects to the resolved slug URL client-side.
- **Driver email login** (2026-02): the redesigned `/driver/login` supports three paths:
  1. **Mobile Login** — phone + OTP (existing, dev_hint returned in response)
  2. **Email Login** — email + password; unknown email on first submit auto-registers the driver
  3. **Continue with Google** — uses shared Emergent-managed Google OAuth (`GOOGLE_CLIENT_ID` env)
  4. Continue with Apple — currently a "Coming soon" stub (Apple Services Key not provided yet)
- **Driver forgot-password** (2026-02): 6-digit code emailed via Gmail SMTP (`groupbaked@gmail.com`) using `core.mailer`. Env vars `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD` (app-password, never logged), `SMTP_FROM_NAME`, `SMTP_FROM_EMAIL` in `backend/.env` (gitignored). `dev_hint` in the response only when `APP_ENV != production`.
- Test email driver (idempotent): `test.driver@baked.dev` / `driverPass123!` — created 2026-02-26. Onboarding status, no phone attached (KYC will collect it).

## FOODbakēd Restaurant Partner (2026-02-23)
- Portal: `/partner/food/login`
- **QA Partner (2026-02-26 · Reservations activation)**: `qa-burger@test.example` / `QaBurger123!` — restaurant `burger_hub_ci` (slug `burger-hub`). Areas + tables already seeded (Main Hall T01-T04, Terrace T05-T06); reservation_public=true.
- **QA Partner (2026-02-24 · Reservations feature)**: `qa-burger@test.example` / `QaBurger123!` — restaurant `burger_hub_ci` (slug `burger-hub`)
- Super Admin creates accounts at `/admin/modules/food/restaurants` → row → **Partners** icon (Users)
- Endpoints:
  - `POST /api/food/partner/auth/login` — email + password (JWT `role="food_partner"`)
  - `GET  /api/food/partner/auth/me`
  - `POST /api/admin/food/restaurants/{rid}/partners` (super-admin creates account)
  - `PATCH /api/food/partner/restaurant` — partner can toggle open, prep times, cover image only
  - Menu CRUD: `/api/food/manage/{rid}/{sections|items|items/{iid}/variants|items/{iid}/addons}` — super-admin OR partner-of-that-rid
- Cross-restaurant isolation: partners get **403** when hitting another restaurant's routes.

## FOODbakēd Restaurant Onboarding (2026-02-23)
- Applicant portal: `/foodbaked/sellers`
  - `/foodbaked/sellers/apply`  → signup with dual OTP (email + phone)
  - `/foodbaked/sellers/login`  → phone + OTP (returning applicants)
  - `/foodbaked/sellers/dashboard` → status + wizard entry
  - `/foodbaked/sellers/apply/step-1..6` → resumable wizard
- Post-approval activation: `/partner/food/activate?token=…` (set password)
- OTP infra is in `OTP_PROVIDER=dev` (default) so `dev_code` is returned in the API response for QA. **Never** exposed in production (`APP_ENV=prod`).
- Admin queue: `/admin/modules/food/applications`
- Endpoints:
  - `POST /api/food/apply/otp/request` `{channel: phone|email, target, purpose: signup_email|signup_phone|login_phone}` → `{delivered, dev_code}` (dev mode)
  - `POST /api/food/apply/otp/verify` — advisory only
  - `POST /api/food/apply/signup` — creates draft + applicant JWT
  - `POST /api/food/apply/login/{request-otp,verify-otp}` — phone-only sign-in
  - `GET /api/food/apply/me` — full application (bound to token's sub)
  - `PUT /api/food/apply/step/{1|3|4}` — save JSONB step data (`advance:true` bumps `current_step`)
  - `PUT /api/food/apply/bank` — upsert country-scoped payout details
  - `POST /api/food/apply/documents?doc_type=...` — multipart upload
  - `DELETE /api/food/apply/documents/{id}`
  - `GET /api/food/apply/documents/{key:path}` — authenticated download (applicant-owner OR super-admin)
  - `POST /api/food/apply/submit` — enforces required docs + name + address + bank
  - Admin: `/api/admin/food/applications` GET list, `/{id}` GET detail, `PATCH /{id}` `{action: start_review|request_correction|reject|approve, reason, notes}`, `PATCH /{id}/documents/{docId}`
  - Public: `GET /api/food/apply/doc-requirements?country=…` (label_en/fr + is_required per country)
  - `POST /api/food/partner/activate {token, password}` — first-login set-password after approval
- Tenant isolation invariants (see `test_food_application_flow.py::test_applicant_cannot_touch_another_application`):
  - Every applicant route resolves the application from the JWT `sub` — never from URL params.
  - Uploaded documents are scoped to `/applications/{app_id}/` in object storage; downloads reject if the path prefix does not match the caller's app_id.

## Seeded Driver Applications (for Admin queue QA)
- `drv_seed_onb1` — Rahul Onboarding · IN · onboarding
- `drv_seed_onb2` — Awa Diallo · CI · onboarding
- `drv_seed_pend1` — Priya Kumar · IN · pending_review (full KYC — approve me)
- `drv_seed_pend2` — Kouame Bakayoko · CI · pending_review (full KYC)
- `drv_seed_appr1` — Existing Driver · IN · approved

## BAKĒD Mobile Super App (Expo, /app/mobile) — customer phone OTP
- Web preview: `https://baked-platform.preview.emergentagent.com/api/app-preview/` (open root, then navigate in-app; use a mobile viewport ~390x844)
- Any CI mobile number, e.g. country `+225`, phone `0700000001` (8+ digits). OTP_PROVIDER=dev → the code is shown on the OTP screen ("Code de test") and returned as `dev_code` from `POST /api/auth/otp/request`.
- Expo Go: scan `https://baked-platform.preview.emergentagent.com/api/app-preview/expo-go-qr.png` (tunnel served by supervisor program `expo-mobile`).


## Note (2026-10-29)
- Preview DB was reset by a workspace restart and re-seeded. Customer OTP is now random: the code is shown on the OTP screen ("dev code") in the preview/test APK. QA partner `qa-burger@test.example` no longer exists until recreated.

## Customer test accounts (Round 3)
- `+225 0700000098` (stored +225700000098) — name "QA Profile", email qa.profile@test.example. OTP code = dev_code from POST /api/auth/otp/request (shown on OTP screen).
- `+225 0700000097` — second customer used for duplicate email/phone tests.

## Customer email/password (2026-11)
- `awa.kone@test.example` / `NewBakedPass2026` — phone +225 0700000201, email verified, has password.
- Registration/OTP/email/reset codes are returned as `dev_code` in non-production responses (SMS provider = dev; SMTP sends real email).
- Endpoints: POST /api/auth/register/start, /register/verify, /register/resend, /login/email, /email/send-verification, /email/verify, /password/forgot, /password/reset.

## bIMMO Broker Partner (portal /immo/partner)
- No permanent broker account (test runs clean up). Create one: POST /api/immo/partner/apply {kind, business_name, contact_name, email (use @test.example), phone, password, address_text, accept_terms:true} → Super Admin POST /api/admin/immo/applications/{id}/approve → POST /api/immo/partner/login.
- Sample (seeded) agencies are labelled [EXEMPLE]; enquiries on sample listings return 409 sample_listing.

## bIMMO partner portal demo logins (preview) — /immo/partner/login
Seed (idempotent): `cd backend && DEMO_API=<REACT_APP_BACKEND_URL> DEMO_ADMIN_EMAIL=... DEMO_ADMIN_PASSWORD=... python scripts/seed_immo_demo_accounts.py`
- Agency (approved + verified, 2 listings: 1 in review, 1 draft): agency.demo@baked.ci / AgencyDemo@2026
- Independent broker (approved + verified, 2 listings): broker.demo@baked.ci / BrokerDemo@2026
- Pending applicant (BAKED requested RCCM + Tax ID): applicant.demo@baked.ci / ApplicantDemo@2026 → lands on /immo/partner/application

## bAUTO dealer/broker portal demo logins (preview) — /auto/partner/login
Seed (idempotent): `cd backend && DEMO_API=<REACT_APP_BACKEND_URL> DEMO_ADMIN_EMAIL=... DEMO_ADMIN_PASSWORD=... python scripts/seed_auto_demo_accounts.py`
- Approved dealership: dealer.demo@baked.ci / DealerDemo@2026 (DEMO Abidjan Motors — 1 live sample vehicle + 1 draft)
- Approved independent broker: carbroker.demo@baked.ci / CarBroker@2026 (DEMO Koné Auto Courtage — 1 vehicle pending review + 1 draft)
- Pending applicant (BAKED requested Tax ID): autoapplicant.demo@baked.ci / AutoApplicant@2026 → lands on /auto/partner/application
- Super Admin review: /admin/auto (applications, pending vehicles, pending edits, dealers)

## bAUTO vehicle owner (sell / trade-in requests) — customer account
- auto.owner.demo@test.example / AutoOwner@2026 (email login on the website; phone +225 0700000301). Has requests VND-31FE6E (via BAKED → assigned to DEMO Abidjan Motors) and VND-1AE72A (direct trade-in, offer made).
- Owner requests: website /auto/sell, /auto/trade-in, Activity tab /profile/activities?tab=vehicle; partner /auto/partner/owner-leads; Super Admin /admin/auto/owner-leads.
- Sample (seed) dealers without portal login cannot receive direct requests (422 partner_unavailable); demo partners above can.
- Note: backend runs without --reload in this pod; restart backend after backend edits.

## bAUTO test drives
- Buyer auto.owner.demo@test.example books from /auto/vehicles/toyota-corolla-demo-2021-463b (dealer.demo@baked.ci's live vehicle). Partner /auto/partner/test-drives; Super Admin /admin/auto/test-drives. One open request per buyer per vehicle (cancel first to rebook).
