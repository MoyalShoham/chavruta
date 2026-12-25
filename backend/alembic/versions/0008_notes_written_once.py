"""The app's name for the request that wrote a note, so the same request sent again writes nothing again."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("notes", sa.Column("request_id", sa.String(length=64), nullable=True))
    # notes from before have none, and nulls are never equal
    op.create_unique_constraint("uq_notes_user_id_request_id", "notes", ["user_id", "request_id"])


def downgrade() -> None:
    op.drop_constraint("uq_notes_user_id_request_id", "notes", type_="unique")
    op.drop_column("notes", "request_id")
