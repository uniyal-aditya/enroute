import hashlib
import secrets
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.config import settings
from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User, UserRole, AccountStatus, DriverReviewStatus
from app.models.otp import OtpCode, OtpPurpose
from app.models.booking import Booking, BookingStatus
from app.models.route_listing import RouteListing, RouteStatus
from app.models.parcel import ListingApproval
from app.models.report import Report, ReportStatus
from app.schemas.user import (
    GoogleAuthRequest,
    UserRegister,
    UserProfileUpdate,
    RoleSetupRequest,
    OtpRequestPayload,
    OtpVerifyPayload,
    UserOut,
    Token,
    TrustSummaryOut,
    ReportOutcome,
)
from app.utils.security import (
    hash_password,
    verify_password,
    create_access_token,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])

# ---------------------------------------------------------------------------
# OTP policy (server-side only; codes are never exposed in any response)
# ---------------------------------------------------------------------------
OTP_TTL_SECONDS = 300            # code valid for 5 minutes
OTP_LENGTH = 6
OTP_MAX_REQUESTS_PER_WINDOW = 3  # per phone per window
OTP_REQUEST_WINDOW = timedelta(minutes=15)
OTP_MAX_VERIFY_ATTEMPTS = 5      # per code, before it is burned

_STATUS_LOGIN_MESSAGES = {
    AccountStatus.SUSPENDED: "This account has been suspended by Enroute operations. Contact support for assistance.",
    AccountStatus.DISABLED: "This account has been disabled. Contact support for assistance.",
    AccountStatus.PENDING: "This account is pending review by Enroute operations.",
}


def _reject_inactive(user: User) -> None:
    """Shared account-state gate for every login path (email/Google/OTP)."""
    if user.account_status != AccountStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=_STATUS_LOGIN_MESSAGES.get(
                user.account_status, "This account cannot be used."
            ),
        )


# ---------------------------------------------------------------------------
# Mobile number + OTP login
# ---------------------------------------------------------------------------
def _normalize_phone(p: str) -> str:
    digits = "".join(ch for ch in str(p) if ch.isdigit())
    if len(digits) == 10:
        return "+91" + digits
    return "+" + digits if digits else ""


def _hash_code(code: str) -> str:
    """Keyed SHA-256 (server secret as pepper) so a leaked DB can't be used
    to recover codes. Codes are high-entropy and short-lived; attempts are
    capped, so a fast hash is appropriate here (bcrypt is for passwords)."""
    return hashlib.sha256(f"{settings.SECRET_KEY}:otp:{code}".encode()).hexdigest()


def _generate_code() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(OTP_LENGTH))


def _unusable_password_hash() -> str:
    """bcrypt hash of a random secret, for passwordless accounts (OTP-first,
    Google-first). Nobody — including us — knows the preimage, so the account
    can never be logged into via password. Also keeps older deployments whose
    password_hash column is still NOT NULL working without schema surgery."""
    return hash_password(secrets.token_urlsafe(32))


@router.post("/otp/request", response_model=dict)
def request_otp(payload: OtpRequestPayload, db: Session = Depends(get_db)):
    """Step 1 of phone login. Rate-limited per phone; the code itself is
    never returned or logged (no SMS gateway in this build — see README)."""
    clean_phone = _normalize_phone(payload.phone)
    if not clean_phone:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A valid mobile number is required.",
        )

    window_start = datetime.utcnow() - OTP_REQUEST_WINDOW
    recent = (
        db.query(OtpCode)
        .filter(OtpCode.phone == clean_phone, OtpCode.created_at >= window_start)
        .count()
    )
    if recent >= OTP_MAX_REQUESTS_PER_WINDOW:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many code requests. Please wait a few minutes and try again.",
        )

    code = _generate_code()
    db.add(
        OtpCode(
            phone=clean_phone,
            code_hash=_hash_code(code),
            purpose=OtpPurpose.LOGIN,
            expires_at=datetime.utcnow() + timedelta(seconds=OTP_TTL_SECONDS),
        )
    )
    db.commit()

    response = {
        "sent": True,
        "phone": clean_phone,
        "expires_in": OTP_TTL_SECONDS,
        "message": "A 6-digit verification code was sent to this number.",
    }
    # DEV ONLY (OTP_DEV_ECHO=true): this build has no SMS gateway, so the
    # opt-in dev echo makes the flow testable. Never enabled in production —
    # wire a real SMS provider and leave this off. Codes are otherwise never
    # returned, logged, or displayed anywhere.
    if settings.OTP_DEV_ECHO:
        response["dev_code"] = code
        response["message"] = "DEV MODE: no SMS gateway configured — code returned as dev_code."
    return response


@router.post("/otp/verify", response_model=Token)
def verify_otp(payload: OtpVerifyPayload, db: Session = Depends(get_db)):
    """Step 2 of phone login: verify the code (constant-time hash compare,
    attempt-capped), then log the user in — auto-registering on first login
    with no completed role; role setup follows."""
    clean_phone = _normalize_phone(payload.phone)
    submitted = str(payload.code).strip()
    now = datetime.utcnow()

    row = (
        db.query(OtpCode)
        .filter(
            OtpCode.phone == clean_phone,
            OtpCode.consumed.is_(False),
            OtpCode.expires_at > now,
        )
        .order_by(OtpCode.created_at.desc())
        .first()
    )
    if row is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No active code for this number. Request a new one.",
        )

    if row.verify_attempts >= OTP_MAX_VERIFY_ATTEMPTS:
        row.consumed = True
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts. Request a new code.",
        )

    row.verify_attempts += 1
    if not secrets.compare_digest(_hash_code(submitted), row.code_hash):
        db.commit()  # persist the attempt increment
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect code. Please try again.",
        )

    row.consumed = True
    db.commit()

    user = db.query(User).filter(User.phone == clean_phone).first()
    if user is None:
        digits = clean_phone.lstrip("+")
        # Synthetic email for OTP-first accounts (no mailbox exists; the phone
        # number is the identity). A real domain suffix keeps EmailStr happy.
        user = User(
            name="Enroute User " + digits[-4:],
            email=f"{digits}@otp.enroute.app",
            password_hash=_unusable_password_hash(),
            phone=clean_phone,
            # Provisional only; finalized by /role-setup (DRIVER/CUSTOMER)
            role=UserRole.CUSTOMER,
            role_setup_completed=False,
            account_status=AccountStatus.ACTIVE,
            phone_verified=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        user.phone_verified = True
        user.last_login_at = datetime.utcnow()
        db.commit()
        db.refresh(user)

    _reject_inactive(user)

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(user))


# ---------------------------------------------------------------------------
# Providers / email registration / login
# ---------------------------------------------------------------------------
@router.get("/providers", response_model=dict)
def auth_providers():
    """Tells the frontend whether Google Sign-In is configured on this server."""
    return {"google": bool(settings.GOOGLE_CLIENT_ID)}


@router.post("/register", response_model=Token, status_code=status.HTTP_201_CREATED)
@router.post("/register/", response_model=Token, status_code=status.HTTP_201_CREATED, include_in_schema=False)
def register(payload: UserRegister, db: Session = Depends(get_db)):
    clean_email = str(payload.email).strip().lower()
    existing = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user = User(
        name=str(payload.name).strip(),
        email=clean_email,
        password_hash=hash_password(str(payload.password)),
        phone=_normalize_phone(payload.phone) or "+0000000000",
        # Provisional role until the user completes role setup. ADMIN is
        # never assignable through the public API.
        role=UserRole.CUSTOMER,
        role_setup_completed=False,
        account_status=AccountStatus.ACTIVE,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(user))


@router.post("/login", response_model=Token)
@router.post("/login/", response_model=Token, include_in_schema=False)
async def login(request: Request, db: Session = Depends(get_db)):
    email = None
    password = None

    try:
        body = await request.json()
        if isinstance(body, dict):
            email = body.get("email") or body.get("username")
            password = body.get("password")
    except Exception:
        pass

    if not email or not password:
        try:
            form = await request.form()
            email = form.get("username") or form.get("email") or email
            password = form.get("password") or password
        except Exception:
            pass

    if not email or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email and password are required",
        )

    clean_email = str(email).strip().lower()
    user = db.query(User).filter(func.lower(User.email) == clean_email).first()

    if not user or not user.password_hash or not verify_password(str(password), user.password_hash):
        google_hint = bool(settings.GOOGLE_CLIENT_ID)
        if google_hint and user and not user.password_hash:
            detail = "This email uses Google Sign-In. Continue with Google to log in."
        else:
            detail = "Incorrect email or password. Please verify your credentials."
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail,
            headers={"WWW-Authenticate": "Bearer"},
        )

    _reject_inactive(user)

    user.last_login_at = datetime.utcnow()
    db.commit()

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(user))


# ---------------------------------------------------------------------------
# Google Sign-In
# ---------------------------------------------------------------------------
@router.post("/google", response_model=Token)
def google_auth(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    """Verify a Google ID token server-side (signature, audience, expiry,
    issuer, email_verified), then log the user in or register them. Identity
    info from the client is never trusted without verification. Roles are
    never taken from the client — role setup follows authentication."""
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="Google Sign-In is not configured on this server (missing GOOGLE_CLIENT_ID).",
        )

    try:
        from google.oauth2 import id_token as google_id_token
        from google.auth.transport import requests as google_requests

        info = google_id_token.verify_oauth2_token(
            payload.id_token, google_requests.Request(), settings.GOOGLE_CLIENT_ID
        )
    except Exception as e:  # invalid signature, expired, wrong audience...
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Google token verification failed: {e}",
        )

    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid Google token issuer",
        )
    email = str(info.get("email", "")).strip().lower()
    if not email or not info.get("email_verified", False):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Google account email is not verified",
        )
    sub = str(info.get("sub", ""))

    user = db.query(User).filter(func.lower(User.email) == email).first()
    if user is None:
        user = User(
            name=str(info.get("name") or email.split("@")[0])[:100],
            email=email,
            password_hash=_unusable_password_hash(),
            phone="+0000000000",
            role=UserRole.CUSTOMER,
            role_setup_completed=False,
            account_status=AccountStatus.ACTIVE,
            oauth_provider="google",
            oauth_sub=sub or None,
            avatar_url=info.get("picture"),
        )
        db.add(user)
    else:
        user.oauth_provider = user.oauth_provider or "google"
        user.oauth_sub = user.oauth_sub or (sub or None)
        user.avatar_url = info.get("picture") or user.avatar_url

    db.commit()
    db.refresh(user)

    _reject_inactive(user)

    user.last_login_at = datetime.utcnow()
    db.commit()

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(user))


# ---------------------------------------------------------------------------
# Session + role setup + profile
# ---------------------------------------------------------------------------
@router.get("/me", response_model=UserOut)
@router.get("/me/", response_model=UserOut, include_in_schema=False)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/role-setup", response_model=Token)
def role_setup(
    payload: RoleSetupRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Post-auth role selection ("How will you use Enroute?").

    DRIVER/CUSTOMER only — the schema rejects ADMIN outright. Choosing
    DRIVER puts the account into PENDING review: listings go public only
    after an Enroute operations approval (see admin router).
    """
    if current_user.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator accounts are provisioned by the system.",
        )
    if payload.role == UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="ADMIN accounts cannot be self-provisioned",
        )
    if current_user.role_setup_completed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Role already set for this account.",
        )

    current_user.role = payload.role
    current_user.role_setup_completed = True

    if payload.role == UserRole.DRIVER:
        current_user.driver_review = DriverReviewStatus.PENDING_REVIEW
        current_user.account_status = AccountStatus.PENDING
        current_user.vehicle_number = payload.vehicle_number or current_user.vehicle_number
        current_user.truck_type = payload.truck_type or current_user.truck_type
        current_user.truck_capacity = payload.truck_capacity or current_user.truck_capacity

    db.commit()
    db.refresh(current_user)

    access_token = create_access_token(data={"sub": str(current_user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(current_user))


@router.put("/profile", response_model=UserOut)
@router.put("/profile/", response_model=UserOut, include_in_schema=False)
def update_profile(
    payload: UserProfileUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    for field, value in payload.model_dump(exclude_unset=True).items():
        if value is not None:
            if isinstance(value, str):
                setattr(current_user, field, value.strip() or None)
            else:
                setattr(current_user, field, value)

    db.commit()
    db.refresh(current_user)
    return current_user


# ---------------------------------------------------------------------------
# Trust summary (profile page) — real counts + genuine verification states
# ---------------------------------------------------------------------------
@router.get("/me/trust-summary", response_model=TrustSummaryOut)
def trust_summary(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Aggregate trust facts about the signed-in account, computed from real
    rows: booking/listing activity, verification states (phone verification
    via OTP, password vs Google auth, driver ops-review), and the reports
    this user filed with their outcomes."""
    # --- Activity ---------------------------------------------------------
    my_bookings = db.query(Booking).filter(Booking.customer_id == current_user.id)
    bookings_total = my_bookings.count()
    bookings_completed = my_bookings.filter(
        Booking.status == BookingStatus.COMPLETED
    ).count()

    listings_total = listings_live = trips_completed = 0
    if current_user.role == UserRole.DRIVER:
        my_listings = db.query(RouteListing).filter(
            RouteListing.driver_id == current_user.id
        )
        listings_total = my_listings.count()
        listings_live = (
            my_listings.filter(
                RouteListing.approval == ListingApproval.APPROVED,
                RouteListing.status == RouteStatus.ACTIVE,
            ).count()
        )
        trips_completed = (
            db.query(Booking)
            .join(RouteListing, Booking.route_id == RouteListing.id)
            .filter(
                RouteListing.driver_id == current_user.id,
                Booking.status == BookingStatus.COMPLETED,
            )
            .count()
        )

    # --- Reports I filed + outcomes ---------------------------------------
    my_reports = db.query(Report).filter(Report.reporter_id == current_user.id)
    reports_total = my_reports.count()
    by_status = {
        row[0]: row[1]
        for row in my_reports.with_entities(Report.status, func.count(Report.id)).group_by(
            Report.status
        ).all()
    }
    recent_rows = (
        my_reports.order_by(Report.created_at.desc(), Report.id.desc()).limit(5).all()
    )
    recent_filed = [
        ReportOutcome(
            id=r.id,
            title=r.title,
            category=r.category.value if r.category else "OTHER",
            status=r.status.value if r.status else "OPEN",
            action_taken=r.action_taken,
            admin_note=r.admin_note,
            created_at=r.created_at,
        )
        for r in recent_rows
    ]

    return TrustSummaryOut(
        name=current_user.name,
        role=current_user.role,
        account_status=current_user.account_status,
        member_since=current_user.created_at,
        last_login_at=current_user.last_login_at,
        phone_verified=bool(current_user.phone_verified),
        phone_on_file=bool(
            current_user.phone and current_user.phone != "+0000000000"
        ),
        password_set=bool(current_user.password_hash),
        google_linked=current_user.oauth_provider == "google",
        role_setup_completed=bool(current_user.role_setup_completed),
        driver_review=current_user.driver_review,
        bookings_total=bookings_total,
        bookings_completed=bookings_completed,
        listings_total=listings_total,
        listings_live=listings_live,
        trips_completed=trips_completed,
        reports_filed_total=reports_total,
        reports_filed_open=by_status.get(ReportStatus.OPEN, 0)
        + by_status.get(ReportStatus.REOPENED, 0)
        + by_status.get(ReportStatus.UNDER_REVIEW, 0),
        reports_filed_resolved=by_status.get(ReportStatus.RESOLVED, 0),
        recent_filed=recent_filed,
    )
