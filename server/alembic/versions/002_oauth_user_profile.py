"""add oauth + google columns and restore extended profile fields

Revision ID: 002_oauth_user_profile
Revises: 001_initial_schema
Create Date: 2026-09-18 10:00:00.000000
"""
from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision = '002_oauth_user_profile'
down_revision = '001_initial_schema'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('users', sa.Column('oauth_provider', sa.String(length=30), nullable=True))
    op.add_column('users', sa.Column('oauth_sub', sa.String(length=64), nullable=True))
    op.add_column('users', sa.Column('avatar_url', sa.String(length=400), nullable=True))
    op.create_index(op.f('ix_users_oauth_sub'), 'users', ['oauth_sub'], unique=False)

    # Extended profile fields — already exist on SQLite dev DBs created by
    # migration 001; guard for PostgreSQL databases where 001 may predate them.
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing = {c['name'] for c in inspector.get_columns('users')}
    for col, ddl in [
        ('vehicle_number', sa.Column('vehicle_number', sa.String(length=50), nullable=True)),
        ('truck_type', sa.Column('truck_type', sa.String(length=100), nullable=True)),
        ('truck_capacity', sa.Column('truck_capacity', sa.String(length=50), nullable=True)),
        ('company_name', sa.Column('company_name', sa.String(length=150), nullable=True)),
        ('bio', sa.Column('bio', sa.Text(), nullable=True)),
    ]:
        if col not in existing:
            op.add_column('users', ddl)


def downgrade() -> None:
    op.drop_index(op.f('ix_users_oauth_sub'), table_name='users')
    op.drop_column('users', 'avatar_url')
    op.drop_column('users', 'oauth_sub')
    op.drop_column('users', 'oauth_provider')
