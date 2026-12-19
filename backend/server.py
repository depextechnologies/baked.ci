"""BAKĒD Platform — FastAPI entry point.

Configuration Driven Modular Monolith.
Shared platform foundation + Business Domain Modules.
"""
from fastapi import FastAPI, APIRouter
from starlette.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from pathlib import Path
import logging
import os
import asyncio

# Load env before anything imports core modules
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

from core.db import engine  # noqa: E402
from shared.auth.routes import router as auth_router  # noqa: E402
from shared.auth.password_routes import router as auth_password_router  # noqa: E402
from shared.auth.google_mobile import router as auth_google_mobile_router  # noqa: E402
from modules.immo.routes import router as immo_router  # noqa: E402
from modules.immo.admin_routes import router as immo_admin_router  # noqa: E402
from modules.immo.partner_routes import router as immo_partner_router, media_router as immo_media_router  # noqa: E402
from modules.immo.owner_routes import router as immo_owner_router  # noqa: E402
from modules.immo.application_docs import router as immo_application_router  # noqa: E402
from modules.auto.routes import router as auto_router  # noqa: E402
from modules.auto.admin_routes import router as auto_admin_router  # noqa: E402
from modules.auto.applications import router as auto_application_router  # noqa: E402
from modules.auto.owner_leads import router as auto_leads_router, partner_router as auto_partner_leads_router, admin_router as auto_admin_leads_router  # noqa: E402
from modules.auto.test_drives import router as auto_td_router, partner_router as auto_partner_td_router, admin_router as auto_admin_td_router  # noqa: E402
from modules.auto.partner_routes import router as auto_partner_router, media_router as auto_media_router  # noqa: E402
from shared.customer.routes import router as customer_router  # noqa: E402
from shared.addresses.routes import router as addresses_router  # noqa: E402
from modules.express.routes import router as express_router  # noqa: E402
from shared.config_svc.routes import router as config_router  # noqa: E402
from shared.ai.routes import router as ai_router  # noqa: E402
from shared.admin.routes import router as admin_router  # noqa: E402
from shared.admin.module_routes import router as admin_module_router  # noqa: E402
from shared.admin.store_routes import router as admin_stores_router  # noqa: E402
from shared.admin.mart_catalog_routes import router as admin_mart_catalog_router  # noqa: E402
from shared.admin.inventory_control_tower import router as admin_inventory_ct_router  # noqa: E402
from shared.admin.replenishment_routes import router as admin_replenishment_router  # noqa: E402
from shared.admin.transfers_routes import router as admin_transfers_router  # noqa: E402
from shared.admin.category_requests import (  # noqa: E402
    admin_router as admin_category_req_router,
    partner_router as partner_category_req_router,
    supplier_router as supplier_category_req_router,
)
from shared.suppliers.routes import (  # noqa: E402
    public_router as supplier_public_router,
    admin_router as admin_supplier_router,
)
from shared.suppliers.portal_routes import (  # noqa: E402
    router as supplier_portal_router,
    admin_prod_req_router as admin_supplier_prodreq_router,
)
from shared.purchase_orders.routes import (  # noqa: E402
    partner_router as po_partner_router,
    supplier_router as po_supplier_router,
    admin_router as po_admin_router,
)
from shared.supplier_invoices.routes import (  # noqa: E402
    partner_router as inv_partner_router,
    supplier_router as inv_supplier_router,
    admin_router as inv_admin_router,
)
from shared.notifications.routes import (  # noqa: E402
    supplier_router as notif_supplier_router,
    partner_router as notif_partner_router,
    admin_router as notif_admin_router,
    customer_router as notif_customer_router,
)
from modules.mart.routes import router as mart_router  # noqa: E402
from modules.mart.orders import router as orders_router  # noqa: E402
from modules.mart_partner.routes import router as mart_partner_router, admin_router as mart_partner_admin_router, partner_router as partner_portal_router  # noqa: E402
from modules.mart_partner.staff_routes import staff_router as partner_staff_router  # noqa: E402
from modules.mart_partner.inventory_routes import router as partner_inventory_router  # noqa: E402
from modules.mart_partner.inventory_ops_routes import router as partner_inventory_ops_router  # noqa: E402
from modules.mart_partner.replenishment_routes import router as partner_replenishment_router  # noqa: E402
from modules.mart_partner.picker_routes import picker_router as partner_picker_router  # noqa: E402
from modules.driver.routes import (  # noqa: E402
    router as driver_router,
    admin_router as driver_admin_router,
    track_router as driver_track_router,
)
from modules.realtime.routes import router as realtime_router  # noqa: E402
from modules.food.routes import (  # noqa: E402
    router as food_router,
    admin_router as food_admin_router,
    partner_router as food_partner_router,
    manage_router as food_manage_router,
)
from modules.food.applications import (  # noqa: E402
    applicant_router as food_applicant_router,
    apply_admin_router as food_apply_admin_router,
    activation_router as food_partner_activation_router,
    public_apply_router as food_public_apply_router,
)
from modules.food.analytics import (  # noqa: E402
    analytics_router as food_analytics_router,
    seed_router as food_seed_router,
)
from modules.food.reservations import (  # noqa: E402
    public_router   as food_reservations_public_router,
    customer_router as food_reservations_customer_router,
    manage_router   as food_reservations_manage_router,
)
from modules.food.microsite import (  # noqa: E402
    public_router   as food_microsite_public_router,
    manage_router   as food_microsite_manage_router,
)
from modules.food.reservation_config import (  # noqa: E402
    manage_router   as food_reservation_config_manage_router,
)
from modules.food.reviews import (  # noqa: E402
    public_router   as food_reviews_public_router,
    customer_router as food_reviews_customer_router,
)
from modules.food.search import public_router as food_search_public_router  # noqa: E402
from modules.food.discovery import router as food_discovery_router  # noqa: E402
from modules.food.discover  import router as food_discover_page_router  # noqa: E402
from modules.cart_quote import router as cart_quote_router  # noqa: E402
from modules.food.favourites import customer_router as food_favourites_customer_router  # noqa: E402
from modules.returns import (  # noqa: E402
    customer_router as returns_customer_router,
    partner_router  as returns_partner_router,
    admin_router    as returns_admin_router,
    policy_router   as returns_policy_router,
)
from modules.vendor_settlement import (  # noqa: E402
    partner_router as settlement_partner_router,
    admin_router   as settlement_admin_router,
)
from modules.vendor_settlement_cron import (  # noqa: E402
    cron_router    as settlement_cron_router,
    admin_router   as settlement_cron_admin_router,
)
from modules.search import router as global_search_router  # noqa: E402
from modules.food.orders import (  # noqa: E402
    customer_router as food_orders_customer_router,
    partner_router  as food_orders_partner_router,
)
from seed import run_seed  # noqa: E402

app = FastAPI(title="BAKĒD Platform API", version="1.0.0")

logger = logging.getLogger("baked")

# Arbitrary fixed key for the pg_try_advisory_lock guarding startup seeding
# across gunicorn workers (see _on_startup below).
_SEED_ADVISORY_LOCK_KEY = 20260226_001

api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"platform": "BAKĒD", "version": "1.0.0", "modules": ["mart", "food", "shop", "express", "auto", "immo"]}


@api_router.get("/health")
async def health():
    """Deep health check — verifies the app is up AND the DB is reachable.

    Returns 200 with db='up' when SELECT 1 succeeds, 503 with db='down' when
    the pool cannot round-trip. Previously this endpoint returned 200 even
    when Postgres was down, silently masking data-integrity outages.
    """
    from sqlalchemy import text
    from fastapi import Response
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ok", "db": "up"}
    except Exception as e:  # noqa: BLE001
        logger.error("baked.health db_check_failed err=%s", e)
        return Response(
            content='{"status":"degraded","db":"down"}',
            status_code=503,
            media_type="application/json",
        )


# --- Shared Platform Foundation ---
api_router.include_router(auth_router)
api_router.include_router(auth_google_mobile_router)
api_router.include_router(immo_router)
api_router.include_router(immo_admin_router)
api_router.include_router(immo_partner_router)
api_router.include_router(immo_media_router)
api_router.include_router(immo_owner_router)
api_router.include_router(immo_application_router)
api_router.include_router(auto_router)
api_router.include_router(auto_admin_router)
api_router.include_router(auto_application_router)
api_router.include_router(auto_partner_router)
api_router.include_router(auto_media_router)
api_router.include_router(auto_leads_router)
api_router.include_router(auto_partner_leads_router)
api_router.include_router(auto_admin_leads_router)
api_router.include_router(auto_td_router)
api_router.include_router(auto_partner_td_router)
api_router.include_router(auto_admin_td_router)
api_router.include_router(auth_password_router)
api_router.include_router(customer_router)
api_router.include_router(global_search_router)
api_router.include_router(addresses_router)
api_router.include_router(express_router)
api_router.include_router(config_router)
api_router.include_router(ai_router)
api_router.include_router(admin_router)
api_router.include_router(admin_module_router)
api_router.include_router(admin_stores_router)
api_router.include_router(admin_mart_catalog_router)
api_router.include_router(admin_inventory_ct_router)
api_router.include_router(admin_replenishment_router)
api_router.include_router(admin_transfers_router)
api_router.include_router(admin_category_req_router)
api_router.include_router(partner_category_req_router)
api_router.include_router(supplier_category_req_router)
api_router.include_router(supplier_public_router)
# Register the product-requests router BEFORE admin_supplier_router so that
# GET /admin/modules/mart/suppliers/product-requests doesn't get swallowed by
# admin_supplier_router's `/{sid}` catch-all. (Fixing_Prompt v5 — 2026-02)
api_router.include_router(admin_supplier_prodreq_router)
api_router.include_router(admin_supplier_router)
api_router.include_router(supplier_portal_router)
api_router.include_router(po_partner_router)
api_router.include_router(po_supplier_router)
api_router.include_router(po_admin_router)
api_router.include_router(inv_partner_router)
api_router.include_router(inv_supplier_router)
api_router.include_router(inv_admin_router)
api_router.include_router(notif_supplier_router)
api_router.include_router(notif_partner_router)
api_router.include_router(notif_admin_router)
api_router.include_router(notif_customer_router)

# --- Business Domain Modules ---
api_router.include_router(mart_router)
api_router.include_router(orders_router)
# Partner Platform — Stage 1 (Public Application). Stage 2 (Super Admin Review)
# is served under the admin router in a later slice.
api_router.include_router(mart_partner_router)
api_router.include_router(mart_partner_admin_router)
api_router.include_router(partner_portal_router)

# Homepage — public + admin CRUD (Social.docx §Homepage)
from modules.homepage import router as homepage_public_router, admin_router as homepage_admin_router  # noqa: E402
api_router.include_router(homepage_public_router)
api_router.include_router(homepage_admin_router)

# Dynamic Category Attribute Engine (Fixing_Prompt v6 — 2026-02-28)
from modules.mart_attributes.routes import (  # noqa: E402
    public_router as mart_attr_public_router,
    admin_router as mart_attr_admin_router,
)
api_router.include_router(mart_attr_public_router)
api_router.include_router(mart_attr_admin_router)

# Storage migration (Fixing_Prompt v7) — Super Admin cutover tool
from shared.admin.storage_migration_routes import router as admin_storage_router  # noqa: E402
api_router.include_router(admin_storage_router)
api_router.include_router(partner_staff_router)
api_router.include_router(partner_inventory_router)
api_router.include_router(partner_inventory_ops_router)
api_router.include_router(partner_replenishment_router)
api_router.include_router(partner_picker_router)
api_router.include_router(driver_router)
api_router.include_router(driver_admin_router)
api_router.include_router(driver_track_router)
api_router.include_router(realtime_router)
# --- bFOOD (Phase 1 — 2026-02) ---
# Public /food/* + admin /admin/food/* routes for the FoodHome + admin
# workspace under /admin/modules/food.
api_router.include_router(food_discover_page_router)             # /food/restaurants/discover + /food/categories (MUST be before food_router so /restaurants/discover isn't captured by the /restaurants/{slug} route)
api_router.include_router(food_router, prefix="/food")
api_router.include_router(food_discovery_router)                 # /food/discovery + /brands/top
# food_discover_page_router registered earlier (above food_router) to avoid
# the /food/restaurants/{slug} capture; comment left here for discoverability.
api_router.include_router(cart_quote_router)                     # /cart/quote — unified pricing engine
api_router.include_router(food_admin_router)
api_router.include_router(food_partner_router)
api_router.include_router(food_manage_router)
# bFOOD onboarding — applicant portal (`/foodbaked/sellers`) + admin queue.
api_router.include_router(food_public_apply_router)      # doc-requirements
api_router.include_router(food_applicant_router)         # OTP + wizard
api_router.include_router(food_apply_admin_router)       # admin review
api_router.include_router(food_partner_activation_router)  # POST /food/partner/activate
api_router.include_router(food_analytics_router)           # GET /food/manage/{rid}/analytics
api_router.include_router(food_seed_router)                # POST /admin/food/restaurants/{rid}/seed-orders
# bFOOD — Table reservations + real-time partner notification engine (2026-02).
api_router.include_router(food_reservations_public_router)     # /food/restaurants/{slug}/reservation-*
api_router.include_router(food_reservations_customer_router)   # /food/customer/reservations
api_router.include_router(food_reservations_manage_router)     # /food/manage/{rid}/reservation-* + WS
# bFOOD — Restaurant microsite (Overview/Photos/Menu/Reviews foundation).
api_router.include_router(food_microsite_public_router)        # /food/restaurants/{slug}/microsite + /photos
api_router.include_router(food_microsite_manage_router)        # /food/manage/{rid}/profile + /photos CRUD
api_router.include_router(food_reservation_config_manage_router)  # /food/manage/{rid}/reservation-areas + tables + activate
api_router.include_router(food_reviews_public_router)             # /food/restaurants/{slug}/reviews
api_router.include_router(food_reviews_customer_router)           # /food/customer/reviews[/eligible]
api_router.include_router(food_search_public_router)              # /food/search
api_router.include_router(food_orders_customer_router)            # /food/customer/orders
api_router.include_router(food_orders_partner_router)             # /food/manage/{rid}/orders
api_router.include_router(food_favourites_customer_router)        # /food/customer/favourites
api_router.include_router(returns_partner_router)                 # /returns/partner  (must come first — else /returns/{id} shadows it)
api_router.include_router(returns_customer_router)                # /returns
api_router.include_router(returns_admin_router)                   # /admin/returns
api_router.include_router(returns_policy_router)                  # /admin/return-policies
api_router.include_router(settlement_partner_router)              # /food/partner/wallet
api_router.include_router(settlement_admin_router)                # /admin/vendor-settlement
api_router.include_router(settlement_cron_admin_router)           # /admin/vendor-settlement/{preview,run-now,...}
api_router.include_router(settlement_cron_router)                 # /cron/vendor-settlement/run

# --- bSHOP (Slice 1 Foundation, 2026-02) ---
# Marketplace module. Isolated tables (shop_*), shared supplier identity
# via `suppliers.modules` JSONB. Slices 2-8 will flesh out catalogue,
# attributes, seller portal, approvals and storefront on top of these
# stub endpoints.
from modules.shop import (  # noqa: E402
    public_router as shop_public_router,
    portal_router as shop_portal_router,
    admin_router as shop_admin_router,
    portal_seller_router as shop_portal_seller_router,
    storefront_router as shop_storefront_router,
)
api_router.include_router(shop_public_router)
api_router.include_router(shop_portal_router)
api_router.include_router(shop_portal_seller_router)
api_router.include_router(shop_storefront_router)
api_router.include_router(shop_admin_router)
# TODO: food, auto, immo

app.include_router(api_router)

# ---- Static file serving for LocalStorageProvider (Fixing_Prompt v7) ----
# When STORAGE_PROVIDER=local, files land under STORAGE_LOCAL_PATH and are
# served by StaticFiles at /uploads/... — the same URL the storage
# provider returns from `.public_url()`. Under STORAGE_PROVIDER=s3 the
# mount still exists but nothing ever gets written into it.
from starlette.staticfiles import StaticFiles  # noqa: E402
from pathlib import Path as _Path  # noqa: E402
_uploads_root = _Path(os.environ.get("STORAGE_LOCAL_PATH") or "/app/backend/uploads").resolve()
_uploads_root.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(_uploads_root)), name="uploads")

# BAKĒD mobile app — Expo Web export for design review (built from /app/mobile).
_app_preview_root = _Path("/app/mobile/dist")
class _SpaStaticFiles(StaticFiles):
    """Serves index.html for unknown paths so in-app deep links survive a refresh."""
    async def get_response(self, path, scope):
        try:
            return await super().get_response(path, scope)
        except Exception:  # noqa: BLE001 — starlette raises HTTPException(404)
            return await super().get_response("index.html", scope)


if _app_preview_root.is_dir():
    app.mount("/api/app-preview", _SpaStaticFiles(directory=str(_app_preview_root), html=True), name="app-preview")

# ---- Postgres-outage-friendly middleware ----
# When Postgres goes briefly unreachable (container restart, VM reschedule),
# every request bubbles up a `ConnectionRefusedError` / `OperationalError`
# from asyncpg. Without this middleware, uvicorn returns a raw 500 with the
# full traceback in the body — the frontend's react-error-overlay catches
# that and shows a scary red "Uncaught runtime errors" panel. This handler
# collapses those into a clean 503 JSON that the customer app can render
# as a friendly "We're briefly reconnecting to the database" toast.
from fastapi import Request
from fastapi.responses import JSONResponse
from asyncpg.exceptions import PostgresConnectionError  # type: ignore
from sqlalchemy.exc import OperationalError, DBAPIError, InterfaceError
from core.i18n import resolve_lang, set_current_lang


class _BakedLanguageMiddleware:
    """Pure ASGI middleware that stashes the caller's language in a ContextVar
    for the entire request context. Using `BaseHTTPMiddleware` here would put
    the endpoint on a separate task whose context copy doesn't see our `.set()`
    call, so we intercept at the raw ASGI layer instead."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] == "http":
            try:
                # Build a lightweight request stand-in for resolve_lang.
                headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope.get("headers", [])}
                qs = scope.get("query_string", b"").decode("latin-1")
                qp = {}
                for pair in qs.split("&") if qs else []:
                    if "=" in pair:
                        k, v = pair.split("=", 1)
                        qp[k] = v

                class _R:
                    def __init__(self, h, q):
                        self.headers = h
                        self.query_params = q
                set_current_lang(resolve_lang(_R(headers, qp)))
            except Exception:  # noqa: BLE001 — never fail a request because of i18n
                pass
        await self.app(scope, receive, send)


app.add_middleware(_BakedLanguageMiddleware)


@app.middleware("http")
async def _pg_outage_shield(request: Request, call_next):
    try:
        return await call_next(request)
    except (ConnectionRefusedError, OperationalError, InterfaceError,
            PostgresConnectionError) as e:
        logger.error("baked.pg_outage path=%s err=%s", request.url.path, e)
        return JSONResponse(
            status_code=503,
            content={
                "code": "db_unavailable",
                "detail": "The database is briefly unreachable — please retry in a few seconds.",
            },
            headers={"Retry-After": "3"},
        )
    except DBAPIError as e:
        # DBAPIError with `connection_invalidated` means the pool got booted
        # because postgres restarted mid-request; treat identically.
        if getattr(e, "connection_invalidated", False):
            logger.error("baked.pg_outage path=%s connection_invalidated", request.url.path)
            return JSONResponse(
                status_code=503,
                content={"code": "db_unavailable",
                         "detail": "The database just recovered — please retry."},
                headers={"Retry-After": "3"},
            )
        raise


app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origin_regex=".*",  # reflect the request Origin (required when credentials=True; wildcard "*" is invalid)
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")


@app.on_event("startup")
async def _on_startup():
    """Startup hook — wait for Postgres, run Alembic migrations, then seed.

    RCA (Fixing_Prompt.docx 2026-02): backend regularly restarts before the
    postgres_launcher has finished binding to port 5432. The seed used to
    fail silently on the first `Connect call failed` and leave the DB empty,
    which broke every configuration-driven module (auth, MART, EXPRESS, …).
    We now retry the DB connection up to ~30s before giving up.

    RCA (2026-02-04 data-loss bug): the previous startup called
    `Base.metadata.create_all()`, which races Alembic's `CREATE EXTENSION
    IF NOT EXISTS pg_trgm` and can silently skip the pg_trgm-dependent
    indexes on `mart_products`. The schema block also lived inside the same
    try/except as the seed, so a schema failure silently masked a missing
    seed too. We now:
      1. Run Alembic migrations programmatically to `head`, in-process.
      2. If that fails, we raise — startup halts so the pod restarts and
         the operator sees a real error instead of an empty database.
      3. Seed runs in its own try/except so a seed regression can never
         hide a schema regression, and vice-versa.
    """
    from sqlalchemy import text
    from core.db import engine as _engine

    logger.info("baked.startup waiting for postgres…")
    for attempt in range(180):
        try:
            async with _engine.begin() as conn:
                await conn.execute(text("SELECT 1"))
            logger.info("baked.startup postgres ready (attempt %d)", attempt + 1)
            break
        except Exception as e:  # noqa: BLE001
            logger.warning("baked.startup postgres not ready attempt=%d err=%s", attempt + 1, e)
            await asyncio.sleep(1)
    else:
        logger.error("baked.startup postgres never became ready — skipping migrations + seed")
        return

    # ---- 1) Schema: run Alembic migrations to head (in-process) ----
    # This replaces the old `Base.metadata.create_all()` call. Migrations
    # own DDL end-to-end now, so `CREATE EXTENSION pg_trgm` runs before
    # any index that depends on it, and every schema change lands with a
    # proper revision history instead of implicit auto-DDL from Python
    # models.
    # Serialise migrations + seed across concurrent boots (reloader / extra workers) with a
    # Postgres advisory lock — two processes racing `alembic upgrade` crashed startup.
    from sqlalchemy import text as _sql_text
    _lock_conn = await engine.connect()
    await _lock_conn.execute(_sql_text("SELECT pg_advisory_lock(727001)"))
    try:
        await _migrate_and_seed()
    finally:
        await _lock_conn.execute(_sql_text("SELECT pg_advisory_unlock(727001)"))
        await _lock_conn.close()
    await _post_migrate_startup()


async def _migrate_and_seed() -> None:
    from sqlalchemy import text
    try:
        logger.info("baked.startup running alembic upgrade head…")
        from alembic.config import Config
        from alembic import command as alembic_command
        cfg = Config(str(ROOT_DIR / "alembic.ini"))
        # env.py already reads DATABASE_URL from .env; nothing to inject here.
        # Run in a threadpool because alembic uses a sync engine internally.
        await asyncio.to_thread(alembic_command.upgrade, cfg, "head")
        logger.info("baked.startup alembic upgrade head complete")
    except Exception as e:  # noqa: BLE001
        logger.exception("baked.startup migrations_failed err=%s", e)
        # Deliberately DO NOT swallow: a schema failure at boot must halt
        # startup so ops sees a real signal. Previously we masked this by
        # bundling it with the seed try/except.
        raise

    # ---- 2) Seed: separate try/except so a schema regression can never
    # silently hide a seed regression, and vice-versa.
    #
    # Gunicorn runs multiple workers, and each one fires this startup hook
    # independently. Without a guard, all N workers ran the full seed (all
    # upserts, so it was never *wrong* — just N-times redundant work at
    # every boot, slow enough to occasionally blow the Docker healthcheck
    # window). A non-blocking Postgres advisory lock lets only the first
    # worker to arrive actually seed; the rest see the lock held and skip.
    try:
        logger.info("baked.startup running seed…")
        async with engine.connect() as _lock_conn:
            _got_lock = (await _lock_conn.execute(
                text("SELECT pg_try_advisory_lock(:key)"), {"key": _SEED_ADVISORY_LOCK_KEY}
            )).scalar()
            if _got_lock:
                try:
                    await run_seed()
                finally:
                    await _lock_conn.execute(
                        text("SELECT pg_advisory_unlock(:key)"), {"key": _SEED_ADVISORY_LOCK_KEY}
                    )
            else:
                logger.info("baked.startup seed skipped — another worker holds the seed lock")
    except Exception as e:  # noqa: BLE001
        logger.exception("baked.seed_failed err=%s", e)


async def _post_migrate_startup() -> None:

    # ---- 3) Object storage init (best-effort — logs but never blocks boot). ----
    try:
        from core.providers.object_storage import init_storage
        await asyncio.to_thread(init_storage)
        logger.info("baked.startup object storage initialised")
    except Exception as e:  # noqa: BLE001
        logger.warning("baked.startup object_storage_init_failed err=%s — supplier uploads will fail until fixed", e)

    # ---- 4) Realtime pub/sub — Redis if REDIS_URL is reachable, InProc otherwise. ----
    try:
        from modules.realtime import initialise_pubsub
        bus = await initialise_pubsub()
        logger.info("baked.startup realtime backend=%s", getattr(bus, "name", "?"))
    except Exception as e:  # noqa: BLE001
        logger.warning("baked.startup realtime_init_failed err=%s — WS fan-out will use inproc fallback", e)

    # ---- 5) bSEND dispatch offer-expiry worker (Phase A) ---------------
    try:
        from modules.express.offer_worker import run_forever as _offer_forever
        app.state.offer_worker_task = asyncio.create_task(_offer_forever(), name="express-offer-worker")
        logger.info("baked.startup express offer worker started")
    except Exception as e:  # noqa: BLE001
        logger.warning("baked.startup offer_worker_failed err=%s", e)

    logger.info("baked.startup done")


@app.on_event("shutdown")
async def _on_shutdown():
    task = getattr(app.state, "offer_worker_task", None)
    if task is not None:
        task.cancel()
        try: await task
        except (asyncio.CancelledError, Exception): pass
    await engine.dispose()