from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, field_validator

from app.models.booking import BookingStatus
from app.schemas.listing import RouteListingOut
from app.schemas.user import UserOut


class BookingCreate(BaseModel):
    route_id: int
    pickup_location: str = Field(min_length=1, max_length=200)
    drop_location: str = Field(min_length=1, max_length=200)
    goods_description: str = Field(min_length=1, max_length=500)
    estimated_weight: str = Field(min_length=1, max_length=50)
    # The shipper must explicitly attest lawful cargo (same pattern as the
    # driver's listing declaration). The API rejects undeclared requests.
    cargo_declared: bool
    # Optional document reference (invoice / e-way bill / permit), shown to
    # the assigned driver and to operations — never to other customers.
    cargo_proof_ref: str | None = Field(default=None, max_length=120)


class BookingStatusUpdate(BaseModel):
    status: BookingStatus
    # Required when transitioning CONFIRMED→IN_TRANSIT (customer's pickup
    # code) or IN_TRANSIT→COMPLETED (recipient's delivery code).
    handoff_code: str | None = Field(default=None, min_length=4, max_length=8)

    @field_validator("handoff_code", mode="before")
    @classmethod
    def clean_code(cls, v):
        return v.strip() if isinstance(v, str) else v


class HandoffCodePayload(BaseModel):
    """Driver submits the 6-digit parcel handoff code shown by the
    customer/recipient to verify a pickup or delivery."""

    code: str = Field(min_length=4, max_length=8)

    @field_validator("code", mode="before")
    @classmethod
    def clean_code(cls, v):
        return v.strip() if isinstance(v, str) else v


class BookingOut(BaseModel):
    id: int
    customer_id: int
    route_id: int
    pickup_location: str
    drop_location: str
    goods_description: str
    estimated_weight: str
    cargo_declared_at: datetime | None = None
    cargo_proof_ref: str | None = None
    status: BookingStatus
    created_at: datetime
    route: RouteListingOut | None = None
    customer: UserOut | None = None
    # Driver's phone, unlocked once booking is CONFIRMED (for customer view)
    contact_phone: str | None = None
    # Customer's phone (for driver view)
    customer_phone: str | None = None
    # Parcel handoff codes — populated ONLY for the booking's customer and
    # only while the corresponding handoff is still unverified.
    pickup_code: str | None = None
    delivery_code: str | None = None

    model_config = ConfigDict(from_attributes=True)
