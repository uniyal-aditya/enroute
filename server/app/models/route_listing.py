import enum
from datetime import datetime

from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    DateTime,
    Enum,
    Text,
    ForeignKey,
    Index,
)
from sqlalchemy.orm import relationship

from app.database import Base


class ListingApproval(str, enum.Enum):
    """Enroute operations approval per listing (approval flow kept here for
    convenience; the canonical definition lives in app.models.parcel)."""

    PENDING_REVIEW = "PENDING_REVIEW"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class RouteStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class RouteListing(Base):
    __tablename__ = "route_listings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    driver_id = Column(Integer, ForeignKey("users.id"), nullable=False, index=True)

    origin = Column(String(200), nullable=False, index=True)
    destination = Column(String(200), nullable=False, index=True)
    origin_lat = Column(Float, nullable=False)
    origin_lng = Column(Float, nullable=False)
    dest_lat = Column(Float, nullable=False)
    dest_lng = Column(Float, nullable=False)

    departure_date = Column(DateTime, nullable=False, index=True)
    distance_km = Column(Float, nullable=False)

    truck_type = Column(String(50), nullable=False)
    truck_capacity = Column(String(50), nullable=False)
    available_space = Column(String(100), nullable=False)

    rate_per_km = Column(Float, nullable=False)
    flat_rate = Column(Float, nullable=True)
    description = Column(Text, nullable=True)

    status = Column(Enum(RouteStatus), default=RouteStatus.ACTIVE, nullable=False, index=True)
    # Operations approval: only APPROVED listings appear on the marketplace
    approval = Column(
        Enum(ListingApproval), default=ListingApproval.PENDING_REVIEW, nullable=False, index=True
    )
    approval_note = Column(String(500), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    reviewed_by_id = Column(Integer, nullable=True)

    # Legality declaration (driver's own signed undertaking, required to
    # create a listing): timestamp records when THIS driver attested that
    # all cargo on the route is lawful and properly documented.
    cargo_declared_at = Column(DateTime, nullable=True)
    # Optional proof reference (transport license / permit / waybill number)
    # submitted with the listing for operations review.
    proof_ref = Column(String(120), nullable=True)
    # Records the human proof review an admin performed before approving.
    proof_verified_at = Column(DateTime, nullable=True)
    proof_verified_by_id = Column(Integer, nullable=True)

    contact_phone = Column(String(15), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    driver = relationship("User", back_populates="route_listings")
    bookings = relationship(
        "Booking", back_populates="route", cascade="all, delete-orphan"
    )

    __table_args__ = (
        Index("ix_route_origin_dest", "origin", "destination"),
    )
