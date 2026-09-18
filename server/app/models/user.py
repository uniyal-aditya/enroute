import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, Enum, Text
from sqlalchemy.orm import relationship

from app.database import Base


class UserRole(str, enum.Enum):
    DRIVER = "DRIVER"
    CUSTOMER = "CUSTOMER"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=False)
    # Nullable since 002: Google sign-in users have no local password.
    password_hash = Column(String(256), nullable=True)
    phone = Column(String(15), nullable=False)

    # OAuth identity (Google). NULL for email+password accounts.
    oauth_provider = Column(String(30), nullable=True)
    oauth_sub = Column(String(64), nullable=True, index=True)
    avatar_url = Column(String(400), nullable=True)

    role = Column(Enum(UserRole), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Extended profile fields (present in migration 001 + 002 for everyone)
    vehicle_number = Column(String(50), nullable=True)
    truck_type = Column(String(100), nullable=True)
    truck_capacity = Column(String(50), nullable=True)
    company_name = Column(String(150), nullable=True)
    bio = Column(Text, nullable=True)

    # A driver can post many route listings; a customer can make many bookings
    route_listings = relationship(
        "RouteListing", back_populates="driver", cascade="all, delete-orphan"
    )
    bookings = relationship(
        "Booking", back_populates="customer", cascade="all, delete-orphan"
    )
