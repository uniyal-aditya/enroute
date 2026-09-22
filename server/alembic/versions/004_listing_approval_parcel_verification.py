"""Listing approval + parcel verification codes.

Revision ID: 004_listing_approval_parcel_verification
Revises: 003_security_admin_reports
"""
from alembic import op
import sqlalchemy as sa


revision = "004_listing_approval_parcel_verification"
down_revision = "003_security_admin_reports"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing = set()
    for c in inspector.get_columns("route_listings"):
        existing.add(c["name"])

    if "approval" not in existing:
        op.add_column(
            "route_listings",
            sa.Column("approval", sa.String(20), nullable=False, server_default="PENDING_REVIEW"),
        )
    if "approval_note" not in existing:
        op.add_column("route_listings", sa.Column("approval_note", sa.String(500), nullable=True))
    if "reviewed_at" not in existing:
        op.add_column("route_listings", sa.Column("reviewed_at", sa.DateTime, nullable=True))
    if "reviewed_by_id" not in existing:
        op.add_column("route_listings", sa.Column("reviewed_by_id", sa.Integer, nullable=True))

    tables = inspector.get_table_names()
    if "parcel_verifications" not in tables:
        op.create_table(
            "parcel_verifications",
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("booking_id", sa.Integer, sa.ForeignKey("bookings.id"), nullable=False, unique=True),                    sa.Column("pickup_code", sa.String(8), nullable=False),
                    sa.Column("delivery_code", sa.String(8), nullable=False),
            sa.Column("pickup_verified_at", sa.DateTime, nullable=True),
            sa.Column("delivery_verified_at", sa.DateTime, nullable=True),
            sa.Column("pickup_attempts", sa.Integer, nullable=False, server_default="0"),
            sa.Column("delivery_attempts", sa.Integer, nullable=False, server_default="0"),
            sa.Column("created_at", sa.DateTime, nullable=False),
        )
        op.create_index("ix_parcel_booking", "parcel_verifications", ["booking_id"])


def downgrade() -> None:
    op.drop_index("ix_parcel_booking", table_name="parcel_verifications")
    op.drop_table("parcel_verifications")
    op.drop_column("route_listings", "reviewed_by_id")
    op.drop_column("route_listings", "reviewed_at")
    op.drop_column("route_listings", "approval_note")
    op.drop_column("route_listings", "approval")
