"""switch workspace currency to NPR and USD

Revision ID: c7a2e4f19b30
Revises: f385db4f416c
Create Date: 2026-12-25 14:10:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c7a2e4f19b30'
down_revision: Union[str, None] = 'f385db4f416c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Existing workspaces were created with the old INR default. NPR and USD are now
    # the supported currencies, so carry those records over to NPR.
    op.execute("UPDATE users SET currency = 'NPR' WHERE currency = 'INR' OR currency IS NULL")
    op.alter_column('users', 'currency', existing_type=sa.String(length=3), nullable=False, server_default='NPR')


def downgrade() -> None:
    op.alter_column('users', 'currency', existing_type=sa.String(length=3), nullable=False, server_default=None)
    op.execute("UPDATE users SET currency = 'INR' WHERE currency = 'NPR'")
