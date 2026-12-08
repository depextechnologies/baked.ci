"""bIMMO customer enquiries."""
import sqlalchemy as sa
from alembic import op

revision = "0079_immo_enquiries"
down_revision = "0078_immo_partner_business_types"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "immo_enquiries",
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("property_id", sa.String(), sa.ForeignKey("immo_properties.id", ondelete="CASCADE"), nullable=False),
        sa.Column("partner_id", sa.String(), sa.ForeignKey("partners.id"), nullable=False),
        sa.Column("customer_id", sa.String()),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("phone", sa.String(40), nullable=False),
        sa.Column("email", sa.String(200)),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("wants_visit", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("preferred_date", sa.String(10)),
        sa.Column("status", sa.String(10), nullable=False, server_default="new"),
        sa.Column("source", sa.String(10), nullable=False, server_default="web"),
        sa.Column("created_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
        sa.Column("updated_at", sa.TIMESTAMP(timezone=True), nullable=False, server_default=sa.text("now()")),
    )
    op.create_index("ix_immo_enquiries_property_id", "immo_enquiries", ["property_id"])
    op.create_index("ix_immo_enquiries_partner_id", "immo_enquiries", ["partner_id"])


def downgrade() -> None:
    op.drop_table("immo_enquiries")
