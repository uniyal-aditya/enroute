"""Booking-event notifications (migration 011).

notifications.booking_id: optional deep-link to the booking whose status
changed (driver accepted/declined a request, shipment milestones).
"""

from alembic import op
import sqlalchemy as sa

revision = "011_booking_notifications"
down_revision = "010_report_comments"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    existing = {c["name"] for c in sa.inspect(conn).get_columns("notifications")}
    if "booking_id" not in existing:
        with op.batch_alter_table("notifications") as batch:
            batch.add_column(sa.Column("booking_id", sa.Integer(), nullable=True))
            batch.create_index("ix_notification_booking_id", ["booking_id"])


def downgrade() -> None:
    conn = op.get_bind()
    existing = {c["name"] for c in sa.inspect(conn).get_columns("notifications")}
    if "booking_id" in existing:
        with op.batch_alter_table("notifications") as batch:
            batch.drop_index("ix_notification_booking_id")
            batch.drop_column("booking_id")
