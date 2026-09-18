from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from app.config import settings
from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User, UserRole
from app.schemas.user import (
    GoogleAuthRequest,
    UserRegister,
    UserLogin,
    UserProfileUpdate,
    UserOut,
    Token,
)
from app.utils.security import hash_password, verify_password, create_access_token

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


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

    if not payload.password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Password is required — or continue with Google instead.",
        )

    user = User(
        name=str(payload.name).strip(),
        email=clean_email,
        password_hash=hash_password(str(payload.password)),
        phone=str(payload.phone).strip(),
        role=payload.role,
        vehicle_number=payload.vehicle_number,
        truck_type=payload.truck_type,
        truck_capacity=payload.truck_capacity,
        company_name=payload.company_name,
        bio=payload.bio,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.post("/login", response_model=Token)
@router.post("/login/", response_model=Token, include_in_schema=False)
async def login(
    request: Request,
    db: Session = Depends(get_db),
):
    email = None
    password = None

    # Try parsing JSON body first
    try:
        body = await request.json()
        if isinstance(body, dict):
            email = body.get("email") or body.get("username")
            password = body.get("password")
    except Exception:
        pass

    # Fallback to form data (e.g. OAuth2 form or urlencoded)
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
    clean_pwd = str(password)
    user = db.query(User).filter(func.lower(User.email) == clean_email).first()

    if not user or not user.password_hash or not verify_password(clean_pwd, user.password_hash):
        google_hint = bool(settings.GOOGLE_CLIENT_ID)
        detail = (
            "This email uses Google Sign-In. Continue with Google to log in."
            if google_hint and user and not user.password_hash
            else "Incorrect email or password. Please verify your credentials."
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=detail,
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.post("/google", response_model=Token)
def google_auth(payload: GoogleAuthRequest, db: Session = Depends(get_db)):
    """Verify a Google ID token, then log the user in or register them.

    The client gets the id_token from Google Identity Services (One Tap or the
    GSI button); we verify signature/audience/expiry server-side and issue our
    own JWT. First-time Google users are registered with role=payload.role and
    a placeholder phone they can update from their profile.
    """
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
            password_hash=None,
            # Google accounts have no phone yet; schema requires the column.
            phone=payload.phone or "0000000000",
            role=UserRole.DRIVER if payload.role == UserRole.DRIVER else UserRole.CUSTOMER,
            oauth_provider="google",
            oauth_sub=sub or None,
            avatar_url=info.get("picture"),
            truck_type=payload.truck_type,
            truck_capacity=payload.truck_capacity,
        )
        db.add(user)
    else:
        # Existing account: link Google identity if not yet linked.
        user.oauth_provider = user.oauth_provider or "google"
        user.oauth_sub = user.oauth_sub or (sub or None)
        user.avatar_url = info.get("picture") or user.avatar_url

    db.commit()
    db.refresh(user)

    access_token = create_access_token(data={"sub": str(user.id)})
    return Token(access_token=access_token, token_type="bearer", user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut)
@router.get("/me/", response_model=UserOut, include_in_schema=False)
def read_current_user(current_user: User = Depends(get_current_user)):
    return current_user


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
