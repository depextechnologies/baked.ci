"""bIMMO shared helpers: serialisers, filters and reference generation."""
from __future__ import annotations

import re
import secrets
import unicodedata

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.models import ImmoCategory, ImmoLocation, ImmoPartnerProfile, ImmoProperty

PUBLIC_STATUSES = ("active",)
PUBLIC_AVAILABILITY = ("available", "under_offer")


def slugify(text: str) -> str:
    t = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")[:150] or "bien"


def new_reference() -> str:
    return "IM-" + secrets.token_hex(3).upper()


async def unique_slug(session: AsyncSession, title: str) -> str:
    base = slugify(title)
    for _ in range(5):
        slug = f"{base}-{secrets.token_hex(2)}"
        if not (await session.execute(select(ImmoProperty.id).where(ImmoProperty.slug == slug))).first():
            return slug
    return f"{base}-{secrets.token_hex(4)}"


def num(v):
    return float(v) if v is not None else None


def category_out(c: ImmoCategory) -> dict:
    return {"id": c.id, "slug": c.slug, "name_fr": c.name_fr, "name_en": c.name_en, "icon": c.icon, "group": c.group,
            "attribute_keys": c.attribute_keys, "sort_order": c.sort_order, "is_active": c.is_active}


def location_out(loc: ImmoLocation) -> dict:
    return {"id": loc.id, "parent_id": loc.parent_id, "level": loc.level, "slug": loc.slug, "name": loc.name,
            "lat": num(loc.lat), "lng": num(loc.lng), "is_popular": loc.is_popular, "image": loc.image,
            "sort_order": loc.sort_order, "is_active": loc.is_active, "country": loc.country}


def profile_out(p: ImmoPartnerProfile | None) -> dict | None:
    if not p:
        return None
    return {"partner_id": p.partner_id, "slug": p.slug, "kind": p.kind, "display_name": p.display_name,
            "bio_fr": p.bio_fr, "bio_en": p.bio_en, "logo": p.logo, "phone": p.phone, "whatsapp": p.whatsapp,
            "email": p.email, "address_text": p.address_text, "is_verified": p.is_verified, "is_sample": p.is_sample}


def property_out(p: ImmoProperty, *, cat: ImmoCategory | None = None, loc: ImmoLocation | None = None,
                 agency: ImmoPartnerProfile | None = None, private: bool = False, full: bool = False) -> dict:
    exact = p.show_exact_location or private
    out = {
        "id": p.id, "reference": p.reference, "slug": p.slug, "transaction_type": p.transaction_type,
        "title_fr": p.title_fr, "title_en": p.title_en, "price": num(p.price), "currency": p.currency,
        "rent_period": p.rent_period, "price_negotiable": p.price_negotiable,
        "bedrooms": p.bedrooms, "bathrooms": p.bathrooms, "area_m2": num(p.area_m2), "land_area_m2": num(p.land_area_m2),
        "furnished": p.furnished, "image": (p.images or [None])[0], "images": p.images if full else (p.images or [])[:5],
        "availability": p.availability, "is_featured": p.is_featured, "is_sample": p.is_sample,
        "category": category_out(cat) if cat else None, "location": location_out(loc) if loc else None,
        # Public coordinates are rounded (~1 km) unless the partner opts into the exact pin.
        "lat": num(p.lat) if exact else (round(float(p.lat), 2) if p.lat is not None else None),
        "lng": num(p.lng) if exact else (round(float(p.lng), 2) if p.lng is not None else None),
        "exact_location": bool(exact), "published_at": p.published_at.isoformat() if p.published_at else None,
        "agency": profile_out(agency),
    }
    if full:
        out.update({"description_fr": p.description_fr, "description_en": p.description_en, "amenities": p.amenities,
                    "attributes": p.attributes, "address_text": p.address_text if exact else None})
    if private:
        out.update({"status": p.status, "rejection_reason": p.rejection_reason, "documents": p.documents,
                    "partner_id": p.partner_id, "address_text": p.address_text, "show_exact_location": p.show_exact_location,
                    "category_id": p.category_id, "location_id": p.location_id, "view_count": p.view_count,
                    "submitted_at": p.submitted_at.isoformat() if p.submitted_at else None,
                    "created_at": p.created_at.isoformat() if p.created_at else None,
                    "updated_at": p.updated_at.isoformat() if p.updated_at else None})
    return out


async def hydrate(session: AsyncSession, props: list[ImmoProperty], **kw) -> list[dict]:
    cat_ids = {p.category_id for p in props}
    loc_ids = {p.location_id for p in props if p.location_id}
    partner_ids = {p.partner_id for p in props}
    cats = {c.id: c for c in (await session.execute(select(ImmoCategory).where(ImmoCategory.id.in_(cat_ids)))).scalars()} if cat_ids else {}
    locs = {loc.id: loc for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.id.in_(loc_ids)))).scalars()} if loc_ids else {}
    profs = {a.partner_id: a for a in (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.partner_id.in_(partner_ids)))).scalars()} if partner_ids else {}
    return [property_out(p, cat=cats.get(p.category_id), loc=locs.get(p.location_id), agency=profs.get(p.partner_id), **kw) for p in props]
