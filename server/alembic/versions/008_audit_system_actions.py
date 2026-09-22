"""Allow system-authored audit rows (migration 008).

audit_logs.admin_id becomes nullable: automatic enforcement (declaration
expiry) writes audit entries no human performed.
"""

from alembic import op
import sqlalchemy as sa

revision = "008_audit_system_actions"
down_revision = "007_outbound_messages"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("audit_logs") as batch:
        batch.alter_column("admin_id", existing_type=sa.Integer(), nullable=True)


def downgrade() -> None:
    op.execute("DELETE FROM audit_logs WHERE admin_id IS NULL")
    with op.batch_alter_table("audit_logs") as batch:
        batch.alter_column("admin_id", existing_type=sa.Integer(), nullable=False)
