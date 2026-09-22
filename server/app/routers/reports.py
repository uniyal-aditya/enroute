from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session, joinedload

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.models.report import Report, ReportCategory, ReportStatus
from app.models.report_comment import ReportComment
from app.models.booking import Booking
from app.models.route_listing import RouteListing
from app.schemas.admin import ReportCreate, ReportOut, ReportCommentOut

router = APIRouter(prefix="/api/reports", tags=["Reports"])

# Follow-up comment guards: filers add updates while the report is still
# actionable — OPEN, UNDER_REVIEW, or REOPENED. Only RESOLVED closes the
# thread (the outcome is final; new issues belong in a new report).
COMMENT_MAX_PER_REPORT = 10
COMMENT_MAX_LENGTH = 1000
COMMENTABLE_STATUSES = {ReportStatus.OPEN, ReportStatus.UNDER_REVIEW, ReportStatus.REOPENED}


class ReportCommentCreate(BaseModel):
    body: str = Field(min_length=3, max_length=1000)

    @field_validator("body", mode="before")
    @classmethod
    def clean_body(cls, v):
        return v.strip() if isinstance(v, str) else v


@router.post("/", response_model=ReportOut, status_code=status.HTTP_201_CREATED)
@router.post("", response_model=ReportOut, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def create_report(
    payload: ReportCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """File a report (misconduct, booking issue, suspicious activity, or a
    road/operational issue from the driver cockpit). Any ACTIVE user can
    report; admins review in the operations panel."""
    target = None
    if payload.reported_user_id is not None:
        target = db.query(User).filter(User.id == payload.reported_user_id).first()
        if not target:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Reported user not found"
            )
        if target.id == current_user.id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot report yourself"
            )

    if payload.booking_id is not None:
        booking = db.query(Booking).filter(Booking.id == payload.booking_id).first()
        if not booking:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found"
            )
        # Only participants of the booking (or its driver) can report on it
        is_customer = booking.customer_id == current_user.id
        is_route_driver = booking.route.driver_id == current_user.id
        if not (is_customer or is_route_driver):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only report issues on bookings you are part of",
            )

    if payload.route_id is not None:
        route = db.query(RouteListing).filter(RouteListing.id == payload.route_id).first()
        if not route:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Route not found"
            )

    report = Report(
        reporter_id=current_user.id,
        reported_user_id=payload.reported_user_id,
        booking_id=payload.booking_id,
        route_id=payload.route_id,
        category=payload.category,
        title=payload.title,
        description=payload.description,
        status=ReportStatus.OPEN,
    )
    db.add(report)
    db.flush()

    # If a driver is the report's subject, tell them in-app. Everyone named in
    # a report deserves to know they're in an operations queue (same principle
    # as the filer's own "your report was received" item). Self-reports are
    # blocked upstream, and non-driver subjects (customers) are notified only
    # when operations actually acts — a pending report alone isn't actionable
    # for them, while drivers can correct operational issues immediately.
    if target is not None and target.role.value == "DRIVER":
        from app.models.notification import Notification, NotificationType

        db.add(
            Notification(
                user_id=target.id,
                type=NotificationType.REPORT_STATUS,
                title=f"A report was filed naming you (#{report.id})",
                body=(
                    f"A customer or operator filed a report ({payload.category}) "
                    "that names your account. Enroute operations will review it — "
                    "your side of the story matters and is part of the review."
                ),
                report_id=report.id,
            )
        )
    db.commit()
    db.refresh(report)

    return (
        db.query(Report)
        .options(joinedload(Report.reporter))
        .filter(Report.id == report.id)
        .first()
    )


@router.get("/mine", response_model=list[ReportOut])
def my_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Reports the current user has filed (for status visibility)."""
    reports = (
        db.query(Report)
        .options(
            joinedload(Report.reporter),
            joinedload(Report.reported_user),
            joinedload(Report.route),
            joinedload(Report.comments),
        )
        .filter(Report.reporter_id == current_user.id)
        .order_by(Report.created_at.desc())
        .limit(50)
        .all()
    )
    return reports


@router.post("/{report_id}/comments", response_model=ReportCommentOut, status_code=status.HTTP_201_CREATED)
def add_report_comment(
    report_id: int,
    payload: ReportCommentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Add a follow-up comment to a report the filer owns. Allowed while the
    report is actionable (OPEN, UNDER_REVIEW, REOPENED) so operations keeps
    getting context during review; only RESOLVED closes the thread."""
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    # Ownership is enforced server-side: only the filer can follow up.
    if report.reporter_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only add updates to reports you filed",
        )

    if report.status not in COMMENTABLE_STATUSES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"This report is resolved — new issues should go in a new report",
        )

    existing = (
        db.query(ReportComment)
        .filter(ReportComment.report_id == report.id, ReportComment.author_id == current_user.id)
        .count()
    )
    if existing >= COMMENT_MAX_PER_REPORT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Update limit reached for this report — operations will follow up directly",
        )

    comment = ReportComment(report_id=report.id, author_id=current_user.id, body=payload.body)
    db.add(comment)

    # Audit the filer's update and point operations at it via a marker that
    # survives even if the admin never reloads the queue.
    from app.models.audit import AuditLog

    db.add(
        AuditLog(
            admin_id=current_user.id,
            action="REPORT_FOLLOWUP_ADDED",
            target_type="report",
            target_id=report.id,
            detail=f"Filer added a follow-up update to report #{report.id} "
            f"({len((db.query(ReportComment).filter(ReportComment.report_id == report.id).all())) + 1} updates total)",
        )
    )
    db.commit()
    db.refresh(comment)
    return comment
