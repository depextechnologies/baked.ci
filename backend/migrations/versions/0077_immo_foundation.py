"""bIMMO foundation: categories, amenities, locations, partner profiles, properties, revisions."""
from alembic import op

from core.models.base import Base
import core.models  # noqa: F401  (registers tables)

revision = "0077_immo_foundation"
down_revision = "0076_customer_email_unique"
branch_labels = None
depends_on = None

TABLES = ["immo_categories", "immo_amenities", "immo_locations", "immo_partner_profiles", "immo_properties", "immo_property_revisions"]


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind, tables=[Base.metadata.tables[t] for t in TABLES], checkfirst=True)


def downgrade() -> None:
    for t in reversed(TABLES):
        op.execute(f"drop table if exists {t} cascade")
