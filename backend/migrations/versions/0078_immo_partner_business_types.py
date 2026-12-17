"""Allow real-estate business types on partner applications (bIMMO brokers/agencies)."""
from alembic import op

revision = "0078_immo_partner_business_types"
down_revision = "0077_immo_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("alter table partner_applications drop constraint if exists ck_partner_applications_business_type")
    op.execute(
        "alter table partner_applications add constraint ck_partner_applications_business_type check (business_type in ("
        "'dark_store','supermarket','convenience_store','grocery','pharmacy','specialty','warehouse','fulfillment_center',"
        "'real_estate_agency','real_estate_broker'))"
    )



def downgrade() -> None:
    op.execute("alter table partner_applications drop constraint if exists ck_partner_applications_business_type")
    op.execute(
        "alter table partner_applications add constraint ck_partner_applications_business_type check (business_type in ("
        "'dark_store','supermarket','convenience_store','grocery','pharmacy','specialty','warehouse','fulfillment_center'))"
    )
