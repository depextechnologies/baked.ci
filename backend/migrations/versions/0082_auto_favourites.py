"""bAUTO customer favourites."""
from alembic import op

from core.models.base import Base
import core.models  # noqa: F401

revision = "0082_auto_favourites"
down_revision = "0081_auto_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(op.get_bind(), tables=[Base.metadata.tables["auto_favourites"]], checkfirst=True)


def downgrade() -> None:
    op.execute("drop table if exists auto_favourites")
