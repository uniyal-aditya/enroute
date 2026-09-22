"""Listing legality declarations and proof review (migration 005).

Adds to route_listings:
- cargo_declared_at: when the driver attested lawful cargo (required at create)
- proof_ref: optional transport document reference for ops review
- proof_verified_at / proof_verified_by_id: recorded human proof review
  performed by an admin before a listing was approved.
"""

from alembic import op
import sqlalchemy as sa

revision = "005_listing_legality_proof"
down_revision = "004_listing_approval_parcel_verification"
branch_labels = None
depends_on = None

NEW_COLUMNS = [
    ("cargo_declared_at", sa.DateTime(), True),
    ("proof_ref", sa.String(length=120), True),
    ("proof_verified_at", sa.DateTime(), True),
    ("proof_verified_by_id", sa.Integer(), True),
]


def _existing_columns(conn, table):
    inspector = sa.inspect(conn)
    return {c["name"] for c in inspector.get_columns(table)}


def upgrade() -> None:
    conn = op.get_bind()
    existing = _existing_columns(conn, "route_listings")
    with op.batch_alter_table("route_listings") as batch:
        for name, coltype, nullable in NEW_COLUMNS:
            if name not in existing:
                batch.add_column(sa.Column(name, coltype, nullable=nullable))


def downgrade() -> None:
    conn = op.get_bind()
    existing = _existing_columns(conn, "route_listings")
    with op.batch_alter_table("route_listings") as batch:
        for name, _, _ in NEW_COLUMNS:
            if name in existing:
                batch.drop_column(name)
