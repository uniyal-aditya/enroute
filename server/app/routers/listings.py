from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.dependencies.database import get_db
from app.dependencies.auth import get_current_user_optional, require_driver
from app.models.route_listing import RouteListing, RouteStatus
from app.models.parcel import ListingApproval
from app.models.booking import Booking, BookingStatus
from app.models.user import User, AccountStatus, DriverReviewStatus
from app.models.audit import AuditLog
from app.schemas.listing import RouteListingCreate, RouteListingUpdate, RouteListingOut
from app.config import settings

router = APIRouter(prefix="/api/routes", tags=["Routes"])


def _audit_event(db: Session, actor: User | None, action: str, target_type: str, target_id: int | None, detail: str) -> None:
    """Append a compliance-trail row. `actor` is the driver for attestations
    they performed; NULL marks SYSTEM actions (edits auto-stamped by the
    server so the re-attestation cannot be skipped)."""
    db.add(
        AuditLog(
            admin_id=actor.id if actor else None,
            action=action,
            target_type=target_type,
            target_id=target_id,
            detail=detail,
        )
    )


def _declaration_expired(listing: RouteListing) -> bool:
    """True when the listing's lawful-cargo attestation is older than the
    configured window (and the listing is awaiting re-attestation)."""
    if listing.cargo_declared_at is None:
        return False
    age_days = (datetime.utcnow() - listing.cargo_declared_at).days
    return age_days >= settings.DECLARATION_EXPIRY_DAYS


def _serialize(listing: RouteListing, viewer: User | None) -> RouteListingOut:
    """Owner sees their own contact number; public browsing has it hidden."""
    out = RouteListingOut.model_validate(listing)
    is_owner = viewer is not None and viewer.id == listing.driver_id
    out.contact_phone = listing.contact_phone if is_owner else None
    return out


@router.post("/", response_model=RouteListingOut, status_code=status.HTTP_201_CREATED)
def create_listing(
    payload: RouteListingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    # Legality declaration is mandatory: a listing cannot exist without the
    # driver's explicit attestation that all cargo on the route is lawful.
    if not payload.cargo_declared:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must confirm the lawful-cargo declaration to publish a route",
        )

    data = payload.model_dump()
    data.pop("cargo_declared", None)
    proof_ref = (data.pop("proof_ref", None) or None)
    listing = RouteListing(**data, driver_id=current_user.id)
    listing.cargo_declared_at = datetime.utcnow()
    listing.proof_ref = proof_ref.strip() if proof_ref else None
    # New listings await an Enroute operations approval before going public
    listing.approval = ListingApproval.PENDING_REVIEW
    db.add(listing)
    db.commit()
    db.refresh(listing)

    # Compliance trail: the driver's attestation is an auditable event.
    _audit_event(
        db,
        actor=current_user,
        action="DECLARATION_CREATED",
        target_type="listing",
        target_id=listing.id,
        detail=f"Driver attested lawful cargo on listing #{listing.id} "
        f"({listing.origin} → {listing.destination})",
    )
    db.commit()

    return _serialize(listing, current_user)


@router.get("/", response_model=list[RouteListingOut])
def browse_listings(
    origin: str | None = None,
    destination: str | None = None,
    truck_type: str | None = None,
    max_rate: float | None = Query(default=None, ge=0),
    departure_after: datetime | None = None,
    status_filter: RouteStatus = RouteStatus.ACTIVE,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
):
    """Browse and filter routes. Defaults to ACTIVE listings.

    Trust filter: only listings from ACTIVE, review-APPROVED drivers are
    public. Unapproved or suspended operators' listings stay invisible to
    the marketplace (the driver still sees their own rows in my-listings)."""
    query = (
        db.query(RouteListing)
        .options(joinedload(RouteListing.driver))
        .join(User, RouteListing.driver_id == User.id)
        .filter(
            User.account_status == AccountStatus.ACTIVE,
            User.driver_review == DriverReviewStatus.APPROVED,
            RouteListing.approval == ListingApproval.APPROVED,
        )
    )

    if status_filter:
        query = query.filter(RouteListing.status == status_filter)
    if origin and origin.strip():
        query = query.filter(RouteListing.origin.ilike(f"%{origin.strip()}%"))
    if destination and destination.strip():
        query = query.filter(RouteListing.destination.ilike(f"%{destination.strip()}%"))
    if truck_type and truck_type.strip():
        query = query.filter(RouteListing.truck_type.ilike(f"%{truck_type.strip()}%"))
    if max_rate is not None:
        query = query.filter(RouteListing.rate_per_km <= max_rate)
    if departure_after:
        query = query.filter(RouteListing.departure_date >= departure_after)

    listings = query.order_by(RouteListing.departure_date.asc()).all()
    return [_serialize(l, current_user) for l in listings]


@router.get("/my-listings", response_model=list[RouteListingOut])
def my_listings(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    listings = (
        db.query(RouteListing)
        .options(joinedload(RouteListing.driver))
        .filter(RouteListing.driver_id == current_user.id)
        .order_by(RouteListing.created_at.desc())
        .all()
    )
    return [_serialize(l, current_user) for l in listings]


@router.get("/{listing_id}", response_model=RouteListingOut)
def get_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
):
    listing = (
        db.query(RouteListing)
        .options(joinedload(RouteListing.driver))
        .filter(RouteListing.id == listing_id)
        .first()
    )
    if not listing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    return _serialize(listing, current_user)


def _get_owned_listing(listing_id: int, db: Session, current_user: User) -> RouteListing:
    listing = db.query(RouteListing).filter(RouteListing.id == listing_id).first()
    if not listing:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    if listing.driver_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only modify your own listings",
        )
    return listing


# Fields a driver may change without restarting the approval process
_EDITABLE_FIELDS = {
    "origin",
    "destination",
    "origin_lat",
    "origin_lng",
    "dest_lat",
    "dest_lng",
    "departure_date",
    "distance_km",
    "truck_type",
    "truck_capacity",
    "available_space",
    "rate_per_km",
    "flat_rate",
    "description",
    "contact_phone",
}


def _apply_driver_update(db: Session, listing: RouteListing, payload: RouteListingUpdate) -> None:
    """Apply a driver's edit. Any substantive change to an APPROVED listing
    resets it to PENDING_REVIEW so operations re-checks what changed; REJECTED
    listings must be edited into shape before ops re-reviews them."""
    changed = payload.model_dump(exclude_unset=True)
    touches_reviewed_content = any(k in changed and changed[k] is not None for k in _EDITABLE_FIELDS)

    # Content edits require the driver to re-attest the lawful-cargo
    # declaration (the attestation is per listing version, not forever).
    if touches_reviewed_content and payload.cargo_declared is not True:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Re-confirm the lawful-cargo declaration to apply these changes",
        )

    for field, value in changed.items():
        if value is not None and field in _EDITABLE_FIELDS:
            setattr(listing, field, value)

    if payload.proof_ref is not None:
        listing.proof_ref = payload.proof_ref.strip() or None

    if touches_reviewed_content:
        # The declaration covers the new content; timestamp the re-attestation.
        listing.cargo_declared_at = datetime.utcnow()
        if listing.approval == ListingApproval.APPROVED:
            listing.approval = ListingApproval.PENDING_REVIEW
            listing.approval_note = None
            listing.reviewed_at = None
            listing.reviewed_by_id = None
        # Any edit invalidates a previous proof review — ops must look again.
        listing.proof_verified_at = None
        listing.proof_verified_by_id = None
        _audit_event(
            db,
            actor=None,
            action="DECLARATION_REATTESTED",
            target_type="listing",
            target_id=listing.id,
            detail=f"Driver re-attested lawful cargo after editing listing #{listing.id}; "
            "listing re-queued for review",
        )


@router.put("/{listing_id}", response_model=RouteListingOut)
def update_listing(
    listing_id: int,
    payload: RouteListingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    listing = _get_owned_listing(listing_id, db, current_user)
    _apply_driver_update(db, listing, payload)
    db.commit()
    db.refresh(listing)
    return _serialize(listing, current_user)


@router.post("/my-listings/{listing_id}/re-attest", response_model=RouteListingOut)
def reattest_declaration(
    listing_id: int,
    payload: RouteListingUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    """Re-attest the lawful-cargo declaration after expiry (or an admin
    re-queue). Requires a fresh declaration + optional updated proof ref,
    then puts the listing back into the operations review queue — it does
    NOT go public until re-approved."""
    listing = _get_owned_listing(listing_id, db, current_user)
    if not payload.cargo_declared:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must confirm the lawful-cargo declaration to re-attest",
        )
    listing.cargo_declared_at = datetime.utcnow()
    if payload.proof_ref is not None:
        listing.proof_ref = payload.proof_ref.strip() or None
    listing.approval = ListingApproval.PENDING_REVIEW
    listing.approval_note = None
    db.commit()
    db.refresh(listing)

    _audit_event(
        db,
        actor=current_user,
        action="DECLARATION_REATTESTED",
        target_type="listing",
        target_id=listing.id,
        detail=f"Driver re-attested lawful cargo on listing #{listing.id} "
        f"({listing.origin} → {listing.destination}); awaiting re-approval",
    )
    db.commit()

    return _serialize(listing, current_user)


@router.delete("/{listing_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_listing(
    listing_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    listing = _get_owned_listing(listing_id, db, current_user)
    # Soft delete by marking route cancelled
    listing.status = RouteStatus.CANCELLED

    # Cancel pending bookings
    db.query(Booking).filter(
        Booking.route_id == listing_id,
        Booking.status == BookingStatus.PENDING,
    ).update({Booking.status: BookingStatus.CANCELLED})

    db.commit()
    return None
