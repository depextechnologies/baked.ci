"""bAUTO — automotive marketplace models. BAKED lists vehicles and connects buyers with verified
dealers/brokers; no payments. Partners are shared `partners` rows with module='auto'. Locations reuse immo_locations."""
from __future__ import annotations

from datetime import date, datetime
from typing import Optional

from sqlalchemy import TIMESTAMP, Boolean, Date, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core.models.base import Base, TimestampMixin, new_id

AUTO_CONDITIONS = ("new", "used", "certified")
AUTO_FUELS = ("petrol", "diesel", "hybrid", "electric", "lpg")
AUTO_TRANSMISSIONS = ("manual", "automatic")
AUTO_BODY_TYPES = ("sedan", "hatchback", "suv", "crossover", "coupe", "convertible", "wagon", "pickup", "van", "minivan", "truck")
AUTO_PRICE_TYPES = ("fixed", "negotiable", "on_request")
AUTO_STATUSES = ("draft", "pending_review", "active", "changes_pending", "rejected", "unpublished", "reserved", "sold", "archived", "suspended")
AUTO_PUBLIC_STATUSES = ("active", "changes_pending", "reserved")


class AutoCategory(Base, TimestampMixin):
    __tablename__ = "auto_categories"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("acat"))
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(120), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    image: Mapped[Optional[str]] = mapped_column(String(500))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AutoBrand(Base, TimestampMixin):
    __tablename__ = "auto_brands"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("abr"))
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    logo: Mapped[Optional[str]] = mapped_column(String(500))
    is_popular: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AutoModel(Base, TimestampMixin):
    __tablename__ = "auto_models"
    __table_args__ = (UniqueConstraint("brand_id", "slug", name="uq_auto_model_brand_slug"),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("amod"))
    brand_id: Mapped[str] = mapped_column(String, ForeignKey("auto_brands.id", ondelete="CASCADE"), nullable=False, index=True)
    slug: Mapped[str] = mapped_column(String(80), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    variants: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AutoFeature(Base, TimestampMixin):
    __tablename__ = "auto_features"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("afeat"))
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(120), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AutoBanner(Base, TimestampMixin):
    __tablename__ = "auto_banners"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("aban"))
    title_fr: Mapped[str] = mapped_column(String(160), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(160))
    subtitle_fr: Mapped[Optional[str]] = mapped_column(String(300))
    subtitle_en: Mapped[Optional[str]] = mapped_column(String(300))
    image: Mapped[str] = mapped_column(String(500), nullable=False)
    cta_fr: Mapped[Optional[str]] = mapped_column(String(60))
    cta_en: Mapped[Optional[str]] = mapped_column(String(60))
    cta_url: Mapped[Optional[str]] = mapped_column(String(300))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class AutoPartnerProfile(Base, TimestampMixin):
    """Public dealer/broker profile on top of the shared Partner row."""
    __tablename__ = "auto_partner_profiles"
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="CASCADE"), primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="dealer")  # dealer|broker
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    bio_fr: Mapped[Optional[str]] = mapped_column(Text)
    bio_en: Mapped[Optional[str]] = mapped_column(Text)
    logo: Mapped[Optional[str]] = mapped_column(String(500))
    cover: Mapped[Optional[str]] = mapped_column(String(500))
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    whatsapp: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    address_text: Mapped[Optional[str]] = mapped_column(String(300))
    location_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_locations.id"))
    business_hours: Mapped[Optional[str]] = mapped_column(String(200))
    specialization: Mapped[str] = mapped_column(String(10), nullable=False, default="both")  # new|used|both
    brands: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # brand slugs
    categories: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # category slugs
    service_areas: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # location slugs
    website: Mapped[Optional[str]] = mapped_column(String(300))
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    verified_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")


class AutoVehicle(Base, TimestampMixin):
    __tablename__ = "auto_vehicles"
    __table_args__ = (
        Index("ix_auto_veh_discovery", "status", "condition", "category_id", "brand_id"),
        Index("ix_auto_veh_partner", "partner_id"),
        Index("ix_auto_veh_location", "location_id"),
        Index("ix_auto_veh_vin", "vin"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("aveh"))
    reference: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="RESTRICT"), nullable=False)
    country: Mapped[str] = mapped_column(String(2), ForeignKey("countries.code"), nullable=False)
    category_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("auto_categories.id"))
    brand_id: Mapped[str] = mapped_column(String, ForeignKey("auto_brands.id"), nullable=False)
    model_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("auto_models.id"))
    variant: Mapped[Optional[str]] = mapped_column(String(120))
    condition: Mapped[str] = mapped_column(String(12), nullable=False)
    body_type: Mapped[Optional[str]] = mapped_column(String(16))
    fuel_type: Mapped[Optional[str]] = mapped_column(String(12))
    transmission: Mapped[Optional[str]] = mapped_column(String(12))
    year_manufactured: Mapped[Optional[int]] = mapped_column(Integer)
    year_registered: Mapped[Optional[int]] = mapped_column(Integer)
    mileage_km: Mapped[Optional[int]] = mapped_column(Integer)
    colour: Mapped[Optional[str]] = mapped_column(String(40))
    engine_cc: Mapped[Optional[int]] = mapped_column(Integer)
    power_hp: Mapped[Optional[int]] = mapped_column(Integer)
    fuel_l_100km: Mapped[Optional[float]] = mapped_column(Numeric(5, 2))
    seats: Mapped[Optional[int]] = mapped_column(Integer)
    doors: Mapped[Optional[int]] = mapped_column(Integer)
    previous_owners: Mapped[Optional[int]] = mapped_column(Integer)
    warranty_months: Mapped[Optional[int]] = mapped_column(Integer)
    warranty_text: Mapped[Optional[str]] = mapped_column(String(300))
    service_history: Mapped[Optional[bool]] = mapped_column(Boolean)
    accident_history: Mapped[Optional[str]] = mapped_column(String(300))
    vin: Mapped[Optional[str]] = mapped_column(String(40))  # private
    description_fr: Mapped[Optional[str]] = mapped_column(Text)
    description_en: Mapped[Optional[str]] = mapped_column(Text)
    features: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # feature slugs
    price: Mapped[Optional[float]] = mapped_column(Numeric(16, 2))  # null when price_type=on_request
    price_type: Mapped[str] = mapped_column(String(12), nullable=False, default="fixed")
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="XOF")
    location_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_locations.id"))
    address_text: Mapped[Optional[str]] = mapped_column(String(300))
    lat: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    lng: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    images: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    video_url: Mapped[Optional[str]] = mapped_column(String(500))
    documents: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # private
    inspection: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    inspection_source: Mapped[str] = mapped_column(String(16), nullable=False, default="none")  # none|declared|report|certified
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    pending_changes: Mapped[Optional[dict]] = mapped_column(JSONB(none_as_null=True))  # edits to a live listing awaiting review
    submitted_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    published_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    sold_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    reviewed_by_admin_id: Mapped[Optional[str]] = mapped_column(String)
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")


class AutoFavourite(Base, TimestampMixin):
    __tablename__ = "auto_favourites"
    __table_args__ = (UniqueConstraint("customer_id", "vehicle_id", name="uq_auto_fav"),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("afav"))
    customer_id: Mapped[str] = mapped_column(String, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    vehicle_id: Mapped[str] = mapped_column(String, ForeignKey("auto_vehicles.id", ondelete="CASCADE"), nullable=False)


class AutoOwnerLead(Base, TimestampMixin):
    """Owner wants to sell / trade in a car: via BAKED (admin assigns) or sent directly to a chosen dealer. Never public."""
    __tablename__ = "auto_owner_leads"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("alead"))
    reference: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    customer_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    route: Mapped[str] = mapped_column(String(10), nullable=False, default="baked")  # baked|direct
    kind: Mapped[str] = mapped_column(String(10), nullable=False, default="sell")  # sell|trade_in
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    whatsapp: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    contact_method: Mapped[str] = mapped_column(String(10), nullable=False, default="phone")  # phone|whatsapp|email|callback
    callback_time: Mapped[Optional[str]] = mapped_column(String(80))
    brand_id: Mapped[str] = mapped_column(String, ForeignKey("auto_brands.id"), nullable=False)
    model_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("auto_models.id"))
    model_text: Mapped[Optional[str]] = mapped_column(String(120))
    category_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("auto_categories.id"))
    year: Mapped[int] = mapped_column(Integer, nullable=False)
    mileage_km: Mapped[int] = mapped_column(Integer, nullable=False)
    fuel_type: Mapped[Optional[str]] = mapped_column(String(12))
    transmission: Mapped[Optional[str]] = mapped_column(String(12))
    location_id: Mapped[str] = mapped_column(String, ForeignKey("immo_locations.id"), nullable=False)
    asking_price: Mapped[Optional[float]] = mapped_column(Numeric(16, 2))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    images: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    documents: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # private registration card
    trade_in_vehicle_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("auto_vehicles.id", ondelete="SET NULL"))
    trade_in_wish: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="new", index=True)
    assigned_partner_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("partners.id"), index=True)
    assigned_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    offer_amount: Mapped[Optional[float]] = mapped_column(Numeric(16, 2))
    offer_note: Mapped[Optional[str]] = mapped_column(Text)
    admin_note: Mapped[Optional[str]] = mapped_column(Text)
    partner_note: Mapped[Optional[str]] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="web")


AUTO_TEST_DRIVE_STATUSES = ("requested", "confirmed", "completed", "declined", "cancelled")


class AutoTestDrive(Base, TimestampMixin):
    """Buyer asks the listing dealer for a test drive; dealer confirms/reschedules. BAKED monitors. Never public."""
    __tablename__ = "auto_test_drives"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("atd"))
    reference: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    customer_id: Mapped[str] = mapped_column(String, nullable=False, index=True)
    vehicle_id: Mapped[str] = mapped_column(String, ForeignKey("auto_vehicles.id", ondelete="CASCADE"), nullable=False)
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    whatsapp: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    requested_date: Mapped[date] = mapped_column(Date, nullable=False)
    requested_time: Mapped[str] = mapped_column(String(5), nullable=False)
    scheduled_date: Mapped[Optional[date]] = mapped_column(Date)
    scheduled_time: Mapped[Optional[str]] = mapped_column(String(5))
    has_licence: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    note: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="requested", index=True)
    partner_note: Mapped[Optional[str]] = mapped_column(Text)
    admin_note: Mapped[Optional[str]] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="web")
