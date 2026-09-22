import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class ListingApproval(str, enum.Enum):
    """Enroute operations approval for each route listing (separate from the
    driver account review). Unapproved listings are invisible to customers;
    admins approve/reject from the ops panel."""

    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class ParcelVerification(Base):
    """Handoff verification for parcels: a 6-digit code pair generated when a
    booking is confirmed.

    - The PICKUP code authenticates the CUSTOMER → DRIVER handoff: the driver
      enters it to start transit.
    - The DELIVERY code authenticates the DRIVER → RECIPIENT handoff: the
      recipient shows it, the driver enters it to complete delivery.

    Codes are random, stored server-side, and exposed only to the booking's
    customer (never to drivers or admins) while the handoff is unverified.
    They are possession tokens authorizing a physical handoff, not
    user-chosen secrets; verification is constant-time and attempt-capped.
    """

    __tablename__ = "parcel_verifications"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    booking_id = Column(Integer, ForeignKey("bookings.id"), nullable=False, index=True, unique=True)

    pickup_code = Column(String(8), nullable=False)
    delivery_code = Column(String(8), nullable=False)

    # Lifecycle
    pickup_verified_at = Column(DateTime, nullable=True)
    delivery_verified_at = Column(DateTime, nullable=True)
    pickup_attempts = Column(Integer, default=0, nullable=False)
    delivery_attempts = Column(Integer, default=0, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    booking = relationship("Booking", back_populates="parcel_verification")
