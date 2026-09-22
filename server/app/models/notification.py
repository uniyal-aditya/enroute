from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class NotificationType(str):
    """Categories of in-app notifications. Kept as plain string constants so
    new kinds can be added without an Enum migration."""

    REPORT_STATUS = "REPORT_STATUS"
    # Driver acted on the customer's booking request (accept/decline) or the
    # shipment advanced (in transit / completed).
    BOOKING_STATUS = "BOOKING_STATUS"
    # Customer submitted a booking request against a driver's route listing.
    BOOKING_REQUEST = "BOOKING_REQUEST"
    # Marketplace visibility of a driver's route listing changed (approved,
    # rejected, re-queued for review, declaration expired).
    LISTING_STATUS = "LISTING_STATUS"


class Notification(Base):
    """An in-app notification pushed to one user (e.g. "your report was
    resolved"). Rows are per-recipient, never broadcast; unread state drives
    the My Bookings badge and activity feed."""

    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    type = Column(String(40), nullable=False, default="REPORT_STATUS")
    title = Column(String(150), nullable=False)
    body = Column(Text, nullable=False, default="")
    # Optional deep-link context (the report, booking, or listing the event
    # is about)
    report_id = Column(Integer, ForeignKey("reports.id"), nullable=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=True, index=True)
    listing_id = Column(Integer, ForeignKey("route_listings.id"), nullable=True, index=True)

    is_read = Column(Boolean, nullable=False, default=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    user = relationship("User", foreign_keys=[user_id])

    __table_args__ = (
        Index("ix_notification_user_read_created", "user_id", "is_read", "created_at"),
    )
