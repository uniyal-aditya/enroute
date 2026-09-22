"""Add ADMIN role, account states, driver review, OTP, reports, audit logs.

Revision ID: 003_security_admin_reports
Revises: 002_oauth_user_profile
"""
from alembic import op
import sqlalchemy as sa


revision = "003_security_admin_reports"
down_revision = "002_oauth_user_profile"
branch_labels = None
depends_on = None

_OLD_ROLE_VALUES = ("DRIVER", "CUSTOMER")
_NEW_ROLE_VALUES = ("DRIVER", "CUSTOMER", "ADMIN")


def upgrade() -> None:
    # --- users: new security columns ---
    op.add_column("users", sa.Column("account_status", sa.String(12), nullable=False, server_default="ACTIVE"))
    op.add_column("users", sa.Column("driver_review", sa.String(20), nullable=True))
    op.add_column("users", sa.Column("review_note", sa.String(500), nullable=True))
    op.add_column("users", sa.Column("phone_verified", sa.Boolean, nullable=False, server_default=sa.text("0")))
    op.add_column("users", sa.Column("role_setup_completed", sa.Boolean, nullable=False, server_default=sa.text("0")))
    op.add_column("users", sa.Column("suspended_at", sa.DateTime, nullable=True))
    op.add_column("users", sa.Column("last_login_at", sa.DateTime, nullable=True))
    op.create_index("ix_users_account_status", "users", ["account_status"])

    # Widen the role Enum constraint to include ADMIN.
    with op.batch_alter_table("users") as batch:
        batch.alter_column(
            "role",
            existing_type=sa.Enum(*_OLD_ROLE_VALUES, name="userrole"),
            type_=sa.Enum(*_NEW_ROLE_VALUES, name="userrole"),
        )

    # --- reports ---
    op.create_table(
        "reports",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("reporter_id", sa.Integer, sa.ForeignKey("users.id"), nullable=True),
        sa.Column("reported_user_id", sa.Integer, sa.ForeignKey("users.id"), nullable=True),
        sa.Column("booking_id", sa.Integer, sa.ForeignKey("bookings.id"), nullable=True),
        sa.Column("route_id", sa.Integer, sa.ForeignKey("route_listings.id"), nullable=True),
        sa.Column("category", sa.String(30), nullable=False),
        sa.Column("title", sa.String(150), nullable=False),
        sa.Column("description", sa.Text, nullable=False, server_default=""),
        sa.Column("status", sa.String(20), nullable=False, server_default="OPEN"),
        sa.Column("admin_note", sa.String(500), nullable=True),
        sa.Column("action_taken", sa.String(300), nullable=True),
        sa.Column("resolved_by_id", sa.Integer, sa.ForeignKey("users.id"), nullable=True),
        sa.Column("resolved_at", sa.DateTime, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_reports_status", "reports", ["status"])
    op.create_index("ix_reports_created_at", "reports", ["created_at"])

    # --- audit_logs ---
    op.create_table(
        "audit_logs",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("admin_id", sa.Integer, sa.ForeignKey("users.id"), nullable=False),
        sa.Column("action", sa.String(80), nullable=False),
        sa.Column("target_type", sa.String(40), nullable=False),
        sa.Column("target_id", sa.Integer, nullable=True),
        sa.Column("detail", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_audit_logs_created_at", "audit_logs", ["created_at"])

    # --- otp_codes ---
    op.create_table(
        "otp_codes",
        sa.Column("id", sa.Integer, primary_key=True),
        sa.Column("phone", sa.String(15), nullable=False),
        sa.Column("code_hash", sa.String(64), nullable=False),
        sa.Column("purpose", sa.String(10), nullable=False, server_default="LOGIN"),
        sa.Column("expires_at", sa.DateTime, nullable=False),
        sa.Column("consumed", sa.Boolean, nullable=False, server_default=sa.text("0")),
        sa.Column("verify_attempts", sa.Integer, nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime, nullable=False),
    )
    op.create_index("ix_otp_codes_phone_created_at", "otp_codes", ["phone", "created_at"])


def downgrade() -> None:
    op.drop_table("otp_codes")
    op.drop_table("audit_logs")
    op.drop_table("reports")
    with op.batch_alter_table("users") as batch:
        batch.alter_column(
            "role",
            existing_type=sa.Enum(*_NEW_ROLE_VALUES, name="userrole"),
            type_=sa.Enum(*_OLD_ROLE_VALUES, name="userrole"),
        )
    op.drop_index("ix_users_account_status", table_name="users")
    for col in (
        "last_login_at",
        "suspended_at",
        "role_setup_completed",
        "phone_verified",
        "review_note",
        "driver_review",
        "account_status",
    ):
        op.drop_column("users", col)
