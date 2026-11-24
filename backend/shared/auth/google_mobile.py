"""Mobile Google Sign-In through BAKED's own Google OAuth client (no third-party auth broker).

The app opens /api/auth/google/mobile/start in the system browser; Google returns to
/api/auth/google/mobile/callback on the same host, which signs the customer in and
deep-links back to the app with the BAKED access token.
"""
from __future__ import annotations

import time
from urllib.parse import urlencode, urlparse

import httpx
import jwt
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import RedirectResponse
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from sqlalchemy.ext.asyncio import AsyncSession

from core.db import get_session
from core.security import JWT_ALG, JWT_SECRET, create_access_token
from core.i18n import t as _t, current_lang

from .routes import GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_TOKEN_URL, _find_or_create_customer_by_google

router = APIRouter(prefix="/auth/google/mobile", tags=["auth"])

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
APP_SCHEMES = {"baked", "exp", "exps"}  # installed app + Expo Go
STATE_TTL = 600


def _origin(request: Request) -> str:
    # REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
    proto = request.headers.get("x-forwarded-proto", request.url.scheme).split(",")[0].strip()
    host = request.headers.get("x-forwarded-host") or request.headers.get("host") or request.url.netloc
    return f"{proto}://{host.split(',')[0].strip()}"


def _callback_uri(request: Request) -> str:
    return f"{_origin(request)}/api/auth/google/mobile/callback"


def _valid_return(return_to: str, request: Request) -> bool:
    u = urlparse(return_to)
    if u.scheme in APP_SCHEMES:
        return True
    # Expo web preview on the same host.
    return u.scheme in ("http", "https") and f"{u.scheme}://{u.netloc}" == _origin(request)


@router.get("/start")
async def start(request: Request, return_to: str):
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail=_t("errors.auth.google_not_configured", current_lang()))
    if not _valid_return(return_to, request):
        raise HTTPException(status_code=400, detail="Invalid return_to")
    state = jwt.encode({"rt": return_to, "exp": int(time.time()) + STATE_TTL, "typ": "g_state"}, JWT_SECRET, algorithm=JWT_ALG)
    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": _callback_uri(request),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "prompt": "select_account",
    }
    return RedirectResponse(f"{GOOGLE_AUTH_URL}?{urlencode(params)}", status_code=302)


def _back(return_to: str, **params: str) -> RedirectResponse:
    return RedirectResponse(f"{return_to}#{urlencode(params)}", status_code=302)


@router.get("/callback")
async def callback(request: Request, state: str, code: str | None = None, error: str | None = None,
                   session: AsyncSession = Depends(get_session)):
    try:
        st = jwt.decode(state, JWT_SECRET, algorithms=[JWT_ALG])
        assert st.get("typ") == "g_state"
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid or expired sign-in state")
    return_to = st["rt"]
    if error or not code:
        return _back(return_to, error=error or "cancelled")
    async with httpx.AsyncClient(timeout=10) as http:
        r = await http.post(GOOGLE_TOKEN_URL, data={
            "code": code, "client_id": GOOGLE_CLIENT_ID, "client_secret": GOOGLE_CLIENT_SECRET,
            "redirect_uri": _callback_uri(request), "grant_type": "authorization_code",
        })
    id_tok = r.json().get("id_token") if r.status_code == 200 else None
    if not id_tok:
        return _back(return_to, error="exchange_failed")
    try:
        info = google_id_token.verify_oauth2_token(id_tok, google_requests.Request(), GOOGLE_CLIENT_ID)
    except ValueError:
        return _back(return_to, error="invalid_token")
    if not info.get("email") or not info.get("email_verified"):
        return _back(return_to, error="email_unverified")
    customer = await _find_or_create_customer_by_google(
        session, email=info["email"].strip().lower(), name=info.get("name", ""), picture=info.get("picture", ""),
    )
    await session.commit()
    return _back(return_to, access_token=create_access_token(customer.id, role=customer.role))
