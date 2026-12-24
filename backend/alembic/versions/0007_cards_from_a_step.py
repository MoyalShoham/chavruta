"""Review cards made from a step of an anatomy: which step, and each step once for each learner."""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0007"
down_revision: str | None = "0006"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("cards", sa.Column("step", sa.Integer(), nullable=True))
    # other cards have no step, and nulls are never equal, so any number of them may share a line
    op.create_unique_constraint("uq_cards_user_id_ref_step", "cards", ["user_id", "ref", "step"])


def downgrade() -> None:
    # the cards stay, as cards of their line
    op.drop_constraint("uq_cards_user_id_ref_step", "cards", type_="unique")
    op.drop_column("cards", "step")
