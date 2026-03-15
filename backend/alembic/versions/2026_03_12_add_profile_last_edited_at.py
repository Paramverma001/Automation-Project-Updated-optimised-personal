"""add profile last_edited_at for 48h edit lock

Revision ID: 2026_03_12_add
Revises: 37f2ba475f6a
Create Date: 2026-03-12

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "2026_03_12_add"
down_revision: Union[str, None] = "37f2ba475f6a"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "user_profiles",
        sa.Column("last_edited_at", sa.DateTime(), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("user_profiles", "last_edited_at")
