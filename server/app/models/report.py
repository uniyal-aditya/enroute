import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, Enum, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class ReportCategory(str, enum.Enum):
    """What kind of issue is being reported. Operational road issues come from
    the driver cockpit; user/booking misconduct reports come from any user and
    are reviewed by the admin/operations panel."""

    ROAD_BLOCKED = "ROAD_BLOCKED"
    BREAKDOWN = "BREAKDOWN"
    TOLL_DELAY = "TOLL_DELAY"
    CHECKPOST = "CHECKPOST"
    USER_MISCONDUCT = "USER_MISCONDUCT"
    BOOKING_ISSUE = "BOOKING_ISSUE"
    SUSPICIOUS_ACTIVITY = "SUSPICIOUS_ACTIVITY"
    OTHER = "OTHER"
    # Filed when a driver's lawful-cargo attestation is believed false. Resolving
    # this category triggers automatic enforcement (see admin router).
    FALSE_DECLARATION = "FALSE_DECLARATION"


class ReportStatus(str, enum.Enum):
    OPEN = "OPEN"
    UNDER_REVIEW = "UNDER_REVIEW"
    RESOLVED = "RESOLVED"
    REOPENED = "REOPENED"


class Report(Base):
    __tablename__ = "reports"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)

    # Who filed it (any authenticated user; nullable only for legacy/system rows)
    reporter_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    # Optional targets the report is about
    reported_user_id = Column(Integer, ForeignKey("users.id"), nullable=True, index=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=True, index=True)
    route_id = Column(Integer, ForeignKey("route_listings.id"), nullable=True, index=True)

    category = Column(Enum(ReportCategory), nullable=False, index=True)
    title = Column(String(150), nullable=False)
    description = Column(Text, nullable=False, default="")
    # Driver cockpit operational issues auto-carry their route context
    status = Column(Enum(ReportStatus), default=ReportStatus.OPEN, nullable=False, index=True)

    admin_note = Column(String(500), nullable=True)
    action_taken = Column(String(300), nullable=True)
    resolved_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    resolved_at = Column(DateTime, nullable=True)
    # Set when operations has displayed the report in the panel; filer comments
    # newer than this are surfaced as "new" to the admin.
    admin_seen_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    reporter = relationship("User", foreign_keys=[reporter_id])
    reported_user = relationship("User", foreign_keys=[reported_user_id])
    booking = relationship("Booking", foreign_keys=[booking_id])
    route = relationship("RouteListing", foreign_keys=[route_id])
    comments = relationship(
        "ReportComment",
        foreign_keys="ReportComment.report_id",
        cascade="all, delete-orphan",
        order_by="ReportComment.created_at",
    )

    __table_args__ = (
        Index("ix_report_status_created", "status", "created_at"),
    )
