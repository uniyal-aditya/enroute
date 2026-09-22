import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class ReportComment(Base):
    """Follow-up comment by the report's filer. Lets a filer add updates
    (new observations, corrections) while the report is still actionable —
    so operations gets the update without a new report being filed.

    Comments are only allowed while the report is OPEN (filers cannot edit
    the record after operations has picked it up or closed it), and the
    author of every comment is enforced server-side to be the report's
    reporter.
    """

    __tablename__ = "report_comments"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    report_id = Column(Integer, ForeignKey("reports.id"), nullable=False, index=True)
    author_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    body = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    # viewonly: writes go through Report.comments (which cascades deletes);
    # this read-side link just lets comment queries join the report.
    report = relationship("Report", foreign_keys=[report_id], viewonly=True)
    author = relationship("User", foreign_keys=[author_id])

    __table_args__ = (
        Index("ix_report_comment_report_created", "report_id", "created_at"),
    )
