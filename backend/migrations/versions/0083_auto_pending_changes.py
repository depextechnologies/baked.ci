"""bAUTO: pending edits on live vehicle listings."""
from alembic import op

revision = "0083_auto_pending_changes"
down_revision = "0082_auto_favourites"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("alter table auto_vehicles add column if not exists pending_changes jsonb")


def downgrade() -> None:
    op.execute("alter table auto_vehicles drop column if exists pending_changes")
