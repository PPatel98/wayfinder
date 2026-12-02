"""one chat per kid per day

Revision ID: 30f557065fae
Revises: cafba22ab920
Create Date: 2026-12-01 20:23:42.113494

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '30f557065fae'
down_revision: Union[str, Sequence[str], None] = 'cafba22ab920'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

def upgrade() -> None:
    # Homework gets an optional subject
    op.add_column("homework", sa.Column("subject", sa.String(length=50), nullable=True))

    # Messages and summaries now belong to a kid and a day
    for table, date_col in (("messages", "chat_date"), ("summaries", "summary_date")):
        op.add_column(table, sa.Column("kid_id", sa.Integer(), nullable=True))
        op.add_column(table, sa.Column(date_col, sa.Date(), nullable=True))
        # Copy the kid and the date from each row's homework
        op.execute(
            f"UPDATE {table} SET kid_id = h.kid_id, {date_col} = h.assigned_date "
            f"FROM homework h WHERE {table}.homework_id = h.id"
        )
        op.alter_column(table, "kid_id", existing_type=sa.Integer(), nullable=False)
        op.alter_column(table, date_col, existing_type=sa.Date(), nullable=False)
        op.alter_column(table, "homework_id", existing_type=sa.Integer(), nullable=True)
        op.create_foreign_key(f"{table}_kid_id_fkey", table, "kids", ["kid_id"], ["id"])
        op.create_index(f"ix_{table}_kid_id", table, ["kid_id"])
        op.create_index(f"ix_{table}_{date_col}", table, [date_col])


def downgrade() -> None:
    for table, date_col in (("messages", "chat_date"), ("summaries", "summary_date")):
        op.drop_index(f"ix_{table}_{date_col}", table_name=table)
        op.drop_index(f"ix_{table}_kid_id", table_name=table)
        op.drop_constraint(f"{table}_kid_id_fkey", table, type_="foreignkey")
        op.alter_column(table, "homework_id", existing_type=sa.Integer(), nullable=False)
        op.drop_column(table, date_col)
        op.drop_column(table, "kid_id")
    op.drop_column("homework", "subject")
