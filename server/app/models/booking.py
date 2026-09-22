import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, Enum, ForeignKey, Index
from sqlalchemy.orm import relationship

from app.database import Base


class BookingStatus(str, enum.Enum):
    PENDING = "PENDING"
    CONFIRMED = "CONFIRMED"
    IN_TRANSIT = "IN_TRANSIT"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"


# Legal forward transitions for the shipment lifecycle. Drivers advance
# confirmed consignments toward delivery; REJECTED/CANCELLED are terminal.
LEGAL_TRANSITIONS = {
    BookingStatus.PENDING: {BookingStatus.CONFIRMED, BookingStatus.REJECTED, BookingStatus.CANCELLED},
    BookingStatus.CONFIRMED: {BookingStatus.IN_TRANSIT, BookingStatus.CANCELLED},
    BookingStatus.IN_TRANSIT: {BookingStatus.COMPLETED},
    BookingStatus.REJECTED: set(),
    BookingStatus.CANCELLED: set(),
    BookingStatus.COMPLETED: set(),
}


class Booking(Base):
    __tablename__ = "bookings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    customer_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)
    route_id = Column(Integer, ForeignKey("route_listings.id"), nullable=False, index=True)

    pickup_location = Column(String(200), nullable=False)
    drop_location = Column(String(200), nullable=False)
    goods_description = Column(String(500), nullable=False)
    estimated_weight = Column(String(50), nullable=False)

    # Customer's lawful-cargo attestation (mirrors the driver's listing
    # declaration). Recorded per booking so the driver reviews the declared
    # cargo BEFORE accepting, and the attestation is auditable afterwards.
    cargo_declared_at = Column(DateTime, nullable=True, index=True)
    cargo_proof_ref = Column(String(120), nullable=True)

    status = Column(Enum(BookingStatus), default=BookingStatus.PENDING, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    customer = relationship("User", back_populates="bookings")
    route = relationship("RouteListing", back_populates="bookings")
    parcel_verification = relationship(
        "ParcelVerification", back_populates="booking", uselist=False, cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_booking_customer_route", "customer_id", "route_id"),
    )
