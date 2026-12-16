"""Subscriptions: an account's plan, its payment provider ids, and the free plan's daily usage."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("plan", sa.String(length=10), server_default="free", nullable=False))
    op.add_column("users", sa.Column("plan_until", sa.DateTime(timezone=True), nullable=True))
    op.add_column("users", sa.Column("billing_customer_id", sa.String(length=80), nullable=True))
    op.add_column("users", sa.Column("billing_subscription_id", sa.String(length=80), nullable=True))
    op.add_column("users", sa.Column("billing_event_at", sa.DateTime(timezone=True), nullable=True))
    op.create_index(op.f("ix_users_billing_customer_id"), "users", ["billing_customer_id"], unique=False)
    op.create_index(
        op.f("ix_users_billing_subscription_id"), "users", ["billing_subscription_id"], unique=False
    )
    op.create_table(
        "ai_usage",
        sa.Column("user_id", sa.Integer(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("calls", sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("user_id", "day"),
    )


def downgrade() -> None:
    op.drop_table("ai_usage")
    op.drop_index(op.f("ix_users_billing_subscription_id"), table_name="users")
    op.drop_index(op.f("ix_users_billing_customer_id"), table_name="users")
    for column in (
        "billing_event_at",
        "billing_subscription_id",
        "billing_customer_id",
        "plan_until",
        "plan",
    ):
        op.drop_column("users", column)
