"""Customer cargo declaration on bookings (migration 009).

Adds to bookings:
- cargo_declared_at: when the shipper attested lawful cargo (required at create)
- cargo_proof_ref: optional document reference (invoice/e-way/permit), visible
  to the assigned driver and to operations.
"""

from alembic import op
import sqlalchemy as sa

revision = "009_booking_cargo_declaration"
down_revision = "008_audit_system_actions"
branch_labels = None
depends_on = None

NEW_COLUMNS = [
    ("cargo_declared_at", sa.DateTime(), True),
    ("cargo_proof_ref", sa.String(length=120), True),
]


def _existing_columns(conn, table):
    inspector = sa.inspect(conn)
    return {c["name"] for c in inspector.get_columns(table)}


def upgrade() -> None:
    conn = op.get_bind()
    existing = _existing_columns(conn, "bookings")
    with op.batch_alter_table("bookings") as batch:
        for name, coltype, nullable in NEW_COLUMNS:
            if name not in existing:
                batch.add_column(sa.Column(name, coltype, nullable=nullable))


def downgrade() -> None:
    conn = op.get_bind()
    existing = _existing_columns(conn, "bookings")
    with op.batch_alter_table("bookings") as batch:
        for name, _, _ in NEW_COLUMNS:
            if name in existing:
                batch.drop_column(name)
