from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Index

from app.database import Base


class AuditLog(Base):
    """Append-only trail of administrative actions. Written by the admin
    router on every mutation (status changes, driver reviews, report
    resolutions). Read-only through the API.

    admin_id is NULL for SYSTEM actions (e.g. automatic declaration expiry)
    that no human performed."""

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    admin_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    action = Column(String(80), nullable=False)          # e.g. "USER_SUSPENDED"
    target_type = Column(String(40), nullable=False)     # "user" | "driver" | "report" | "booking"
    target_id = Column(Integer, nullable=True)
    detail = Column(Text, nullable=True)                 # human-readable summary
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    __table_args__ = (
        Index("ix_audit_created", "created_at"),
    )
