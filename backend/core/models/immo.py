"""bIMMO — real-estate marketplace models (Phase 1: listings foundation).

BAKED only lists properties and connects customers with verified brokers/agencies;
no payments or escrow. Partners are the shared `partners` rows with module='immo'.
"""
from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import TIMESTAMP, Boolean, ForeignKey, Index, Integer, Numeric, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from core.models.base import Base, TimestampMixin, new_id

IMMO_TRANSACTIONS = ("sale", "rent")
IMMO_STATUSES = ("draft", "pending_review", "active", "rejected", "archived")
IMMO_AVAILABILITY = ("available", "under_offer", "sold", "rented")
IMMO_REVISION_STATUSES = ("pending", "approved", "rejected")
# Fields whose change on an active listing needs Super Admin re-approval.
IMMO_REVIEWED_FIELDS = (
    "title_fr", "title_en", "description_fr", "description_en", "transaction_type", "category_id",
    "price", "rent_period", "location_id", "address_text", "lat", "lng", "bedrooms", "bathrooms",
    "area_m2", "land_area_m2", "furnished", "amenities", "attributes", "images",
)


class ImmoCategory(Base, TimestampMixin):
    __tablename__ = "immo_categories"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("icat"))
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(120), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    icon: Mapped[Optional[str]] = mapped_column(String(40))
    group: Mapped[str] = mapped_column(String(20), nullable=False, default="residential")  # residential|commercial|land
    # Which attribute keys the listing form shows for this category, e.g. ["bedrooms","bathrooms","area_m2"].
    attribute_keys: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class ImmoAmenity(Base, TimestampMixin):
    __tablename__ = "immo_amenities"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("iam"))
    slug: Mapped[str] = mapped_column(String(60), unique=True, nullable=False)
    name_fr: Mapped[str] = mapped_column(String(120), nullable=False)
    name_en: Mapped[str] = mapped_column(String(120), nullable=False)
    icon: Mapped[Optional[str]] = mapped_column(String(40))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class ImmoLocation(Base, TimestampMixin):
    """City → commune → neighbourhood tree (launch: Abidjan)."""
    __tablename__ = "immo_locations"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("iloc"))
    country: Mapped[str] = mapped_column(String(2), ForeignKey("countries.code"), nullable=False)
    parent_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_locations.id", ondelete="CASCADE"))
    level: Mapped[str] = mapped_column(String(16), nullable=False)  # city|commune|neighbourhood
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    lat: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    lng: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    is_popular: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    image: Mapped[Optional[str]] = mapped_column(String(500))
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default="true")


class ImmoPartnerProfile(Base, TimestampMixin):
    """Public broker/agency profile on top of the shared Partner row."""
    __tablename__ = "immo_partner_profiles"
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="CASCADE"), primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    kind: Mapped[str] = mapped_column(String(16), nullable=False, default="agency")  # broker|agency
    display_name: Mapped[str] = mapped_column(String(200), nullable=False)
    bio_fr: Mapped[Optional[str]] = mapped_column(Text)
    bio_en: Mapped[Optional[str]] = mapped_column(Text)
    logo: Mapped[Optional[str]] = mapped_column(String(500))
    phone: Mapped[Optional[str]] = mapped_column(String(40))
    whatsapp: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    address_text: Mapped[Optional[str]] = mapped_column(String(300))
    licence_number: Mapped[Optional[str]] = mapped_column(String(80))
    is_verified: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    verified_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    service_areas: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # location slugs
    specializations: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # category slugs


class ImmoProperty(Base, TimestampMixin):
    __tablename__ = "immo_properties"
    __table_args__ = (
        Index("ix_immo_prop_discovery", "status", "availability", "transaction_type", "category_id"),
        Index("ix_immo_prop_partner", "partner_id"),
        Index("ix_immo_prop_location", "location_id"),
    )
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("iprop"))
    reference: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    slug: Mapped[str] = mapped_column(String(200), unique=True, nullable=False)
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="RESTRICT"), nullable=False)
    country: Mapped[str] = mapped_column(String(2), ForeignKey("countries.code"), nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(8), nullable=False)  # sale|rent
    category_id: Mapped[str] = mapped_column(String, ForeignKey("immo_categories.id"), nullable=False)
    title_fr: Mapped[str] = mapped_column(String(200), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(200))
    description_fr: Mapped[Optional[str]] = mapped_column(Text)
    description_en: Mapped[Optional[str]] = mapped_column(Text)
    price: Mapped[float] = mapped_column(Numeric(16, 2), nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False, default="XOF")
    rent_period: Mapped[Optional[str]] = mapped_column(String(10))  # month|year|day (rent only)
    price_negotiable: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    location_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_locations.id"))
    address_text: Mapped[Optional[str]] = mapped_column(String(300))
    lat: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    lng: Mapped[Optional[float]] = mapped_column(Numeric(9, 6))
    show_exact_location: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    bedrooms: Mapped[Optional[int]] = mapped_column(Integer)
    bathrooms: Mapped[Optional[int]] = mapped_column(Integer)
    area_m2: Mapped[Optional[float]] = mapped_column(Numeric(10, 2))
    land_area_m2: Mapped[Optional[float]] = mapped_column(Numeric(12, 2))
    furnished: Mapped[Optional[bool]] = mapped_column(Boolean)
    amenities: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # amenity slugs
    attributes: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict, server_default="{}")
    images: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # ordered URLs
    documents: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")  # private
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="draft")
    availability: Mapped[str] = mapped_column(String(16), nullable=False, default="available")
    is_featured: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    published_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    reviewed_by_admin_id: Mapped[Optional[str]] = mapped_column(String)
    view_count: Mapped[int] = mapped_column(Integer, nullable=False, default=0, server_default="0")
    is_sample: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")


class ImmoPropertyRevision(Base, TimestampMixin):
    """Pending changes to an active listing; the live row stays unchanged until approved."""
    __tablename__ = "immo_property_revisions"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("irev"))
    property_id: Mapped[str] = mapped_column(String, ForeignKey("immo_properties.id", ondelete="CASCADE"), nullable=False, index=True)
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id"), nullable=False)
    changes: Mapped[dict] = mapped_column(JSONB, nullable=False)  # {field: new_value}
    previous: Mapped[dict] = mapped_column(JSONB, nullable=False, default=dict)
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="pending")
    review_note: Mapped[Optional[str]] = mapped_column(Text)
    reviewed_by_admin_id: Mapped[Optional[str]] = mapped_column(String)
    reviewed_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))


IMMO_ENQUIRY_STATUSES = ("new", "contacted", "closed")


class ImmoEnquiry(Base, TimestampMixin):
    """Customer message about a listing, delivered to the broker's portal inbox."""
    __tablename__ = "immo_enquiries"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("ienq"))
    property_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_properties.id", ondelete="CASCADE"), index=True)
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id"), nullable=False, index=True)
    customer_id: Mapped[Optional[str]] = mapped_column(String)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(200))
    message: Mapped[str] = mapped_column(Text, nullable=False)
    wants_visit: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, server_default="false")
    preferred_date: Mapped[Optional[str]] = mapped_column(String(10))
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="new")
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="web")


IMMO_LEAD_STATUSES = ("new", "assigned", "in_progress", "listed", "closed", "rejected")


class ImmoOwnerLead(Base, TimestampMixin):
    """Owner's request to sell/rent through BAKED. Never public; Super Admin assigns it to a partner."""
    __tablename__ = "immo_owner_leads"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("ilead"))
    reference: Mapped[str] = mapped_column(String(20), unique=True, nullable=False)
    customer_id: Mapped[Optional[str]] = mapped_column(String, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False)
    whatsapp: Mapped[Optional[str]] = mapped_column(String(40))
    email: Mapped[Optional[str]] = mapped_column(String(200))
    category_id: Mapped[str] = mapped_column(String, ForeignKey("immo_categories.id"), nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(8), nullable=False)
    location_id: Mapped[str] = mapped_column(String, ForeignKey("immo_locations.id"), nullable=False)
    address_text: Mapped[str] = mapped_column(String(300), nullable=False)
    price: Mapped[Optional[float]] = mapped_column(Numeric(16, 2))
    description: Mapped[str] = mapped_column(Text, nullable=False)
    images: Mapped[list] = mapped_column(JSONB, nullable=False, default=list, server_default="[]")
    contact_method: Mapped[str] = mapped_column(String(10), nullable=False, default="phone")
    status: Mapped[str] = mapped_column(String(12), nullable=False, default="new", index=True)
    assigned_partner_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("partners.id"), index=True)
    assigned_at: Mapped[Optional[datetime]] = mapped_column(TIMESTAMP(timezone=True))
    admin_note: Mapped[Optional[str]] = mapped_column(Text)
    partner_note: Mapped[Optional[str]] = mapped_column(Text)
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="web")


class ImmoAgencyReview(Base, TimestampMixin):
    __tablename__ = "immo_agency_reviews"
    __table_args__ = (Index("uq_immo_review_customer", "partner_id", "customer_id", unique=True),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("irev"))
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="CASCADE"), nullable=False, index=True)
    customer_id: Mapped[str] = mapped_column(String, nullable=False)
    customer_name: Mapped[str] = mapped_column(String(120), nullable=False)
    rating: Mapped[int] = mapped_column(Integer, nullable=False)
    comment: Mapped[Optional[str]] = mapped_column(Text)
    status: Mapped[str] = mapped_column(String(10), nullable=False, default="published")


class ImmoContactEvent(Base, TimestampMixin):
    """Contact-button taps (call / WhatsApp) — we only record the tap, never the conversation."""
    __tablename__ = "immo_contact_events"
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("icev"))
    partner_id: Mapped[str] = mapped_column(String, ForeignKey("partners.id", ondelete="CASCADE"), nullable=False, index=True)
    property_id: Mapped[Optional[str]] = mapped_column(String, ForeignKey("immo_properties.id", ondelete="SET NULL"))
    kind: Mapped[str] = mapped_column(String(10), nullable=False)
    customer_id: Mapped[Optional[str]] = mapped_column(String)
    source: Mapped[str] = mapped_column(String(10), nullable=False, default="web")


__all__ = [
    "ImmoOwnerLead", "ImmoAgencyReview", "ImmoContactEvent", "IMMO_LEAD_STATUSES",
    "ImmoEnquiry", "IMMO_ENQUIRY_STATUSES",
    "ImmoCategory", "ImmoAmenity", "ImmoLocation", "ImmoPartnerProfile", "ImmoProperty", "ImmoPropertyRevision",
    "IMMO_TRANSACTIONS", "IMMO_STATUSES", "IMMO_AVAILABILITY", "IMMO_REVIEWED_FIELDS",
]


class ImmoFavourite(Base, TimestampMixin):
    __tablename__ = "immo_favourites"
    __table_args__ = (UniqueConstraint("customer_id", "property_id", name="uq_immo_fav"),)
    id: Mapped[str] = mapped_column(String, primary_key=True, default=lambda: new_id("ifav"))
    customer_id: Mapped[str] = mapped_column(String, ForeignKey("customers.id", ondelete="CASCADE"), nullable=False, index=True)
    property_id: Mapped[str] = mapped_column(String, ForeignKey("immo_properties.id", ondelete="CASCADE"), nullable=False)
