"""add court to finished_matches

Revision ID: 3f1c9d2a7b64
Revises: 00b315bc08d2
Create Date: 2026-12-25 14:00:00

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '3f1c9d2a7b64'
down_revision: Union[str, Sequence[str], None] = '00b315bc08d2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("finished_matches", sa.Column("court", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("finished_matches", "court")
