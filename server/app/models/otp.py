import enum
from datetime import datetime

from sqlalchemy import Column, Integer, String, DateTime, Boolean, Enum, Index

from app.database import Base


class OtpPurpose(str, enum.Enum):
    LOGIN = "LOGIN"


class OtpCode(Base):
    """Server-side OTP store. Codes are stored HASHED (sha-256 keyed with the
    server secret), expire quickly, and track request/verify counts for
    rate-limiting and brute-force protection. Plaintext codes are never
    persisted, logged, or returned to the client."""

    __tablename__ = "otp_codes"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    phone = Column(String(15), nullable=False, index=True)
    code_hash = Column(String(64), nullable=False)  # sha256 hex digest
    purpose = Column(Enum(OtpPurpose), default=OtpPurpose.LOGIN, nullable=False)

    expires_at = Column(DateTime, nullable=False, index=True)
    consumed = Column(Boolean, default=False, nullable=False)
    verify_attempts = Column(Integer, default=0, nullable=False)

    created_at = Column(DateTime, default=datetime.utcnow, index=True)

    __table_args__ = (
        Index("ix_otp_phone_created", "phone", "created_at"),
    )
