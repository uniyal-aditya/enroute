"""
Authentication & authorization dependencies.

Every protected endpoint resolves the user from the JWT **and** re-checks the
role from the DATABASE — the token only carries the user id, never the role,
so a client can never self-promote.

Account states are enforced centrally here (rule: a suspended/disabled user
must not be able to continue using protected functionality):

    ACTIVE     → normal access
    PENDING    → blocked from protected actions (account awaiting review)
    SUSPENDED  → blocked everywhere (moderation action)
    DISABLED   → blocked everywhere
"""
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.models.user import User, UserRole, AccountStatus
from app.utils.security import decode_access_token

# tokenUrl just points Swagger's "Authorize" button at the login endpoint
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")
oauth2_scheme_optional = OAuth2PasswordBearer(tokenUrl="/api/auth/login", auto_error=False)

_STATUS_MESSAGES = {
    AccountStatus.SUSPENDED: "This account has been suspended by Enroute operations. Contact support for assistance.",
    AccountStatus.DISABLED: "This account has been disabled. Contact support for assistance.",
    AccountStatus.PENDING: "This account is pending review by Enroute operations.",
}


def _resolve_user(token: str | None, db: Session) -> User | None:
    if token is None:
        return None
    payload = decode_access_token(token)
    if payload is None:
        return None
    user_id = payload.get("sub")
    if user_id is None:
        return None
    return db.query(User).filter(User.id == int(user_id)).first()


def _ensure_active(user: User) -> User:
    """Raise unless the account is ACTIVE. Safe error messages only — no
    internals leaked, and suspended users are not told who reported them."""
    if user.account_status != AccountStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=_STATUS_MESSAGES.get(
                user.account_status, "This account cannot perform this action."
            ),
        )
    return user


# ---------------------------------------------------------------------------
# Public dependency: resolve user from JWT, or None when anonymous/invalid
# (used for public browsing — no status gate, suspended users can still read)
# ---------------------------------------------------------------------------
def get_current_user_optional(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User | None:
    return _resolve_user(token, db)


# ---------------------------------------------------------------------------
# Required dependency: must resolve to an ACTIVE user
# ---------------------------------------------------------------------------
def get_current_user(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User:
    user = _resolve_user(token, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return _ensure_active(user)


# ---------------------------------------------------------------------------
# Role-scoped dependencies (role always comes from the DB row)
# ---------------------------------------------------------------------------
def require_driver(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User:
    user = _resolve_user(token, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    _ensure_active(user)
    if user.role != UserRole.DRIVER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only drivers can perform this action",
        )
    return user


def require_customer(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User:
    user = _resolve_user(token, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    _ensure_active(user)
    if user.role != UserRole.CUSTOMER:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only customers can perform this action",
        )
    return user


def require_admin(
    token: str | None = Depends(oauth2_scheme_optional),
    db: Session = Depends(get_db),
) -> User:
    """ADMIN-only. Roles are never trusted from the client: the check reads
    the database row that the signed JWT resolves to."""
    user = _resolve_user(token, db)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Could not validate credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )
    _ensure_active(user)
    if user.role != UserRole.ADMIN:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator access required",
        )
    return user
