"""bAUTO foundation: master data, banners, partner profiles, vehicles."""
from alembic import op

from core.models.base import Base
import core.models  # noqa: F401  (registers tables)

revision = "0081_auto_foundation"
down_revision = "0080_immo_owner_leads"
branch_labels = None
depends_on = None

TABLES = ["auto_categories", "auto_brands", "auto_models", "auto_features", "auto_banners", "auto_partner_profiles", "auto_vehicles"]


BT = ("'dark_store','supermarket','convenience_store','grocery','pharmacy','specialty','warehouse','fulfillment_center',"
      "'real_estate_agency','real_estate_broker'")


def upgrade() -> None:
    op.execute("alter table partner_applications drop constraint if exists ck_partner_applications_business_type")
    op.execute(f"alter table partner_applications add constraint ck_partner_applications_business_type check (business_type in ({BT},'car_dealership','car_broker'))")
    bind = op.get_bind()
    Base.metadata.create_all(bind, tables=[Base.metadata.tables[t] for t in TABLES], checkfirst=True)


def downgrade() -> None:
    for t in reversed(TABLES):
        op.execute(f"drop table if exists {t} cascade")
