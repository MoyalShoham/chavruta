"""A written anatomy is a draft until an admin reviews it; corrections and learners' reports."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

JSONB = sa.JSON().with_variant(postgresql.JSONB(), "postgresql")


def upgrade() -> None:
    op.add_column(
        "anatomies", sa.Column("status", sa.String(length=20), nullable=False, server_default="draft")
    )
    op.add_column("anatomies", sa.Column("reviewed_by", sa.Integer(), nullable=True))
    op.add_column("anatomies", sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("anatomies", sa.Column("corrections", JSONB, nullable=False, server_default="[]"))
    op.create_foreign_key(
        "anatomies_reviewed_by_fkey", "anatomies", "users", ["reviewed_by"], ["id"], ondelete="SET NULL"
    )
    op.create_table(
        "anatomy_reports",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("anatomy_id", sa.Integer(), nullable=False),
        sa.Column("user_id", sa.Integer(), nullable=True),
        sa.Column("step", sa.Integer(), nullable=True),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("resolved", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["anatomy_id"], ["anatomies.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_anatomy_reports_anatomy_id"), "anatomy_reports", ["anatomy_id"], unique=False)


def downgrade() -> None:
    op.drop_index(op.f("ix_anatomy_reports_anatomy_id"), table_name="anatomy_reports")
    op.drop_table("anatomy_reports")
    op.drop_constraint("anatomies_reviewed_by_fkey", "anatomies", type_="foreignkey")
    op.drop_column("anatomies", "corrections")
    op.drop_column("anatomies", "reviewed_at")
    op.drop_column("anatomies", "reviewed_by")
    op.drop_column("anatomies", "status")
