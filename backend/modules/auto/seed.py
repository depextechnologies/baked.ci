"""bAUTO seed: master data (always) and clearly-labelled SAMPLE dealers + vehicles (idempotent, AUTO_SAMPLE_DATA=true)."""
from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from core.models import (
    AutoBanner, AutoBrand, AutoCategory, AutoFeature, AutoModel, AutoPartnerProfile, AutoVehicle, ImmoLocation, Partner, PartnerApplication,
)
from modules.immo.common import slugify

U = "https://images.unsplash.com/{}?w=1200&q=70&auto=format&fit=crop"
P = "https://images.pexels.com/photos/{0}/pexels-photo-{0}.jpeg?auto=compress&cs=tinysrgb&w=1200"
IMG = {
    "suv": [U.format("photo-1617469767053-d3b523a0b982"), U.format("photo-1664783856972-ac9922d7b2d3"), U.format("photo-1581862142388-23e1c52ca091")],
    "4x4": [U.format("photo-1621993202323-f438eec934ff")],
    "sedan": [U.format("photo-1781120358201-8034aa10aa70"), U.format("photo-1758330713825-2a8e3d3167fe"), P.format(11039663)],
    "luxury": [U.format("photo-1546518071-fddcdda7580a"), U.format("photo-1624085568108-36410cfe4d24"), U.format("photo-1608994751987-e647252b1fd9")],
    "pickup": [U.format("photo-1551830820-330a71b99659"), U.format("photo-1649793395985-967862a3b73f")],
    "hatchback": [U.format("photo-1702416197021-b24131ab8232"), P.format(20475010), U.format("photo-1550948505-31ddd529fe61")],
    "van": [U.format("photo-1768391069045-d8851f8ba18e"), P.format(4620555)],
    "electric": [U.format("photo-1771284848859-12f150fa1637"), U.format("photo-1593941707882-a5bba14938c7")],
    "interior": [U.format("photo-1769641157003-a405ccd4e20e"), U.format("photo-1667893591090-19729ae8fee3")],
    "showroom": [U.format("photo-1777175013302-eaf4b3ef785a"), U.format("photo-1643142314913-0cf633d9bbb5")],
}
CATEGORIES = [  # slug, fr, en, image key
    ("suv", "SUV & 4x4", "SUV & 4x4", "suv"), ("sedan", "Berline", "Sedan", "sedan"), ("hatchback", "Citadine", "Hatchback", "hatchback"),
    ("crossover", "Crossover", "Crossover", "suv"), ("luxury", "Luxe", "Luxury", "luxury"), ("sports", "Sportive", "Sports car", "luxury"),
    ("pickup", "Pick-up", "Pickup truck", "pickup"), ("van", "Van & monospace", "Van & MPV", "van"),
    ("commercial", "Utilitaire", "Commercial vehicle", "van"), ("electric", "Électrique", "Electric", "electric"), ("hybrid", "Hybride", "Hybrid", "electric"),
]
BRANDS = {  # name: [models]
    "Toyota": ["RAV4", "Corolla", "Land Cruiser", "Hilux", "Yaris", "Prado"], "Hyundai": ["Tucson", "Santa Fe", "i10", "Elantra"],
    "Kia": ["Sportage", "Picanto", "Sorento"], "Nissan": ["Patrol", "X-Trail", "Navara"], "Mercedes-Benz": ["Classe C", "Classe E", "GLE", "Classe G"],
    "BMW": ["Série 3", "X5", "X3"], "Peugeot": ["208", "3008", "508", "Partner"], "Renault": ["Clio", "Duster", "Kangoo"],
    "Ford": ["Ranger", "Explorer", "Transit"], "Volkswagen": ["Golf", "Tiguan", "Touareg"], "Suzuki": ["Swift", "Vitara"],
    "Mitsubishi": ["L200", "Pajero"], "Honda": ["CR-V", "Civic"], "Lexus": ["RX", "LX"], "Land Rover": ["Range Rover", "Defender"],
    "Tesla": ["Model 3", "Model Y"],
}
FEATURES = [
    ("air-conditioning", "Climatisation", "Air conditioning"), ("airbags", "Airbags", "Airbags"), ("abs", "ABS", "ABS"),
    ("bluetooth", "Bluetooth", "Bluetooth"), ("navigation", "GPS / navigation", "Navigation system"), ("parking-sensors", "Radars de stationnement", "Parking sensors"),
    ("reverse-camera", "Caméra de recul", "Reverse camera"), ("cruise-control", "Régulateur de vitesse", "Cruise control"), ("leather-seats", "Sièges cuir", "Leather seats"),
    ("sunroof", "Toit ouvrant", "Sunroof"), ("alloy-wheels", "Jantes alliage", "Alloy wheels"), ("auto-climate", "Clim automatique", "Automatic climate control"),
    ("keyless", "Démarrage sans clé", "Keyless entry"), ("electric-windows", "Vitres électriques", "Electric windows"), ("4wd", "4 roues motrices", "4-wheel drive"),
]
SAMPLE_PARTNERS = [  # name, kind, phone, verified, commune
    ("Abidjan Auto Premium (exemple)", "dealer", "+2250700000201", True, "marcory"),
    ("Cocody Motors (exemple)", "dealer", "+2250700000202", True, "cocody"),
    ("Yao Auto Conseil (exemple)", "broker", "+2250700000203", True, "yopougon"),
]
SAMPLES = [  # brand, model, variant, cat, cond, body, fuel, trans, year, km, price, ptype, img, featured, features
    ("Toyota", "RAV4", "2.5 Hybrid AWD", "suv", "used", "suv", "hybrid", "automatic", 2021, 42000, 21_500_000, "negotiable", "suv", True, ["air-conditioning", "reverse-camera", "bluetooth", "4wd", "cruise-control"]),
    ("Toyota", "Land Cruiser", "Prado VX", "suv", "certified", "suv", "diesel", "automatic", 2020, 61000, 38_000_000, "fixed", "4x4", True, ["leather-seats", "4wd", "navigation", "sunroof", "reverse-camera"]),
    ("Mercedes-Benz", "Classe E", "E 300 AMG Line", "luxury", "used", "sedan", "petrol", "automatic", 2019, 54000, 27_900_000, "negotiable", "luxury", True, ["leather-seats", "navigation", "auto-climate", "parking-sensors", "keyless"]),
    ("Hyundai", "Tucson", "1.6 T-GDi", "crossover", "new", "suv", "petrol", "automatic", 2025, 0, 24_900_000, "fixed", "suv", False, ["air-conditioning", "bluetooth", "reverse-camera", "alloy-wheels"]),
    ("Peugeot", "208", "Active 1.2", "hatchback", "new", "hatchback", "petrol", "manual", 2025, 0, 11_500_000, "fixed", "hatchback", False, ["air-conditioning", "bluetooth", "electric-windows"]),
    ("Ford", "Ranger", "Wildtrak 2.0 Bi-Turbo", "pickup", "used", "pickup", "diesel", "automatic", 2022, 38000, 26_000_000, "negotiable", "pickup", True, ["4wd", "air-conditioning", "navigation", "alloy-wheels"]),
    ("Toyota", "Corolla", "1.8 Hybrid", "sedan", "used", "sedan", "hybrid", "automatic", 2020, 73000, 12_800_000, "negotiable", "sedan", False, ["air-conditioning", "bluetooth", "cruise-control"]),
    ("Kia", "Picanto", "1.0 GT Line", "hatchback", "used", "hatchback", "petrol", "manual", 2019, 58000, 5_900_000, "fixed", "hatchback", False, ["air-conditioning", "electric-windows"]),
    ("Tesla", "Model Y", "Long Range", "electric", "used", "suv", "electric", "automatic", 2023, 21000, None, "on_request", "electric", False, ["auto-climate", "navigation", "keyless", "reverse-camera"]),
    ("Renault", "Kangoo", "Van 1.5 dCi", "commercial", "used", "van", "diesel", "manual", 2018, 112000, 6_800_000, "negotiable", "van", False, ["air-conditioning"]),
    ("BMW", "X5", "xDrive40i M Sport", "luxury", "certified", "suv", "petrol", "automatic", 2021, 33000, 45_500_000, "fixed", "luxury", False, ["leather-seats", "sunroof", "navigation", "4wd", "keyless"]),
    ("Toyota", "Hilux", "2.8 GD-6 Double Cab", "pickup", "new", "pickup", "diesel", "manual", 2025, 0, 23_400_000, "fixed", "pickup", False, ["4wd", "air-conditioning", "bluetooth"]),
]
COMMUNES = ["marcory", "cocody", "plateau", "yopougon", "treichville", "koumassi"]


async def _master(session: AsyncSession) -> None:
    have = set((await session.execute(select(AutoCategory.slug))).scalars())
    for i, (slug, fr, en, img) in enumerate(CATEGORIES):
        if slug not in have:
            session.add(AutoCategory(slug=slug, name_fr=fr, name_en=en, image=IMG[img][0].replace("w=1200", "w=500"), sort_order=i))
    brands = {b.slug: b for b in (await session.execute(select(AutoBrand))).scalars()}
    for i, (name, models) in enumerate(BRANDS.items()):
        slug = slugify(name)
        if slug not in brands:
            b = AutoBrand(slug=slug, name=name, is_popular=i < 12, sort_order=i)
            session.add(b)
            await session.flush()
            for j, m in enumerate(models):
                session.add(AutoModel(brand_id=b.id, slug=slugify(m), name=m, sort_order=j))
    have = set((await session.execute(select(AutoFeature.slug))).scalars())
    for i, (slug, fr, en) in enumerate(FEATURES):
        if slug not in have:
            session.add(AutoFeature(slug=slug, name_fr=fr, name_en=en, sort_order=i))
    if not (await session.execute(select(AutoBanner.id).limit(1))).first():
        session.add_all([
            AutoBanner(title_fr="Trouvez votre prochaine voiture à Abidjan", title_en="Find your next car in Abidjan",
                       subtitle_fr="Concessionnaires et courtiers vérifiés, neuf et occasion.", subtitle_en="Verified dealers and brokers, new and used.",
                       image=IMG["showroom"][0], cta_fr="Voir les véhicules", cta_en="Browse vehicles", cta_url="/auto/vehicles", sort_order=0),
            AutoBanner(title_fr="Vendez votre véhicule sans stress", title_en="Sell your vehicle stress-free",
                       subtitle_fr="Un professionnel vérifié s'occupe de tout.", subtitle_en="A verified professional handles everything.",
                       image=IMG["suv"][1], cta_fr="Vendre ma voiture", cta_en="Sell my car", cta_url="/auto/sell", sort_order=1),
        ])
    # Attécoubé is a bAUTO launch area; locations are shared with bIMMO.
    city = (await session.execute(select(ImmoLocation).where(ImmoLocation.slug == "abidjan"))).scalar_one_or_none()
    if city and not (await session.execute(select(ImmoLocation.id).where(ImmoLocation.slug == "attecoube"))).first():
        session.add(ImmoLocation(country="CI", level="commune", parent_id=city.id, slug="attecoube", name="Attécoubé", lat=5.3330, lng=-4.0400, sort_order=20))
    await session.flush()


async def _sample_partners(session: AsyncSession, locs: dict) -> list[str]:
    ids, now = [], datetime.now(timezone.utc)
    for name, kind, phone, verified, commune in SAMPLE_PARTNERS:
        slug = slugify(name.replace("(exemple)", ""))
        prof = (await session.execute(select(AutoPartnerProfile).where(AutoPartnerProfile.slug == slug))).scalar_one_or_none()
        if prof:
            ids.append(prof.partner_id)
            continue
        email, btype = f"{slug}@sample.baked.ci", "car_dealership" if kind == "dealer" else "car_broker"
        app = PartnerApplication(module="auto", status="approved", country="CI", primary_contact_name=name, primary_contact_email=email,
                                 primary_contact_phone=phone, owner_name=name, business_name=name, business_type=btype,
                                 warehouse_address_line="Abidjan", warehouse_city="Abidjan", extra={"sample": True, "kind": kind})
        session.add(app)
        await session.flush()
        pt = Partner(application_id=app.id, module="auto", country="CI", business_name=name, business_type=btype, owner_name=name,
                     owner_email=email, owner_phone=phone, approved_at=now, is_active=True)
        session.add(pt)
        await session.flush()
        loc = locs.get(commune)
        session.add(AutoPartnerProfile(
            partner_id=pt.id, slug=slug, kind=kind, display_name=name, phone=phone, whatsapp=phone, email=email,
            bio_fr="Profil d'exemple pour tester bAUTO. Non réel.", bio_en="Sample profile for testing bAUTO. Not real.",
            cover=IMG["showroom"][len(ids) % 2], address_text=f"{loc.name if loc else 'Abidjan'}, Abidjan", location_id=loc.id if loc else None,
            business_hours="Lun–Sam 8h–18h", specialization="both" if kind == "dealer" else "used",
            brands=["toyota", "hyundai", "mercedes-benz"] if kind == "dealer" else ["toyota", "kia"], categories=["suv", "sedan", "pickup"],
            service_areas=[commune, "plateau"], is_verified=verified, verified_at=now if verified else None, is_sample=True, is_featured=True))
        ids.append(pt.id)
    await session.flush()
    return ids


async def seed_auto(session: AsyncSession) -> None:
    await _master(session)
    if os.environ.get("AUTO_SAMPLE_DATA") != "true" or (await session.execute(select(AutoVehicle.id).where(AutoVehicle.is_sample.is_(True)).limit(1))).first():
        await session.commit()
        return
    locs = {loc.slug: loc for loc in (await session.execute(select(ImmoLocation).where(ImmoLocation.level == "commune"))).scalars()}
    partners = await _sample_partners(session, locs)
    cats = {c.slug: c.id for c in (await session.execute(select(AutoCategory))).scalars()}
    brands = {b.name: b.id for b in (await session.execute(select(AutoBrand))).scalars()}
    models = {(m.brand_id, m.name): m.id for m in (await session.execute(select(AutoModel))).scalars()}
    now = datetime.now(timezone.utc)
    for i, (br, mo, var, cat, cond, body, fuel, trans, year, km, price, ptype, img, feat, features) in enumerate(SAMPLES):
        ref, loc = f"AU-S{i + 1:03d}", locs.get(COMMUNES[i % len(COMMUNES)])
        title = f"{br} {mo} {var}"
        session.add(AutoVehicle(
            reference=ref, slug=f"{slugify(title)}-{year}-{ref.lower()}", partner_id=partners[i % len(partners)], country="CI",
            category_id=cats[cat], brand_id=brands[br], model_id=models.get((brands[br], mo)), variant=var, condition=cond, body_type=body,
            fuel_type=fuel, transmission=trans, year_manufactured=year, year_registered=year if cond != "new" else None, mileage_km=km,
            colour=["Blanc", "Noir", "Gris", "Argent", "Bleu"][i % 5], engine_cc=None if fuel == "electric" else [2500, 2800, 2000, 1600, 1200][i % 5],
            power_hp=[150, 204, 245, 180, 100][i % 5], seats=7 if body in ("suv",) and i % 2 else 5, doors=5 if body != "pickup" else 4,
            previous_owners=0 if cond == "new" else 1 + i % 2, warranty_months=36 if cond == "new" else (12 if cond == "certified" else None),
            service_history=cond != "new", accident_history="Aucun accident déclaré" if cond != "new" else None,
            description_fr=f"[EXEMPLE] Annonce d'exemple pour tester bAUTO. {title} {year}, état {cond}.",
            description_en=f"[SAMPLE] Sample listing for testing bAUTO. {title} {year}, {cond} condition.",
            features=features, price=price, price_type=ptype, location_id=loc.id if loc else None,
            address_text=f"{loc.name if loc else 'Abidjan'}, Abidjan", lat=float(loc.lat) if loc else None, lng=float(loc.lng) if loc else None,
            images=IMG[img] + IMG["interior"], inspection_source="certified" if cond == "certified" else ("declared" if cond == "used" else "none"),
            status="active", is_featured=feat, published_at=now - timedelta(days=i), submitted_at=now - timedelta(days=i + 1), is_sample=True,
        ))
    await session.commit()
