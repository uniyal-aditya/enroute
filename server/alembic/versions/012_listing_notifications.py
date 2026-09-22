"""Listing-status notifications (migration 012).

notifications.listing_id: optional deep-link to the route listing whose
marketplace visibility changed (operations approved / rejected / re-queued it,
or its legality declaration expired).
"""

from alembic import op
import sqlalchemy as sa

revision = "012_listing_notifications"
down_revision = "011_booking_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    existing = {c["name"] for c in sa.inspect(conn).get_columns("notifications")}
    if "listing_id" not in existing:
        with op.batch_alter_table("notifications") as batch:
            batch.add_column(sa.Column("listing_id", sa.Integer(), nullable=True))
            batch.create_index("ix_notification_listing_id", ["listing_id"])


def downgrade() -> None:
    conn = op.get_bind()
    existing = {c["name"] for c in sa.inspect(conn).get_columns("notifications")}
    if "listing_id" in existing:
        with op.batch_alter_table("notifications") as batch:
            batch.drop_index("ix_notification_listing_id")
            batch.drop_column("listing_id")
