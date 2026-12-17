"""bIMMO owner leads, agency reviews, contact events, partner service areas."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0080_immo_owner_leads"
down_revision = "0079_immo_enquiries"
branch_labels = None
depends_on = None


def _ts():
    return [sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
            sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()"))]


def upgrade() -> None:
    # 0077 builds this table from the live model, so on a fresh DB these columns already exist.
    for col in ("service_areas", "specializations"):
        op.execute(f"ALTER TABLE immo_partner_profiles ADD COLUMN IF NOT EXISTS {col} JSONB NOT NULL DEFAULT '[]'")
    op.alter_column("immo_enquiries", "property_id", nullable=True)
    op.create_table(
        "immo_owner_leads",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("reference", sa.String(20), nullable=False, unique=True),
        sa.Column("customer_id", sa.String(), index=True),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False),
        sa.Column("whatsapp", sa.String(40)),
        sa.Column("email", sa.String(200)),
        sa.Column("category_id", sa.String(), sa.ForeignKey("immo_categories.id"), nullable=False),
        sa.Column("transaction_type", sa.String(8), nullable=False),
        sa.Column("location_id", sa.String(), sa.ForeignKey("immo_locations.id"), nullable=False),
        sa.Column("address_text", sa.String(300), nullable=False),
        sa.Column("price", sa.Numeric(16, 2)),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("images", JSONB(), nullable=False, server_default="[]"),
        sa.Column("contact_method", sa.String(10), nullable=False, server_default="phone"),
        sa.Column("status", sa.String(12), nullable=False, server_default="new", index=True),
        sa.Column("assigned_partner_id", sa.String(), sa.ForeignKey("partners.id"), index=True),
        sa.Column("assigned_at", sa.TIMESTAMP(timezone=True)),
        sa.Column("admin_note", sa.Text()),
        sa.Column("partner_note", sa.Text()),
        sa.Column("source", sa.String(10), nullable=False, server_default="web"),
        *_ts(),
    )
    op.create_table(
        "immo_agency_reviews",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("partner_id", sa.String(), sa.ForeignKey("partners.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("customer_id", sa.String(), nullable=False),
        sa.Column("customer_name", sa.String(120), nullable=False),
        sa.Column("rating", sa.Integer(), nullable=False),
        sa.Column("comment", sa.Text()),
        sa.Column("status", sa.String(10), nullable=False, server_default="published"),
        *_ts(),
    )
    op.create_index("uq_immo_review_customer", "immo_agency_reviews", ["partner_id", "customer_id"], unique=True)
    op.create_table(
        "immo_contact_events",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("partner_id", sa.String(), sa.ForeignKey("partners.id", ondelete="CASCADE"), nullable=False, index=True),
        sa.Column("property_id", sa.String(), sa.ForeignKey("immo_properties.id", ondelete="SET NULL")),
        sa.Column("kind", sa.String(10), nullable=False),
        sa.Column("customer_id", sa.String()),
        sa.Column("source", sa.String(10), nullable=False, server_default="web"),
        *_ts(),
    )


def downgrade() -> None:
    op.drop_table("immo_contact_events")
    op.drop_table("immo_agency_reviews")
    op.drop_table("immo_owner_leads")
    op.drop_column("immo_partner_profiles", "specializations")
    op.drop_column("immo_partner_profiles", "service_areas")
