"""Filer follow-up comments on reports (migration 010).

report_comments: follow-up updates the report's filer adds while the report
is still OPEN, so operations receives updates without a duplicate report.
"""

from alembic import op
import sqlalchemy as sa

revision = "010_report_comments"
down_revision = "009_booking_cargo_declaration"
branch_labels = None
depends_on = None


def _table_exists(conn, name):
    return name in sa.inspect(conn).get_table_names()


def upgrade() -> None:
    conn = op.get_bind()
    if not _table_exists(conn, "report_comments"):
        op.create_table(
            "report_comments",
            sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
            sa.Column("report_id", sa.Integer(), sa.ForeignKey("reports.id"), nullable=False, index=True),
            sa.Column("author_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False, index=True),
            sa.Column("body", sa.Text(), nullable=False),
            sa.Column("created_at", sa.DateTime(), nullable=True, index=True),
        )
        op.create_index(
            "ix_report_comment_report_created", "report_comments", ["report_id", "created_at"]
        )

    if "admin_seen_at" not in {c["name"] for c in sa.inspect(conn).get_columns("reports")}:
        with op.batch_alter_table("reports") as batch:
            batch.add_column(sa.Column("admin_seen_at", sa.DateTime(), nullable=True))


def downgrade() -> None:
    op.drop_table("report_comments")
