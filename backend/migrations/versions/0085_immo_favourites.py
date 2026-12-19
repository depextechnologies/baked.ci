"""bIMMO customer favourites."""
from alembic import op

from core.models.base import Base
import core.models  # noqa: F401

revision = "0085_immo_favourites"
down_revision = "0084_auto_owner_leads"
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(op.get_bind(), tables=[Base.metadata.tables["immo_favourites"]], checkfirst=True)


def downgrade() -> None:
    op.execute("drop table if exists immo_favourites")
