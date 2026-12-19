"""bAUTO test-drive bookings."""
from alembic import op

from core.models.base import Base
import core.models  # noqa: F401

revision = "0086_auto_test_drives"
down_revision = "0085_immo_favourites"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(op.get_bind(), tables=[Base.metadata.tables["auto_test_drives"]], checkfirst=True)


def downgrade() -> None:
    op.execute("drop table if exists auto_test_drives")
