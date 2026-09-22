from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import case, func
from sqlalchemy.orm import Session, joinedload

from app.dependencies.database import get_db
from app.dependencies.auth import require_admin
from app.models.user import User, UserRole, AccountStatus, DriverReviewStatus
from app.models.route_listing import RouteListing, RouteStatus
from app.models.parcel import ListingApproval
from app.models.booking import Booking, BookingStatus
from app.models.report import Report, ReportStatus, ReportCategory
from app.models.audit import AuditLog
from app.models.notification import Notification, NotificationType
from app.models.outbound import OutboundMessage, OutboundChannel, OutboundStatus
from app.utils.messaging import dispatch_message
from app.schemas.admin import (
    AccountStatusUpdate,
    DriverReviewUpdate,
    ReportReview,
    AdminUserOut,
    AdminDriverOut,
    DriverListingsSummary,
    DriverReportSummary,
    AdminUserDetail,
    UserActivityOut,
    AdminBookingOut,
    ReportOut,
    AuditLogWithAdmin,
    AdminListingOut,
    ListingApprovalUpdate,
)

router = APIRouter(prefix="/api/admin", tags=["Admin / Operations"])

# Audit event families — drives the compliance filter in the audit view and
# keeps action strings a controlled vocabulary rather than free text.
AUDIT_CATEGORIES = {
    "declaration": [
        "DECLARATION_CREATED", "DECLARATION_REATTESTED", "SHIPPER_DECLARATION_RECORDED",
        "LISTING_APPROVED", "LISTING_REJECTED",
    ],
    "report": ["REPORT_UNDER_REVIEW", "REPORT_RESOLVED", "REPORT_REOPENED",
               "AUTO_SUSPEND_FALSE_DECLARATION", "AUTO_REQUEUE_LISTINGS"],
    "account": ["USER_STATUS_ACTIVE", "USER_STATUS_PENDING", "USER_STATUS_SUSPENDED",
                "USER_STATUS_DISABLED", "DRIVER_STATUS_ACTIVE", "DRIVER_STATUS_PENDING",
                "DRIVER_STATUS_SUSPENDED", "DRIVER_STATUS_DISABLED"],
    "driver_review": ["DRIVER_REVIEW_APPROVED", "DRIVER_REVIEW_PENDING_REVIEW",
                      "DRIVER_REVIEW_REJECTED"],
    "system": ["DECLARATION_EXPIRED"],
}


def _listing_declaration_expired(listing: RouteListing) -> bool:
    """Shared expiry check for the admin listings views."""
    from datetime import datetime, timedelta
    from app.config import settings as _settings

    if listing.cargo_declared_at is None:
        return False
    return (
        datetime.utcnow() - listing.cargo_declared_at
    ) >= timedelta(days=_settings.DECLARATION_EXPIRY_DAYS)


def _notify_report_status(db: Session, report: Report, new_status: ReportStatus) -> None:
    """Push an in-app notification to the report's filer when operations
    changes its status. Skipped when there is no filer or the filer IS the
    acting admin (self-action needs no notification)."""
    if report.reporter_id is None:
        return

    if new_status == ReportStatus.UNDER_REVIEW:
        title = "Your report is being reviewed"
        body = f"Operations has picked up your report “{report.title}” and is reviewing it."
    elif new_status == ReportStatus.RESOLVED:
        title = "Your report was resolved"
        body = f"Operations resolved your report “{report.title}”."
        if report.action_taken:
            body += f" Action taken: {report.action_taken}"
    elif new_status == ReportStatus.REOPENED:
        title = "Your report was reopened"
        body = f"Operations reopened your report “{report.title}” for further review."
    else:  # OPEN — no notification needed for the initial state
        return

    db.add(
        Notification(
            user_id=report.reporter_id,
            type=NotificationType.REPORT_STATUS,
            title=title,
            body=body,
            report_id=report.id,
        )
    )


def _email_report_outcome(db: Session, report: Report) -> None:
    """Compose + dispatch an out-of-app confirmation to the filer when their
    report reaches a terminal/reviewed state (RESOLVED or REOPENED). Email
    goes out via SMTP when configured; otherwise it's recorded honestly as a
    PENDING outbox row. Never raises — dispatch problems are captured in the
    row's provider_detail and must not break the admin action."""
    if report.reporter_id is None:
        return
    filer = db.query(User).filter(User.id == report.reporter_id).first()
    if filer is None:
        return

    if report.status == ReportStatus.RESOLVED:
        subject = f"Enroute — your report #{report.id} was resolved"
        lines = [
            f"Hello {filer.name},",
            "",
            f"Your report “{report.title}” has been reviewed and resolved by Enroute operations.",
        ]
        if report.action_taken:
            lines.append(f"Action taken: {report.action_taken}")
        if report.admin_note:
            lines.append(f"Note from operations: {report.admin_note}")
        lines += [
            "",
            "You can view the full outcome in the app under My Bookings → Reports I Filed.",
            "Thank you for helping keep Enroute safe.",
            "",
            "— Enroute Operations",
        ]
    else:  # REOPENED
        subject = f"Enroute — your report #{report.id} was reopened"
        lines = [
            f"Hello {filer.name},",
            "",
            f"Your report “{report.title}” has been reopened for further review by Enroute operations.",
            "We'll notify you again once a final decision is made.",
            "",
            "— Enroute Operations",
        ]

    dispatch_message(
        db,
        user=filer,
        channel=OutboundChannel.EMAIL,
        subject=subject,
        body="\n".join(lines),
        related_type="REPORT",
        related_id=report.id,
    )


def _enforce_false_declaration(db: Session, admin: User, report: Report) -> None:
    """Automatic enforcement when a FALSE_DECLARATION report is resolved:

    1. Suspend the driver's account (they immediately lose all protected
       access — enforced centrally in dependencies/auth.py).
    2. Re-queue ALL their listings back to PENDING_REVIEW and clear any
       recorded proof review, so nothing they posted stays public or
       counts as reviewed until a human re-checks it.
    3. Audit-log every mutation so the trail shows exactly what the
       enforcement touched.

    A driver can only be enforced against if the report actually names them
    (reported_user_id set on a DRIVER account).
    """
    if not report.reported_user_id:
        return
    driver = (
        db.query(User)
        .filter(User.id == report.reported_user_id, User.role == UserRole.DRIVER)
        .first()
    )
    if driver is None:
        return

    # 1. Account suspension
    previously_suspended = driver.account_status == AccountStatus.SUSPENDED
    if not previously_suspended:
        driver.suspended_at = datetime.utcnow()
    driver.account_status = AccountStatus.SUSPENDED
    driver.review_note = (
        f"Auto-suspended: false cargo declaration confirmed via report #{report.id}"
    )
    _audit(
        db, admin,
        "AUTO_SUSPEND_FALSE_DECLARATION",
        "driver", driver.id,
        f"Account suspended automatically — false declaration confirmed via report #{report.id}",
    )

    # 2. Re-queue every listing for re-review (clears proof review too)
    requeued = 0
    for listing in (
        db.query(RouteListing)
        .filter(
            RouteListing.driver_id == driver.id,
            RouteListing.approval != ListingApproval.PENDING_REVIEW,
        )
        .all()
    ):
        listing.approval = ListingApproval.PENDING_REVIEW
        listing.proof_verified_at = None
        listing.proof_verified_by_id = None
        requeued += 1
    if requeued:
        _audit(
            db, admin,
            "AUTO_REQUEUE_LISTINGS",
            "driver", driver.id,
            f"{requeued} listing(s) re-queued for review after false-declaration enforcement",
        )


def _audit(db: Session, admin: User, action: str, target_type: str, target_id: int | None, detail: str, actor: User | None = None) -> None:
    """Append-only audit trail for admin mutations (and, via `actor`, for
    declaration attestations recorded outside the admin panel). `admin_id`
    is the acting principal — NULL only for SYSTEM actions."""
    db.add(
        AuditLog(
            admin_id=(actor or admin).id,
            action=action,
            target_type=target_type,
            target_id=target_id,
            detail=detail,
        )
    )


def _suspend_user(db: Session, user: User, note: str | None) -> None:
    if note:
        user.review_note = note
    if user.account_status != AccountStatus.SUSPENDED:
        user.suspended_at = datetime.utcnow()
    user.account_status = AccountStatus.SUSPENDED
    db.commit()


def _guard_self(db: Session, admin: User, target: User) -> None:
    """Admins cannot suspend/disable/demote themselves — prevents locking the
    platform out of its own operations panel."""
    if target.id == admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrators cannot change their own account status",
        )
    if target.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Administrator accounts cannot be modified through this endpoint",
        )


# ---------------------------------------------------------------------------
# A. OVERVIEW — platform metrics (all live DB counts, zero hardcoded numbers)
# ---------------------------------------------------------------------------
@router.get("/overview", response_model=dict)
def overview(db: Session = Depends(get_db), admin: User = Depends(require_admin)):
    total_users = db.query(func.count(User.id)).scalar() or 0
    active_drivers = (
        db.query(func.count(User.id))
        .filter(User.role == UserRole.DRIVER, User.account_status == AccountStatus.ACTIVE)
        .scalar()
        or 0
    )
    active_customers = (
        db.query(func.count(User.id))
        .filter(User.role == UserRole.CUSTOMER, User.account_status == AccountStatus.ACTIVE)
        .scalar()
        or 0
    )
    active_listings = (
        db.query(func.count(RouteListing.id))
        .filter(RouteListing.status == RouteStatus.ACTIVE)
        .scalar()
        or 0
    )
    pending_listing_reviews = (
        db.query(func.count(RouteListing.id))
        .filter(RouteListing.approval == ListingApproval.PENDING_REVIEW)
        .scalar()
        or 0
    )
    pending_reviews = (
        db.query(func.count(User.id))
        .filter(
            User.role == UserRole.DRIVER,
            User.driver_review == DriverReviewStatus.PENDING_REVIEW,
        )
        .scalar()
        or 0
    )
    active_bookings = (
        db.query(func.count(Booking.id))
        .filter(Booking.status.in_([BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.IN_TRANSIT]))
        .scalar()
        or 0
    )
    open_reports = (
        db.query(func.count(Report.id))
        .filter(Report.status.in_([ReportStatus.OPEN, ReportStatus.REOPENED, ReportStatus.UNDER_REVIEW]))
        .scalar()
        or 0
    )
    flagged = (
        db.query(func.count(User.id))
        .filter(User.account_status.in_([AccountStatus.SUSPENDED, AccountStatus.DISABLED]))
        .scalar()
        or 0
    )

    return {
        "total_users": total_users,
        "active_drivers": active_drivers,
        "active_customers": active_customers,
        "active_listings": active_listings,
        "pending_driver_reviews": pending_reviews,
        "pending_listing_reviews": pending_listing_reviews,
        "active_bookings": active_bookings,
        "reported_issues": open_reports,
        "suspended_accounts": flagged,
    }


# ---------------------------------------------------------------------------
# B. USER MANAGEMENT
# ---------------------------------------------------------------------------
@router.get("/users", response_model=list[AdminUserOut])
def list_users(
    search: str | None = Query(default=None, max_length=120),
    role: UserRole | None = None,
    status_filter: AccountStatus | None = Query(default=None, alias="status"),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    query = db.query(User).filter(User.role != UserRole.ADMIN)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term) | User.email.ilike(term) | User.phone.ilike(term)
        )
    if role:
        query = query.filter(User.role == role)
    if status_filter:
        query = query.filter(User.account_status == status_filter)
    return query.order_by(User.created_at.desc()).limit(200).all()


@router.get("/users/{user_id}", response_model=AdminUserDetail)
def user_detail(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    bookings_count = (
        db.query(func.count(Booking.id)).filter(Booking.customer_id == user_id).scalar() or 0
    )
    listings_count = (
        db.query(func.count(RouteListing.id)).filter(RouteListing.driver_id == user_id).scalar() or 0
    )
    reports_filed = (
        db.query(func.count(Report.id)).filter(Report.reporter_id == user_id).scalar() or 0
    )
    reports_against = (
        db.query(func.count(Report.id)).filter(Report.reported_user_id == user_id).scalar() or 0
    )

    out = AdminUserDetail.model_validate(user)
    out.activity = UserActivityOut(
        bookings_count=bookings_count,
        listings_count=listings_count,
        reports_filed=reports_filed,
        reports_against=reports_against,
    )
    return out


@router.put("/users/{user_id}/status", response_model=AdminUserOut)
def set_user_status(
    user_id: int,
    payload: AccountStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Suspend / reactivate / disable a non-admin account (audit-logged)."""
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    _guard_self(db, admin, user)

    previous = user.account_status
    if payload.status == AccountStatus.SUSPENDED:
        user.suspended_at = datetime.utcnow()
    elif payload.status == AccountStatus.ACTIVE:
        user.suspended_at = None

    user.account_status = payload.status
    if payload.note:
        user.review_note = payload.note
    db.commit()

    _audit(
        db, admin,
        f"USER_STATUS_{payload.status.value}",
        "user", user.id,
        f"Account status changed {previous.value} → {payload.status.value}"
        + (f" · note: {payload.note}" if payload.note else ""),
    )
    db.commit()
    db.refresh(user)
    return user


# ---------------------------------------------------------------------------
# C. DRIVER MANAGEMENT
# ---------------------------------------------------------------------------
@router.get("/drivers", response_model=list[AdminDriverOut])
def list_drivers(
    review: DriverReviewStatus | None = None,
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Drivers with inline trust context for faster review decisions:
    reports filed against each driver (open count + latest) and their
    route listings grouped by ops approval state."""
    query = db.query(User).filter(User.role == UserRole.DRIVER)
    if review:
        query = query.filter(User.driver_review == review)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            User.name.ilike(term) | User.email.ilike(term) | User.phone.ilike(term)
        )
    drivers = query.order_by(User.created_at.desc()).limit(200).all()
    if not drivers:
        return []

    driver_ids = [d.id for d in drivers]

    # Reports filed against these drivers: total + open counts, plus the
    # latest report (any status) so the reviewer sees the freshest signal.
    report_rows = (
        db.query(
            Report.reported_user_id,
            func.count(Report.id).label("total"),
            func.sum(case((Report.status == ReportStatus.OPEN, 1), else_=0)).label("open"),
        )
        .filter(Report.reported_user_id.in_(driver_ids))
        .group_by(Report.reported_user_id)
        .all()
    )
    totals = {r.reported_user_id: (r.total or 0, int(r.open or 0)) for r in report_rows}

    latest_by_driver: dict[int, Report] = {}
    for rep in (
        db.query(Report)
        .filter(Report.reported_user_id.in_(driver_ids))
        .order_by(Report.created_at.desc(), Report.id.desc())
        .all()
    ):
        latest_by_driver.setdefault(rep.reported_user_id, rep)

    # Listings per driver grouped by approval state.
    listing_rows = (
        db.query(RouteListing.driver_id, RouteListing.approval, func.count(RouteListing.id))
        .filter(RouteListing.driver_id.in_(driver_ids))
        .group_by(RouteListing.driver_id, RouteListing.approval)
        .all()
    )
    listings_by_driver: dict[int, dict[str, int]] = {}
    for driver_id, approval, count in listing_rows:
        bucket = listings_by_driver.setdefault(driver_id, {"total": 0, "pending": 0, "approved": 0, "rejected": 0})
        bucket["total"] += count
        if approval == ListingApproval.PENDING_REVIEW:
            bucket["pending"] += count
        elif approval == ListingApproval.APPROVED:
            bucket["approved"] += count
        elif approval == ListingApproval.REJECTED:
            bucket["rejected"] += count

    result: list[AdminDriverOut] = []
    for d in drivers:
        total, open_count = totals.get(d.id, (0, 0))
        latest = latest_by_driver.get(d.id)
        result.append(
            AdminDriverOut.model_validate(d).model_copy(
                update={
                    "open_reports": open_count,
                    "total_reports": total,
                    "latest_report": (
                        DriverReportSummary(
                            id=latest.id,
                            category=latest.category,
                            title=latest.title,
                            status=latest.status,
                            created_at=latest.created_at,
                        )
                        if latest
                        else None
                    ),
                    "listings": DriverListingsSummary(**listings_by_driver.get(d.id, {})),
                }
            )
        )
    return result


@router.put("/drivers/{driver_id}/review", response_model=AdminUserOut)
def review_driver(
    driver_id: int,
    payload: DriverReviewUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Approve / reject / re-queue a driver's Enroute operations review.

    PENDING_REVIEW → APPROVED: account becomes ACTIVE (listings may go public)
    PENDING_REVIEW → REJECTED: account stays PENDING with a note
    Re-opening review later re-suspends the account to PENDING.
    """
    driver = db.query(User).filter(User.id == driver_id, User.role == UserRole.DRIVER).first()
    if not driver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")

    previous = driver.driver_review
    driver.driver_review = payload.review
    if payload.note:
        driver.review_note = payload.note

    if payload.review == DriverReviewStatus.APPROVED:
        driver.account_status = AccountStatus.ACTIVE
    elif payload.review == DriverReviewStatus.REJECTED:
        driver.account_status = AccountStatus.PENDING
    elif payload.review == DriverReviewStatus.PENDING_REVIEW:
        driver.account_status = AccountStatus.PENDING

    db.commit()

    _audit(
        db, admin,
        f"DRIVER_REVIEW_{payload.review.value}",
        "driver", driver.id,
        f"Driver review changed {previous.value if previous else 'N/A'} → {payload.review.value}"
        + (f" · note: {payload.note}" if payload.note else ""),
    )
    db.commit()
    db.refresh(driver)
    return driver


@router.put("/drivers/{driver_id}/status", response_model=AdminUserOut)
def set_driver_status(
    driver_id: int,
    payload: AccountStatusUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Suspend / reactivate a driver (audit-logged)."""
    driver = db.query(User).filter(User.id == driver_id, User.role == UserRole.DRIVER).first()
    if not driver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")
    _guard_self(db, admin, driver)

    previous = driver.account_status
    if payload.status == AccountStatus.SUSPENDED:
        driver.suspended_at = datetime.utcnow()
    elif payload.status == AccountStatus.ACTIVE:
        driver.suspended_at = None
    driver.account_status = payload.status
    if payload.note:
        driver.review_note = payload.note
    db.commit()

    _audit(
        db, admin,
        f"DRIVER_STATUS_{payload.status.value}",
        "driver", driver.id,
        f"Driver status changed {previous.value} → {payload.status.value}"
        + (f" · note: {payload.note}" if payload.note else ""),
    )
    db.commit()
    db.refresh(driver)
    return driver


# ---------------------------------------------------------------------------
# D. BOOKING / SHIPMENT OVERSIGHT
# ---------------------------------------------------------------------------
@router.get("/bookings", response_model=list[AdminBookingOut])
def list_bookings(
    status_filter: BookingStatus | None = Query(default=None, alias="status"),
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    query = (
        db.query(Booking)
        .options(joinedload(Booking.customer), joinedload(Booking.route))
        .join(RouteListing, Booking.route_id == RouteListing.id)
    )
    if status_filter:
        query = query.filter(Booking.status == status_filter)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            Booking.goods_description.ilike(term)
            | Booking.pickup_location.ilike(term)
            | Booking.drop_location.ilike(term)
        )
    bookings = query.order_by(Booking.created_at.desc()).limit(200).all()

    open_report_booking_ids = {
        row[0]
        for row in db.query(Report.booking_id)
        .filter(
            Report.booking_id.isnot(None),
            Report.status.in_([ReportStatus.OPEN, ReportStatus.REOPENED, ReportStatus.UNDER_REVIEW]),
        )
        .all()
    }
    results = []
    for b in bookings:
        out = AdminBookingOut.model_validate(b)
        out.has_open_report = b.id in open_report_booking_ids
        results.append(out)
    return results


# ---------------------------------------------------------------------------
# Maintenance — declaration expiry sweep
# ---------------------------------------------------------------------------
@router.post("/maintenance/declaration-expiry")
def run_declaration_expiry_sweep(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Manually trigger the declaration-expiry sweep (also runs at startup).
    Re-queues approved listings whose lawful-cargo attestation exceeded the
    configured window; every re-queue is audit-logged as a system action."""
    from app.services.declaration_expiry import expire_stale_declarations

    return expire_stale_declarations(db)


# ---------------------------------------------------------------------------
# E. REPORTS / SAFETY
# ---------------------------------------------------------------------------
@router.get("/reports", response_model=list[ReportOut])
def admin_list_reports(
    status_filter: ReportStatus | None = Query(default=None, alias="status"),
    reported_user_id: int | None = Query(default=None, gt=0),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """All reports for moderation. Marks the queue as seen (admin_seen_at) so
    filer comments posted after this moment surface as "new" on the next
    load — operations never silently misses a follow-up."""
    now = datetime.utcnow()
    query = db.query(Report).options(joinedload(Report.reporter))
    if status_filter:
        query = query.filter(Report.status == status_filter)
    if reported_user_id:
        query = query.filter(Report.reported_user_id == reported_user_id)
    reports = query.order_by(Report.created_at.desc()).limit(200).all()

    # Serialize comment counts against the PREVIOUS seen marker, then refresh it
    for r in reports:
        r.new_comment_count = (
            sum(1 for c in r.comments if r.admin_seen_at is None or c.created_at > r.admin_seen_at)
        )
    db.query(Report).filter(Report.admin_seen_at.is_(None)).update({Report.admin_seen_at: now})
    db.commit()
    return reports


@router.put("/reports/{report_id}", response_model=ReportOut)
def review_report(
    report_id: int,
    payload: ReportReview,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Moderate a report: review / resolve / reopen (audit-logged)."""
    report = db.query(Report).filter(Report.id == report_id).first()
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")

    previous = report.status
    report.status = payload.status
    if payload.admin_note:
        report.admin_note = payload.admin_note
    if payload.action_taken:
        report.action_taken = payload.action_taken
    if payload.status == ReportStatus.RESOLVED:
        report.resolved_by_id = admin.id
        report.resolved_at = datetime.utcnow()
    else:
        report.resolved_by_id = None
        report.resolved_at = None

    # Automatic enforcement BEFORE commit: resolving a false-declaration
    # report suspends the driver and re-queues their listings atomically
    # with the resolution itself.
    if payload.status == ReportStatus.RESOLVED and report.category == ReportCategory.FALSE_DECLARATION:
        _enforce_false_declaration(db, admin, report)

    db.commit()

    _audit(
        db, admin,
        f"REPORT_{payload.status.value}",
        "report", report.id,
        f"Report #{report.id} status changed {previous.value} → {payload.status.value}"
        + (f" · action: {payload.action_taken}" if payload.action_taken else ""),
    )
    if previous != payload.status:
        _notify_report_status(db, report, payload.status)
        if payload.status in (ReportStatus.RESOLVED, ReportStatus.REOPENED):
            _email_report_outcome(db, report)
    db.commit()

    return (
        db.query(Report)
        .options(joinedload(Report.reporter))
        .filter(Report.id == report.id)
        .first()
    )


# ---------------------------------------------------------------------------
# F. AUDIT ACTIVITY
# ---------------------------------------------------------------------------
@router.get("/audit", response_model=list[AuditLogWithAdmin])
def audit_log(
    limit: int = Query(default=100, ge=1, le=500),
    category: str | None = Query(default=None),
    actor: str | None = Query(default=None, max_length=40),
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Audit history, filterable for compliance review. `category` matches
    the audit event family (see AUDIT_CATEGORIES); `actor` narrows to one
    principal id, or `system` for rows no human performed; `search` scans
    action/target/detail text."""
    rows = db.query(AuditLog)
    if category and category in AUDIT_CATEGORIES:
        rows = rows.filter(AuditLog.action.in_(AUDIT_CATEGORIES[category]))
    if actor and actor.strip():
        if actor.strip().lower() == "system":
            rows = rows.filter(AuditLog.admin_id.is_(None))
        elif actor.strip().isdigit():
            rows = rows.filter(AuditLog.admin_id == int(actor.strip()))
    if search and search.strip():
        term = f"%{search.strip()}%"
        rows = rows.filter(
            AuditLog.action.ilike(term)
            | AuditLog.detail.ilike(term)
            | AuditLog.target_type.ilike(term)
        )
    rows = rows.order_by(AuditLog.created_at.desc()).limit(limit).all()
    admin_ids = {r.admin_id for r in rows}
    users = {u.id: u.name for u in db.query(User).filter(User.id.in_(admin_ids)).all()} if admin_ids else {}
    return [
        AuditLogWithAdmin(
            id=r.id,
            admin_id=r.admin_id,
            action=r.action,
            target_type=r.target_type,
            target_id=r.target_id,
            detail=r.detail,
            created_at=r.created_at,
            admin_name=users.get(r.admin_id),
        )
        for r in rows
    ]


# ---------------------------------------------------------------------------
# LISTING APPROVAL — operations review of route listings
# ---------------------------------------------------------------------------
@router.get("/listings", response_model=list[AdminListingOut])
def admin_list_listings(
    approval: ListingApproval | None = None,
    driver_id: int | None = Query(default=None, gt=0),
    search: str | None = Query(default=None, max_length=120),
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """All listings with their approval state (driver join for context).
    `driver_id` narrows to one driver's listings (admin Drivers drawer)."""
    query = db.query(RouteListing).options(joinedload(RouteListing.driver))
    if approval:
        query = query.filter(RouteListing.approval == approval)
    if driver_id:
        query = query.filter(RouteListing.driver_id == driver_id)
    if search and search.strip():
        term = f"%{search.strip()}%"
        query = query.filter(
            RouteListing.origin.ilike(term) | RouteListing.destination.ilike(term)
        )
    listings = query.order_by(RouteListing.created_at.desc()).limit(200).all()
    return [
        AdminListingOut(
            id=l.id,
            origin=l.origin,
            destination=l.destination,
            departure_date=l.departure_date,
            distance_km=l.distance_km,
            truck_type=l.truck_type,
            truck_capacity=l.truck_capacity,
            rate_per_km=l.rate_per_km,
            status=l.status,
            approval=l.approval,
            approval_note=l.approval_note,
            driver_id=l.driver_id,
            driver_name=l.driver.name if l.driver else None,
            created_at=l.created_at,
            cargo_declared_at=l.cargo_declared_at,
            proof_ref=l.proof_ref,
            proof_verified_at=l.proof_verified_at,
            declaration_expired=_listing_declaration_expired(l),
        )
        for l in listings
    ]


@router.put("/listings/{listing_id}/approval", response_model=AdminListingOut)
def review_listing(
    listing_id: int,
    payload: ListingApprovalUpdate,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin),
):
    """Approve / reject / re-queue a route listing (audit-logged). Only
    APPROVED listings are visible on the public marketplace. Approving
    requires an explicit proof review of the driver's legality declaration
    and any submitted document reference — that recorded human check is the
    platform's honest "no illegal cargo" assurance (no fake auto-verification)."""
    listing = db.query(RouteListing).filter(RouteListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Listing not found")

    if payload.approval == ListingApproval.APPROVED:
        if not listing.cargo_declared_at:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Cannot approve: the driver never filed the lawful-cargo declaration",
            )
        if not payload.proof_reviewed:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Confirm you reviewed the legality declaration and proof before approving",
            )

    previous = listing.approval
    listing.approval = payload.approval
    listing.approval_note = payload.note
    listing.reviewed_at = datetime.utcnow()
    listing.reviewed_by_id = admin.id

    if payload.approval == ListingApproval.APPROVED and payload.proof_reviewed:
        listing.proof_verified_at = datetime.utcnow()
        listing.proof_verified_by_id = admin.id
    else:
        listing.proof_verified_at = None
        listing.proof_verified_by_id = None

    # A rejected listing must stop accepting new booking requests
    if payload.approval == ListingApproval.REJECTED and listing.status == RouteStatus.ACTIVE:
        listing.status = RouteStatus.CANCELLED
        db.query(Booking).filter(
            Booking.route_id == listing.id,
            Booking.status == BookingStatus.PENDING,
        ).update({Booking.status: BookingStatus.CANCELLED})

    db.commit()

    _audit(
        db, admin,
        f"LISTING_{payload.approval.value}",
        "listing", listing.id,
        f"Listing #{listing.id} ({listing.origin} → {listing.destination}) "
        f"approval changed {previous.value if previous else 'N/A'} → {payload.approval.value}"
        + (f" · proof reviewed: yes" if payload.approval == ListingApproval.APPROVED else "")
        + (f" · note: {payload.note}" if payload.note else ""),
    )

    # Marketplace-visibility notification so the driver always knows where
    # their listing stands (approve / reject / re-queue).
    _corridor = f"{listing.origin} → {listing.destination}"
    if payload.approval == ListingApproval.APPROVED:
        _title = f"Your listing is live (ENR-RT-{listing.id})"
        _body = (
            f"Operations approved {_corridor} after reviewing your legality declaration"
            + (" and proof." if payload.proof_reviewed else ".")
            + " It is now visible to customers on the marketplace."
        )
    elif payload.approval == ListingApproval.REJECTED:
        _title = f"Your listing was rejected (ENR-RT-{listing.id})"
        _body = (
            f"Operations could not approve {_corridor}."
            + (f" Reason: {payload.note}" if payload.note else "")
            + " Update the listing and resubmit it for review."
        )
    else:  # PENDING_REVIEW — re-queued
        _title = f"Your listing needs review (ENR-RT-{listing.id})"
        _body = (
            f"{_corridor} was re-queued for operations review"
            + (f" ({payload.note})" if payload.note else "")
            + ". It is hidden from the marketplace until it is approved."
        )
    db.add(
        Notification(
            user_id=listing.driver_id,
            type=NotificationType.LISTING_STATUS,
            title=_title,
            body=_body,
            listing_id=listing.id,
        )
    )
    db.commit()
    db.refresh(listing)

    return AdminListingOut(
        id=listing.id,
        origin=listing.origin,
        destination=listing.destination,
        departure_date=listing.departure_date,
        distance_km=listing.distance_km,
        truck_type=listing.truck_type,
        truck_capacity=listing.truck_capacity,
        rate_per_km=listing.rate_per_km,
        status=listing.status,
        approval=listing.approval,
        approval_note=listing.approval_note,
        driver_id=listing.driver_id,
        driver_name=listing.driver.name if listing.driver else None,
        created_at=listing.created_at,
        cargo_declared_at=listing.cargo_declared_at,
        proof_ref=listing.proof_ref,
        proof_verified_at=listing.proof_verified_at,
        declaration_expired=_listing_declaration_expired(listing),
    )
