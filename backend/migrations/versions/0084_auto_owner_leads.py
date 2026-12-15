"""bAUTO owner sell / trade-in requests."""
import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision = "0084_auto_owner_leads"
down_revision = "0083_auto_pending_changes"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "auto_owner_leads",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("reference", sa.String(20), nullable=False, unique=True),
        sa.Column("customer_id", sa.String(), nullable=False, index=True),
        sa.Column("route", sa.String(10), nullable=False, server_default="baked"),
        sa.Column("kind", sa.String(10), nullable=False, server_default="sell"),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False),
        sa.Column("whatsapp", sa.String(40)),
        sa.Column("email", sa.String(200)),
        sa.Column("contact_method", sa.String(10), nullable=False, server_default="phone"),
        sa.Column("callback_time", sa.String(80)),
        sa.Column("brand_id", sa.String(), sa.ForeignKey("auto_brands.id"), nullable=False),
        sa.Column("model_id", sa.String(), sa.ForeignKey("auto_models.id")),
        sa.Column("model_text", sa.String(120)),
        sa.Column("category_id", sa.String(), sa.ForeignKey("auto_categories.id")),
        sa.Column("year", sa.Integer(), nullable=False),
        sa.Column("mileage_km", sa.Integer(), nullable=False),
        sa.Column("fuel_type", sa.String(12)),
        sa.Column("transmission", sa.String(12)),
        sa.Column("location_id", sa.String(), sa.ForeignKey("immo_locations.id"), nullable=False),
        sa.Column("asking_price", sa.Numeric(16, 2)),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("images", JSONB(), nullable=False, server_default="[]"),
        sa.Column("documents", JSONB(), nullable=False, server_default="[]"),
        sa.Column("trade_in_vehicle_id", sa.String(), sa.ForeignKey("auto_vehicles.id", ondelete="SET NULL")),
        sa.Column("trade_in_wish", sa.Text()),
        sa.Column("status", sa.String(12), nullable=False, server_default="new", index=True),
        sa.Column("assigned_partner_id", sa.String(), sa.ForeignKey("partners.id"), index=True),
        sa.Column("assigned_at", sa.TIMESTAMP(timezone=True)),
        sa.Column("offer_amount", sa.Numeric(16, 2)),
        sa.Column("offer_note", sa.Text()),
        sa.Column("admin_note", sa.Text()),
        sa.Column("partner_note", sa.Text()),
        sa.Column("source", sa.String(10), nullable=False, server_default="web"),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
    )


def downgrade() -> None:
    op.drop_table("auto_owner_leads")
