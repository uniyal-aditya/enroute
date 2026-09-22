from datetime import datetime
from pydantic import BaseModel, EmailStr, Field, ConfigDict, field_validator

from app.models.user import UserRole, AccountStatus, DriverReviewStatus


class UserRegister(BaseModel):
    """Sign-up creates an identity only. Roles are NEVER chosen here — after
    authenticating, the user completes role setup ("How will you use
    Enroute?") through /auth/role-setup, which accepts DRIVER/CUSTOMER only.
    ADMIN is provisioned exclusively by system seeding/ops."""

    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=100)
    phone: str = Field(min_length=6, max_length=20)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip().lower()
        return v

    @field_validator("name", "phone", mode="before")
    @classmethod
    def clean_strings(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip()
        return v


class RoleSetupRequest(BaseModel):
    """Post-auth role selection. ADMIN is intentionally not an option."""

    role: UserRole
    # Optional driver vehicle details (can also be filled later from profile)
    vehicle_number: str | None = Field(default=None, max_length=50)
    truck_type: str | None = Field(default=None, max_length=100)
    truck_capacity: str | None = Field(default=None, max_length=50)

    @field_validator("role")
    @classmethod
    def no_admin_self_provisioning(cls, v: UserRole) -> UserRole:
        if v == UserRole.ADMIN:
            raise ValueError("ADMIN accounts cannot be self-provisioned")
        return v

    @field_validator("vehicle_number", "truck_type", "truck_capacity", mode="before")
    @classmethod
    def empty_str_to_none(cls, v: str | None) -> str | None:
        if isinstance(v, str):
            trimmed = v.strip()
            return trimmed if trimmed else None
        return v


class UserLogin(BaseModel):
    email: str = Field(min_length=1)
    password: str = Field(min_length=1)

    @field_validator("email", mode="before")
    @classmethod
    def clean_email(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip().lower()
        return v


class UserProfileUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    phone: str | None = Field(default=None, min_length=6, max_length=20)
    vehicle_number: str | None = Field(default=None, max_length=50)
    truck_type: str | None = Field(default=None, max_length=100)
    truck_capacity: str | None = Field(default=None, max_length=50)
    company_name: str | None = Field(default=None, max_length=150)
    bio: str | None = Field(default=None, max_length=2000)

    @field_validator("name", "phone", "vehicle_number", "truck_type", "truck_capacity", "company_name", "bio", mode="before")
    @classmethod
    def clean_fields(cls, v: str | None) -> str | None:
        if isinstance(v, str):
            trimmed = v.strip()
            return trimmed if trimmed else None
        return v


class GoogleAuthRequest(BaseModel):
    """Frontend sends the Google ID token from One Tap / the GSI button.
    Role is NOT requested here — first-time users complete role setup after."""

    id_token: str = Field(min_length=20, max_length=4096)


class OtpRequestPayload(BaseModel):
    """Step 1 of phone login: request a one-time code."""

    phone: str = Field(min_length=10, max_length=15)

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, v: str) -> str:
        if isinstance(v, str):
            return "".join(ch for ch in v.strip() if ch.isdigit() or ch == "+")
        return v


class OtpVerifyPayload(BaseModel):
    """Step 2 of phone login: verify the one-time code."""

    phone: str = Field(min_length=10, max_length=15)
    code: str = Field(min_length=4, max_length=8)

    @field_validator("phone", mode="before")
    @classmethod
    def clean_phone(cls, v: str) -> str:
        if isinstance(v, str):
            return "".join(ch for ch in v.strip() if ch.isdigit() or ch == "+")
        return v

    @field_validator("code", mode="before")
    @classmethod
    def clean_code(cls, v: str) -> str:
        if isinstance(v, str):
            return v.strip()
        return v


class UserOut(BaseModel):
    id: int
    name: str
    email: EmailStr
    phone: str
    role: UserRole
    created_at: datetime
    avatar_url: str | None = None

    # Security / trust surface
    account_status: AccountStatus = AccountStatus.ACTIVE
    driver_review: DriverReviewStatus | None = None
    role_setup_completed: bool = False
    phone_verified: bool = False

    vehicle_number: str | None = None
    truck_type: str | None = None
    truck_capacity: str | None = None
    company_name: str | None = None
    bio: str | None = None

    model_config = ConfigDict(from_attributes=True)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut | None = None


class ReportOutcome(BaseModel):
    """Compact view of one report the user filed, including the operations
    outcome (action taken + note) once reviewed."""

    id: int
    title: str
    category: str
    status: str
    action_taken: str | None = None
    admin_note: str | None = None
    created_at: datetime


class TrustSummaryOut(BaseModel):
    """Everything the profile's trust summary shows, computed from real rows —
    counts, genuine verification states, and filed-report outcomes. No
    fabricated scores or fake verification claims."""

    # Identity
    name: str
    role: UserRole
    account_status: AccountStatus
    member_since: datetime | None = None
    last_login_at: datetime | None = None

    # Verification states (real booleans from the account row)
    phone_verified: bool = False
    phone_on_file: bool = False
    password_set: bool = False
    google_linked: bool = False
    role_setup_completed: bool = False
    driver_review: DriverReviewStatus | None = None  # drivers only

    # Activity (role-relevant counts)
    bookings_total: int = 0
    bookings_completed: int = 0
    listings_total: int = 0
    listings_live: int = 0
    trips_completed: int = 0

    # Reports filed by this user + their outcomes
    reports_filed_total: int = 0
    reports_filed_open: int = 0
    reports_filed_resolved: int = 0
    recent_filed: list[ReportOutcome] = []


class TokenData(BaseModel):
    user_id: int | None = None
