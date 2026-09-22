"""Out-of-app notification dispatch records (migration 007)."""

from alembic import op
import sqlalchemy as sa

revision = "007_outbound_messages"
down_revision = "006_report_notifications"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "outbound_messages" in inspector.get_table_names():
        return
    op.create_table(
        "outbound_messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("channel", sa.String(10), nullable=False),
        sa.Column("to_address", sa.String(200), nullable=False),
        sa.Column("subject", sa.String(200), nullable=False, server_default=""),
        sa.Column("body", sa.Text(), nullable=False, server_default=""),
        sa.Column("related_type", sa.String(30), nullable=False, server_default="REPORT"),
        sa.Column("related_id", sa.Integer(), nullable=True),
        sa.Column("status", sa.String(10), nullable=False, server_default="PENDING"),
        sa.Column("provider_detail", sa.String(300), nullable=True),
        sa.Column("sent_at", sa.DateTime(), nullable=True),
        sa.Column("created_at", sa.DateTime(), nullable=True),
    )
    op.create_index("ix_outbound_messages_user_id", "outbound_messages", ["user_id"])
    op.create_index("ix_outbound_messages_related_id", "outbound_messages", ["related_id"])
    op.create_index("ix_outbound_messages_created_at", "outbound_messages", ["created_at"])
    op.create_index("ix_outbound_related", "outbound_messages", ["related_type", "related_id"])
    op.create_index("ix_outbound_user_created", "outbound_messages", ["user_id", "created_at"])


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    if "outbound_messages" in inspector.get_table_names():
        op.drop_table("outbound_messages")
