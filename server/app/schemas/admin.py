from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, field_validator

from app.models.user import UserRole, AccountStatus, DriverReviewStatus
from app.models.report import ReportCategory, ReportStatus
from app.models.booking import BookingStatus
from app.models.parcel import ListingApproval
from app.models.route_listing import RouteStatus
from app.schemas.user import UserOut


# ---------------------------------------------------------------------------
# Reports (user-facing create + admin review)
# ---------------------------------------------------------------------------
class ReportCreate(BaseModel):
    category: ReportCategory
    title: str = Field(min_length=3, max_length=150)
    description: str = Field(default="", max_length=2000)
    reported_user_id: int | None = None
    booking_id: int | None = None
    route_id: int | None = None

    @field_validator("title", "description", mode="before")
    @classmethod
    def clean(cls, v):
        return v.strip() if isinstance(v, str) else v


class ReporterOut(BaseModel):
    id: int
    name: str
    role: UserRole

    model_config = ConfigDict(from_attributes=True)


class ReportRouteRefOut(BaseModel):
    """Minimal route context attached to a report (origin/destination)."""

    id: int
    origin: str
    destination: str

    model_config = ConfigDict(from_attributes=True)


class ReportCommentOut(BaseModel):
    """A filer's follow-up comment on their own report."""

    id: int
    body: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ReportOut(BaseModel):
    id: int
    category: ReportCategory
    title: str
    description: str
    status: ReportStatus
    reporter_id: int | None = None
    reported_user_id: int | None = None
    booking_id: int | None = None
    route_id: int | None = None
    admin_note: str | None = None
    action_taken: str | None = None
    created_at: datetime
    resolved_at: datetime | None = None
    reporter: ReporterOut | None = None
    # What the report was about (populated where the query joins these)
    reported_user: ReporterOut | None = None
    route: ReportRouteRefOut | None = None
    # Filer follow-ups, oldest first; comments the admin has already seen are
    # marked so the panel can show a "new" highlight
    comments: list[ReportCommentOut] = []
    new_comment_count: int = 0

    model_config = ConfigDict(from_attributes=True)


class ReportReview(BaseModel):
    """Admin moderation action on a report."""

    status: ReportStatus
    admin_note: str | None = Field(default=None, max_length=500)
    action_taken: str | None = Field(default=None, max_length=300)

    @field_validator("admin_note", "action_taken", mode="before")
    @classmethod
    def clean(cls, v):
        return v.strip() if isinstance(v, str) else v


# ---------------------------------------------------------------------------
# Admin: users & drivers
# ---------------------------------------------------------------------------
class AccountStatusUpdate(BaseModel):
    status: AccountStatus
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def clean(cls, v):
        return v.strip() if isinstance(v, str) else v


class DriverReviewUpdate(BaseModel):
    review: DriverReviewStatus
    note: str | None = Field(default=None, max_length=500)

    @field_validator("note", mode="before")
    @classmethod
    def clean(cls, v):
        return v.strip() if isinstance(v, str) else v


class AdminUserOut(UserOut):
    suspended_at: datetime | None = None
    last_login_at: datetime | None = None
    review_note: str | None = None


class DriverListingsSummary(BaseModel):
    """Per-driver listing counts by ops approval state (admin Drivers view)."""

    total: int = 0
    pending: int = 0
    approved: int = 0
    rejected: int = 0


class DriverReportSummary(BaseModel):
    """Most recent report filed against a driver (admin Drivers view)."""

    id: int
    category: ReportCategory
    title: str
    status: ReportStatus
    created_at: datetime


class AdminDriverOut(AdminUserOut):
    """Driver row for the admin Drivers view with inline trust context:
    reports filed against the driver and their listing approval states."""

    open_reports: int = 0
    total_reports: int = 0
    latest_report: DriverReportSummary | None = None
    listings: DriverListingsSummary = DriverListingsSummary()


class UserActivityOut(BaseModel):
    bookings_count: int = 0
    listings_count: int = 0
    reports_filed: int = 0
    reports_against: int = 0


class AdminUserDetail(AdminUserOut):
    activity: UserActivityOut = UserActivityOut()


# ---------------------------------------------------------------------------
# Admin: bookings oversight
# ---------------------------------------------------------------------------
class BookingPartyOut(BaseModel):
    id: int
    name: str
    role: UserRole

    model_config = ConfigDict(from_attributes=True)


class AdminBookingRouteOut(BaseModel):
    id: int
    origin: str
    destination: str
    departure_date: datetime
    driver_id: int

    model_config = ConfigDict(from_attributes=True)


class AdminBookingOut(BaseModel):
    id: int
    status: BookingStatus
    pickup_location: str
    drop_location: str
    goods_description: str
    estimated_weight: str
    # Shipper's lawful-cargo attestation + optional document reference
    cargo_declared_at: datetime | None = None
    cargo_proof_ref: str | None = None
    created_at: datetime
    customer: BookingPartyOut | None = None
    route: AdminBookingRouteOut | None = None
    has_open_report: bool = False

    model_config = ConfigDict(from_attributes=True)


# ---------------------------------------------------------------------------
# Admin: audit log
# ---------------------------------------------------------------------------
class AuditLogOut(BaseModel):
    id: int
    # NULL for SYSTEM actions (e.g. automatic declaration expiry) that no
    # human performed — the UI renders these as "System".
    admin_id: int | None = None
    action: str
    target_type: str
    target_id: int | None = None
    detail: str | None = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogWithAdmin(AuditLogOut):
    admin_name: str | None = None


# ---------------------------------------------------------------------------
# Admin: listing approval
# ---------------------------------------------------------------------------
class ListingApprovalUpdate(BaseModel):
    approval: ListingApproval
    note: str | None = Field(default=None, max_length=500)
    # Approving requires an explicit human proof review of the driver's
    # legality declaration + submitted document reference.
    proof_reviewed: bool = False

    @field_validator("note", mode="before")
    @classmethod
    def clean(cls, v):
        return v.strip() if isinstance(v, str) else v


class AdminListingOut(BaseModel):
    id: int
    origin: str
    destination: str
    departure_date: datetime
    distance_km: float
    truck_type: str
    truck_capacity: str
    rate_per_km: float
    status: RouteStatus
    approval: ListingApproval
    approval_note: str | None = None
    driver_id: int
    driver_name: str | None = None
    created_at: datetime
    # Legality declaration + proof-review trail
    cargo_declared_at: datetime | None = None
    proof_ref: str | None = None
    proof_verified_at: datetime | None = None
    # True when the declaration has aged past the expiry window (operations
    # should re-approve only after the driver re-attests)
    declaration_expired: bool = False
