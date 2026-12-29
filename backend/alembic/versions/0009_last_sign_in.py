"""When each account was last signed in to, for deleting the ones nobody uses (retention.py)."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0009"
down_revision: str | None = "0008"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # An account from before starts counting now: nobody was told that it would be deleted.
    op.add_column(
        "users",
        sa.Column(
            "last_sign_in_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False
        ),
    )


def downgrade() -> None:
    op.drop_column("users", "last_sign_in_at")
