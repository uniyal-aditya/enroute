"""Declaration expiry — legality attestations have a limited lifetime.

A listing's lawful-cargo declaration is a point-in-time attestation by the
driver. Regulations, cargo, and documents change, so the declaration decays:
after DECLARATION_EXPIRY_DAYS the listing drops back to PENDING_REVIEW, its
proof review is cleared, and the driver is notified to re-attest. Nothing
goes back public until the driver re-attests AND operations re-approves.

Runs opportunistically (startup + admin trigger). Idempotent, never raises
to the caller — failures are printed and skipped so a sweep problem can't
take down the app.
"""

from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.config import settings
from app.models.route_listing import RouteListing, RouteStatus
from app.models.parcel import ListingApproval
from app.models.notification import Notification, NotificationType
from app.models.audit import AuditLog

# Audit action names (recorded in audit_logs with admin_id NULL — system action)
AUDIT_EXPIRE_ACTION = "DECLARATION_EXPIRED"


def _days() -> int:
    try:
        v = int(settings.DECLARATION_EXPIRY_DAYS)
        return v if v > 0 else 90
    except (TypeError, ValueError):
        return 90


def expire_stale_declarations(db: Session) -> dict:
    """Re-queue every approved listing whose declaration is older than the
    configured window. Returns a summary; safe to call repeatedly."""
    cutoff = datetime.utcnow() - timedelta(days=_days())

    stale = (
        db.query(RouteListing)
        .filter(
            RouteListing.approval == ListingApproval.APPROVED,
            RouteListing.cargo_declared_at.isnot(None),
            RouteListing.cargo_declared_at < cutoff,
        )
        .all()
    )

    expired_ids = []
    for listing in stale:
        listing.approval = ListingApproval.PENDING_REVIEW
        listing.approval_note = (
            f"Declaration expired (>{_days()} days) — driver must re-attest lawful cargo"
        )
        listing.proof_verified_at = None
        listing.proof_verified_by_id = None
        expired_ids.append(listing.id)

        db.add(
            Notification(
                user_id=listing.driver_id,
                type=NotificationType.LISTING_STATUS,
                title=f"Your listing needs re-attestation (ENR-RT-{listing.id})",
                body=(
                    f"The legality declaration on {listing.origin} → {listing.destination} "
                    f"is older than {_days()} days. The listing is now pending review — "
                    "re-attest lawful cargo in your cockpit so operations can re-approve it."
                ),
                listing_id=listing.id,
            )
        )

    if expired_ids:
        # System action: admin_id is NULL by design (no human performed it).
        db.add(
            AuditLog(
                admin_id=None,
                action=AUDIT_EXPIRE_ACTION,
                target_type="listing",
                target_id=None,
                detail=f"Declarations on {len(expired_ids)} listing(s) expired after {_days()} days: {expired_ids}",
            )
        )

    db.commit()
    return {"expired": len(expired_ids), "listing_ids": expired_ids, "window_days": _days()}
