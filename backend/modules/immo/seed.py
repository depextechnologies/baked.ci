"""bIMMO seed: taxonomy + Abidjan locations (always) and clearly-labelled SAMPLE listings (idempotent)."""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.models import (
    ImmoAmenity, ImmoCategory, ImmoLocation, ImmoPartnerProfile, ImmoProperty, Partner, PartnerApplication,
)

from .common import slugify

CATEGORIES = [  # slug, fr, en, icon, group, attribute keys
    ("apartment", "Appartement", "Apartment", "building", "residential", ["bedrooms", "bathrooms", "area_m2", "furnished"]),
    ("villa", "Villa", "Villa", "home", "residential", ["bedrooms", "bathrooms", "area_m2", "land_area_m2", "furnished"]),
    ("house", "Maison", "House", "house", "residential", ["bedrooms", "bathrooms", "area_m2", "land_area_m2"]),
    ("studio", "Studio", "Studio", "bed", "residential", ["bathrooms", "area_m2", "furnished"]),
    ("duplex", "Duplex", "Duplex", "layers", "residential", ["bedrooms", "bathrooms", "area_m2", "furnished"]),
    ("office", "Bureau", "Office", "briefcase", "commercial", ["area_m2"]),
    ("shop", "Local commercial", "Retail space", "store", "commercial", ["area_m2"]),
    ("warehouse", "Entrepôt", "Warehouse", "warehouse", "commercial", ["area_m2", "land_area_m2"]),
    ("land", "Terrain", "Land / plot", "map", "land", ["land_area_m2"]),
]
AMENITIES = [
    ("parking", "Parking", "Parking", "car"), ("pool", "Piscine", "Swimming pool", "waves"),
    ("security", "Gardiennage 24h/24", "24/7 security", "shield"), ("generator", "Groupe électrogène", "Generator", "zap"),
    ("air-conditioning", "Climatisation", "Air conditioning", "snowflake"), ("garden", "Jardin", "Garden", "trees"),
    ("water-tank", "Réservoir d'eau", "Water tank", "droplets"), ("elevator", "Ascenseur", "Elevator", "arrow-up-down"),
    ("internet", "Internet / fibre", "Internet / fibre", "wifi"), ("balcony", "Balcon / terrasse", "Balcony / terrace", "sun"),
]
# commune → (lat, lng, popular, [neighbourhoods])
ABIDJAN = {
    "Cocody": (5.3599, -3.9870, True, ["Riviera 2", "Riviera 3", "Angré", "II Plateaux", "Ambassades", "Danga"]),
    "Plateau": (5.3233, -4.0186, True, ["Plateau Centre", "Indénié"]),
    "Marcory": (5.3016, -3.9864, True, ["Zone 4", "Biétry", "Résidentiel"]),
    "Yopougon": (5.3366, -4.0805, True, ["Niangon", "Selmer", "Maroc"]),
    "Treichville": (5.2930, -4.0110, False, ["Arras", "Biafra"]),
    "Koumassi": (5.2910, -3.9500, False, ["Remblais", "Sicogi"]),
    "Port-Bouët": (5.2560, -3.9260, False, ["Gonzagueville", "Vridi"]),
    "Abobo": (5.4180, -4.0200, False, ["Abobo Baoulé", "Avocatier"]),
    "Adjamé": (5.3530, -4.0230, False, ["Williamsville"]),
    "Bingerville": (5.3550, -3.8850, True, ["Bingerville Centre", "Akandjé"]),
}
IMG = "https://images.unsplash.com/{}?w=1200&q=70&auto=format&fit=crop"
COMMUNE_IMG = {
    "cocody": "photo-1613490493576-7fde63acd811", "plateau": "photo-1648770664367-54d43741edf1",
    "marcory": "photo-1600596542815-ffad4c1539a9", "yopougon": "photo-1690394919910-3f647aced51a",
    "bingerville": "photo-1568605114967-8130f3a36994",
}
PHOTOS = {
    "villa": ["photo-1613490493576-7fde63acd811", "photo-1600596542815-ffad4c1539a9", "photo-1600585154340-be6161a56a0c", "photo-1600607687939-ce8a6c25118c"],
    "apartment": ["photo-1502672260266-1c1ef2d93688", "photo-1522708323590-d24dbb6b0267", "photo-1560448204-e02f11c3d0e2", "photo-1493809842364-78817add7ffb"],
    "office": ["photo-1497366216548-37526070297c", "photo-1497366811353-6870744d04b2"],
    "land": ["photo-1500382017468-9049fed747ef", "photo-1464822759023-fed622ff2c3b"],
    "house": ["photo-1568605114967-8130f3a36994", "photo-1570129477492-45c003edd2be", "photo-1512917774080-9991f1c4c750"],
    "studio": ["photo-1536376072261-38c75010e6c9", "photo-1505691938895-1758d7feb511"],
    "shop": ["photo-1441986300917-64674bd600d8", "photo-1555529669-e69e7aa0ba9a"],
    "duplex": ["photo-1600566753190-17f0baa2a6c3", "photo-1600210492486-724fe5c67fb0", "photo-1600573472550-8090b5e0745e"],
}
SAMPLES = [  # category, transaction, neighbourhood, title_fr, title_en, price, beds, baths, area, land, furnished, amenities
    ("villa", "sale", "Riviera 3", "Villa duplex 5 pièces avec piscine", "5-room duplex villa with pool", 285_000_000, 4, 5, 420, 800, False, ["pool", "parking", "security", "garden", "generator"]),
    ("apartment", "rent", "II Plateaux", "Appartement 3 pièces meublé", "Furnished 3-room apartment", 650_000, 2, 2, 110, None, True, ["air-conditioning", "parking", "security", "internet"]),
    ("apartment", "rent", "Zone 4", "Appartement standing vue lagune", "Premium lagoon-view apartment", 1_200_000, 3, 3, 160, None, True, ["elevator", "air-conditioning", "security", "generator", "balcony"]),
    ("office", "rent", "Plateau Centre", "Plateau de bureaux 250 m²", "250 m² open-plan office", 3_500_000, None, 2, 250, None, False, ["elevator", "parking", "air-conditioning", "internet"]),
    ("land", "sale", "Akandjé", "Terrain 600 m² avec ACD", "600 m² plot with land title (ACD)", 45_000_000, None, None, None, 600, None, []),
    ("house", "sale", "Angré", "Maison basse 4 pièces", "4-room single-storey house", 95_000_000, 3, 2, 180, 400, False, ["parking", "garden", "water-tank"]),
    ("studio", "rent", "Riviera 2", "Studio moderne meublé", "Modern furnished studio", 250_000, None, 1, 35, None, True, ["air-conditioning", "internet", "security"]),
    ("duplex", "sale", "Biétry", "Duplex 4 pièces neuf", "New 4-room duplex", 165_000_000, 3, 4, 230, 300, False, ["parking", "security", "balcony", "air-conditioning"]),
    ("shop", "rent", "Résidentiel", "Local commercial sur rue passante", "Retail unit on a busy street", 900_000, None, 1, 80, None, False, ["parking"]),
    ("villa", "rent", "Ambassades", "Villa 6 pièces quartier des ambassades", "6-room villa, embassy district", 4_500_000, 5, 6, 500, 1000, True, ["pool", "garden", "security", "generator", "parking", "air-conditioning"]),
    ("apartment", "sale", "Niangon", "Appartement 2 pièces à rénover", "2-room apartment to renovate", 28_000_000, 1, 1, 60, None, False, ["water-tank"]),
    ("land", "sale", "Gonzagueville", "Terrain 1 000 m² proche plage", "1,000 m² plot near the beach", 60_000_000, None, None, None, 1000, None, []),
]
SAMPLE_AGENCIES = [
    ("Abidjan Prestige Immobilier (exemple)", "agency", "+2250700000101", True),
    ("Koffi Immo Conseil (exemple)", "broker", "+2250700000102", False),
]


async def _upsert_taxonomy(session: AsyncSession) -> None:
    have = set((await session.execute(select(ImmoCategory.slug))).scalars())
    for i, (slug, fr, en, icon, group, keys) in enumerate(CATEGORIES):
        if slug not in have:
            session.add(ImmoCategory(slug=slug, name_fr=fr, name_en=en, icon=icon, group=group, attribute_keys=keys, sort_order=i))
    have = set((await session.execute(select(ImmoAmenity.slug))).scalars())
    for i, (slug, fr, en, icon) in enumerate(AMENITIES):
        if slug not in have:
            session.add(ImmoAmenity(slug=slug, name_fr=fr, name_en=en, icon=icon, sort_order=i))
    if not (await session.execute(select(ImmoLocation.id).where(ImmoLocation.slug == "abidjan"))).first():
        city = ImmoLocation(country="CI", level="city", slug="abidjan", name="Abidjan", lat=5.3600, lng=-4.0083, is_popular=True)
        session.add(city)
        await session.flush()
        for i, (commune, (lat, lng, pop, hoods)) in enumerate(ABIDJAN.items()):
            c = ImmoLocation(country="CI", level="commune", parent_id=city.id, slug=slugify(commune), name=commune, lat=lat, lng=lng, is_popular=pop, sort_order=i)
            session.add(c)
            await session.flush()
            for j, h in enumerate(hoods):
                session.add(ImmoLocation(country="CI", level="neighbourhood", parent_id=c.id, slug=f"{slugify(commune)}-{slugify(h)}",
                                         name=h, lat=lat + (j - 2) * 0.004, lng=lng + (j - 2) * 0.004, sort_order=j))
    for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.slug.in_(COMMUNE_IMG), ImmoLocation.image.is_(None)))).scalars():
        loc.image = IMG.format(COMMUNE_IMG[loc.slug]).replace("w=1200", "w=400")
    await session.flush()


async def _sample_partners(session: AsyncSession) -> list[str]:
    ids = []
    now = datetime.now(timezone.utc)
    for name, kind, phone, verified in SAMPLE_AGENCIES:
        slug = slugify(name.replace("(exemple)", ""))
        prof = (await session.execute(select(ImmoPartnerProfile).where(ImmoPartnerProfile.slug == slug))).scalar_one_or_none()
        if prof:
            ids.append(prof.partner_id)
            continue
        email = f"{slug}@sample.baked.ci"
        app = PartnerApplication(module="immo", status="approved", country="CI", primary_contact_name=name, primary_contact_email=email,
                                 primary_contact_phone=phone, owner_name=name, business_name=name, business_type="real_estate_agency" if kind == "agency" else "real_estate_broker",
                                 warehouse_address_line="Abidjan", warehouse_city="Abidjan", extra={"sample": True})
        session.add(app)
        await session.flush()
        pt = Partner(application_id=app.id, module="immo", country="CI", business_name=name, business_type="real_estate_agency" if kind == "agency" else "real_estate_broker", owner_name=name,
                     owner_email=email, owner_phone=phone, approved_at=now, is_active=True)
        session.add(pt)
        await session.flush()
        session.add(ImmoPartnerProfile(partner_id=pt.id, slug=slug, kind=kind, display_name=name, phone=phone, whatsapp=phone, email=email,
                                       bio_fr="Profil d'exemple pour les tests bIMMO.", bio_en="Sample profile for bIMMO testing.",
                                       is_verified=verified, verified_at=now if verified else None, is_sample=True, address_text="Abidjan"))
        ids.append(pt.id)
    await session.flush()
    return ids


async def seed_immo(session: AsyncSession) -> None:
    await _upsert_taxonomy(session)
    # Sample listings only where explicitly enabled (preview), never in production.
    samples_on = os.environ.get("IMMO_SAMPLE_DATA") == "true" and os.environ.get("APP_ENV", "").lower() != "production"
    if not samples_on or (await session.execute(select(ImmoProperty.id).where(ImmoProperty.is_sample.is_(True)).limit(1))).first():
        await session.commit()
        return
    partners = await _sample_partners(session)
    cats = {c.slug: c.id for c in (await session.execute(select(ImmoCategory))).scalars()}
    locs = {loc.name: loc for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.level == "neighbourhood"))).scalars()}
    now = datetime.now(timezone.utc)
    for i, (cat, tx, hood, tfr, ten, price, beds, baths, area, land, furn, ams) in enumerate(SAMPLES):
        loc = locs[hood]
        ref = f"IM-S{i + 1:03d}"
        session.add(ImmoProperty(
            reference=ref, slug=f"{slugify(tfr)}-{ref.lower()}", partner_id=partners[i % len(partners)], country="CI",
            transaction_type=tx, category_id=cats[cat], title_fr=f"[EXEMPLE] {tfr}", title_en=f"[SAMPLE] {ten}",
            description_fr=f"Annonce d'exemple pour tester bIMMO. {tfr} situé à {hood}, Abidjan.",
            description_en=f"Sample listing for testing bIMMO. {ten} in {hood}, Abidjan.",
            price=price, rent_period="month" if tx == "rent" else None, location_id=loc.id, address_text=f"{hood}, Abidjan",
            lat=float(loc.lat) + 0.0013 * (i % 3), lng=float(loc.lng) - 0.0011 * (i % 4), bedrooms=beds, bathrooms=baths,
            area_m2=area, land_area_m2=land, furnished=furn, amenities=ams, images=[IMG.format(p) for p in PHOTOS[cat]],
            status="active", availability="available", is_featured=i in (0, 2, 7, 9), published_at=now - timedelta(days=i),
            submitted_at=now - timedelta(days=i + 1), is_sample=True,
        ))
    await session.commit()
