from datetime import datetime, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.dependencies.database import get_db
from app.models.user import User, UserRole, AccountStatus, DriverReviewStatus
from app.models.route_listing import RouteListing, RouteStatus
from app.models.booking import Booking, BookingStatus
from app.models.report import Report, ReportCategory, ReportStatus
from app.models.parcel import ListingApproval
from app.models.notification import Notification, NotificationType
from app.utils.security import hash_password

router = APIRouter(prefix="/api/seed", tags=["Demo Data"])

# Planned departure offsets for the demo corridor list (matched by
# origin + destination so user-created routes are never touched).
DEMO_ROUTE_OFFSETS = {
    ("Dehradun, Uttarakhand", "Connaught Place, New Delhi"): timedelta(days=1, hours=4),
    ("New Delhi, Delhi", "Jaipur, Rajasthan"): timedelta(days=2, hours=2),
    ("Haridwar, Uttarakhand", "Chandigarh"): timedelta(days=3, hours=1),
    ("Rishikesh, Uttarakhand", "New Delhi, Delhi"): timedelta(days=4, hours=3),
    ("Mumbai, Maharashtra", "Pune, Maharashtra"): timedelta(days=2, hours=6),
}


def refresh_stale_demo_departures(db: Session) -> int:
    """Roll demo route departures forward when they fall in the past, so the
    marketplace always shows upcoming trips. Idempotent."""
    now = datetime.utcnow()
    changed = 0
    for route in db.query(RouteListing).all():
        offset = DEMO_ROUTE_OFFSETS.get((route.origin, route.destination))
        if offset is None:
            continue
        if route.departure_date < now:
            route.departure_date = now + offset
            if route.status != RouteStatus.ACTIVE:
                route.status = RouteStatus.ACTIVE
            changed += 1
    if changed:
        db.commit()
    return changed


def seed_database(db: Session):
    existing_driver = db.query(User).filter(User.email == "driver@enroute.com").first()
    if existing_driver:
        route_count = db.query(RouteListing).count()
        if route_count >= 5:
            refreshed = refresh_stale_demo_departures(db)
            # Backfill the shipper cargo declaration for demo bookings created
            # before it existed (idempotent — only touches NULL rows).
            from app.models.booking import Booking as _Booking
            for _b in db.query(_Booking).filter(_Booking.cargo_declared_at.is_(None)).all():
                _b.cargo_declared_at = datetime.utcnow()
            db.commit()
            _seed_security_entities(db)
            if refreshed:
                return {
                    "message": "Demo data refreshed — stale departures rolled forward",
                    "routes_count": route_count,
                    "routes_refreshed": refreshed,
                }
            return {"message": "Demo data already seeded", "routes_count": route_count}

    # ------------------------------------------------------------------
    # 0. ADMIN — provisioned by the system, never by user sign-up
    # ------------------------------------------------------------------
    admin = db.query(User).filter(User.email == "admin@enroute.com").first()
    if not admin:
        admin = User(
            name="Enroute Operations",
            email="admin@enroute.com",
            password_hash=hash_password("Admin123!"),
            phone="9000000000",
            role=UserRole.ADMIN,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
            company_name="Enroute Operations Panel",
        )
        db.add(admin)
        db.flush()

    # ------------------------------------------------------------------
    # 1-4. Demo drivers & customers (approved, ACTIVE, role setup done)
    # ------------------------------------------------------------------
    driver = existing_driver
    if not driver:
        driver = User(
            name="Rajesh Sharma",
            email="driver@enroute.com",
            password_hash=hash_password("Driver123!"),
            phone="9876543210",
            role=UserRole.DRIVER,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
            driver_review=DriverReviewStatus.APPROVED,
            truck_type="Tata 407",
            truck_capacity="2.5 Tons",
        )
        db.add(driver)
        db.flush()

    driver2 = db.query(User).filter(User.email == "vikram.driver@enroute.com").first()
    if not driver2:
        driver2 = User(
            name="Vikram Singh",
            email="vikram.driver@enroute.com",
            password_hash=hash_password("Driver123!"),
            phone="9811223344",
            role=UserRole.DRIVER,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
            driver_review=DriverReviewStatus.APPROVED,
            truck_type="Eicher Pro 2049",
            truck_capacity="3.0 Tons",
        )
        db.add(driver2)
        db.flush()

    customer = db.query(User).filter(User.email == "customer@enroute.com").first()
    if not customer:
        customer = User(
            name="Pooja Verma",
            email="customer@enroute.com",
            password_hash=hash_password("Customer123!"),
            phone="9898765432",
            role=UserRole.CUSTOMER,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
        )
        db.add(customer)
        db.flush()

    customer2 = db.query(User).filter(User.email == "amit.customer@enroute.com").first()
    if not customer2:
        customer2 = User(
            name="Amit Joshi",
            email="amit.customer@enroute.com",
            password_hash=hash_password("Customer123!"),
            phone="9871122334",
            role=UserRole.CUSTOMER,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
        )
        db.add(customer2)
        db.flush()

    # A pending-review driver so the ops panel has a review to action
    pending_driver = db.query(User).filter(User.email == "newdriver@enroute.com").first()
    if not pending_driver:
        pending_driver = User(
            name="Arjun Mehta",
            email="newdriver@enroute.com",
            password_hash=hash_password("Driver123!"),
            phone="9765432109",
            role=UserRole.DRIVER,
            role_setup_completed=True,
            account_status=AccountStatus.PENDING,
            driver_review=DriverReviewStatus.PENDING_REVIEW,
            vehicle_number="UK07-C-4521",
            truck_type="Ashok Leyland Dost",
            truck_capacity="1.2 Tons",
        )
        db.add(pending_driver)
        db.flush()

    now = datetime.utcnow()

    # ------------------------------------------------------------------
    # 5. Routes
    # ------------------------------------------------------------------
    sample_routes = [
        RouteListing(
            driver_id=driver.id,
            origin="Dehradun, Uttarakhand",
            destination="Connaught Place, New Delhi",
            origin_lat=30.3165,
            origin_lng=78.0322,
            dest_lat=28.6139,
            dest_lng=77.2090,
            departure_date=now + timedelta(days=1, hours=4),
            distance_km=248.5,
            truck_type="Tata 407",
            truck_capacity="2.5 Tons",
            available_space="1.2 Tons (~60% space available)",
            rate_per_km=18.5,
            flat_rate=4500.0,
            description="Regular morning run from Dehradun Transport Nagar to Azadpur/Okhla. Secure straps and tarp protection available for packaged cartons or electronics.",
            status=RouteStatus.ACTIVE,
            contact_phone="9876543210",
        ),
        RouteListing(
            driver_id=driver2.id,
            origin="New Delhi, Delhi",
            destination="Jaipur, Rajasthan",
            origin_lat=28.6139,
            origin_lng=77.2090,
            dest_lat=26.9124,
            dest_lng=75.7873,
            departure_date=now + timedelta(days=2, hours=2),
            distance_km=280.0,
            truck_type="Eicher Pro 2049",
            truck_capacity="3.0 Tons",
            available_space="1.8 Tons (half container empty)",
            rate_per_km=22.0,
            flat_rate=5800.0,
            description="Covered container truck heading on NH48 directly to Jaipur VKI Industrial Area. Safe for fragile and high-value cargo.",
            status=RouteStatus.ACTIVE,
            contact_phone="9811223344",
        ),
        RouteListing(
            driver_id=driver.id,
            origin="Haridwar, Uttarakhand",
            destination="Chandigarh",
            origin_lat=29.9457,
            origin_lng=78.1642,
            dest_lat=30.7333,
            dest_lng=76.7794,
            departure_date=now + timedelta(days=3, hours=1),
            distance_km=205.0,
            truck_type="Tata 407",
            truck_capacity="2.5 Tons",
            available_space="800 kg spare capacity",
            rate_per_km=19.0,
            flat_rate=3900.0,
            description="Passing via Roorkee, Ambala to Chandigarh Industrial Area Phase 1. Quick drop-offs along highway accommodated.",
            status=RouteStatus.ACTIVE,
            contact_phone="9876543210",
        ),
        RouteListing(
            driver_id=driver.id,
            origin="Rishikesh, Uttarakhand",
            destination="New Delhi, Delhi",
            origin_lat=30.0869,
            origin_lng=78.2676,
            dest_lat=28.6139,
            dest_lng=77.2090,
            departure_date=now + timedelta(days=4, hours=3),
            distance_km=242.0,
            truck_type="Mahindra Bolero Maxi Truck",
            truck_capacity="1.5 Tons",
            available_space="750 kg free capacity",
            rate_per_km=16.0,
            flat_rate=3800.0,
            description="Direct run carrying Ayurvedic herbal goods. 750 kg capacity free in covered cargo bed.",
            status=RouteStatus.ACTIVE,
            contact_phone="9876543210",
        ),
        RouteListing(
            driver_id=driver2.id,
            origin="Mumbai, Maharashtra",
            destination="Pune, Maharashtra",
            origin_lat=19.0760,
            origin_lng=72.8777,
            dest_lat=18.5204,
            dest_lng=73.8567,
            departure_date=now + timedelta(days=2, hours=6),
            distance_km=152.0,
            truck_type="Eicher Pro 2049",
            truck_capacity="3.0 Tons",
            available_space="1.5 Tons",
            rate_per_km=24.0,
            flat_rate=3600.0,
            description="Expressway route from Navi Mumbai to Hadapsar Pune. Delivery on same day afternoon.",
            status=RouteStatus.ACTIVE,
            contact_phone="9811223344",
        ),
    ]

    for r in sample_routes:
        db.add(r)
    db.flush()

    # ------------------------------------------------------------------
    # 6. Sample bookings for the demo
    # ------------------------------------------------------------------
    booking1 = Booking(
        customer_id=customer.id,
        route_id=sample_routes[0].id,
        pickup_location="Patel Nagar, Dehradun",
        drop_location="Okhla Industrial Area Phase 3, New Delhi",
        goods_description="4 cartons of handmade handloom shawls & woolens (fragile, keep dry)",
        estimated_weight="~95 kg",
        cargo_declared_at=datetime.utcnow(),
        cargo_proof_ref="EWB-DEMO-77124",
        status=BookingStatus.CONFIRMED,
    )
    db.add(booking1)

    booking2 = Booking(
        customer_id=customer.id,
        route_id=sample_routes[1].id,
        pickup_location="Karol Bagh Wholesale Market, New Delhi",
        drop_location="MI Road, Jaipur",
        goods_description="6 boxes of packaged organic spices and herbal tea canisters",
        estimated_weight="~140 kg",
        cargo_declared_at=datetime.utcnow(),
        status=BookingStatus.PENDING,
    )
    db.add(booking2)
    db.flush()

    # ------------------------------------------------------------------
    # 7. A demo report so the ops Reports tab is non-empty and realistic
    # ------------------------------------------------------------------
    db.add(
        Report(
            reporter_id=customer.id,
            reported_user_id=driver2.id,
            booking_id=booking2.id,
            route_id=sample_routes[1].id,
            category=ReportCategory.BOOKING_ISSUE,
            title="Driver unreachable before pickup window",
            description="Listed phone number did not connect during the agreed pickup window for the Delhi–Jaipur spices consignment. Requesting operations to check on the driver.",
            status=ReportStatus.OPEN,
        )
    )

    db.commit()
    return {
        "message": "Demo data successfully seeded for Enroute showcase",
        "admin": "admin@enroute.com / Admin123!",
        "demo_driver": "driver@enroute.com / Driver123!",
        "demo_customer": "customer@enroute.com / Customer123!",
        "pending_review_driver": "newdriver@enroute.com / Driver123!",
        "routes_seeded": len(sample_routes),
    }


def _seed_security_entities(db: Session) -> dict:
    """Idempotently ensure the system-provisioned ADMIN, the pending-review
    demo driver, and one demo report exist — even on databases seeded before
    the security rework. Runs on every startup path through seed_database."""
    created = []

    admin = db.query(User).filter(User.email == "admin@enroute.com").first()
    if not admin:
        admin = User(
            name="Enroute Operations",
            email="admin@enroute.com",
            password_hash=hash_password("Admin123!"),
            phone="9000000000",
            role=UserRole.ADMIN,
            role_setup_completed=True,
            account_status=AccountStatus.ACTIVE,
            company_name="Enroute Operations Panel",
        )
        db.add(admin)
        created.append("admin")

    pending = db.query(User).filter(User.email == "newdriver@enroute.com").first()
    if not pending:
        pending = User(
            name="Arjun Mehta",
            email="newdriver@enroute.com",
            password_hash=hash_password("Driver123!"),
            phone="9765432109",
            role=UserRole.DRIVER,
            role_setup_completed=True,
            account_status=AccountStatus.PENDING,
            driver_review=DriverReviewStatus.PENDING_REVIEW,
            vehicle_number="UK07-C-4521",
            truck_type="Ashok Leyland Dost",
            truck_capacity="1.2 Tons",
        )
        db.add(pending)
        created.append("pending_driver")

    has_report = db.query(Report).count() > 0
    if not has_report:
        customer = db.query(User).filter(User.email == "customer@enroute.com").first()
        route = db.query(RouteListing).filter(
            RouteListing.origin == "New Delhi, Delhi",
            RouteListing.destination == "Jaipur, Rajasthan",
        ).first()
        if customer and route:
            db.add(
                Report(
                    reporter_id=customer.id,
                    reported_user_id=route.driver_id,
                    route_id=route.id,
                    category=ReportCategory.BOOKING_ISSUE,
                    title="Driver unreachable before pickup window",
                    description="Listed phone number did not connect during the agreed pickup window for the Delhi–Jaipur consignment. Requesting operations to check on the driver.",
                    status=ReportStatus.OPEN,
                )
            )
            created.append("demo_report")

    # A matching "received" notification for the demo filer's report, so the
    # My Bookings activity feed reflects the report's real OPEN state.
    demo_report_row = db.query(Report).filter(Report.reporter_id.isnot(None)).first()
    if demo_report_row and (
        db.query(Notification)
        .filter(Notification.report_id == demo_report_row.id)
        .count()
        == 0
    ):
        db.add(
            Notification(
                user_id=demo_report_row.reporter_id,
                type=NotificationType.REPORT_STATUS,
                title="Your report was received",
                body=(
                    f"Thanks for reporting “{demo_report_row.title}”. It is queued "
                    "for Enroute operations review — you'll be notified when its status changes."
                ),
                report_id=demo_report_row.id,
            )
        )
        created.append("demo_report_notification")

    # A matching BOOKING_STATUS notification for the demo customer's most
    # progressed shipment, so the feed shows booking events too (backfilled
    # idempotently; the message reflects the booking's REAL status).
    from app.models.booking import Booking as _Booking, BookingStatus as _BookingStatus

    _demo_active = (
        db.query(_Booking)
        .filter(_Booking.status.in_([_BookingStatus.CONFIRMED, _BookingStatus.IN_TRANSIT]))
        .order_by(_Booking.created_at.asc())
        .first()
    )
    if _demo_active and (
        db.query(Notification)
        .filter(Notification.booking_id == _demo_active.id)
        .count()
        == 0
    ):
        _drv = _demo_active.route.driver if _demo_active.route else None
        _who = _drv.name if _drv else "The operator"
        _corridor = (
            f"{_demo_active.route.origin} → {_demo_active.route.destination}"
            if _demo_active.route
            else "your corridor"
        )
        if _demo_active.status == _BookingStatus.IN_TRANSIT:
            _b_title = f"Your shipment is on the way (ENR-BK-{_demo_active.id})"
            _b_body = (
                f"{_who} verified the pickup code — the consignment on "
                f"{_corridor} is now in transit."
            )
        else:
            _b_title = f"Your booking was accepted (ENR-BK-{_demo_active.id})"
            _b_body = (
                f"{_who} confirmed your request on {_corridor}. "
                "Their contact line is unlocked — coordinate pickup timing directly."
            )
        db.add(
            Notification(
                user_id=_demo_active.customer_id,
                type=NotificationType.BOOKING_STATUS,
                title=_b_title,
                body=_b_body,
                booking_id=_demo_active.id,
            )
        )
        created.append("demo_booking_notification")

    # Driver-side symmetry: a BOOKING_REQUEST item for the driver who owns the
    # route of a demo PENDING booking (what their cockpit feed would show if
    # the request had just landed), and a REPORT_STATUS item for the demo
    # report's named driver. Both idempotent per target row.
    _demo_pending = (
        db.query(_Booking)
        .filter(_Booking.status == _BookingStatus.PENDING)
        .order_by(_Booking.created_at.asc())
        .first()
    )
    if (
        _demo_pending
        and _demo_pending.route is not None
        and db.query(Notification)
        .filter(
            Notification.booking_id == _demo_pending.id,
            Notification.type == "BOOKING_REQUEST",
        )
        .count()
        == 0
    ):
        _req_driver = _demo_pending.route.driver
        if _req_driver is not None:
            db.add(
                Notification(
                    user_id=_req_driver.id,
                    type=NotificationType.BOOKING_REQUEST,
                    title=f"New booking request (ENR-BK-{_demo_pending.id})",
                    body=(
                        f"{_demo_pending.customer.name if _demo_pending.customer else 'A shipper'} "
                        f"requested space on {_demo_pending.route.origin} → "
                        f"{_demo_pending.route.destination} ({_demo_pending.estimated_weight}). "
                        "Review it in the Bookings tab — accepting unlocks their contact line."
                    ),
                    booking_id=_demo_pending.id,
                )
            )
            created.append(f"demo_booking_request_notification:{_demo_pending.id}")

    from app.models.report import Report as _Report

    _demo_named = (
        db.query(_Report)
        .filter(_Report.reported_user_id.isnot(None))
        .order_by(_Report.id.asc())
        .first()
    )
    if (
        _demo_named
        and db.query(Notification)
        .filter(
            Notification.report_id == _demo_named.id,
            Notification.user_id == _demo_named.reported_user_id,
        )
        .count()
        == 0
    ):
        db.add(
            Notification(
                user_id=_demo_named.reported_user_id,
                type=NotificationType.REPORT_STATUS,
                title=f"A report was filed naming you (#{_demo_named.id})",
                body=(
                    "A customer or operator filed a report that names your "
                    "account. Enroute operations will review it — your side of "
                    "the story matters and is part of the review."
                ),
                report_id=_demo_named.id,
            )
        )
        created.append(f"demo_report_subject_notification:{_demo_named.id}")

    # A matching LISTING_STATUS notification for the demo drivers' live
    # listings (idempotent per listing), so their feed reflects reality.
    from app.models.route_listing import RouteListing as _RL, ListingApproval as _LA

    for _rl in (
        db.query(_RL)
        .filter(_RL.approval == _LA.APPROVED)
        .order_by(_RL.id.asc())
        .limit(6)
        .all()
    ):
        if (
            db.query(Notification)
            .filter(Notification.listing_id == _rl.id)
            .count()
            == 0
        ):
            db.add(
                Notification(
                    user_id=_rl.driver_id,
                    type=NotificationType.LISTING_STATUS,
                    title=f"Your listing is live (ENR-RT-{_rl.id})",
                    body=(
                        f"Operations approved {_rl.origin} → {_rl.destination} after "
                        "reviewing your legality declaration and proof. It is now "
                        "visible to customers on the marketplace."
                    ),
                    listing_id=_rl.id,
                )
            )
            created.append(f"demo_listing_notification:{_rl.id}")

    # Approve the two seeded demo drivers if they predate the review flow
    for email in ("driver@enroute.com", "vikram.driver@enroute.com"):
        d = db.query(User).filter(User.email == email).first()
        if d and d.driver_review is None:
            d.driver_review = DriverReviewStatus.APPROVED
            created.append(f"approved:{email}")

    # Seeded demo accounts predate the role-setup gate; their roles ARE set,
    # so mark the flag for coherence (trust summary shows it honestly).
    for email in (
        "driver@enroute.com",
        "vikram.driver@enroute.com",
        "customer@enroute.com",
        "amit.customer@enroute.com",
        "newdriver@enroute.com",
    ):
        u = db.query(User).filter(User.email == email).first()
        if u and not u.role_setup_completed:
            u.role_setup_completed = True
            created.append(f"role-setup:{email}")

    # Approve the seeded demo listings if they predate listing approval.
    # NEVER re-approve listings that were deliberately re-queued (expired
    # declaration, admin re-queue) — those carry an approval_note; re-approving
    # them here would fight the expiry sweep on every startup.
    for (origin, destination) in DEMO_ROUTE_OFFSETS:
        r = db.query(RouteListing).filter(
            RouteListing.origin == origin,
            RouteListing.destination == destination,
        ).first()
        if r and (
            r.approval is None
            or (r.approval == ListingApproval.PENDING_REVIEW and not r.approval_note)
        ):
            r.approval = ListingApproval.APPROVED
            created.append(f"listing-approved:{r.id}")
        if r and r.cargo_declared_at is None:
            # Demo data backfill: only for rows that NEVER had a declaration.
            # A row with a declaration but no proof review is post-expiry or
            # awaiting re-review — leave it for the real workflow.
            r.cargo_declared_at = r.created_at
            r.proof_verified_at = r.proof_verified_at or (r.reviewed_at or datetime.utcnow())
            created.append(f"listing-legality-backfilled:{r.id}")

    if created:
        db.commit()
    return {"created": created}


@router.post("/", tags=["Demo Data"])
def seed_endpoint(db: Session = Depends(get_db)):
    result = seed_database(db)
    _seed_security_entities(db)
    return result
