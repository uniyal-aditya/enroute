import secrets
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload

from app.dependencies.database import get_db
from app.dependencies.auth import require_customer, require_driver, get_current_user
from app.models.booking import Booking, BookingStatus, LEGAL_TRANSITIONS
from app.models.parcel import ParcelVerification
from app.models.route_listing import RouteListing, RouteStatus
from app.models.audit import AuditLog
from app.models.notification import Notification, NotificationType
from app.models.outbound import OutboundChannel
from app.models.user import User
from app.utils.messaging import dispatch_message


def _notify_customer(
    db: Session, booking: Booking, title: str, body: str
) -> None:
    """Push an in-app notification to the booking's customer. Self-action is
    impossible (only the route's driver reaches these paths), so no guard is
    needed beyond the recipient being the booking's own customer."""
    if booking.customer_id is None:
        return
    db.add(
        Notification(
            user_id=booking.customer_id,
            type=NotificationType.BOOKING_STATUS,
            title=title,
            body=body,
            booking_id=booking.id,
        )
    )


def _email_customer(db: Session, booking: Booking, *, accepted: bool) -> None:
    """Compose + dispatch an out-of-app email to the booking's customer when
    the driver accepts or declines their request, via the existing outbound
    pipeline (real SMTP when configured; otherwise an honest PENDING outbox
    row). Never raises — delivery problems land in the row's provider_detail
    and must not break the driver's action."""
    customer = booking.customer
    if customer is None:
        return
    ref = f"ENR-BK-{booking.id}"
    if accepted:
        subject = f"Enroute — your booking {ref} was accepted"
        lines = [
            f"Hello {customer.name},",
            "",
            f"Good news — {booking.route.driver.name} accepted your booking request "
            f"on {booking.route.origin} → {booking.route.destination}.",
            "",
            "Your 6-digit pickup and delivery verification codes are now visible in the "
            "app under My Bookings. Share the pickup code with the driver only at the "
            "loading point to start transit.",
            "",
            "— Enroute",
        ]
    else:
        subject = f"Enroute — your booking {ref} was declined"
        lines = [
            f"Hello {customer.name},",
            "",
            f"{booking.route.driver.name} could not take your request on "
            f"{booking.route.origin} → {booking.route.destination}.",
            "",
            "You can request another listed operator on the same corridor from the app.",
            "",
            "— Enroute",
        ]
    dispatch_message(
        db,
        user=customer,
        channel=OutboundChannel.EMAIL,
        subject=subject,
        body="\n".join(lines),
        related_type="BOOKING",
        related_id=booking.id,
    )
from app.schemas.booking import BookingCreate, BookingStatusUpdate, BookingOut, HandoffCodePayload

router = APIRouter(prefix="/api/bookings", tags=["Bookings"])

CODE_MAX_ATTEMPTS = 5  # per code; after that the code is dead and support must reissue


def _generate_code() -> str:
    return "".join(secrets.choice("0123456789") for _ in range(6))


def _load_booking(db: Session, booking_id: int) -> Booking:
    return (
        db.query(Booking)
        .options(
            joinedload(Booking.route).joinedload(RouteListing.driver),
            joinedload(Booking.customer),
        )
        .filter(Booking.id == booking_id)
        .first()
    )


def _serialize_for(
    booking: Booking,
    viewer: User,
    *,
    contact_phone: str | None = None,
    customer_phone: str | None = None,
) -> BookingOut:
    out = BookingOut.model_validate(booking)
    if out.route:
        # Driver contact is hidden from public data; owner sees theirs
        is_route_owner = viewer.id == booking.route.driver_id
        out.route.contact_phone = booking.route.contact_phone if is_route_owner else None
    is_customer = viewer.id == booking.customer_id
    is_driver = booking.route is not None and viewer.id == booking.route.driver_id

    # Contact unlock: customer gets the driver's number once confirmed+
    if is_customer and booking.status in (
        BookingStatus.CONFIRMED,
        BookingStatus.IN_TRANSIT,
        BookingStatus.COMPLETED,
    ):
        out.contact_phone = booking.route.contact_phone if booking.route else None
    if is_driver:
        out.customer_phone = booking.customer.phone if booking.customer else None
        # Note: cargo_proof_ref is intentionally serialized for every viewer
        # of a booking record — that is only ever the booking's own customer,
        # the assigned route driver, or an admin on the cancel path.

    # Parcel codes are shown ONLY to the booking's customer, only while the
    # corresponding handoff is still unverified.
    pv = booking.parcel_verification
    if is_customer and pv is not None:
        out.pickup_code = None if pv.pickup_verified_at else pv.pickup_code
        out.delivery_code = None if pv.delivery_verified_at else pv.delivery_code
    return out


@router.post("/", response_model=BookingOut, status_code=status.HTTP_201_CREATED)
def create_booking(
    payload: BookingCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_customer),
):
    route = db.query(RouteListing).filter(RouteListing.id == payload.route_id).first()
    if not route:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Route not found")
    if route.status != RouteStatus.ACTIVE:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This route is no longer accepting booking requests",
        )

    if route.driver_id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot book space on your own listed route",
        )

    existing = (
        db.query(Booking)
        .filter(
            Booking.customer_id == current_user.id,
            Booking.route_id == payload.route_id,
            Booking.status.in_([BookingStatus.PENDING, BookingStatus.CONFIRMED]),
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You already have an active ({existing.status.value.lower()}) request on this route",
        )

    # Shipper's lawful-cargo attestation is mandatory (mirror of the driver's
    # listing declaration). The timestamp records WHO attested (the booking's
    # customer) and WHEN — the driver reviews it before accepting.
    if not payload.cargo_declared:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You must declare that the cargo is lawful before requesting this booking",
        )

    booking = Booking(
        customer_id=current_user.id,
        route_id=payload.route_id,
        pickup_location=payload.pickup_location.strip(),
        drop_location=payload.drop_location.strip(),
        goods_description=payload.goods_description.strip(),
        estimated_weight=payload.estimated_weight.strip(),
        cargo_declared_at=datetime.utcnow(),
        cargo_proof_ref=(payload.cargo_proof_ref or "").strip() or None,
        status=BookingStatus.PENDING,
    )
    db.add(booking)
    db.commit()

    # Compliance trail: the shipper's attestation is an auditable event,
    # tied to the requesting user as the acting principal.
    db.add(
        AuditLog(
            admin_id=current_user.id,
            action="SHIPPER_DECLARATION_RECORDED",
            target_type="booking",
            target_id=booking.id,
            detail=f"Shipper attested lawful cargo on booking #{booking.id} "
            f"(route #{payload.route_id})"
            + (f" · doc ref: {booking.cargo_proof_ref}" if booking.cargo_proof_ref else ""),
        )
    )
    # The route's driver gets an in-app "new booking request" item so the
    # cockpit stays symmetric with the customer's activity feed — they learn
    # about the request without polling the bookings tab.
    db.add(
        Notification(
            user_id=route.driver_id,
            type=NotificationType.BOOKING_REQUEST,
            title=f"New booking request (ENR-BK-{booking.id})",
            body=(
                f"{current_user.name} requested space on {route.origin} → "
                f"{route.destination} ({booking.estimated_weight}). "
                "Review it in the Bookings tab — accepting unlocks their contact line."
            ),
            booking_id=booking.id,
        )
    )
    db.commit()

    return _serialize_for(_load_booking(db, booking.id), current_user)


@router.get("/my-bookings", response_model=list[BookingOut])
def my_bookings(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_customer),
):
    bookings = (
        db.query(Booking)
        .options(
            joinedload(Booking.route).joinedload(RouteListing.driver),
            joinedload(Booking.customer),
        )
        .filter(Booking.customer_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    return [_serialize_for(b, current_user) for b in bookings]


@router.get("/driver-requests", response_model=list[BookingOut])
def driver_requests(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    """All booking requests made against routes posted by this driver.
    Drivers never see the parcel codes — those belong to the customer."""
    bookings = (
        db.query(Booking)
        .join(RouteListing, Booking.route_id == RouteListing.id)
        .options(
            joinedload(Booking.route).joinedload(RouteListing.driver),
            joinedload(Booking.customer),
        )
        .filter(RouteListing.driver_id == current_user.id)
        .order_by(Booking.created_at.desc())
        .all()
    )
    return [_serialize_for(b, current_user) for b in bookings]


def _require_parcel(booking: Booking) -> ParcelVerification:
    pv = booking.parcel_verification
    if pv is None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="No parcel verification exists for this booking. Contact support.",
        )
    return pv


def _check_code(pv: ParcelVerification, which: str, submitted: str, db: Session) -> None:
    """Shared verify: attempt-capped, constant-time compare. These are random
    possession codes (not user-chosen secrets), stored server-side and shown
    only to the booking's customer."""
    code = pv.pickup_code if which == "pickup" else pv.delivery_code
    attempts = pv.pickup_attempts if which == "pickup" else pv.delivery_attempts

    if attempts >= CODE_MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many incorrect attempts for this code. Contact Enroute support to reissue it.",
        )

    if not secrets.compare_digest(submitted, code):
        if which == "pickup":
            pv.pickup_attempts += 1
        else:
            pv.delivery_attempts += 1
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect code. Ask the shipper for the correct one.",
        )


@router.put("/{booking_id}/status", response_model=BookingOut)
@router.patch("/{booking_id}/status", response_model=BookingOut)
def update_booking_status(
    booking_id: int,
    payload: BookingStatusUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    booking = _load_booking(db, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.route.driver_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage booking requests on your own routes",
        )

    if payload.status not in LEGAL_TRANSITIONS.get(booking.status, set()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot move booking from {booking.status.value} to {payload.status.value}",
        )

    # Parcel handoff verification gates:
    #   CONFIRMED → IN_TRANSIT requires the customer's PICKUP code
    #   IN_TRANSIT → COMPLETED requires the recipient's DELIVERY code
    if payload.status == BookingStatus.CONFIRMED:
        # Confirmed bookings get a parcel verification pair (idempotent)
        if booking.parcel_verification is None:
            db.add(ParcelVerification(booking_id=booking.id, pickup_code=_generate_code(), delivery_code=_generate_code()))
            db.flush()
    elif payload.status == BookingStatus.IN_TRANSIT:
        pv = _require_parcel(booking)
        if not payload.handoff_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Enter the pickup code shown by the shipper to start transit.",
            )
        _check_code(pv, "pickup", payload.handoff_code.strip(), db)
        pv.pickup_verified_at = datetime.utcnow()
    elif payload.status == BookingStatus.COMPLETED:
        pv = _require_parcel(booking)
        if not payload.handoff_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Enter the delivery code shown by the recipient to complete delivery.",
            )
        _check_code(pv, "delivery", payload.handoff_code.strip(), db)
        pv.delivery_verified_at = datetime.utcnow()

    booking.status = payload.status

    # Notify the customer when the driver acts on their request or the
    # shipment advances (accept / decline / in transit / delivered).
    if payload.status == BookingStatus.CONFIRMED:
        _notify_customer(
            db, booking,
            f"Your booking was accepted (ENR-BK-{booking.id})",
            f"{current_user.name} confirmed your request on "
            f"{booking.route.origin} → {booking.route.destination}. "
            "Their contact line is unlocked — coordinate pickup timing directly.",
        )
        _email_customer(db, booking, accepted=True)
    elif payload.status == BookingStatus.REJECTED:
        _notify_customer(
            db, booking,
            f"Your booking was declined (ENR-BK-{booking.id})",
            f"{current_user.name} could not take your request on "
            f"{booking.route.origin} → {booking.route.destination}. "
            "You can request another listed operator on the same corridor.",
        )
        _email_customer(db, booking, accepted=False)
    elif payload.status == BookingStatus.IN_TRANSIT:
        _notify_customer(
            db, booking,
            f"Your shipment is on the way (ENR-BK-{booking.id})",
            f"{current_user.name} verified the pickup code — the consignment "
            f"is now in transit on {booking.route.origin} → {booking.route.destination}.",
        )
    elif payload.status == BookingStatus.COMPLETED:
        _notify_customer(
            db, booking,
            f"Your shipment was delivered (ENR-BK-{booking.id})",
            f"Delivery code verified — the consignment on "
            f"{booking.route.origin} → {booking.route.destination} is complete. "
            "You can review the operator from your bookings.",
        )

    db.commit()

    return _serialize_for(_load_booking(db, booking.id), current_user)


@router.post("/{booking_id}/verify-pickup", response_model=BookingOut)
def verify_pickup(
    booking_id: int,
    payload: HandoffCodePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    """Dedicated pickup-handoff endpoint: driver enters the customer's 6-digit
    code to confirm the parcel is on the truck (CONFIRMED → IN_TRANSIT)."""
    booking = _load_booking(db, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.route.driver_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage booking requests on your own routes",
        )
    if booking.status != BookingStatus.CONFIRMED:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Pickup verification applies to confirmed bookings (current: {booking.status.value})",
        )

    pv = _require_parcel(booking)
    _check_code(pv, "pickup", payload.code.strip(), db)
    pv.pickup_verified_at = datetime.utcnow()
    booking.status = BookingStatus.IN_TRANSIT

    _notify_customer(
        db, booking,
        f"Your shipment is on the way (ENR-BK-{booking.id})",
        f"{current_user.name} verified the pickup code — the consignment "
        f"is now in transit on {booking.route.origin} → {booking.route.destination}.",
    )
    db.commit()

    return _serialize_for(_load_booking(db, booking.id), current_user)


@router.post("/{booking_id}/verify-delivery", response_model=BookingOut)
def verify_delivery(
    booking_id: int,
    payload: HandoffCodePayload,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_driver),
):
    """Delivery handoff: driver enters the recipient's 6-digit delivery code
    to mark the consignment COMPLETED (IN_TRANSIT → COMPLETED)."""
    booking = _load_booking(db, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")
    if booking.route.driver_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only manage booking requests on your own routes",
        )
    if booking.status != BookingStatus.IN_TRANSIT:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Delivery verification applies to in-transit bookings (current: {booking.status.value})",
        )

    pv = _require_parcel(booking)
    _check_code(pv, "delivery", payload.code.strip(), db)
    pv.delivery_verified_at = datetime.utcnow()
    booking.status = BookingStatus.COMPLETED

    _notify_customer(
        db, booking,
        f"Your shipment was delivered (ENR-BK-{booking.id})",
        f"Delivery code verified — the consignment on "
        f"{booking.route.origin} → {booking.route.destination} is complete. "
        "You can review the operator from your bookings.",
    )
    db.commit()

    return _serialize_for(_load_booking(db, booking.id), current_user)


@router.post("/{booking_id}/cancel", response_model=BookingOut)
@router.put("/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(
    booking_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Allows a customer to cancel their pending booking or a driver to cancel a booking."""
    booking = _load_booking(db, booking_id)
    if not booking:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Booking not found")

    is_customer_owner = booking.customer_id == current_user.id
    is_driver_owner = booking.route.driver_id == current_user.id
    is_admin = current_user.role.value == "ADMIN"

    if not (is_customer_owner or is_driver_owner or is_admin):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to cancel this booking",
        )

    booking.status = BookingStatus.CANCELLED
    db.commit()
    return _serialize_for(_load_booking(db, booking.id), current_user)
