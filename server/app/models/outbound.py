import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, Enum, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class OutboundChannel(str, enum.Enum):
    EMAIL = "EMAIL"
    SMS = "SMS"


class OutboundStatus(str, enum.Enum):
    """Honest delivery states. PENDING means the message was composed and
    stored but no provider is configured to deliver it — the UI must never
    claim it was sent."""

    SENT = "SENT"
    PENDING = "PENDING"
    FAILED = "FAILED"


class OutboundMessage(Base):
    """Every out-of-app notification the platform attempts (report outcome
    confirmations today). One row per attempt — this is the audit record of
    what users were told outside the app, and what actually left the server."""

    __tablename__ = "outbound_messages"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    channel = Column(Enum(OutboundChannel), nullable=False)
    to_address = Column(String(200), nullable=False)  # email or E.164 phone
    subject = Column(String(200), nullable=False, default="")
    body = Column(Text, nullable=False, default="")

    # What triggered the message (currently report outcomes)
    related_type = Column(String(30), nullable=False, default="REPORT")
    related_id = Column(Integer, nullable=True, index=True)

    status = Column(Enum(OutboundStatus), nullable=False, default=OutboundStatus.PENDING)
    # Provider response / why a message is only PENDING (e.g. no SMTP configured)
    provider_detail = Column(String(300), nullable=True)

    sent_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    user = relationship("User", foreign_keys=[user_id])

    __table_args__ = (
        Index("ix_outbound_related", "related_type", "related_id"),
        Index("ix_outbound_user_created", "user_id", "created_at"),
    )
